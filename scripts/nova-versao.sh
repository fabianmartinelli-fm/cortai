#!/usr/bin/env bash
# Corta uma versão nova do Cortaí com um comando só:
#
#   scripts/nova-versao.sh 2.4.0 "Uma ou duas frases simples sobre o que mudou."
#   scripts/nova-versao.sh 2.4.0 "…" --sem-push   # prepara tudo e para antes do push
#
# Na main limpa e em dia com o GitHub: sobe a versão no pyproject.toml e no uv.lock,
# acrescenta "Novidades da versão" no CHANGELOG.md, faz o commit "release: X.Y.Z", cria a
# tag anotada vX.Y.Z com as notas e envia main + tag. O resto (pacote no Supabase,
# linha em cortai_releases, release no GitHub) é o workflow .github/workflows/release.yml.
# As notas viram o aviso que o comprador vê ao atualizar: escreva para ele, sem jargão.
set -euo pipefail

V="${1:-}"; NOTAS="${2:-}"; MODO="${3:-}"
[[ "$V" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "uso: scripts/nova-versao.sh X.Y.Z \"notas\" [--sem-push]" >&2; exit 1; }
[ -n "$NOTAS" ] || { echo "faltam as notas da versão (2º argumento)" >&2; exit 1; }
cd "$(git rev-parse --show-toplevel)"

[ "$(git branch --show-current)" = "main" ] || { echo "rode na branch main" >&2; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "há alterações não commitadas" >&2; exit 1; }
git fetch -q origin main --tags
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "main local ≠ origin/main: sincronize antes" >&2; exit 1; }
git rev-parse -q --verify "refs/tags/v$V" >/dev/null && { echo "a tag v$V já existe" >&2; exit 1; }

ATUAL="$(sed -n 's/^version *= *"\(.*\)"/\1/p' pyproject.toml | head -1)"
python3 - "$ATUAL" "$V" <<'PY'
import sys
a, b = (tuple(map(int, x.split("."))) for x in sys.argv[1:3])
if b <= a: sys.exit(f"versão {sys.argv[2]} não é maior que a atual {sys.argv[1]}")
PY

python3 - "$ATUAL" "$V" "$NOTAS" <<'PY'
import sys, re, textwrap
atual, nova, notas = sys.argv[1:4]
def troca(caminho, velho, novo):
    s = open(caminho).read()
    if s.count(velho) != 1: sys.exit(f"{caminho}: esperava 1 ocorrência de {velho!r}")
    open(caminho, "w").write(s.replace(velho, novo))
troca("pyproject.toml", f'version = "{atual}"', f'version = "{nova}"')
troca("uv.lock", f'name = "cortai"\nversion = "{atual}"', f'name = "cortai"\nversion = "{nova}"')
s = open("CHANGELOG.md").read()
m = re.search(r"^### Novidades da versão ", s, re.M)
if not m: sys.exit("CHANGELOG.md: não achei '### Novidades da versão'")
item = textwrap.fill(notas, 80, initial_indent="- ", subsequent_indent="  ")
s = s[:m.start()] + f"### Novidades da versão {nova}\n\n{item}\n\n" + s[m.start():]
open("CHANGELOG.md", "w").write(s)
PY

git add pyproject.toml uv.lock CHANGELOG.md
git commit -q -m "release: $V" -m "$NOTAS"
git tag -a "v$V" -m "$NOTAS"
echo "versão $V pronta (commit $(git rev-parse --short HEAD), tag v$V)."

if [ "$MODO" = "--sem-push" ]; then
  echo "parei antes do push. Para publicar: git push origin main && git push origin v$V"
  exit 0
fi
git push -q origin main
git push -q origin "v$V"
echo "enviado. O GitHub publica sozinho: https://github.com/fabianmartinelli-fm/cortai/actions"
