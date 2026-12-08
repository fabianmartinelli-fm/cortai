# Contributing to Cortaí

Thanks for helping. Issues and pull requests are welcome: bugs, footage that broke the cut,
translations, new effects and better verification tools.

Every issue and pull request gets a first automated reply (triage or review). The maintainer
reads it before it is posted and makes every decision: what gets merged and when a version ships.

## Before you start

- Search the [open issues](https://github.com/fabianmartinelli-fm/cortai/issues) first.
- For a large change (a new phase, a new dependency, a new effect family), open an issue and
  agree on the approach before writing code.
- **Security problems are never public issues.** Report them privately through the repository's
  **Security** tab ("Report a vulnerability").

## Set up a clone

```bash
git clone https://github.com/fabianmartinelli-fm/cortai ~/Developer/cortai
cd ~/Developer/cortai && uv sync
ln -sfn ~/Developer/cortai ~/.claude/skills/cortai     # Codex: ~/.codex/skills/cortai
```

On Windows, use a junction instead of the symlink (see the README). The installer detects a git
clone and refuses to overwrite it. More in [`install.md`](install.md).

## Rules every change follows

- **Read [`SKILL.md`](SKILL.md).** Its **Hard Rules** (never cut inside a word, Phase 2 is
  Remotion only, everything goes into `edit/`) apply to every change.
- **Local, no account, no required key.** Nothing may require an account, an API key or sending
  the user's video to a server. Optional keys (like image search) must have a working fallback.
- **The user's files are never touched.** Every output goes into the `edit/` subfolder.
- **Dependencies are a cost.** A new package, or a changed version in `pyproject.toml` / `uv.lock`,
  needs a reason in the PR. Respect the documented pins (`opencv-python-headless` 4.10,
  Python `>=3.10,<3.14`). Heavy packages go into an optional extra, not the base install.
  A new third-party dependency or model needs a credit and an MIT-compatible license in
  [`NOTICE.md`](NOTICE.md).
- **Measure, don't claim.** Run the verification tool for the area you touched (the table in
  the README's "Measured before delivery" section) on a real video and paste its output in the PR.
  No footage at hand? Record a 30 to 60 second clip of yourself (say a sentence, fumble it on
  purpose, repeat it) and run `/cortai` on it. The public repository does not ship a sample clip.
- **Docs stay in sync.** A user-visible change gets a line in [`CHANGELOG.md`](CHANGELOG.md)
  (in Portuguese, under the next version's heading). A README change keeps the three languages
  (`README.md`, `README.pt-BR.md`, `README.es.md`) saying the same thing. The README banners come
  from `scripts/readme_art.py`: changed a string, run `python3 scripts/readme_art.py`.

## Sensitive files

These files reach every user's computer through the installer and the automatic update, or run
with the release secrets. Changes to them get an extra review and must explain why:

- `cortai_install.py`, `install.md`
- `helpers/update_check.py` (run `python3 helpers/update_check.py --self-test`)
- `scripts/publicar.sh`, `scripts/nova-versao.sh`, `.github/workflows/`

New downloads, new network calls, reading secrets or environment variables, or obfuscated code
in these files will not be merged.

## Testing

There is no automated test run on pull requests yet, so describe how you tested:

1. The agent and version (Claude Code, Codex or Gemini) and your OS.
2. The phase you exercised (0, 1, 2 or 3) and the command you used.
3. The output of the verification tool for the area you changed.

## Pull requests

- One topic per PR. Small PRs get reviewed faster.
- Fill in the PR template.
- Do not bump the version in `pyproject.toml`. Releases are cut by the maintainer with
  `scripts/nova-versao.sh`.

## Code of conduct

Be kind and assume good faith. Critique the code, not the person.
