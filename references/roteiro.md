# PHASE 0 — Roteiro (optional, before recording)

The edit starts from a TOPIC instead of footage: research a theme, write the
Reel, hand the user plain text to paste into the phone's own teleprompter app,
then wait for the recording to land in the preview. Nothing here touches video.

**Voice, research and script rules are NOT here.** They live in the profile
skill `~/.claude/skills/fabian-content/` and are read from there every time —
never copied into cortai:

| Read | For |
|---|---|
| `SKILL.md` | profile, funnel, vault paths (dedup in `log.md`, 90 days) |
| `references/brand-voice.md` | tone, CTA rules (keyword only with a live guide) |
| `references/reels-copywriting.md` | entry, retention, humanised speech, the vícios list (§0), caption format (§8) |
| `references/winning-angles.md` | angles proven on this profile |
| `modules/planejamento.md` | how to read what works in the niche (outlier multiple) |
| `modules/reels-roteiro.md` | steps 1–3 (brief, research, write) |

From `modules/reels-roteiro.md` **skip** step 4's `teleprompter.html` and its
output folder: the files go to the cortai project (below). Profile default is
**@fabianmartinelli**. Only when the user names **@fmsolutions.ai**, switch to
the brand register and the brand CTA (diagnóstico / site), as fabian-content
notes for that profile.

## 1. Entry

`/cortai roteiro [tema]`, or any "cria um roteiro", "tema pra gravar", "o que eu
gravo hoje" inside cortai.

- **Theme given** → go to 3.
- **No theme** → 2.

## 2. Pick the theme (research, then ask)

Research what is moving in the niche (AI, automation, business for SMBs) in the
**last 7 days**: web search for launches and news, plus the vault backlog
(`ideas.md`) and dedup against `log.md`. A theme earns a slot when it is recent,
concrete, and something the viewer can DO tomorrow.

Present exactly **3 themes** with `AskUserQuestion`, each with a one-line
justification (what happened + why this audience cares + the source date).
Mix natures (news, tool tutorial, framework). Then write the chosen one.

## 3. Write the script

Default structure — the beats of a reference Reel the user wants to emulate
(`~/Documents/Claude/videos/referencias/thaismartan-voz-ia/analise.md` §1). Use it when
the theme is a "N ways / N tools" teaching piece; when the theme asks for
something else (an opinion, a story, a case), let the theme invent the shape.

| Beat | What happens |
|---|---|
| **Gancho duplo** | Spoken: a question that catches a habit of the viewer. On screen: a DIFFERENT, punchier line (command + number). Two hooks at once. |
| **Tese** | The contrarian position, in one sentence. |
| **Promessa** | Number + "começa hoje" + low friction ("sem mudar a rotina"). |
| **Antes × depois** | Two sentences of context: how it's done today vs. how it will be. No lecture. |
| **Itens (N)** | Each: ordinal + imperative → concrete scenario ("imagina que…") → tool/action → the prompt SPOKEN as if talking to the AI (role-play) → benefit. Scope ESCALATES across items (me → my meeting → my team). |
| **Reframe** | One line that kills the main objection ("não tenho tempo"). |
| **CTA duplo** | A question for the comments + "salva pra testar". |

**Format override (decided by Fabian, 2026-10-10):** for this format the
reference's devices are ALLOWED even though `reels-copywriting.md` §0 bans them
elsewhere — the contrarian "não é X, é Y" thesis, the numbered promise ("3
formas") and ordinal items ("Primeiro… Segundo… Terceiro…"). They are the
format, not filler. What stays banned is AI slop, so before presenting run the
§0 vícios sweep on everything EXCEPT those three devices, and check:

- **One "não é X, é Y" per script**, at the thesis. Not again in the items.
- **Items differ in shape**, not just in topic: a different scenario, tool and
  payoff each, and the scope escalates. Three items that read like the same
  template with nouns swapped is slop.
- **Concrete beats abstract** in every item: a named tool, a real situation,
  the actual words of the spoken prompt. No "potencialize", "revolucione",
  "transforme sua rotina", "o futuro chegou", "game changer".
- **Spoken, not written**: contractions, his rhythm, sentences he would say out
  loud. Read it at speaking pace; any line that needs a breath mid-clause gets cut.
- **No triads for rhythm**: a list of three adjectives or three verbs in a row
  is slop even when the item count is three.

CTA: keyword-comment → DM only if the guide is published and the keyword active
(brand-voice.md); otherwise the comment question + save, plus follow.

Target **60–120 s**. Count the spoken words with code and state
`N palavras ≈ X–Y s` at **2,8–3,4 palavras/s**.

**Present the script in chat and wait for approval** before writing the file.

## 4. The project and `roteiro.md`

A project is a folder of footage; the session lives in its `edit/` (see
SKILL.md "Directory layout"). Before footage exists:

1. Create `<videos workspace>/<DD-MM-AAAA> - <Tema curto>/edit/` — the same
   naming as the user's existing projects (`~/Documents/Claude/videos/` today;
   ask if that is not where they work).
2. Write `edit/roteiro.md` (format below).
3. Write `edit/state.json` with `"phase": 1`, `"roteiro": "roteiro.md"`,
   `"message": "Roteiro pronto — grave e importe em Mídia"`, and launch the
   preview (SKILL.md "Preview interface"). Before the first cut the empty
   state shows the **Texto para gravar** with a **Copiar** button.
4. Print the **Texto para gravar** block in chat inside a fenced block too.

The user records, imports the takes in **Mídia → Gravações**, and presses
**Processar vídeos** — that is Phase 1's normal start.

```markdown
# Roteiro — <tema>
Data: AAAA-MM-DD · Perfil: @fabianmartinelli · Duração: N palavras ≈ X–Y s
Fonte do tema: <link/data> · Dedup: <log.md checado>

## Texto para gravar

<only the spoken words: no markup, no stage directions, no emoji, no quotes.
one breath per paragraph, paragraphs separated by a blank line>

## Texto na tela

- Gancho (0–4 s): <linha 1> / <linha 2>
- Title card: <texto> · sub: <texto>
- <outros textos fixos, se houver>

## Mapa de edição

| # | Beat | Fala (início) | Na tela | Preset sugerido |
|---|---|---|---|---|
| 1 | Gancho | "Você ainda…" | headline caixa, 2 linhas | Vidro claro |
| 3 | Promessa | "São três…" | title card, reveal por palavra (dip to white) | Vidro claro |
| 5 | Item 1 | "Primeiro, …" | card "FORMA 1 DE 3" · título · sub · waveform | Vidro claro |
| 6 | Item 1 | "o link…" | badge com a URL | — |
| … | | | | |

## Legenda do post

<draft per fabian-content §8: line 1 ≤125 chars works alone; 2–4 lines;
CTA; 4–5 hashtags>
```

**Mapa de edição vocabulary** — name things the way `references/shortform.md`
does so Phase 2 can map them 1:1: hook **headline** (caixa), **title card**
(dip to white + word reveal), `ui/glassCard` (eyebrow · título · sub, slots for
waveform, chips with arrows, number "01"), `ui/checklist` (lines entering on
the spoken word), `ui/chatInput` (spoken prompt typed), `ui/badge` (link tag),
`ui/pinnedComment`, `info/flow`, `info/counter`, **punch-in** on beat change,
CTA card. Preset: the light iOS-glass look (**"Vidro claro"** — light glass
cards, title card with word reveal, minimal captions, caixa headline, punch-in
on beat change, voice only) when the build has it; otherwise the closest
style in the Estilo catalog. One on-screen element per beat at most; leave
plain talking-head beats between heavy ones.

## Downstream (already wired in SKILL.md)

- **Phase 1** — "Texto para gravar" is the intended script: match takes to its
  paragraphs, pick the best take per paragraph, flag lines missing from every
  take or recorded twice.
- **Phase 2** — the director starts the scene plan from "Mapa de edição",
  re-timed to the real cut, and still shows it for approval.
- **Phase 3** — "Legenda do post" is the draft for `post.json`: refine it
  against what was actually said; don't start over.
