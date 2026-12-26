#!/usr/bin/env bash
# Guarda e recupera a base de cada tribunal numa "release" do repositório,
# para a coleta retomar de onde parou. Uso: estado.sh baixar|enviar STJ
set -euo pipefail
acao=$1; t=$2; arq=dados/bases/$t.sqlite; repo=${GITHUB_REPOSITORY:?}
mkdir -p dados/bases
# Lê a release. Se ela não existe (404), não devolve nada; outra falha para tudo,
# para uma queda de rede não passar por "sem base anterior".
rel() {
  local saida
  if saida=$(gh api "repos/$repo/releases/tags/base" 2>&1); then jq -r "$1" <<<"$saida"
  elif [[ $saida == *"HTTP 404"* ]]; then return 0
  else echo "falha ao ler a release: ${saida:0:300}" >&2; return 1; fi
}
if [ "$acao" = baixar ]; then
  id=$(rel ".assets[]|select(.name==\"$t.sqlite.zst\")|.id")
  # um envio interrompido deixa só a cópia .novo
  [ -n "$id" ] || id=$(rel ".assets[]|select(.name==\"$t.novo.sqlite.zst\")|.id")
  if [ -n "$id" ]; then
    gh api "repos/$repo/releases/assets/$id" -H "Accept: application/octet-stream" > "$arq.zst"
    zstd -dq --rm -f "$arq.zst" -o "$arq"; echo "base de $t recuperada"
  else echo "sem base anterior de $t"; fi
else
  python3 - "$arq" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1]); c.execute("PRAGMA wal_checkpoint(TRUNCATE)"); c.execute("PRAGMA journal_mode=DELETE")
assert c.execute("PRAGMA quick_check").fetchone()[0] == "ok"
PY
  zstd -q -9 -T0 -f "$arq" -o "$arq.zst"
  tam=$(stat -c %s "$arq.zst"); guardada=$(rel ".assets[]|select(.name==\"$t.sqlite.zst\")|.size")
  if [ -n "$guardada" ] && [ $((tam * 10)) -lt $((guardada * 8)) ]; then
    echo "a base nova de $t é bem menor que a guardada ($tam < $guardada bytes); não substituí" >&2; exit 1
  fi
  [ -n "$(rel .id)" ] || gh api "repos/$repo/releases" -f tag_name=base -f name="Bases de coleta" -f body="Arquivos de trabalho da coleta. Não apagar." -F prerelease=true >/dev/null
  rid=$(rel .id)
  velho_novo=$(rel ".assets[]|select(.name==\"$t.novo.sqlite.zst\")|.id")
  [ -z "$velho_novo" ] || gh api -X DELETE "repos/$repo/releases/assets/$velho_novo"
  # sobe com outro nome, só depois troca: nunca fica sem cópia
  novo=$(curl -sSf --retry 3 -X POST -H "Authorization: Bearer $GH_TOKEN" -H "Content-Type: application/zstd" --data-binary @"$arq.zst" \
    "https://uploads.github.com/repos/$repo/releases/$rid/assets?name=$t.novo.sqlite.zst" | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')
  antigo=$(rel ".assets[]|select(.name==\"$t.sqlite.zst\")|.id")
  [ -z "$antigo" ] || gh api -X DELETE "repos/$repo/releases/assets/$antigo"
  gh api -X PATCH "repos/$repo/releases/assets/$novo" -f name="$t.sqlite.zst" >/dev/null
  echo "base de $t enviada: $(du -h "$arq.zst" | cut -f1)"; rm "$arq.zst"
fi
