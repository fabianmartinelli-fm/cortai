"""Once-a-day self-update for a bought copy of Cortaí.

    uv run python helpers/update_check.py            # check (≤1×/24 h); update if newer
    uv run python helpers/update_check.py --check    # report only, never install
    uv run python helpers/update_check.py --force    # ignore the 24 h throttle
    python3 helpers/update_check.py --self-test      # pure parts, no network

Prints NOTHING when there is nothing to say, and exactly one line otherwise:

    CORTAI_ATUALIZADO 2.2.0 -> 2.3.0: <notas>      the skill on disk was replaced
    CORTAI_NOVA_VERSAO 2.3.0: <notas>              newer exists, not installed
    CORTAI_ATUALIZACAO_FALHOU <motivo>             the installer did not succeed
    CORTAI_LICENCA_INATIVA <mensagem>              the site answered 404

Always exits 0: an update problem must never block an edit.

The license file `~/.cortai/licenca.json` ({"token", "base"}) is written by the
site's install script, not by this repo. No file (an older install, the owner's
GitHub install) means no check, silently. The installed version is the one in
the skill's own `pyproject.toml`: `cortai_install.py` copies it in the payload
and `scripts/publicar.sh` refuses to publish when the tag and that file
disagree, so it is true for an extracted tarball and not only for a clone.

Updating runs the same install command the buyer got by e-mail, so there is
exactly one install path to keep correct. It never runs on a git clone (the
owner's or a developer's checkout: the installer would refuse anyway, and a
silent rewrite of a working tree is the one thing it must never do).

Stdlib-only on purpose: it runs first on every `/cortai`, before anything says
the venv is healthy — and right after an update the venv is being reconciled.

Opt-out without parsing the buyer's profile: `CORTAI_NO_UPDATE=1`, or an empty
file `~/.cortai/sem-atualizacao`. Either turns the run into `--check`.
"""
from __future__ import annotations

import json
import os
import platform
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_OFICIAL = "https://fabianmartinelli.com"
TOKEN_RE = re.compile(r"^[A-Za-z0-9._~-]+$")
INTERVALO = 24 * 3600
TIMEOUT = 4
SKILL_DIR = Path(__file__).resolve().parent.parent


def cortai_home() -> Path:
    # Path.home() reads HOME on unix and USERPROFILE on Windows — the same
    # %USERPROFILE%\.cortai the site's PowerShell script writes to.
    return Path.home() / ".cortai"


def parse_version(v) -> tuple[int, ...] | None:
    if not isinstance(v, str) or not re.fullmatch(r"\d+(\.\d+)*", v.strip()):
        return None
    return tuple(int(p) for p in v.strip().split("."))


def is_newer(latest, installed) -> bool:
    """Dotted-integer comparison. Anything unparsable means 'do not update':
    a garbled answer must never trigger a reinstall."""
    a, b = parse_version(latest), parse_version(installed)
    if a is None or b is None:
        return False
    n = max(len(a), len(b))
    return a + (0,) * (n - len(a)) > b + (0,) * (n - len(b))


def token_ok(t) -> bool:
    return isinstance(t, str) and bool(TOKEN_RE.match(t))


def resolve_base(lic_base, override: str | None) -> str | None:
    """The host the updater may talk to. The license file is user-writable, so
    it cannot choose the host: anything but the official site is refused. Only
    the environment (tests) can point elsewhere."""
    if override:
        return override.rstrip("/")
    if isinstance(lic_base, str) and lic_base.rstrip("/") == BASE_OFICIAL:
        return BASE_OFICIAL
    return None


def due(state: dict, now: float, force: bool) -> bool:
    if force:
        return True
    t = state.get("checked_at")
    if not isinstance(t, (int, float)) or t > now:   # missing, garbled, clock went back
        return True
    return now - t >= INTERVALO


def installed_version(skill: Path) -> str | None:
    try:
        m = re.search(r'^version\s*=\s*"([^"]+)"', (skill / "pyproject.toml").read_text(),
                      re.M)
    except OSError:
        return None
    return m.group(1) if m else None


def read_json(p: Path) -> dict:
    try:
        d = json.loads(p.read_text())
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def write_state(p: Path, state: dict) -> None:
    try:
        p.write_text(json.dumps(state))
    except OSError:
        pass


def one_line(s, limit: int = 200) -> str:
    s = " ".join(str(s or "").split())
    return s if len(s) <= limit else s[: limit - 1] + "…"


def run_installer(base: str, token: str) -> str | None:
    """Run the buyer's own install command. Returns None on success, else a
    short reason.

    Why not `curl … | sh` through a shell: no string that came from the network
    or from a user-writable file (the token, the base) ever reaches a shell
    command line. The script is fetched with urllib into a temp file and the
    interpreter gets that PATH as an argv element — nothing to quote, nothing
    to inject, even if the regex above were ever loosened."""
    win = os.name == "nt"
    url = f"{base}/i/{urllib.parse.quote(token, safe='')}" + (".ps1" if win else "")
    fd, script = tempfile.mkstemp(suffix=".ps1" if win else ".sh")
    try:
        with os.fdopen(fd, "wb") as f, urllib.request.urlopen(url, timeout=30) as r:
            f.write(r.read())
        cmd = (["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script]
               if win else ["sh", script])
        # Output is captured: the installer is chatty, the caller wants one line.
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)
        if p.returncode != 0:
            tail = [ln for ln in (p.stdout + p.stderr).splitlines() if ln.strip()]
            return one_line(f"instalador saiu com {p.returncode}: {tail[-1] if tail else ''}", 160)
        return None
    except Exception as e:   # network, timeout, no sh/powershell
        return one_line(f"{type(e).__name__}: {e}", 160)
    finally:
        try:
            os.unlink(script)
        except OSError:
            pass


GITHUB_REPO = "fabianmartinelli-fm/cortai"
INSTALL_CMD = f"uv run https://github.com/{GITHUB_REPO}/releases/latest/download/cortai_install.py"


def open_source_notice(home: Path, force: bool) -> None:
    """No license (installed from the public GitHub): at most once a day, ask the
    GitHub API for the latest release and only TELL the user — never install. A
    copy nobody bought must not run downloaded code by itself; the command to
    update is printed instead. A git clone gets `git pull`."""
    state_p = home / "update_check.json"
    state = read_json(state_p)
    now = time.time()
    if not due(state, now, force):
        return
    state["checked_at"] = int(now)
    write_state(state_p, state)
    req = urllib.request.Request(f"https://api.github.com/repos/{GITHUB_REPO}/releases/latest",
                                 headers={"Accept": "application/vnd.github+json", "User-Agent": "cortai-update-check"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            info = json.loads(r.read().decode("utf-8"))
    except Exception:
        return
    nova = str(info.get("tag_name") or "").lstrip("v") if isinstance(info, dict) else ""
    if parse_version(nova) is None:
        return
    state["latest"] = nova
    write_state(state_p, state)
    atual = installed_version(SKILL_DIR)
    if not is_newer(nova, atual):
        return
    notas = one_line(info.get("body"))
    sufixo = f": {notas}" if notas else ""
    como = "git pull" if (SKILL_DIR / ".git").exists() else INSTALL_CMD
    print(f"CORTAI_NOVA_VERSAO {nova}{sufixo} (para atualizar: {como})")


def main(argv: list[str]) -> None:
    check_only = "--check" in argv
    force = "--force" in argv
    home = cortai_home()
    if os.environ.get("CORTAI_NO_UPDATE") == "1" or (home / "sem-atualizacao").exists():
        check_only = True

    lic = read_json(home / "licenca.json")
    token = lic.get("token")
    base = resolve_base(lic.get("base"), os.environ.get("CORTAI_UPDATE_BASE"))
    if not token_ok(token) or base is None:
        open_source_notice(home, force)
        return

    state_p = home / "update_check.json"
    state = read_json(state_p)
    now = time.time()
    if not due(state, now, force):
        return
    # Recorded BEFORE the request: an offline buyer, a timeout or a broken
    # installer cost one attempt a day, never one per /cortai.
    state["checked_at"] = int(now)
    write_state(state_p, state)

    atual = installed_version(SKILL_DIR)
    q = urllib.parse.urlencode({"t": token, "v": atual or "", "os": platform.system()})
    try:
        with urllib.request.urlopen(f"{base}/api/cortai/versao?{q}", timeout=TIMEOUT) as r:
            info = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print("CORTAI_LICENCA_INATIVA Licença do Cortaí não está ativa — as "
                  "atualizações automáticas pararam. A versão instalada continua funcionando.")
        return
    except Exception:
        return
    if not isinstance(info, dict):
        return
    nova = info.get("versao")
    notas = one_line(info.get("notas"))
    if parse_version(nova) is None:
        return
    state["latest"] = nova
    write_state(state_p, state)
    if not is_newer(nova, atual):
        return

    sufixo = f": {notas}" if notas else ""
    if (SKILL_DIR / ".git").exists():
        print(f"CORTAI_NOVA_VERSAO {nova}{sufixo} (clone git — não atualizado; use git pull)")
        return
    if check_only:
        print(f"CORTAI_NOVA_VERSAO {nova}{sufixo}")
        return

    erro = run_installer(base, token)
    # Trust the disk, not the exit code: the installer exits 0 on a partial
    # install (a skipped symlink, a --target elsewhere). Saying "updated" while
    # the old code is still here is the failure the installer already paid for.
    if erro is None:
        depois = installed_version(SKILL_DIR)
        if parse_version(depois) is None or is_newer(nova, depois):
            erro = f"o instalador terminou, mas {SKILL_DIR} continua na {depois or '?'}"
    if erro:
        print(f"CORTAI_ATUALIZACAO_FALHOU {erro}")
    else:
        print(f"CORTAI_ATUALIZADO {atual} -> {nova}{sufixo}")


def self_test() -> None:
    assert is_newer("2.3.0", "2.2.0")
    assert is_newer("2.10.0", "2.9.9")          # integers, not strings
    assert is_newer("2.2.1", "2.2")
    assert not is_newer("2.2.0", "2.2")         # padding: equal
    assert not is_newer("2.2.0", "2.2.0")
    assert not is_newer("2.1.9", "2.2.0")
    assert not is_newer("2.3.0-beta", "2.2.0")  # unparsable -> never update
    assert not is_newer("2.3.0", None)
    assert not is_newer(None, "2.2.0")
    assert not is_newer(3, "2.2.0")

    assert token_ok("abc-DEF_1.2~x")
    for bad in ("", "a b", "a;rm -rf ~", "$(id)", "a/../b", "a\nb", "ção", None, 123):
        assert not token_ok(bad), bad

    assert resolve_base("https://fabianmartinelli.com", None) == BASE_OFICIAL
    assert resolve_base("https://fabianmartinelli.com/", None) == BASE_OFICIAL
    for bad in ("https://evil.com", "http://fabianmartinelli.com",
                "https://fabianmartinelli.com.evil.com", "https://fabianmartinelli.com@evil.com",
                None, 7):
        assert resolve_base(bad, None) is None, bad
    assert resolve_base("https://evil.com", "http://127.0.0.1:9/") == "http://127.0.0.1:9"

    now = 1_000_000.0
    assert due({}, now, False)
    assert due({"checked_at": "x"}, now, False)
    assert due({"checked_at": now - INTERVALO}, now, False)
    assert not due({"checked_at": now - 60}, now, False)
    assert due({"checked_at": now - 60}, now, True)
    assert due({"checked_at": now + 3600}, now, False)   # future stamp must not lock it

    assert one_line("a\n  b\tc") == "a b c"
    print("update_check self-test: ok")


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        self_test()
        sys.exit(0)
    try:
        main(sys.argv[1:])
    except Exception:
        pass   # never block an edit
    sys.exit(0)
