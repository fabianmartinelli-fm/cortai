#!/usr/bin/env python3
"""README banners for Cortaí, generated from one string table per language.

    python3 scripts/readme_art.py

Writes docs/assets/readme/<lang>/{hero,workflow,anatomy,features}.svg for en,
pt-BR and es. Stdlib only. Every text is checked against its box with an
estimate of glyph widths, so a translation that would overflow fails HERE
instead of on GitHub. Change a string, run this, commit the SVGs.

GitHub shows SVG through <img>: no external fonts, scripts or images, so the
art uses system font stacks and CSS animation only, with prefers-reduced-motion
honoured inside each file (the static frame is the meaningful one). Colours are
the panel tokens from assets/preview/DESIGN.md. Motion follows the "Motion
grammar" in references/auto.md: landings decelerate, nothing grows from zero,
siblings arrive unevenly, time moves linearly.
"""
from __future__ import annotations

import math
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "assets" / "readme"

# Tokens: assets/preview/DESIGN.md
BG, SURF, SURF2, SURF3, SURF4, SUNK = "#0b0b0b", "#141414", "#1c1c1c", "#242424", "#2e2e2e", "#0e0e0e"
TEXT, TEXT2, TEXT3 = "#ececec", "#9b9b9b", "#858585"
ACC, INK = "#f4b92e", "#17120a"
TRK = {"notes": "#ff6b84", "audio": "#a8c22b", "music": "#4cc38a", "captions": "#26c1c1",
       "scene": "#6cb4ff", "image": "#9d8cf7", "text": "#e58fd6"}
DECEL = "cubic-bezier(.16,1,.3,1)"

L10N = {
    "en": {
        "maker": "by FM Solutions",
        "title": ["Send the videos in chat.", "Get the finished Reel."],
        "sub": ["AI video-editing skill for Claude Code, Codex and Gemini.",
                "Open source (MIT). Runs on your computer."],
        "cmd": "edit this video",
        "caption": [["cut", "it,"], ["I'll", "post", "it"]],
        "lanes": ["Video", "Voice", "Captions", "Music"],
        "hero_alt": "Cortaí: send the videos in chat, get the finished Reel. A playhead runs over video, voice, caption and music tracks while the cuts land and the caption on a phone lights up word by word.",
        "wf": [("Paste the prompt", "Your agent installs everything"),
               ("Send your videos", "/cortai plus your takes"),
               ("Get the Reel", "Cut, captions, music, post copy")],
        "wf_bubble": ["Install the Cortaí skill", "from github.com/", "fabianmartinelli-fm/cortai"],
        "wf_send": "+ 3 videos",
        "wf_alt": "Three steps: paste one prompt and your agent installs Cortaí, send your videos with /cortai, get the finished Reel with the post caption.",
        "an_title": "Anatomy of an edit",
        "an_sub": "One command runs every phase. Ask to approve each step if you prefer.",
        "an": [("Phase 1", "Cut and color", "Best takes, J-cut, stable light, grade"),
               ("Phase 2", "Animated captions", "Word-synced, styled for the video"),
               ("Phase 2", "Motion graphics", "Effects picked from what you say"),
               ("Phase 2 · optional", "AI soundtrack", "Composed locally, under the voice"),
               ("Phase 3", "Post caption", "Instagram, TikTok, Shorts, LinkedIn")],
        "an_alt": "Anatomy of an edit: phase 1 cut and color, phase 2 animated captions, motion graphics and an optional AI soundtrack, phase 3 the post caption for each network.",
        "ft_title": "Measured before delivery",
        "ft_sub": "Each step is checked with numbers before the video reaches you.",
        "ft": [("J-cut", "The voice arrives before the face"),
               ("Light stabilization", "No exposure or white-balance hunting"),
               ("Speech audit", "Catches false starts hidden in a cut"),
               ("Noise cleanup", "Noise profile taken from your pauses"),
               ("Transitions and pointers", "Whip, flash, zoom, hand-drawn arrows"),
               ("Eye contact", "Pulls teleprompter gaze back to the lens")],
        "ft_alt": "Features: J-cut, light stabilization, speech audit, noise cleanup, transitions and pointers, eye contact. Each has a measuring helper.",
    },
    "pt-BR": {
        "maker": "um produto FM Solutions",
        "title": ["Manda os vídeos no chat.", "Recebe o Reel pronto."],
        "sub": ["Skill de edição com IA para Claude Code, Codex e Gemini.",
                "Código aberto (MIT). Roda no seu computador."],
        "cmd": "edite esse vídeo",
        "caption": [["corta", "aí"], ["que", "eu", "posto"]],
        "lanes": ["Vídeo", "Voz", "Legenda", "Trilha"],
        "hero_alt": "Cortaí: manda os vídeos no chat, recebe o Reel pronto. Uma agulha corre pelas trilhas de vídeo, voz, legenda e música enquanto os cortes entram e a legenda no celular acende palavra por palavra.",
        "wf": [("Cole o pedido", "O agente instala tudo"),
               ("Mande os vídeos", "/cortai com as gravações"),
               ("Receba o Reel", "Corte, legenda, trilha e post")],
        "wf_bubble": ["Instale a skill Cortaí", "a partir de github.com/", "fabianmartinelli-fm/cortai"],
        "wf_send": "+ 3 vídeos",
        "wf_alt": "Três passos: cole um pedido e o agente instala o Cortaí, mande os vídeos com /cortai, receba o Reel pronto com a legenda da postagem.",
        "an_title": "Anatomia de uma edição",
        "an_sub": "Um comando roda todas as fases. Se preferir, peça para aprovar cada uma.",
        "an": [("Fase 1", "Corte e cor", "Melhores tomadas, J-cut, luz e cor"),
               ("Fase 2", "Legenda animada", "Sincronizada palavra por palavra"),
               ("Fase 2", "Gráficos e efeitos", "Escolhidos pelo que você fala"),
               ("Fase 2 · opcional", "Trilha com IA", "Composta no seu computador"),
               ("Fase 3", "Texto da postagem", "Instagram, TikTok, Shorts, LinkedIn")],
        "an_alt": "Anatomia de uma edição: fase 1 corte e cor, fase 2 legenda animada, gráficos e trilha com IA opcional, fase 3 o texto da postagem para cada rede.",
        "ft_title": "Medido antes de entregar",
        "ft_sub": "Cada etapa é conferida em números antes de o vídeo chegar a você.",
        "ft": [("J-cut", "A voz chega antes do rosto"),
               ("Luz estável", "A câmera para de oscilar de tom"),
               ("Auditoria de fala", "Pega falso começo escondido no corte"),
               ("Limpeza de ruído", "Perfil de ruído tirado das pausas"),
               ("Transições e marcadores", "Whip, flash, zoom, setas à mão"),
               ("Olhar na câmera", "Corrige a leitura de teleprompter")],
        "ft_alt": "Recursos: J-cut, luz estável, auditoria de fala, limpeza de ruído, transições e marcadores, olhar na câmera. Cada um tem um helper que mede.",
    },
    "es": {
        "maker": "un producto FM Solutions",
        "title": ["Envía los videos al chat.", "Recibe el Reel listo."],
        "sub": ["Skill de edición con IA para Claude Code, Codex y Gemini.",
                "Código abierto (MIT). Funciona en tu equipo."],
        "cmd": "edita este video",
        "caption": [["córtalo,"], ["que", "lo", "publico"]],
        "lanes": ["Video", "Voz", "Subtítulos", "Música"],
        "hero_alt": "Cortaí: envía los videos al chat, recibe el Reel listo. Un cabezal recorre las pistas de video, voz, subtítulos y música mientras entran los cortes y el subtítulo del teléfono se ilumina palabra por palabra.",
        "wf": [("Pega el mensaje", "Tu agente instala todo"),
               ("Envía tus videos", "/cortai con tus tomas"),
               ("Recibe el Reel", "Corte, subtítulos, música, post")],
        "wf_bubble": ["Instala la skill Cortaí", "desde github.com/", "fabianmartinelli-fm/cortai"],
        "wf_send": "+ 3 videos",
        "wf_alt": "Tres pasos: pega un mensaje y tu agente instala Cortaí, envía tus videos con /cortai, recibe el Reel listo con el texto de la publicación.",
        "an_title": "Anatomía de una edición",
        "an_sub": "Un comando ejecuta todas las fases. Si prefieres, pide aprobar cada una.",
        "an": [("Fase 1", "Corte y color", "Mejores tomas, J-cut, luz y color"),
               ("Fase 2", "Subtítulos animados", "Sincronizados palabra por palabra"),
               ("Fase 2", "Gráficos y efectos", "Elegidos según lo que dices"),
               ("Fase 2 · opcional", "Música con IA", "Compuesta en tu equipo"),
               ("Fase 3", "Texto del post", "Instagram, TikTok, Shorts, LinkedIn")],
        "an_alt": "Anatomía de una edición: fase 1 corte y color, fase 2 subtítulos animados, gráficos y música con IA opcional, fase 3 el texto de la publicación para cada red.",
        "ft_title": "Medido antes de entregar",
        "ft_sub": "Cada etapa se comprueba con números antes de que el video llegue a ti.",
        "ft": [("J-cut", "La voz llega antes que la cara"),
               ("Luz estable", "La cámara deja de cambiar de tono"),
               ("Auditoría del habla", "Detecta falsos comienzos en el corte"),
               ("Limpieza de ruido", "Perfil de ruido tomado de las pausas"),
               ("Transiciones y marcadores", "Whip, flash, zoom, flechas a mano"),
               ("Mirada a cámara", "Corrige la lectura de teleprompter")],
        "ft_alt": "Funciones: J-cut, luz estable, auditoría del habla, limpieza de ruido, transiciones y marcadores, mirada a cámara. Cada una tiene un helper que mide.",
    },
}
FT_TOOLS = ["render.py", "stabilize_light.py", "audit_speech.py", "denoise_audio.py",
            "Remotion template", "eye_contact.py"]

BASE_CSS = (
    '.s{font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}'
    '.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace}'
    '.h{letter-spacing:-.02em}'
    '.fb{transform-box:fill-box;transform-origin:center}'
    '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
)


# ── text with an overflow check ────────────────────────────────────────────
def est(s: str, size: float, weight: int = 400, mono: bool = False) -> float:
    """Generous width estimate for system sans/mono (wider than Helvetica, close to Segoe UI)."""
    if mono:
        return len(s) * size * 0.61
    w = 0.0
    for c in s:
        if c in "il.,:;'!|ítjfrI ·":
            w += 0.32
        elif c in "mwMW":
            w += 0.86
        elif c.isupper() or c in "0123456789":
            w += 0.66
        else:
            w += 0.56
    return w * size * (1.07 if weight >= 700 else 1.0)


def T(x, y, s, size, maxw, *, mono=False, fill=TEXT, weight=400, anchor="start", cls="", extra=""):
    w = est(s, size, weight, mono)
    assert w <= maxw, f"overflow: {s!r} ~{w:.0f}px > {maxw}px"
    c = ("m" if mono else "s") + (f" {cls}" if cls else "")
    return (f'<text x="{x:g}" y="{y:g}" class="{c}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}" text-anchor="{anchor}"{extra}>{escape(s)}</text>')


class Anim:
    """Collects one @keyframes per animated element; period shared per banner."""

    def __init__(self, period: float):
        self.T, self.css, self.n = period, [], 0

    def add(self, frames: str, timing: str = "linear", base: str = "", box: bool = False) -> str:
        self.n += 1
        k = f"k{self.n}"
        fb = "transform-box:fill-box;transform-origin:center;" if box else ""
        self.css.append(f"@keyframes {k}{{{frames}}}.{k}{{{fb}{base}animation:{k} {self.T}s {timing} infinite}}")
        return k


def svg(w, h, title, body, anim):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" aria-labelledby="t"><title id="t">{escape(title)}</title>'
            f'<style><![CDATA[{BASE_CSS}{"".join(anim.css)}]]></style>'
            f'<rect width="{w}" height="{h}" rx="24" fill="{BG}"/>'
            f'<rect x=".5" y=".5" width="{w - 1}" height="{h - 1}" rx="23.5" fill="none" stroke="#fff" stroke-opacity=".08"/>'
            f'{body}</svg>\n')


def mark(x, y, size):
    k = size / 256
    return (f'<g transform="translate({x} {y}) scale({k:g})"><rect width="256" height="256" rx="50" fill="{ACC}"/>'
            f'<rect x="73" y="35" width="110" height="187" rx="19" fill="{INK}"/>'
            f'<clipPath id="mq"><rect x="73" y="35" width="110" height="187" rx="19"/></clipPath>'
            f'<path d="M60 74 196 164" stroke="{ACC}" stroke-width="14" clip-path="url(#mq)"/></g>')


def pct(v):
    return f"{max(0.0, min(100.0, v)):.2f}%"


def slash(cx, cy, h, cls=""):
    """The brand cut: a short diagonal in the accent."""
    c = f' class="{cls}"' if cls else ""
    return (f'<path{c} d="M{cx - h * .35:g} {cy + h / 2:g} L{cx + h * .35:g} {cy - h / 2:g}" '
            f'stroke="{ACC}" stroke-width="3" stroke-linecap="round"/>')


# ── hero ───────────────────────────────────────────────────────────────────
def hero(L):
    W, H, P = 1200, 580, 8.0
    a = Anim(P)
    b = []
    b.append(mark(64, 52, 52))
    wm = "cortaí"
    assert est(wm, 40, 800) < 150
    b.append(f'<text x="130" y="92" class="s h" font-size="40" font-weight="800" fill="{TEXT}">corta'
             f'<tspan fill="{ACC}">í</tspan></text>')
    b.append(T(276, 90, L["maker"], 14, 400, mono=True, fill=TEXT3))
    b.append(T(64, 200, L["title"][0], 46, 690, weight=800, cls="h"))
    b.append(T(64, 256, L["title"][1], 46, 690, weight=800, cls="h", fill=ACC))
    b.append(T(64, 308, L["sub"][0], 20, 690, fill=TEXT2))
    b.append(T(64, 336, L["sub"][1], 20, 690, fill=TEXT2))
    # command chip with a blinking caret
    cmd = L["cmd"]
    cw = est("/cortai " + cmd, 18, mono=True)
    b.append(f'<rect x="64" y="368" width="{cw + 52:.0f}" height="46" rx="10" fill="{SURF2}" stroke="#fff" stroke-opacity=".1"/>')
    b.append(f'<text x="84" y="397" class="m" font-size="18" fill="{ACC}">/cortai <tspan fill="{TEXT}">{escape(cmd)}</tspan></text>')
    caret = a.add("0%,49%{opacity:1}50%,100%{opacity:0}", "steps(1,end)")
    a.css[-1] = a.css[-1].replace(f"{P}s steps", "1.1s steps")
    b.append(f'<rect class="{caret}" x="{88 + cw:.0f}" y="381" width="9" height="20" fill="{ACC}"/>')

    # phone with a slow creep on the subject (no dead frame)
    px, py, pw, ph = 856, 40, 220, 392
    sx, sy, sw, sh = px + 8, py + 8, pw - 16, ph - 16
    b.append('<defs><linearGradient id="scr" x1="0" y1="0" x2="0" y2="1">'
             f'<stop offset="0" stop-color="{SURF3}"/><stop offset="1" stop-color="#101010"/></linearGradient>'
             f'<clipPath id="sc"><rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="22"/></clipPath></defs>')
    b.append(f'<rect x="{px}" y="{py}" width="{pw}" height="{ph}" rx="30" fill="{SURF}" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>')
    b.append(f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="22" fill="url(#scr)"/>')
    creep = a.add("0%{transform:scale(1)}100%{transform:scale(1.035)}", "linear", box=True)
    cx = px + pw / 2
    b.append(f'<g clip-path="url(#sc)"><g class="{creep}">'
             f'<circle cx="{cx}" cy="190" r="46" fill="#3a3a3a"/>'
             f'<path d="M{cx - 96} 360 Q{cx} 236 {cx + 96} 360 L{cx + 96} {sy + sh} L{cx - 96} {sy + sh}Z" fill="#323232"/>'
             '</g></g>')

    # timeline: four lanes, playhead, a veil over what has not played yet
    tx0, tx1, ty = 184, 1120, 464
    tw = tx1 - tx0
    b.append(f'<rect x="64" y="452" width="1072" height="104" rx="14" fill="{SURF}" stroke="#fff" stroke-opacity=".07"/>')
    lane_y = [ty + 8 + i * 22 for i in range(4)]
    for i, name in enumerate(L["lanes"]):
        b.append(T(84, lane_y[i] + 12, name, 12, 92, mono=True, fill=TEXT3))
    b.append(f'<clipPath id="tc"><rect x="{tx0}" y="{ty}" width="{tw}" height="92"/></clipPath><g clip-path="url(#tc)">')
    segs = [(0, .22), (.255, .47), (.505, .72), (.755, 1)]
    for s0, s1 in segs:
        b.append(f'<rect x="{tx0 + s0 * tw:.1f}" y="{lane_y[0]}" width="{(s1 - s0) * tw:.1f}" height="15" rx="4" fill="{SURF4}"/>')
    # voice waveform, nothing in the gaps (the cut silence)
    bars = []
    for s0, s1 in segs:
        x = tx0 + s0 * tw + 3
        while x < tx0 + s1 * tw - 3:
            hgt = 3 + 11 * abs(math.sin(x * .071) * math.cos(x * .023))
            bars.append(f'<rect x="{x:.1f}" y="{lane_y[1] + 7.5 - hgt / 2:.1f}" width="3" height="{hgt:.1f}" rx="1"/>')
            x += 6
    b.append(f'<g fill="{TRK["audio"]}">{"".join(bars)}</g>')
    # caption pills, one per spoken word
    words = [w for line in L["caption"] for w in line]
    n = len(words)
    starts = [.04 + i * (.9 / n) for i in range(n)]
    for i in range(n):
        b.append(f'<rect x="{tx0 + starts[i] * tw:.1f}" y="{lane_y[2]}" width="{.9 / n * tw - 8:.1f}" height="15" rx="4" '
                 f'fill="{TRK["captions"]}" fill-opacity=".18" stroke="{TRK["captions"]}" stroke-opacity=".55"/>')
    wave = " ".join(f"{tx0 + i * 8} {lane_y[3] + 7.5 + 4 * math.sin(i * .45):.1f}" for i in range(tw // 8 + 2))
    b.append(f'<polyline points="{wave}" fill="none" stroke="{TRK["music"]}" stroke-width="2" stroke-opacity=".85"/>')
    veil = a.add(f"0%{{transform:translateX(0)}}100%{{transform:translateX({tw}px)}}")
    b.append(f'<rect class="{veil}" x="{tx0}" y="{ty}" width="{tw}" height="92" fill="{SURF}" fill-opacity=".62" '
             f'style="transform:translateX({tw * .62:.0f}px)"/>')
    b.append('</g>')
    # cut marks land when the playhead reaches them
    for (s0, s1), (n0, _) in zip(segs, segs[1:]):
        g = (s1 + n0) / 2 * 100
        k = a.add(f"0%,{pct(g - .2)}{{opacity:.2;transform:scale(1)}}{pct(g)}{{opacity:1;transform:scale(1.3)}}"
                  f"{pct(g + 4)},97%{{opacity:1;transform:scale(1)}}100%{{opacity:.2}}", DECEL, box=True)
        b.append(slash(tx0 + g / 100 * tw, lane_y[0] + 7.5, 20, k))
    ph_k = a.add(f"0%{{transform:translateX(0)}}100%{{transform:translateX({tw}px)}}")
    b.append(f'<g class="{ph_k}" style="transform:translateX({tw * .62:.0f}px)">'
             f'<path d="M{tx0 - 6} 458 h12 l-6 7z" fill="{ACC}"/>'
             f'<rect x="{tx0 - 1}" y="462" width="2" height="90" fill="{ACC}"/></g>')

    # caption on the phone, karaoke-lit in step with the caption lane
    lines = L["caption"]
    idx = 0
    for li, line in enumerate(lines):
        sizes = [est(w, 24, 800) for w in line]
        total = sum(sizes) + 8 * (len(line) - 1)
        assert total < sw - 20, f"caption overflow: {line}"
        x = cx - total / 2
        y = 360 + li * 32
        for w, wd in zip(line, sizes):
            p0 = starts[idx] * 100
            p1 = p0 + 90 / n
            k = a.add(f"0%,{pct(p0 - .1)}{{fill:{TEXT}}}{pct(p0)},{pct(p1 - .1)}{{fill:{ACC}}}{pct(p1)},100%{{fill:{TEXT}}}")
            b.append(f'<text x="{x:.1f}" y="{y}" class="s {k}" font-size="24" font-weight="800" fill="{TEXT}" '
                     f'stroke="{INK}" stroke-width="4" paint-order="stroke">{escape(w)}</text>')
            x += wd + 8
            idx += 1
    return svg(W, H, L["hero_alt"], "".join(b), a)


# ── workflow ───────────────────────────────────────────────────────────────
def workflow(L):
    W, H, P = 1200, 420, 9.0
    a = Anim(P)
    b = ['<defs><linearGradient id="scr" x1="0" y1="0" x2="0" y2="1">'
         f'<stop offset="0" stop-color="{SURF3}"/><stop offset="1" stop-color="#101010"/></linearGradient></defs>']
    xs = [64, 432, 800]
    cw, y0, ch = 336, 40, 340
    for i, x in enumerate(xs):
        b.append(f'<rect x="{x}" y="{y0}" width="{cw}" height="{ch}" rx="18" fill="{SURF}" stroke="#fff" stroke-opacity=".07"/>')
        on0, on1 = i * 33.3, i * 33.3 + 31
        k = a.add(f"0%,{pct(on0)}{{opacity:0}}{pct(on0 + 2)},{pct(on1)}{{opacity:1}}{pct(on1 + 2)},100%{{opacity:0}}", DECEL)
        b.append(f'<rect class="{k}" x="{x + .5}" y="{y0 + .5}" width="{cw - 1}" height="{ch - 1}" rx="17.5" fill="none" '
                 f'stroke="{ACC}" stroke-opacity=".55" stroke-width="1.5" style="opacity:0"/>')
        title, desc = L["wf"][i]
        b.append(T(x + 24, 292, f"0{i + 1}", 15, 60, mono=True, fill=ACC))
        b.append(T(x + 24, 324, title, 24, 288, weight=700, cls="h"))
        b.append(T(x + 24, 352, desc, 16, 288, fill=TEXT2))
        if i < 2:
            gx = x + cw + 16
            b.append(f'<path d="M{gx - 4} 140 l6 6 -6 6" fill="none" stroke="{TEXT3}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>')

    # 1: the prompt types itself, then the checks land
    x = xs[0]
    bx, by, bw, bh = x + 24, 64, 288, 112
    b.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="14" fill="{SURF2}"/>')
    b.append(f'<clipPath id="bc"><rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="14"/></clipPath>')
    for li, line in enumerate(L["wf_bubble"]):
        y = by + 34 + li * 26
        b.append(T(bx + 18, y, line, 14, bw - 30, mono=True, fill=TEXT if li == 0 else TEXT2))
        t0, t1 = 2 + li * 7, 2 + (li + 1) * 7
        k = a.add(f"0%,{pct(t0)}{{transform:translateX(0)}}{pct(t1)},96%{{transform:translateX({bw}px)}}100%{{transform:translateX(0)}}",
                  "steps(16,end)")
        # clip on a static parent: clip-path on the moving rect would travel with it
        b.append(f'<g clip-path="url(#bc)"><rect class="{k}" x="{bx + 12}" y="{y - 17}" width="{bw}" height="24" fill="{SURF2}" '
                 f'style="transform:translateX({bw}px)"/></g>')
    for j, tool in enumerate(["ffmpeg", "node", "uv"]):
        k = a.add(f"0%,{pct(24 + j * 1.2)}{{opacity:0;transform:translateY(8px)}}{pct(28 + j * 1.2)},96%{{opacity:1;transform:translateY(0)}}100%{{opacity:0}}", DECEL)
        b.append(f'<g class="{k}">'
                 f'<path d="M{bx + j * 96} 214 l5 5 9 -11" fill="none" stroke="{TRK["music"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
                 + T(bx + 20 + j * 96, 220, tool, 15, 70, mono=True, fill=TEXT2) + '</g>')

    # 2: the takes drop into the chat, unevenly
    x = xs[1]
    b.append(f'<rect x="{x + 24}" y="64" width="288" height="44" rx="10" fill="{SUNK}" stroke="#fff" stroke-opacity=".1"/>')
    b.append(f'<text x="{x + 42}" y="92" class="m" font-size="16" fill="{ACC}">/cortai <tspan fill="{TEXT2}">{escape(L["wf_send"])}</tspan></text>')
    assert est("/cortai " + L["wf_send"], 16, mono=True) < 250
    for j, stag in enumerate([0, 1.1, 1.9]):
        y = 124 + j * 34
        p0 = 34 + stag
        k = a.add(f"0%,{pct(p0)}{{opacity:0;transform:translateY(-22px)}}{pct(p0 + 5)},96%{{opacity:1;transform:translateY(0)}}100%{{opacity:0}}", DECEL)
        b.append(f'<g class="{k}"><rect x="{x + 24 + j * 14}" y="{y}" width="212" height="28" rx="8" fill="{SURF2}" stroke="#fff" stroke-opacity=".08"/>'
                 f'<rect x="{x + 36 + j * 14}" y="{y + 8}" width="16" height="12" rx="2" fill="none" stroke="{TEXT3}" stroke-width="1.5"/>'
                 + T(x + 62 + j * 14, y + 19, f"take_0{j + 1}.mov", 13, 150, mono=True, fill=TEXT) + '</g>')

    # 3: the finished Reel, a check that lands with a snap
    x = xs[2]
    mx, my, mw, mh = x + 24, 60, 100, 178
    b.append(f'<rect x="{mx}" y="{my}" width="{mw}" height="{mh}" rx="16" fill="{SURF2}" stroke="#fff" stroke-opacity=".14" stroke-width="1.5"/>')
    b.append(f'<rect x="{mx + 5}" y="{my + 5}" width="{mw - 10}" height="{mh - 10}" rx="12" fill="url(#scr)"/>')
    b.append(f'<circle cx="{mx + mw / 2}" cy="{my + 70}" r="18" fill="#3a3a3a"/>'
             f'<path d="M{mx + 12} {my + 150} Q{mx + mw / 2} {my + 96} {mx + mw - 12} {my + 150}Z" fill="#323232"/>')
    b.append(f'<rect x="{mx + 22}" y="{my + 128}" width="56" height="9" rx="3" fill="{ACC}"/>')
    prog = a.add(f"0%,{pct(66)}{{transform:scaleX(0)}}{pct(95)}{{transform:scaleX(1)}}100%{{transform:scaleX(1)}}", "linear",
                 base="transform-origin:left;transform-box:fill-box;")
    b.append(f'<rect x="{mx + 12}" y="{my + mh - 16}" width="{mw - 24}" height="3" rx="1.5" fill="#fff" fill-opacity=".15"/>'
             f'<rect class="{prog}" x="{mx + 12}" y="{my + mh - 16}" width="{mw - 24}" height="3" rx="1.5" fill="{ACC}"/>')
    for j, line in enumerate(["final.mp4", "1080×1920", "post.json"]):
        b.append(T(x + 146, 96 + j * 28, line, 15, 160, mono=True, fill=TEXT if j == 0 else TEXT2))
    k = a.add(f"0%,{pct(68)}{{opacity:0;transform:scale(1.1)}}{pct(69.5)}{{opacity:1}}{pct(76)},96%{{opacity:1;transform:scale(1)}}100%{{opacity:0}}",
              DECEL, box=True)
    b.append(f'<g class="{k}"><circle cx="{x + 166}" cy="196" r="20" fill="{ACC}"/>'
             f'<path d="M{x + 157} 196 l6 6 11 -13" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>')
    return svg(W, H, L["wf_alt"], "".join(b), a)


# ── anatomy ────────────────────────────────────────────────────────────────
def anatomy(L):
    W, H, P = 1200, 604, 10.0
    a = Anim(P)
    b = [T(64, 72, L["an_title"], 30, 1000, weight=800, cls="h"),
         T(64, 104, L["an_sub"], 17, 1070, fill=TEXT2)]
    tx0, tx1 = 440, 1136
    tw = tx1 - tx0
    lanes = [136 + i * 90 for i in range(5)]
    clip = "".join(f'<rect x="{tx0}" y="{y + 6}" width="{tw}" height="66" rx="10"/>' for y in lanes)
    b.append(f'<clipPath id="lc">{clip}</clipPath>')
    for (tag, title, desc), y in zip(L["an"], lanes):
        b.append(T(64, y + 22, tag, 12, 340, mono=True, fill=ACC))
        b.append(T(64, y + 46, title, 20, 350, weight=700))
        b.append(T(64, y + 68, desc, 14, 350, fill=TEXT2))
        b.append(f'<rect x="{tx0}" y="{y + 6}" width="{tw}" height="66" rx="10" fill="{SUNK}" stroke="#fff" stroke-opacity=".06"/>')
    b.append('<g clip-path="url(#lc)">')
    # 1 cut
    y = lanes[0] + 22
    segs = [(.02, .2), (.23, .41), (.44, .58), (.61, .8), (.83, .98)]
    for s0, s1 in segs:
        b.append(f'<rect x="{tx0 + s0 * tw:.1f}" y="{y}" width="{(s1 - s0) * tw:.1f}" height="34" rx="6" fill="{SURF4}"/>')
    for (s0, s1), (n0, _) in zip(segs, segs[1:]):
        b.append(slash(tx0 + (s1 + n0) / 2 * tw, y + 17, 30))
    # 2 captions
    y = lanes[1] + 24
    words = [w for line in L["caption"] for w in line] * 3
    x = tx0 + .03 * tw
    for w in words:
        ww = est(w, 12, mono=True) + 18
        if x + ww > tx1 - 16:
            break
        b.append(f'<rect x="{x:.1f}" y="{y}" width="{ww:.1f}" height="30" rx="6" fill="{TRK["captions"]}" fill-opacity=".16" '
                 f'stroke="{TRK["captions"]}" stroke-opacity=".5"/>'
                 f'<text x="{x + 9:.1f}" y="{y + 20}" class="m" font-size="12" fill="#bdeeee">{escape(w)}</text>')
        x += ww + 10
    # 3 graphics (effect names, as in the README table)
    y = lanes[2] + 22
    fx = [("Frame break", .03, TRK["text"]), ("Orbit", .26, TRK["image"]), ("Glass type", .45, TRK["scene"]),
          ("UI world", .68, TRK["image"]), ("Doodle", .86, TRK["text"])]
    for name, s0, col in fx:
        ww = est(name, 12, mono=True) + 22
        b.append(f'<rect x="{tx0 + s0 * tw:.1f}" y="{y}" width="{ww:.1f}" height="34" rx="6" fill="{col}" fill-opacity=".16" '
                 f'stroke="{col}" stroke-opacity=".5"/>'
                 f'<text x="{tx0 + s0 * tw + 11:.1f}" y="{y + 22}" class="m" font-size="12" fill="{TEXT}">{escape(name)}</text>')
    # 4 soundtrack, ducked under the voice
    y = lanes[3] + 39
    pts = []
    for i in range(tw // 6 + 2):
        xx = tx0 + i * 6
        duck = .45 + .55 * (0.5 + 0.5 * math.cos(i * .09))
        pts.append(f"{xx} {y + 12 * duck * math.sin(i * .6):.1f}")
    b.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{TRK["music"]}" stroke-width="2"/>')
    # 5 post caption, written after the render
    y = lanes[4] + 20
    for j, (name, s0) in enumerate([("Instagram", .5), ("TikTok", .64), ("Shorts", .75), ("LinkedIn", .86)]):
        ww = est(name, 12, mono=True) + 18
        b.append(f'<rect x="{tx0 + s0 * tw:.1f}" y="{y}" width="{ww:.1f}" height="16" rx="5" fill="{SURF3}"/>'
                 f'<text x="{tx0 + s0 * tw + 9:.1f}" y="{y + 12}" class="m" font-size="11" fill="{TEXT2}">{name}</text>')
    for j, frac in enumerate([.46, .38]):
        b.append(f'<rect x="{tx0 + .5 * tw:.1f}" y="{y + 26 + j * 12}" width="{frac * tw:.1f}" height="5" rx="2.5" fill="{TRK["scene"]}" fill-opacity=".5"/>')
    veil = a.add(f"0%{{transform:translateX(0)}}100%{{transform:translateX({tw}px)}}")
    b.append(f'<rect class="{veil}" x="{tx0}" y="{lanes[0]}" width="{tw}" height="{lanes[-1] + 80 - lanes[0]}" fill="{SUNK}" '
             f'fill-opacity=".7" style="transform:translateX({tw}px)"/>')
    b.append('</g>')
    ph = a.add(f"0%{{transform:translateX(0)}}100%{{transform:translateX({tw}px)}}")
    top, bot = lanes[0] - 2, lanes[-1] + 76
    b.append(f'<g class="{ph}" style="transform:translateX({tw * .72:.0f}px)"><path d="M{tx0 - 6} {top - 8} h12 l-6 7z" fill="{ACC}"/>'
             f'<rect x="{tx0 - 1}" y="{top - 2}" width="2" height="{bot - top}" fill="{ACC}"/></g>')
    return svg(W, H, L["an_alt"], "".join(b), a)


# ── features ───────────────────────────────────────────────────────────────
def features(L):
    W, H, P = 1200, 556, 6.0
    a = Anim(P)
    b = [T(64, 72, L["ft_title"], 30, 1000, weight=800, cls="h"),
         T(64, 104, L["ft_sub"], 17, 1070, fill=TEXT2)]
    tiles = [(64 + c * 368, 136 + r * 204) for r in range(2) for c in range(3)]
    for i, ((x, y), (title, desc)) in enumerate(zip(tiles, L["ft"])):
        b.append(f'<rect x="{x}" y="{y}" width="336" height="184" rx="16" fill="{SURF}" stroke="#fff" stroke-opacity=".07"/>')
        b.append(T(x + 24, y + 118, title, 19, 288, weight=700))
        b.append(T(x + 24, y + 142, desc, 14, 288, fill=TEXT2))
        b.append(T(x + 24, y + 166, FT_TOOLS[i], 12, 288, mono=True, fill=TEXT3))
        ix, iy = x + 24, y + 22
        b.append(ILLUS[i](a, ix, iy))
    return svg(W, H, L["ft_alt"], "".join(b), a)


def il_jcut(a, x, y):
    k = a.add("0%,18%{transform:translateX(0)}34%,88%{transform:translateX(-26px)}98%,100%{transform:translateX(0)}",
              "cubic-bezier(.65,0,.35,1)", base="transform:translateX(-26px);")
    return (f'<rect x="{x}" y="{y + 6}" width="138" height="20" rx="5" fill="{SURF4}"/>'
            f'<rect x="{x + 144}" y="{y + 6}" width="144" height="20" rx="5" fill="#3a3a3a"/>'
            f'<rect x="{x}" y="{y + 34}" width="112" height="20" rx="5" fill="{TRK["audio"]}" fill-opacity=".35"/>'
            f'<rect class="{k}" x="{x + 144}" y="{y + 34}" width="144" height="20" rx="5" fill="{TRK["audio"]}" fill-opacity=".7"/>'
            + slash(x + 141, y + 16, 22))


def il_light(a, x, y):
    wavy = " ".join(f"{x + i * 4} {y + 30 + 14 * math.sin(i * .5) * math.cos(i * .13):.1f}" for i in range(73))
    k1 = a.add("0%,30%{opacity:1}50%,85%{opacity:0}100%{opacity:1}", "ease-in-out", base="opacity:0;")
    k2 = a.add("0%,30%{opacity:0}50%,85%{opacity:1}100%{opacity:0}", "ease-in-out")
    return (f'<polyline class="{k1}" points="{wavy}" fill="none" stroke="{TEXT2}" stroke-width="2"/>'
            f'<line class="{k2}" x1="{x}" y1="{y + 30}" x2="{x + 288}" y2="{y + 30}" stroke="{ACC}" stroke-width="2.5"/>'
            f'<line x1="{x}" y1="{y + 62}" x2="{x + 288}" y2="{y + 62}" stroke="#fff" stroke-opacity=".08"/>')


def il_speech(a, x, y):
    out, xx = [], x
    widths = [40, 28, 52, 34, 46, 30, 38]
    flag = 3
    for j, w in enumerate(widths):
        if j == flag:
            p = (xx - x) / 288 * 70 + 5
            k = a.add(f"0%,{pct(p)}{{fill-opacity:.15}}{pct(p + 3)},90%{{fill-opacity:.9}}100%{{fill-opacity:.15}}", DECEL)
            out.append(f'<rect class="{k}" x="{xx}" y="{y + 20}" width="{w}" height="24" rx="6" fill="{TRK["notes"]}" '
                       f'stroke="{TRK["notes"]}" stroke-opacity=".8"/>')
        else:
            out.append(f'<rect x="{xx}" y="{y + 20}" width="{w}" height="24" rx="6" fill="{SURF3}"/>')
        xx += w + 6
    k = a.add("0%{transform:translateX(0)}5%{transform:translateX(0)}75%,100%{transform:translateX(276px)}", "linear")
    out.append(f'<rect class="{k}" x="{x - 2}" y="{y + 12}" width="14" height="40" rx="4" fill="none" stroke="{ACC}" stroke-width="2" '
               f'style="transform:translateX(276px)"/>')
    return "".join(out)


def il_noise(a, x, y):
    speech, noise = [], []
    for j in range(48):
        xx = x + j * 6
        if (j // 8) % 2 == 0:
            h = 8 + 34 * abs(math.sin(j * .9) * math.cos(j * .31))
            speech.append(f'<rect x="{xx}" y="{y + 32 - h / 2:.1f}" width="3" height="{h:.1f}" rx="1"/>')
        else:
            h = 6 + 5 * abs(math.sin(j * 2.1))
            noise.append(f'<rect x="{xx}" y="{y + 32 - h / 2:.1f}" width="3" height="{h:.1f}" rx="1"/>')
    k = a.add("0%,25%{transform:scaleY(1);opacity:1}45%,85%{transform:scaleY(.25);opacity:.5}100%{transform:scaleY(1);opacity:1}",
              "ease-in-out", base="transform:scaleY(.25);opacity:.5;", box=True)
    return (f'<g fill="{TRK["audio"]}">{"".join(speech)}</g>'
            f'<g class="{k}" fill="{TEXT3}">{"".join(noise)}</g>')


def il_trans(a, x, y):
    k = a.add("0%,15%{transform:translateX(150px);opacity:0}16%{opacity:1}30%,90%{transform:translateX(0);opacity:1}100%{transform:translateX(0);opacity:0}",
              DECEL)
    k2 = a.add("0%,32%{stroke-dashoffset:120}52%,92%{stroke-dashoffset:0}100%{stroke-dashoffset:120}", DECEL)
    return (f'<rect x="{x}" y="{y + 4}" width="120" height="58" rx="8" fill="{SURF3}"/>'
            f'<g clip-path="url(#tclip)"><clipPath id="tclip"><rect x="{x + 132}" y="{y}" width="156" height="66"/></clipPath>'
            f'<rect class="{k}" x="{x + 140}" y="{y + 4}" width="120" height="58" rx="8" fill="{TRK["scene"]}" fill-opacity=".35" '
            f'stroke="{TRK["scene"]}" stroke-opacity=".6"/></g>'
            f'<path class="{k2}" d="M{x + 64} {y + 52} C{x + 90} {y + 70}, {x + 118} {y + 56}, {x + 150} {y + 34} m-12 -2 l12 2 -2 12" fill="none" '
            f'stroke="{ACC}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="120"/>')


def il_eye(a, x, y):
    cx, cy = x + 144, y + 34
    k = a.add("0%,15%{transform:translate(0,0)}35%,60%{transform:translate(-9px,7px)}80%,100%{transform:translate(0,0)}",
              "cubic-bezier(.65,0,.35,1)")
    return (f'<path d="M{cx - 60} {cy} Q{cx} {cy - 34} {cx + 60} {cy} Q{cx} {cy + 34} {cx - 60} {cy}Z" fill="{SURF3}" stroke="{TEXT3}" stroke-width="1.5"/>'
            f'<g class="{k}"><circle cx="{cx}" cy="{cy}" r="13" fill="#6b5a3a"/><circle cx="{cx}" cy="{cy}" r="6" fill="{INK}"/></g>'
            f'<circle cx="{cx}" cy="{y - 4}" r="4" fill="none" stroke="{ACC}" stroke-width="2"/>'
            f'<line x1="{cx}" y1="{y + 2}" x2="{cx}" y2="{cy - 22}" stroke="{ACC}" stroke-width="1.5" stroke-dasharray="2 3"/>')


ILLUS = [il_jcut, il_light, il_speech, il_noise, il_trans, il_eye]


def main() -> None:
    for lang, L in L10N.items():
        d = OUT / lang
        d.mkdir(parents=True, exist_ok=True)
        for name, fn in [("hero", hero), ("workflow", workflow), ("anatomy", anatomy), ("features", features)]:
            try:
                s = fn(L)
            except AssertionError as e:
                raise SystemExit(f"{lang}/{name}.svg: {e}")
            (d / f"{name}.svg").write_text(s, encoding="utf-8")
            print(f"{lang}/{name}.svg  {len(s.encode()) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
