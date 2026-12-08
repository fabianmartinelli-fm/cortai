**English** · [Português](README.pt-BR.md) · [Español](README.es.md)

<a id="top"></a>

<p align="center">
  <a href="#install"><img src="docs/assets/readme/en/hero.svg" alt="Cortaí: send the videos in chat, get the finished Reel. A playhead runs over video, voice, caption and music tracks while the cuts land and the caption on a phone lights up word by word." width="100%" /></a>
</p>

<h1 align="center">Cortaí</h1>

<p align="center"><strong>Send the videos in chat. Get the finished Reel.</strong></p>

<p align="center">An open-source AI video-editing skill for <strong>Claude Code</strong>, <strong>Codex</strong> and <strong>Gemini/Antigravity</strong>. Call <code>/cortai</code> with your recordings and it transcribes them, picks the best takes, cuts pauses and mistakes, fixes light and color, adds animated captions, graphics and a soundtrack, and writes the post caption. Everything runs on your computer.</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-f4b92e?labelColor=141414" alt="MIT license" /></a>
  <a href="https://github.com/fabianmartinelli-fm/cortai/releases/latest"><img src="https://img.shields.io/github/v/release/fabianmartinelli-fm/cortai?label=release&amp;color=f4b92e&amp;labelColor=141414" alt="Latest release" /></a>
  <img src="https://img.shields.io/badge/Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Gemini-skill-ececec?labelColor=141414" alt="Skill for Claude Code, Codex and Gemini" />
</p>

<p align="center"><a href="#install"><strong>Install with one prompt</strong></a> · <a href="#how-it-works">How it works</a> · <a href="#what-it-does">What it does</a> · <a href="#measured-before-delivery">Verification</a> · <a href="#what-you-need">Requirements</a> · <a href="CHANGELOG.md">Changelog</a></p>

<a id="install"></a>

## Install with one prompt

Open Claude Code, Codex or Gemini/Antigravity and paste:

```text
Install or update the Cortaí skill from https://github.com/fabianmartinelli-fm/cortai. Read the repository's install.md and follow the full procedure: run the installer, check ffmpeg, node and uv, install the Remotion skill and tell me when to restart the agent. Ask for my permission before downloading large models or using any paid service.
```

Your agent reads [`install.md`](install.md), checks what your machine is missing, shows each command before running it and asks before installing system packages. When it is done, **restart the agent**.

<details>
<summary><strong>Prefer the terminal?</strong> One command, the same on macOS, Linux and Windows</summary>

<br>

With `uv` installed:

```bash
uv run https://github.com/fabianmartinelli-fm/cortai/releases/latest/download/cortai_install.py
```

The installer downloads the latest release (no GitHub account needed), installs the skill into every agent it finds (Claude Code, Codex, Gemini/Antigravity), installs the Remotion skill and the Python dependencies, and finally checks `ffmpeg`, `node` and `uv`.

| Option | What it does |
|---|---|
| `--music` | Pre-installs the AI soundtrack engine (ACE-Step 1.5). Downloads about 10 GB once. Without it, Cortaí installs it the first time you ask for a soundtrack. |
| `--ref main` | Installs the development branch instead of the latest release. |
| `--no-remotion` | Skips the Remotion skill (Phase 1 only). |

**Programs you need first** (once):

- **macOS** (with [Homebrew](https://brew.sh)): `brew install uv ffmpeg node git`
- **Windows** (PowerShell): `winget install astral-sh.uv Gyan.FFmpeg OpenJS.NodeJS.LTS Git.Git`
- **Linux** (Debian/Ubuntu): `sudo apt install ffmpeg nodejs npm git`, and `uv` from its official installer: `curl -LsSf https://astral.sh/uv/install.sh | sh`. Remotion needs Node 18 or newer; if your distribution ships an older one, install it from NodeSource or nvm.

Close and reopen the terminal after installing: new programs only show up in a new window. Then **restart the agent**.

</details>

<details>
<summary><strong>Contributing?</strong> Install from a clone</summary>

<br>

Clone the repo wherever you keep projects, run `uv sync` inside it and link it into your agent's skills folder:

```bash
git clone https://github.com/fabianmartinelli-fm/cortai ~/Developer/cortai
cd ~/Developer/cortai && uv sync
ln -sfn ~/Developer/cortai ~/.claude/skills/cortai     # Codex: ~/.codex/skills/cortai
```

On Windows, use a junction (no admin rights needed): `New-Item -ItemType Junction -Path "$env:USERPROFILE\.claude\skills\cortai" -Target "$env:USERPROFILE\Developer\cortai"`. The installer detects a git clone and refuses to overwrite it. Details in [`install.md`](install.md).

</details>

<a id="how-it-works"></a>

## How it works

<p align="center"><img src="docs/assets/readme/en/workflow.svg" alt="Three steps: paste one prompt and your agent installs Cortaí, send your videos with /cortai, get the finished Reel with the post caption." width="100%" /></p>

Open your agent **inside the folder that holds your videos** and use, in this order:

1. **`/cortai setup`**: a short interview (niche, social handles, audience, tone of voice with 2 or 3 of your own examples, default call to action, language, colors, fonts and logo) saved to `~/.cortai/perfil.md`. It is what makes the script and the post caption sound like you.
2. **`/cortai` + your videos** in the same message: drag the files in, paste the paths, point to a folder or send a link. One take or every take you recorded, in story order.
3. Cortaí edits on its own and delivers `final.mp4` and the post copy. At the end it tells you what it chose, what it measured and what it could not check.

Just want to try it? Record a 30 to 60 second clip of yourself (say a sentence, fumble it on purpose, say it again) and send it with `/cortai`.

Want to decide each step? Say "I want to approve the cut", "open the panel", or use `/cortai manual`. The panel has a timeline, a waveform, cut trimming by dragging the clip edge and correction markers on the `M` key.

Everything it generates goes into an `edit/` subfolder. Your original files are never touched.

**Don't want to be on camera?** Send only the narration audio. Cortaí builds the video as a 3D set with props that tell the story.

<a id="what-it-does"></a>

## What it does

<p align="center"><img src="docs/assets/readme/en/anatomy.svg" alt="Anatomy of an edit: phase 1 cut and color, phase 2 animated captions, motion graphics and an optional AI soundtrack, phase 3 the post caption for each network." width="100%" /></p>

| Phase | What it does |
|---|---|
| **0. Script** (optional) | `/cortai roteiro [topic]` researches a trending topic and writes the script as plain text, ready for a phone teleprompter. |
| **1. Cut and color** | Local transcription with word-level alignment, best take per passage, cuts on silence with a J-cut, voice leveling, color profile detection (normal or LOG) and light stabilization. Produces `cut.mp4`. |
| **2. Visuals** | Animated captions, a cover headline, a dynamic camera (punch-ins on cuts and a slow push), effects, graphics, sound effects and an AI soundtrack, rendered with Remotion. |
| **3. Post** | Captions for Instagram, TikTok, YouTube Shorts (with a title) and LinkedIn, with hashtags and keywords. |

It handles **short-form vertical** (Reels, TikTok, Shorts) and **long-form horizontal** (YouTube, with `.srt` captions and chapters). Vertical videos are delivered at 1080×1920 with loudness normalized for social platforms.

### Cinematic effects

The AI picks them from what you say, with a per-video limit so it never gets busy.

| Effect | When it shows up |
|---|---|
| **Frame break** | You appear inside a frame and step out over its edge. |
| **Orbit** | Logos or words circle your head when you name several tools. |
| **Pull-back reveal** | The shot pulls back to reveal the context: a phone, a wall of screens, a title. |
| **Vertigo** | You stay still while the background warps: the turning point. |
| **Headline wall** | A wall of real headlines when the topic is news. |
| **UI world** | You inside the product: a prompt being typed, code running, an answer appearing. |
| **Cover story** | A magazine cover with the title behind your head. |
| **Glass type** | The key word in glass, warping the video behind it. |
| **Doodle boil** | Hand-drawn arrows, circles and underlines with a living line. |
| **Paper cut** | You cut out in paper, with stop-motion stickers. Good for lists. |
| **Mask reveal** | The new scene opens from behind your silhouette. |

Plus: 3D charts (bars, coins, nodes), counters, curves, interface cards, a phone mockup, a checklist, a pinned comment, split screen, transitions (flash, whip, zoom-through and more) and on-screen pointers.

### Color

- **Light and white-balance stabilization**: a phone adjusts exposure and white balance by itself while recording, so the picture changes tone at every cut. Cortaí finds static points on the wall, measures that drift and corrects it frame by frame before the cut. It only runs when the video needs it.
- **Per-segment grade**, with highlight recovery and a fixed vignette that punch-ins do not crop.
- **The final video matches the cut**: the Phase 2 render comes out in BT.709 and is checked against `cut.mp4`.

### AI soundtrack

Composed on your computer by [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) from the topic and mood of the video. Instrumental, mixed under the voice, MIT-licensed (commercial use allowed). Optional, about 10 GB on first use.

### Transcription

[WhisperX](https://github.com/m-bain/whisperX), running locally: Whisper transcribes, then **forced alignment** places every word against the audio. That is what keeps captions in sync and cuts out of the middle of words. Models download on the first transcription and stay cached. No API key.

### Panel and brand

A neutral graphite panel (so it does not tint how you judge the video's color), local fonts (works offline) and a library of tech and AI logos downloaded from Wikimedia Commons. Upload your own company logo and the editor uses it whenever the brand is mentioned.

<a id="measured-before-delivery"></a>

## Measured before delivery

<p align="center"><img src="docs/assets/readme/en/features.svg" alt="Features: J-cut, light stabilization, speech audit, noise cleanup, transitions and pointers, eye contact. Each has a measuring helper." width="100%" /></p>

Cortaí does not say the edit looks good: it measures. Each step has a tool that returns numbers and a verdict, and the delivery message quotes those numbers and lists what is still open.

| Tool | What it checks |
|---|---|
| `verify_cut.py` | Duration, pops or clipped words at each junction, dead air, black frames, clipping and the loudness balance between segments. |
| `audit_speech.py` | What is **said** in the cut: finds a false start hidden inside a stretched word, and words the cut was meant to keep but lost. |
| `rhythm_check.py` | Pacing as numbers: the longest stretch with nothing changing, the share of the runtime in layouts, a bare ending, frozen picture. |
| `audio_audit.py` | Loudness, true peak, silence at the head and tail, and dropouts, each with a verdict. |
| `voice_levels.py` | Phrases spoken too quietly against your own median, before the cut is locked. |
| `denoise_audio.py` | Background noise measured in your pauses and, when needed, removed with a profile sampled from them. |
| `stabilize_light.py` | Exposure and white-balance drift, before and after the fix. |
| `eye_contact.py` | Teleprompter gaze drifting off the lens, corrected only on the slow drift (blinks stay). |

Also: `sync_sources.py` syncs two cameras or a separate mic by their audio, `measure_reference.py` measures the editing style of a reference video ("make it like this one") without copying its content, and `tighten_cut.py` shortens pauses in an approved cut and carries captions and graphics along.

<a id="what-you-need"></a>

## What you need

- **An AI agent**: Claude Code, Codex or Gemini/Antigravity.
- **OS**: macOS, Windows or Linux.
- **Memory**: 16 GB of RAM recommended. With less, transcription can get very slow or stop with "MEMÓRIA ESGOTADA" (out of memory).
- **Disk**: about 6 GB free for dependencies and transcription models. The AI soundtrack is optional and needs about 10 GB more.
- **Programs**: `uv`, `ffmpeg`, `node` 18+ and `git`. The installer checks them and prints the command for your OS for anything missing.

**Limits, stated plainly:**

- **The first run takes longer.** The first transcription downloads the speech models (a few GB) and the first soundtrack downloads the music generator. It happens once, and Cortaí tells you while it downloads.
- **Remotion.** Phase 2 uses [Remotion](https://www.remotion.dev/license), free for individuals and companies of up to 3 employees. Larger companies need Remotion's company license.
- **Language.** The skill was written in Brazilian Portuguese: its chat messages and working files are in Portuguese, and so are the script and the post caption unless you pick another language in your profile. Transcription and captions follow the speaker's language; automatic word emphasis in captions is tuned for Portuguese and falls back to a simpler rule in other languages.
- **It measures audio but cannot listen to it.** Photoreal images (a place, a product, a person) do not come out of code: with no image model configured, the video uses graphics and your own assets, and the delivery says so.
- **Optional keys** only for illustrative images (Pexels, Google). Without them, Cortaí uses Wikimedia Commons.

## Updates

At most once a day, when you use `/cortai`, the skill checks GitHub for a new release. If there is one, it prints **one line** with the version, what changed and the command to update (the same installer, or `git pull` for a clone). Nothing installs by itself. To silence it, create an empty file `~/.cortai/sem-atualizacao` or set `CORTAI_NO_UPDATE=1`. Your profile in `~/.cortai/` is never touched.

Version history lives in [CHANGELOG.md](CHANGELOG.md) (in Portuguese).

## Recording tip

On an iPhone, before recording, hold your finger on your face on the screen until **"AE/AF LOCK"** appears. It locks exposure and focus and prevents most of the light drift. Cortaí fixes what is left.

## Troubleshooting

**The agent cannot find the skill.** Restart the agent. The installer prints where it installed.

**`ModuleNotFoundError`.** Run `uv sync --directory <folder the installer printed>`.

**The first transcription or soundtrack looks stuck.** It is downloading models. It happens once.

**"MEMÓRIA ESGOTADA" during transcription.** Memory is full. Close heavy apps or restart the computer.

**The script or the caption came out generic.** Your profile is missing: run `/cortai setup`.

**The panel opens empty on macOS.** The folder needs access permission (System Settings → Privacy & Security → Files and Folders). If it is already on, restart the Mac.

**A video in iCloud hangs.** A file that shows in Finder but lives only in the cloud makes ffmpeg hang with no message. Cortaí asks macOS to download it before transcribing; if it still hangs, download the folder in Finder.

## Already have your own content rules?

Cortaí reads your profile (`~/.cortai/perfil.md`). If you already keep a skill or a voice guide (funnel, call to action, hashtags), point to it in the profile's **Extras** section:

```markdown
## Extras
Use também ~/.claude/skills/my-content-skill/ se existir.
```

Phases 0 and 3 read that path after the profile, and its rules win. A path that does not exist is ignored.

## Contributing

Issues and pull requests are welcome: bugs, footage that broke the cut, translations, new effects. Before opening a PR:

- Read [`SKILL.md`](SKILL.md). The **Hard Rules** (never cut inside a word, Phase 2 is Remotion only, everything goes into `edit/`) apply to every change.
- Run the verification tool for the area you touched (table above) on a real video and paste its output in the PR. A change without a measurement is hard to review.
- `python3 helpers/update_check.py --self-test` checks the update logic offline.
- The banners in this README come from `scripts/readme_art.py` (one string table per language). Changed a string? Run `python3 scripts/readme_art.py`.

## Supporters

The code is free. People who buy the paid version at [fabianmartinelli.com/cortai](https://fabianmartinelli.com/en/cortai) get the install done for them, automatic updates and e-mail support, and can have their name listed here if they want. Thank you for keeping the project maintained.

No names yet.

## License and credits

Code under the MIT license ([LICENSE](LICENSE)). Third-party credits and licenses in [NOTICE.md](NOTICE.md).

Cortaí is a fork of **Edvid** by Creator Factory (MIT), which itself builds on [video-use](https://github.com/browser-use/video-use) by Browser Use (MIT). Several verification and cleanup tools come from methods in [editonny](https://github.com/soumatheusgomes/editonny) by Matheus Gomes (MIT), rewritten for Cortaí. Transcription with [WhisperX](https://github.com/m-bain/whisperX) (BSD-2-Clause), soundtrack with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT), Phase 2 rendering with [Remotion](https://www.remotion.dev/license) (its own license, see above).

Made by **FM Solutions**.

<sub>Installed from the purchase e-mail? Updates stay automatic.</sub>

<p align="right"><a href="#top">Back to top</a></p>
