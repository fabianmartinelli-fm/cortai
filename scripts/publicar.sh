#!/usr/bin/env bash
# Empacota o Cortaí e publica no Supabase Storage (bucket `cortai-releases`).
#
# Normalmente quem roda é o GitHub (.github/workflows/release.yml), disparado pela
# tag que scripts/nova-versao.sh cria. Rodar à mão continua valendo para emergência.
#
#   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=… \
#     NOTAS="o que mudou, numa linha" scripts/publicar.sh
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
#
# Depois dos dois uploads, grava a linha {versao, notas} em `cortai_releases`
# (upsert via PostgREST). É ela que o site devolve em /api/cortai/versao e que
# dispara a atualização automática diária dos compradores
# (helpers/update_check.py); sem ela o pacote existe mas ninguém o recebe, por
# isso uma falha aqui derruba o script. NOTAS vem do ambiente (padrão: vazio).
#
# A versão publicada tem de ser a do pyproject.toml: é por ela que a cópia
# instalada sabe a própria versão. Tag e pyproject divergentes fariam o
# comprador "atualizar" todo dia para sempre, então o upload recusa.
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
# Lista primeiro, procura depois: `tar | grep -q` com pipefail falha sozinho (grep sai no
# primeiro achado, tar leva SIGPIPE, "tar: stdout: write error") e derrubou 2.4.0 e 2.5.0.
LISTA="$(tar -tzf "$ARQ")"
grep -qx "cortai-${VERSAO}/cortai_install.py" <<<"$LISTA" \
  || { echo "cortai_install.py não está na raiz do pacote" >&2; exit 1; }
echo "pacote: $ARQ ($(du -h "$ARQ" | cut -f1))"

[ "${1:-}" = "--sem-upload" ] && exit 0

PYPROJ_VERSAO="$(git show HEAD:pyproject.toml | sed -n 's/^version *= *"\(.*\)"/\1/p' | head -1)"
[ "$PYPROJ_VERSAO" = "$VERSAO" ] || {
  echo "versão $VERSAO (tag) ≠ $PYPROJ_VERSAO (pyproject.toml no HEAD): alinhe antes de publicar" >&2
  exit 1; }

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

# JSON montado pelo json.dumps: NOTAS é texto livre (aspas, quebras de linha).
CORPO="$(python3 -c 'import json,sys; print(json.dumps({"versao": sys.argv[1], "notas": sys.argv[2]}))' \
  "$VERSAO" "${NOTAS:-}")"
curl --fail-with-body -sS -X POST "${SUPABASE_URL%/}/rest/v1/cortai_releases" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  -H "Prefer: resolution=merge-duplicates" \
  --data-binary "$CORPO" \
  || { echo "ERRO: pacote subiu, mas a linha em cortai_releases NÃO foi gravada —" \
            "os compradores não vão ver a ${VERSAO}. Corrija e rode de novo." >&2; exit 1; }
echo
echo "release registrada: cortai_releases ${VERSAO}"
