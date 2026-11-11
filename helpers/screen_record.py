#!/usr/bin/env python3
"""Record a real page the way a person would use it, for the edit.

When the narration talks about a site or an app, the picture should be that
site, moving: the pointer travels to the button, the page scrolls, a field is
typed into. This drives a headless Chromium through a short list of steps and
writes an .mp4 (or one .png) sized for a layout panel.

    uv run python helpers/screen_record.py <url> -o <edit>/remotion/public/assets/tela.mp4 \
        --steps steps.json [--size 1008x1100] [--dark] [--shot]

steps.json — a list, played in order (every selector is CSS or `text=...`):
    {"do": "wait", "ms": 800}
    {"do": "scroll", "by": 700, "ms": 900}          eased, like a wheel
    {"do": "move", "to": "a.cta"}                    pointer glides to the element
    {"do": "click", "at": "a.cta"}                   glide, press, ripple
    {"do": "type", "at": "input[name=q]", "text": "orçamento", "delay": 70}
    {"do": "highlight", "at": "h1", "ms": 1400}      accent box round the element
    {"do": "goto", "url": "https://..."}

Headless video has no pointer, so one is drawn in the page (and re-drawn after
every navigation). The page load is trimmed off the head of the recording.

Boundaries, enforced here and not left to the caller: http(s) only; a `type`
step aimed at a password field is refused; nothing is submitted unless a step
clicks it. Record public pages and the user's own app. Never log in for them.

Needs the `screen` extra: `uv sync --extra screen && uv run playwright install chromium`.
"""
import argparse
import json
import pathlib
import subprocess
import sys
import tempfile
import time

CURSOR_JS = """
(() => {
  if (window.__cortaiCursor) return;
  const add = () => {
    const c = document.createElement('div');
    c.id = '__cortai_cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:44px;z-index:2147483647;pointer-events:none;' +
      'transform:translate(-100px,-100px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));';
    c.innerHTML = '<svg viewBox="0 0 24 24" width="44" height="44"><path d="M4 2l15 9-6.5 1.6L9.6 20z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    window.__cortaiCursor = c;
    const place = (x, y) => { c.style.transform = `translate(${x - 7}px, ${y - 4}px)`; };
    if (window.__cortaiPos) place(...window.__cortaiPos);
    addEventListener('mousemove', (e) => { window.__cortaiPos = [e.clientX, e.clientY]; place(e.clientX, e.clientY); }, true);
    addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.style.cssText = `position:fixed;left:${e.clientX - 22}px;top:${e.clientY - 22}px;width:44px;height:44px;border-radius:50%;` +
        'border:3px solid ACCENT;z-index:2147483646;pointer-events:none;opacity:.9;transition:transform .45s ease-out,opacity .45s ease-out;';
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.9)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 500);
    }, true);
  };
  document.documentElement ? add() : addEventListener('DOMContentLoaded', add);
})();
"""

SCROLL_JS = """
([by, ms]) => new Promise((done) => {
  const y0 = scrollY, t0 = performance.now();
  const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    scrollTo(0, y0 + by * ease(t));
    t < 1 ? requestAnimationFrame(step) : done();
  };
  requestAnimationFrame(step);
})
"""

HIGHLIGHT_JS = """
([el, ms, accent]) => {
  const r = el.getBoundingClientRect();
  const b = document.createElement('div');
  b.style.cssText = `position:fixed;left:${r.left - 8}px;top:${r.top - 6}px;width:${r.width + 16}px;height:${r.height + 12}px;` +
    `border:3px solid ${accent};border-radius:10px;background:${accent}22;z-index:2147483645;pointer-events:none;` +
    'opacity:0;transition:opacity .2s ease-out;';
  document.documentElement.appendChild(b);
  requestAnimationFrame(() => { b.style.opacity = '1'; });
  setTimeout(() => { b.style.opacity = '0'; setTimeout(() => b.remove(), 250); }, ms);
}
"""


def check_url(url: str) -> str:
    if not url.startswith(("http://", "https://")):
        sys.exit(f"só http(s): {url}")
    return url


def centre(page, selector: str):
    loc = page.locator(selector).first
    loc.scroll_into_view_if_needed(timeout=8000)
    box = loc.bounding_box()
    if not box:
        sys.exit(f"elemento não visível: {selector}")
    return loc, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def glide(page, pos, x, y):
    dist = ((x - pos[0]) ** 2 + (y - pos[1]) ** 2) ** 0.5
    page.mouse.move(x, y, steps=max(12, int(dist / 14)))
    return [x, y]


def run_steps(page, steps, accent):
    pos = [page.viewport_size["width"] * 0.7, page.viewport_size["height"] * 0.75]
    page.mouse.move(*pos)
    for s in steps:
        do = s.get("do")
        if do == "wait":
            page.wait_for_timeout(s.get("ms", 500))
        elif do == "scroll":
            page.evaluate(SCROLL_JS, [s.get("by", 500), s.get("ms", 800)])
        elif do == "move":
            _, x, y = centre(page, s["to"])
            pos = glide(page, pos, x, y)
        elif do == "click":
            _, x, y = centre(page, s["at"])
            pos = glide(page, pos, x, y)
            page.wait_for_timeout(120)
            page.mouse.click(x, y)
            page.wait_for_timeout(s.get("ms", 600))
        elif do == "type":
            loc, x, y = centre(page, s["at"])
            if (loc.get_attribute("type") or "").lower() == "password":
                sys.exit("recusado: não digito em campo de senha")
            pos = glide(page, pos, x, y)
            page.mouse.click(x, y)
            page.keyboard.type(s["text"], delay=s.get("delay", 70))
        elif do == "highlight":
            loc, _, _ = centre(page, s["at"])
            ms = s.get("ms", 1400)
            loc.evaluate("(el, a) => (" + HIGHLIGHT_JS + ")([el, a[0], a[1]])", [ms, accent])
            page.wait_for_timeout(ms + 250)
        elif do == "goto":
            page.goto(check_url(s["url"]), wait_until="load", timeout=45000)
            page.wait_for_timeout(400)
        else:
            sys.exit(f"passo desconhecido: {s}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("-o", "--output", required=True)
    ap.add_argument("--steps")
    ap.add_argument("--size", default="1008x1100")
    ap.add_argument("--accent", default="#ff5200")
    ap.add_argument("--dark", action="store_true")
    ap.add_argument("--shot", action="store_true", help="one .png after the steps instead of a video")
    a = ap.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ModuleNotFoundError:
        sys.exit("falta o extra de gravação: uv sync --extra screen && uv run playwright install chromium")

    w, h = (int(v) for v in a.size.lower().split("x"))
    steps = json.loads(pathlib.Path(a.steps).read_text()) if a.steps else [{"do": "wait", "ms": 2500}]
    out = pathlib.Path(a.output).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(
            viewport={"width": w, "height": h}, locale="pt-BR", color_scheme="dark" if a.dark else "light",
            **({} if a.shot else {"record_video_dir": tmp, "record_video_size": {"width": w, "height": h}}))
        ctx.add_init_script(CURSOR_JS.replace("ACCENT", a.accent))
        page = ctx.new_page()
        t0 = time.monotonic()
        page.goto(check_url(a.url), wait_until="load", timeout=45000)
        page.wait_for_timeout(500)
        head = time.monotonic() - t0  # page load: trimmed off the recording
        run_steps(page, steps, a.accent)
        if a.shot:
            page.screenshot(path=str(out))
            ctx.close()
            browser.close()
            print(out)
            return
        page.wait_for_timeout(300)
        video = page.video
        ctx.close()  # flushes the .webm
        browser.close()
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-ss", f"{head:.2f}", "-i", video.path(), "-an", "-r", "30",
             "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709",
             "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", str(out)], check=True)
    dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(out)],
                         capture_output=True, text=True).stdout.strip()
    print(f"{out}  ({float(dur):.1f}s, {w}x{h})")


if __name__ == "__main__":
    main()
