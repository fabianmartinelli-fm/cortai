"""Files that live only in iCloud (macOS "dataless" placeholders): find them and bring them down first.

With "Optimize Mac Storage" on, a file in iCloud Drive (Desktop and Documents
included) can be a placeholder: `ls -lO` shows `compressed,dataless`. ffprobe and
ffmpeg then hang for minutes with no message while macOS fetches it, and an
ffmpeg that gets killed leaves "moov atom not found". Idea and flag from
editonny's icloud.py (MIT); rewritten here.

transcribe.py calls ensure_local() before touching a source, so the common path
is covered. Run it by hand on a footage folder before ffprobe/inventory:

    python helpers/icloud_guard.py <file or folder> [...] [--wait 120] [--no-download]

Exit 0 when everything is on the disk, 1 when something is still only in iCloud.
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

SF_DATALESS = 0x40000000   # <sys/stat.h>: content not on disk (iCloud placeholder)
WAIT_S = 120.0
STEP_S = 2.0
MEDIA = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mxf", ".mts",
         ".mp3", ".m4a", ".wav", ".aac", ".aif", ".aiff", ".flac", ".jpg", ".jpeg", ".png", ".heic"}


class CloudOnly(RuntimeError):
    pass


def only_in_cloud(p: Path | str) -> bool:
    try:
        return bool((getattr(os.stat(p), "st_flags", 0) or 0) & SF_DATALESS)
    except OSError:
        return False


def ensure_local(paths, wait: float = WAIT_S, download: bool = True, notify=print) -> None:
    """Raise CloudOnly when a file is still only in iCloud after asking macOS for it."""
    if sys.platform != "darwin":
        return
    missing = [Path(p) for p in paths if Path(p).is_file() and only_in_cloud(p)]
    if not missing:
        return
    brctl = shutil.which("brctl")
    if not download or not brctl:
        raise CloudOnly(message(missing, False))
    notify(f"{len(missing)} arquivo(s) só no iCloud (ex.: {missing[0].name}); pedindo download, espero até {wait:.0f}s...")
    for p in missing:
        subprocess.run([brctl, "download", str(p)], capture_output=True, timeout=30)
    end = time.monotonic() + wait
    while missing and time.monotonic() < end:
        time.sleep(STEP_S)
        missing = [p for p in missing if only_in_cloud(p)]
    if missing:
        raise CloudOnly(message(missing, True))
    notify("Baixado do iCloud; seguindo.")


def message(files: list[Path], asked: bool) -> str:
    names = "\n".join(f"  {p}" for p in files[:12]) + (f"\n  (+{len(files) - 12})" if len(files) > 12 else "")
    how = ("Pedi o download ao macOS e ele não terminou a tempo." if asked
           else "Nenhuma mídia foi aberta: o ffmpeg trava sem aviso em arquivo que está só na nuvem.")
    return (f"{len(files)} arquivo(s) ainda só no iCloud, não neste Mac:\n{names}\n{how}\n"
            "No Finder, clique com o botão direito > Baixar Agora e espere a nuvem sumir do ícone "
            "(ou copie os vídeos para fora do iCloud) e rode de novo.")


def main() -> int:
    ap = argparse.ArgumentParser(description="Confere e baixa arquivos que estão só no iCloud")
    ap.add_argument("paths", nargs="+", type=Path, help="arquivos ou pastas (não desce em subpastas)")
    ap.add_argument("--wait", type=float, default=WAIT_S)
    ap.add_argument("--no-download", action="store_true", help="só confere")
    a = ap.parse_args()
    files: list[Path] = []
    for c in a.paths:
        files += sorted(p for p in c.iterdir() if p.is_file() and p.suffix.lower() in MEDIA) if c.is_dir() else [c]
    try:
        ensure_local(files, wait=a.wait, download=not a.no_download)
    except CloudOnly as e:
        print(str(e), file=sys.stderr)
        return 1
    print(f"{len(files)} arquivo(s) no disco; nenhum só no iCloud")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
