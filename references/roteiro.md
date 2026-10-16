# PHASE 0 — Roteiro (optional, before recording)

The edit starts from a TOPIC instead of footage: research a theme, write the
Reel, hand the user plain text to paste into the phone's own teleprompter app,
then wait for the recording to land in the preview. Nothing here touches video.

**Voice, research and script rules are NOT here.** They come from the user's
profile, `~/.cortai/perfil.md` (format and interview in `references/perfil.md`),
read once at the start of this phase — never copied into cortai:

| Read | For |
|---|---|
| Nicho e público | what counts as a relevant theme, who the script talks to |
| Tom de voz + exemplos | how the spoken text sounds (the examples outweigh the adjective) |
| CTA padrão | the closing line |
| Redes / @, Idioma | which profile the script is for, in which language |
| Extras | "use também <caminho>": if the path exists, read it and let it win |

**No profile** (`~/.cortai/perfil.md` missing): offer `/cortai setup` in one
line. If the user would rather go on, write in neutral Brazilian Portuguese with
no handle, niche, brand voice or CTA of your own invention — the closing line is
generic ("comenta o que achou e salva pra testar") — and say so at the top of
`roteiro.md`. Never ask for the setup twice in a session.

The files go to the cortai project (below), not to any teleprompter file.

## 1. Entry

`/cortai roteiro [tema]`, or any "cria um roteiro", "tema pra gravar", "o que eu
gravo hoje" inside cortai.

- **Theme given** → go to 3.
- **No theme** → 2.

## 2. Pick the theme (research, then ask)

Research what is moving in the user's niche (from the profile; with no profile,
ask for the niche in one line) in the **last 7 days**: web search for launches
and news, plus any idea backlog or post log the profile's Extras point to, to
avoid repeating a recent theme. A theme earns a slot when it is recent,
concrete, and something the viewer can DO tomorrow.

Present exactly **3 themes** with `AskUserQuestion`, each with a one-line
justification (what happened + why this audience cares + the source date).
Mix natures (news, tool tutorial, framework). Then write the chosen one.

## 3. Write the script

Default structure — the beats of a proven "N ways / N tools" Reel. Use it when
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

**Devices of this format** — the contrarian "não é X, é Y" thesis, the numbered
promise ("3 formas") and ordinal items ("Primeiro… Segundo… Terceiro…") — are
the format, not filler, so they are allowed even if the profile's own rules ban
them elsewhere. What stays banned is AI slop, so before presenting sweep the
script for filler and stock phrasing in everything EXCEPT those three devices,
and check:

- **One "não é X, é Y" per script**, at the thesis. Not again in the items.
- **Items differ in shape**, not just in topic: a different scenario, tool and
  payoff each, and the scope escalates. Three items that read like the same
  template with nouns swapped is slop.
- **Concrete beats abstract** in every item: a named tool, a real situation,
  the actual words of the spoken prompt. No "potencialize", "revolucione",
  "transforme sua rotina", "o futuro chegou", "game changer".
- **Spoken, not written**: contractions, the speaker's rhythm, sentences they would say out
  loud. Read it at speaking pace; any line that needs a breath mid-clause gets cut.
- **No triads for rhythm**: a list of three adjectives or three verbs in a row
  is slop even when the item count is three.

CTA: the profile's "CTA padrão". A keyword-comment → DM only if the profile
says the guide is published and the keyword active; otherwise the comment
question + save, plus follow.

Target **60–120 s**. Count the spoken words with code and state
`N palavras ≈ X–Y s` at **2,8–3,4 palavras/s**.

**Present the script in chat and wait for approval** before writing the file.

## 4. The project and `roteiro.md`

A project is a folder of footage; the session lives in its `edit/` (see
SKILL.md "Directory layout"). Before footage exists:

1. Create `<videos workspace>/<DD-MM-AAAA> - <Tema curto>/edit/`. The workspace
   is the folder where the session was opened; ask if that is not where they
   keep their videos.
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
Data: AAAA-MM-DD · Perfil: <@ do perfil, ou "sem perfil"> · Duração: N palavras ≈ X–Y s
Fonte do tema: <link/data>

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

<draft following the profile: line 1 ≤125 chars works alone; 2–4 lines;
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
