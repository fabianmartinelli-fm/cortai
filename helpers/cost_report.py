"""Real AI cost of one edit, in US$ — written to <edit>/cost.json.

Source of truth = Claude Code transcripts (~/.claude/projects/<slug>/**/*.jsonl,
subagent transcripts in <session>/subagents/ included). Every assistant line
carries model + usage; tokens are priced with helpers/pricing.json.

    python3 helpers/cost_report.py <edit>                       # window from <edit>/timer.json
    python3 helpers/cost_report.py <edit> --cwd /path/workspace # where Claude Code ran
    python3 helpers/cost_report.py <edit> --since 2026-09-30T12:00:00Z --until 1790766365
    python3 helpers/cost_report.py <edit> --session <session-id>
    python3 helpers/cost_report.py --selftest

Window = [first timer run start, last run end (or now if still running)] — NOT
just the running segments: the agent keeps spending while the stopwatch is
paused (waiting on the user), so the pauses in between count too.

Caveats (say them out loud, the number is honest but not magic):
  * CONCURRENT SESSIONS in the same workspace + window are counted too (the
    transcripts of a workspace are all filtered by time, not by edit). If Fabian
    ran two chats at once, pass --session <id> to isolate one.
  * A streamed API response is written on several lines (one per content block);
    lines are deduped by (message.id, requestId), keeping the fullest usage.
  * Models missing from pricing.json are listed under `unpriced` (never $0
    silently) and excluded from total_usd until priced.
  * Non-token spend (Higgsfield, stock, ...) goes in <edit>/costs_extra.json:
    [{"label": "Higgsfield — cenário", "usd": 0.40}]

Stdlib-only: the preview server may import it.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECTS = Path.home() / ".claude" / "projects"
NOTE = ("Inclui sessões concorrentes do mesmo workspace na janela (use --session para isolar); "
        "preços de pricing.json.")


def slug_for(cwd: str) -> str:
    """Claude Code names the project dir after cwd: every non [A-Za-z0-9] -> '-'."""
    return re.sub(r"[^A-Za-z0-9]", "-", str(cwd))


def parse_ts(v) -> float:
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    try:
        return float(s)
    except ValueError:
        pass
    dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    return dt.timestamp()          # naive input = local time (same as timer.json's startedAt)


def iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load_pricing(path: Path | None = None) -> dict:
    return json.loads((path or HERE / "pricing.json").read_text())


def price_for(model: str, pricing: dict) -> dict | None:
    """Exact key, else longest key that prefixes the id (handles date suffixes)."""
    if model in pricing and not model.startswith("_"):
        return pricing[model]
    best = max((k for k in pricing if not k.startswith("_") and model.startswith(k)),
               key=len, default=None)
    return pricing[best] if best else None


def usd(tok: dict, p: dict) -> float:
    return (tok["input"] * p["input"] + tok["output"] * p["output"]
            + tok["cache_write_5m"] * p["cache_write_5m"] + tok["cache_write_1h"] * p["cache_write_1h"]
            + tok["cache_read"] * p["cache_read"]) / 1e6


def line_usage(u: dict) -> dict:
    cc = u.get("cache_creation") or {}
    w5, w1 = cc.get("ephemeral_5m_input_tokens"), cc.get("ephemeral_1h_input_tokens")
    total_w = u.get("cache_creation_input_tokens") or 0
    if w5 is None and w1 is None:          # no TTL split: assume the cheaper 5m
        w5, w1 = total_w, 0
    return {"input": u.get("input_tokens") or 0, "output": u.get("output_tokens") or 0,
            "cache_write_5m": w5 or 0, "cache_write_1h": w1 or 0,
            "cache_read": u.get("cache_read_input_tokens") or 0}


def collect(files, since: float, until: float, session: str | None = None):
    """-> ({(msg_id, req_id): (model, tokens, sessionId)}, n_sessions). Fullest usage wins."""
    best: dict = {}
    for f in files:
        try:
            if f.stat().st_mtime < since:      # untouched since the window opened
                continue
            fh = open(f, encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for raw in fh:
                if '"assistant"' not in raw or '"usage"' not in raw:
                    continue
                try:
                    d = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                m = d.get("message")
                if d.get("type") != "assistant" or not isinstance(m, dict) or not m.get("usage"):
                    continue
                model = m.get("model") or ""
                if model.startswith("<"):       # <synthetic>
                    continue
                if session and d.get("sessionId") != session:
                    continue
                try:
                    ts = parse_ts(d["timestamp"])
                except (KeyError, ValueError):
                    continue
                if not (since <= ts <= until):
                    continue
                key = (m.get("id") or d.get("uuid"), d.get("requestId"))
                tok = line_usage(m["usage"])
                old = best.get(key)
                if old is None or tok["output"] >= old[1]["output"]:
                    best[key] = (model, tok, d.get("sessionId"))
    return best, len({v[2] for v in best.values()})


def aggregate(best: dict, pricing: dict):
    by_model: dict = {}
    unpriced: dict = {}
    for model, tok, _ in best.values():
        e = by_model.setdefault(model, {"input": 0, "output": 0, "cache_write": 0, "cache_read": 0,
                                        "_w5": 0, "_w1": 0, "usd": 0.0})
        e["input"] += tok["input"]; e["output"] += tok["output"]
        e["cache_read"] += tok["cache_read"]
        e["_w5"] += tok["cache_write_5m"]; e["_w1"] += tok["cache_write_1h"]
        e["cache_write"] += tok["cache_write_5m"] + tok["cache_write_1h"]
    for model, e in by_model.items():
        p = price_for(model, pricing)
        if p is None:
            unpriced[model] = e["input"] + e["output"] + e["cache_write"] + e["cache_read"]
            e["usd"] = None
        else:
            e["usd"] = round(usd({"input": e["input"], "output": e["output"], "cache_write_5m": e["_w5"],
                                  "cache_write_1h": e["_w1"], "cache_read": e["cache_read"]}, p), 4)
        del e["_w5"], e["_w1"]
    return by_model, unpriced


def find_project_dir(edit: Path, cwd: str | None) -> Path | None:
    if cwd:
        return PROJECTS / slug_for(Path(cwd).expanduser())
    for parent in [edit, *edit.parents]:       # workspace = nearest ancestor Claude Code ran in
        d = PROJECTS / slug_for(parent)
        if d.is_dir():
            return d
    return None


def compute(edit: Path, cwd=None, since=None, until=None, session=None,
            pricing: dict | None = None, projects_dir: Path | None = None) -> dict:
    edit = Path(edit)
    pricing = pricing or load_pricing()
    try:
        timer = json.loads((edit / "timer.json").read_text())
    except (OSError, json.JSONDecodeError):
        timer = {}
    runs = timer.get("runs") or []
    now = time.time()
    t0 = parse_ts(since) if since is not None else (runs[0]["start"] if runs else None)
    if t0 is None:
        raise SystemExit("sem timer.json e sem --since: não sei a janela da edição")
    if until is not None:
        t1 = parse_ts(until)
    else:
        t1 = now if (not runs or runs[-1].get("end") is None) else runs[-1]["end"]
    pdir = projects_dir or find_project_dir(edit, cwd)
    files = sorted(pdir.rglob("*.jsonl")) if pdir and pdir.is_dir() else []
    best, n_sessions = collect(files, t0, t1, session)
    by_model, unpriced = aggregate(best, pricing)
    tokens_usd = round(sum(e["usd"] or 0 for e in by_model.values()), 4)
    extra, extra_items = 0.0, []
    try:
        for it in json.loads((edit / "costs_extra.json").read_text()):
            extra += float(it["usd"]); extra_items.append({"label": it.get("label", ""), "usd": float(it["usd"])})
    except (OSError, json.JSONDecodeError, KeyError, TypeError, ValueError):
        pass
    out = {"total_usd": round(tokens_usd + extra, 4), "tokens_usd": tokens_usd, "extra_usd": round(extra, 4),
           "by_model": by_model, "window": {"from": iso(t0), "to": iso(t1)},
           "sessions": n_sessions, "api_calls": len(best),
           "generated_at": iso(now), "note": NOTE + (f" Sessão filtrada: {session}." if session else "")}
    if extra_items:
        out["extra"] = extra_items
    if unpriced:
        out["unpriced"] = unpriced
        out["note"] += " ATENÇÃO: modelos sem preço em pricing.json fora do total: " + ", ".join(unpriced) + "."
    if not files:
        out["note"] += f" Nenhum transcript encontrado em {pdir}."
    return out


def brl(x: float) -> str:
    return f"{x:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def summary(c: dict) -> str:
    fam: dict = {}
    for m, e in c["by_model"].items():
        k = re.sub(r"^claude-", "", m).split("-")[0]
        fam[k] = fam.get(k, 0.0) + (e["usd"] or 0)
    parts = " · ".join(f"{k} {brl(v)}" for k, v in sorted(fam.items(), key=lambda kv: -kv[1]) if v)
    if c["extra_usd"]:
        parts += f" · extras {brl(c['extra_usd'])}"
    s = f"custo da edição: US$ {brl(c['total_usd'])}" + (f" — {parts}" if parts else "")
    if c.get("unpriced"):
        s += f"  (⚠ sem preço: {', '.join(c['unpriced'])})"
    return s


def write(edit: Path, c: dict) -> None:
    p = Path(edit) / "cost.json"
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(c, indent=2, ensure_ascii=False))
    tmp.replace(p)


def selftest() -> None:
    pr = {"m-a": {"input": 4, "output": 20, "cache_write_5m": 5, "cache_write_1h": 8, "cache_read": 0.2},
          "m-b": {"input": 2, "output": 10, "cache_write_5m": 2.5, "cache_write_1h": 4, "cache_read": 0.2}}
    assert price_for("m-a-20260101", pr) is pr["m-a"] and price_for("zzz", pr) is None

    def line(mid, rid, ts, model, out, sid="s1", **u):
        return json.dumps({"type": "assistant", "timestamp": ts, "requestId": rid, "sessionId": sid,
                           "message": {"id": mid, "model": model,
                                       "usage": {"input_tokens": 1_000_000, "output_tokens": out, **u}}})
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        (td / "sub").mkdir()
        # same response on 3 lines (partial output first) -> counted once, fullest usage
        (td / "a.jsonl").write_text("\n".join([
            line("m1", "r1", "2026-09-30T12:00:00Z", "m-a", 7),
            line("m1", "r1", "2026-09-30T12:00:01Z", "m-a", 1_000_000,
                 cache_creation_input_tokens=1_000_000,
                 cache_creation={"ephemeral_5m_input_tokens": 400_000, "ephemeral_1h_input_tokens": 600_000},
                 cache_read_input_tokens=1_000_000),
            line("m1", "r1", "2026-09-30T12:00:01Z", "m-a", 1_000_000,
                 cache_creation_input_tokens=1_000_000,
                 cache_creation={"ephemeral_5m_input_tokens": 400_000, "ephemeral_1h_input_tokens": 600_000},
                 cache_read_input_tokens=1_000_000),
            line("m9", "r9", "2026-09-30T20:00:00Z", "m-a", 5_000_000),           # outside window
            line("m8", "r8", "2026-09-30T12:00:02Z", "<synthetic>", 5),           # ignored
        ]) + "\n")
        (td / "sub" / "b.jsonl").write_text(                                       # subagent, no TTL split
            line("m2", "r2", "2026-09-30T12:00:03Z", "m-b", 0, sid="s2", cache_creation_input_tokens=1_000_000) + "\n"
            + line("m3", "r3", "2026-09-30T12:00:04Z", "m-unknown", 10, sid="s2") + "\n")
        since, until = parse_ts("2026-09-30T11:59:00Z"), parse_ts("2026-09-30T12:30:00Z")
        best, n = collect(sorted(td.rglob("*.jsonl")), since, until)
        assert len(best) == 3 and n == 2, (len(best), n)
        by, un = aggregate(best, pr)
        # m-a: in 1M*4 + out 1M*20 + w5 0.4M*5 + w1 0.6M*8 + read 1M*0.2 = 4+20+2+4.8+0.2
        assert abs(by["m-a"]["usd"] - 31.0) < 1e-9, by["m-a"]
        assert by["m-a"]["cache_write"] == 1_000_000 and by["m-a"]["output"] == 1_000_000
        # m-b: in 1M*2 + w5 1M*2.5 (no split -> 5m) = 4.5
        assert abs(by["m-b"]["usd"] - 4.5) < 1e-9, by["m-b"]
        assert list(un) == ["m-unknown"] and by["m-unknown"]["usd"] is None
        best, n = collect(sorted(td.rglob("*.jsonl")), since, until, session="s2")
        assert len(best) == 2 and n == 1
    assert slug_for("/Users/fabia/.claude/x y") == "-Users-fabia--claude-x-y"
    assert brl(1234.5) == "1.234,50"
    print("selftest ok")


def main() -> None:
    ap = argparse.ArgumentParser(description="Custo real (US$) de uma edição a partir dos transcripts do Claude Code")
    ap.add_argument("edit", nargs="?", help="pasta <edit> (com timer.json)")
    ap.add_argument("--cwd", help="cwd onde o Claude Code rodou (default: ancestral de <edit> com transcripts)")
    ap.add_argument("--since"); ap.add_argument("--until")
    ap.add_argument("--session", help="só este sessionId (evita contar sessões concorrentes)")
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("--no-write", action="store_true", help="só imprime, não grava cost.json")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    if not a.edit:
        ap.error("informe <edit> ou --selftest")
    edit = Path(a.edit).expanduser()
    c = compute(edit, cwd=a.cwd, since=a.since, until=a.until, session=a.session)
    if not a.no_write:
        write(edit, c)
    print(summary(c))
    print(f"  janela {c['window']['from']} → {c['window']['to']} · {c['sessions']} sessão(ões) · {c['api_calls']} chamadas")


if __name__ == "__main__":
    main()
