#!/usr/bin/env bash
# Empacota o Cortaí e publica no Supabase Storage (bucket `cortai-releases`).
#
#   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=… scripts/publicar.sh
#   scripts/publicar.sh --sem-upload      # só gera dist/cortai-<versão>.tar.gz
#
# Gera o tarball com `git archive` do HEAD (só arquivos versionados, nada de
# .venv, .env ou biblioteca do usuário), com uma pasta raiz `cortai-<versão>/`
# que contém `cortai_install.py`: é o contrato com o install.sh do site, que roda
#   uv run --script <pasta>/cortai_install.py --pacote <tarball>
#
# Versão: a tag mais recente (v2.1.0 -> 2.1.0); sem tag, a do pyproject.toml.
# Sobe duas cópias com upsert: cortai-<versão>.tar.gz e cortai-latest.tar.gz.
# O bucket `cortai-releases` precisa existir (a service role não cria bucket aqui).
set -euo pipefail

BUCKET="cortai-releases"
cd "$(git rev-parse --show-toplevel)"

VERSAO="$(git describe --tags --abbrev=0 2>/dev/null | sed 's/^v//' || true)"
if [ -z "$VERSAO" ]; then
  VERSAO="$(sed -n 's/^version *= *"\(.*\)"/\1/p' pyproject.toml | head -1)"
fi
[ -n "$VERSAO" ] || { echo "não consegui descobrir a versão (sem tag e sem pyproject.toml)" >&2; exit 1; }

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "aviso: há alterações não commitadas; o pacote usa só o que está no HEAD." >&2
fi

mkdir -p dist
ARQ="dist/cortai-${VERSAO}.tar.gz"
git archive --format=tar.gz --prefix="cortai-${VERSAO}/" -o "$ARQ" HEAD
tar -tzf "$ARQ" | grep -q "^cortai-${VERSAO}/cortai_install.py$" \
  || { echo "cortai_install.py não está na raiz do pacote" >&2; exit 1; }
echo "pacote: $ARQ ($(du -h "$ARQ" | cut -f1))"

[ "${1:-}" = "--sem-upload" ] && exit 0

: "${SUPABASE_URL:?defina SUPABASE_URL}"
: "${SUPABASE_SERVICE_ROLE_KEY:?defina SUPABASE_SERVICE_ROLE_KEY}"
BASE="${SUPABASE_URL%/}/storage/v1/object/${BUCKET}"

for NOME in "cortai-${VERSAO}.tar.gz" "cortai-latest.tar.gz"; do
  curl --fail-with-body -sS -X POST "${BASE}/${NOME}" \
    -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
    -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
    -H "Content-Type: application/gzip" \
    -H "x-upsert: true" \
    --data-binary "@${ARQ}"
  echo
  echo "publicado: ${BUCKET}/${NOME}"
done
