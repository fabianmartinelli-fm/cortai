"""Inventory of "Mídia da edição" — the supporting images/videos of a project.

Fase 1 takes only footage to cut. Everything else (official-site clips, B-roll,
screenshots) lives in <project>/assets/ and is managed in the preview's Fase 2
panel. Each asset has a ROLE — "use" (the editor may place it in the video) or
"ref" (visual reference only: watch it for style/motion, never place it) — and
an optional free-text note ("usar quando eu falar de segurança").

Metadata: <edit>/assets.json = {"items": {"<path rel. to project>": {"role", "note", "addedAt"}}}
A missing entry means role "use", no note. Legacy images in <edit>/media/ are
listed too (key "edit/media/<name>") so older projects keep working.

This module is also the shared library of preview_server.py (listing, metadata,
path safety), so the server and the agent always agree on what an asset is.

Usage:
    python3 helpers/asset_inventory.py <edit>            # table + <edit>/assets_index.md
    python3 helpers/asset_inventory.py <edit> --sheets   # + watch_video.py contact sheets
                                                         #   per video (<edit>/verify/assets/<stem>/)
    python3 helpers/asset_inventory.py --selftest

Also copies role "use" assets into <edit>/remotion/public/assets/ (when that dir
exists) so Remotion can staticFile('assets/<name>') them.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

VIDEO_EXT = {".mp4", ".mov", ".m4v", ".mkv", ".webm"}
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
ROLES = ("use", "ref")
LEGACY = "edit/media/"          # key prefix for images in <edit>/media/
META = "assets.json"

_lock = threading.Lock()
_probe_cache: dict[tuple[str, float], dict] = {}   # (path, mtime) -> probe result


def project_dir(edit: Path) -> Path:
    """Folder of the raw footage: first source in edl.json, else edit/.. (same rule as the server)."""
    try:
        edl = json.loads((edit / "edl.json").read_text())
        first = next(iter((edl.get("sources") or {}).values()), None)
        if first:
            return Path(first).expanduser().resolve().parent
    except (OSError, json.JSONDecodeError, StopIteration):
        pass
    return edit.parent


def read_meta(edit: Path) -> dict:
    try:
        items = json.loads((edit / META).read_text()).get("items")
        return items if isinstance(items, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def write_meta(edit: Path, items: dict) -> None:
    tmp = edit / (META + ".tmp")
    tmp.write_text(json.dumps({"items": items}, ensure_ascii=False, indent=2))
    tmp.replace(edit / META)


def update_meta(edit: Path, key: str, **fields) -> dict:
    """Read-modify-write one entry atomically; returns the entry."""
    with _lock:
        items = read_meta(edit)
        e = items.get(key) or {"role": "use", "note": "", "addedAt": time.strftime("%Y-%m-%d %H:%M:%S")}
        e.update({k: v for k, v in fields.items() if v is not None})
        items[key] = e
        write_meta(edit, items)
        return e


def drop_meta(edit: Path, key: str) -> None:
    with _lock:
        items = read_meta(edit)
        if items.pop(key, None) is not None:
            write_meta(edit, items)


def resolve(edit: Path, project: Path, rel: str) -> Path | None:
    """Asset key → absolute path, or None when it would leave the project/edit folder."""
    if rel.startswith(LEGACY):
        base, sub = edit / "media", rel[len(LEGACY):]
    else:
        base, sub = project, rel
    p = (base / sub).resolve()
    try:
        p.relative_to(base.resolve())
    except ValueError:
        return None
    return p


def kind_of(p: Path) -> str | None:
    e = p.suffix.lower()
    return "video" if e in VIDEO_EXT else "image" if e in IMAGE_EXT else None


def probe(path: Path) -> dict:
    """duration/width/height via ffprobe, cached by mtime. {} when unavailable."""
    try:
        key = (str(path), path.stat().st_mtime)
    except OSError:
        return {}
    if key in _probe_cache:
        return _probe_cache[key]
    out: dict = {}
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                            "-show_entries", "stream=width,height:format=duration", "-of", "json", str(path)],
                           capture_output=True, text=True, timeout=30)
        d = json.loads(r.stdout or "{}")
        s = (d.get("streams") or [{}])[0]
        if s.get("width"):
            out["width"], out["height"] = int(s["width"]), int(s["height"])
        dur = (d.get("format") or {}).get("duration")
        if dur and kind_of(path) == "video":
            out["duration"] = round(float(dur), 2)
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    _probe_cache[key] = out
    return out


def _visible(p: Path, base: Path) -> bool:
    parts = p.relative_to(base).parts
    return not any(x.startswith(".") for x in parts) and p.suffix.lower() != ".part"


def list_assets(edit: Path, project: Path | None = None) -> list[dict]:
    """Every asset: path (key), name, abs, size, kind, role, note, duration?, width?, height?."""
    project = project or project_dir(edit)
    meta = read_meta(edit)
    found: list[tuple[str, Path]] = []
    ad = project / "assets"
    if ad.is_dir():
        found += [(p.relative_to(project).as_posix(), p) for p in sorted(ad.rglob("*"))
                  if p.is_file() and _visible(p, project) and kind_of(p)]
    md = edit / "media"
    if md.is_dir():
        found += [(LEGACY + p.name, p) for p in sorted(md.iterdir())
                  if p.is_file() and not p.name.startswith(".") and kind_of(p)]
    out = []
    for rel, p in found:
        m = meta.get(rel) or {}
        out.append({"path": rel, "name": p.name, "abs": p, "size": p.stat().st_size, "kind": kind_of(p),
                    "role": m.get("role") if m.get("role") in ROLES else "use",
                    "note": m.get("note") or "", **probe(p)})
    return out


# ---- CLI ----------------------------------------------------------------

def fmt_size(n: int) -> str:
    return f"{n / 1e6:.1f} MB" if n >= 1e6 else f"{n / 1e3:.0f} KB"


def fmt_dur(s: float | None) -> str:
    return "—" if s is None else f"{int(s // 60)}:{s % 60:04.1f}"


def audio_note(p: Path) -> str:
    """Quick loudness read (no transcription). Music also reads as 'audible' — hence 'possível'."""
    try:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-vn", "-af", "volumedetect",
                            "-f", "null", "-"], capture_output=True, text=True, timeout=120)
    except (OSError, subprocess.SubprocessError):
        return "?"
    m = re.search(r"mean_volume: (-?[\d.]+) dB", r.stderr)
    if not m:
        return "sem áudio"
    mean = float(m.group(1))
    return f"tem fala? possível (áudio audível, média {mean:g} dB)" if mean > -40 else f"áudio quase mudo ({mean:g} dB)"


def make_sheets(edit: Path, a: dict) -> str:
    out_dir = edit / "verify" / "assets" / re.sub(r"[^\w.\- ]", "_", Path(a["name"]).stem)
    wv = Path(__file__).resolve().parent / "watch_video.py"
    r = subprocess.run([sys.executable, str(wv), str(a["abs"]), "--mode", "scene", "--max-frames", "12",
                        "-o", str(out_dir)], capture_output=True, text=True)
    if r.returncode:
        return f"falhou ({(r.stderr or r.stdout).strip().splitlines()[-1:]})"
    return str(out_dir.relative_to(edit))


def sync_remotion(edit: Path, assets: list[dict]) -> int:
    """Copy role "use" assets to remotion/public/assets/ (skips unchanged size+mtime). Returns copies made."""
    pub = edit / "remotion" / "public"
    if not pub.is_dir():
        return 0
    n = 0
    for a in assets:
        if a["role"] != "use":
            continue
        rel = a["path"][len(LEGACY):] if a["path"].startswith(LEGACY) else a["path"][len("assets/"):]
        dst = pub / "assets" / rel
        st = a["abs"].stat()
        if dst.exists() and dst.stat().st_size == st.st_size and int(dst.stat().st_mtime) == int(st.st_mtime):
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(a["abs"], dst)
        n += 1
    return n


def row(a: dict, extra: str = "") -> list[str]:
    dim = f'{a["width"]}x{a["height"]}' if a.get("width") else "—"
    return [a["path"], a["kind"], "usar" if a["role"] == "use" else "referência", fmt_dur(a.get("duration")),
            dim, fmt_size(a["size"]), a["note"] or "—", extra or "—"]


def render(assets: list[dict], sheets: dict[str, str], speech: dict[str, str]) -> tuple[str, str]:
    head = ["caminho", "tipo", "papel", "duração", "resolução", "tamanho", "nota", "folhas / áudio"]
    rows = [head]
    for a in assets:
        extra = " · ".join(x for x in (sheets.get(a["path"]), speech.get(a["path"])) if x)
        rows.append(row(a, extra))
    w = [max(len(r[i]) for r in rows) for i in range(len(head))]
    table = "\n".join("  ".join(c.ljust(w[i]) for i, c in enumerate(r)).rstrip() for r in rows)
    md = ["# Mídia da edição — inventário", "",
          f"Gerado em {time.strftime('%Y-%m-%d %H:%M')} por `asset_inventory.py`. "
          "Papel **usar** = pode entrar no vídeo; **referência** = só olhar para inspirar estilo/movimento, nunca inserir.", ""]
    if not assets:
        md.append("_Nenhum material de apoio em `assets/`._")
    else:
        md += ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
        md += ["| " + " | ".join(c.replace("|", "\\|") for c in row(a, " · ".join(
            x for x in (sheets.get(a["path"]), speech.get(a["path"])) if x))) + " |" for a in assets]
    return table, "\n".join(md) + "\n"


def main(argv: list[str]) -> int:
    if "--selftest" in argv:
        return selftest()
    args = [a for a in argv if not a.startswith("--")]
    if not args:
        print(__doc__)
        return 2
    edit = Path(args[0]).expanduser().resolve()
    if not edit.is_dir():
        print(f"pasta não encontrada: {edit}", file=sys.stderr)
        return 1
    assets = list_assets(edit)
    sheets: dict[str, str] = {}
    speech: dict[str, str] = {}
    if "--sheets" in argv:
        for a in assets:
            if a["kind"] == "video":
                sheets[a["path"]] = "folhas: " + make_sheets(edit, a)
                speech[a["path"]] = audio_note(a["abs"])
    table, md = render(assets, sheets, speech)
    (edit / "assets_index.md").write_text(md)
    print(table if assets else "nenhum material de apoio")
    copied = sync_remotion(edit, assets)
    if (edit / "remotion" / "public").is_dir():
        print(f"\nremotion/public/assets/: {copied} arquivo(s) copiado(s) (papel 'usar')")
    print(f"índice: {edit / 'assets_index.md'}")
    return 0


def selftest() -> int:
    png = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
                        "0000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")
    with tempfile.TemporaryDirectory() as t:
        proj = Path(t) / "proj"
        edit = proj / "edit"
        (proj / "assets" / "sub").mkdir(parents=True)
        (edit / "media").mkdir(parents=True)
        (edit / "remotion" / "public").mkdir(parents=True)
        (proj / "assets" / "a.png").write_bytes(png)
        (proj / "assets" / "sub" / "b.png").write_bytes(png)
        (proj / "assets" / ".hidden.png").write_bytes(png)
        (proj / "assets" / "c.png.part").write_bytes(png)
        (proj / "assets" / "notes.txt").write_text("x")
        (edit / "media" / "old.png").write_bytes(png)
        assert project_dir(edit) == proj
        al = list_assets(edit)
        assert [a["path"] for a in al] == ["assets/a.png", "assets/sub/b.png", "edit/media/old.png"], al
        assert all(a["role"] == "use" and a["kind"] == "image" for a in al)
        update_meta(edit, "assets/a.png", role="ref", note="só estilo")
        update_meta(edit, "assets/a.png", note="outra")           # role must survive
        al = {a["path"]: a for a in list_assets(edit)}
        assert al["assets/a.png"]["role"] == "ref" and al["assets/a.png"]["note"] == "outra"
        assert resolve(edit, proj, "assets/a.png") == (proj / "assets" / "a.png").resolve()
        assert resolve(edit, proj, "../x") is None and resolve(edit, proj, "edit/media/../../x") is None
        assert resolve(edit, proj, "edit/media/old.png") == (edit / "media" / "old.png").resolve()
        assert sync_remotion(edit, list_assets(edit)) == 2          # b.png + old.png; a.png is ref
        assert sync_remotion(edit, list_assets(edit)) == 0          # unchanged → skipped
        assert (edit / "remotion/public/assets/sub/b.png").exists() and not (edit / "remotion/public/assets/a.png").exists()
        table, md = render(list_assets(edit), {}, {})
        assert "referência" in table and "| assets/a.png |" in md
        drop_meta(edit, "assets/a.png")
        assert {a["path"]: a for a in list_assets(edit)}["assets/a.png"]["role"] == "use"
        assert main([str(edit)]) == 0 and (edit / "assets_index.md").exists()
    print("selftest ok")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
