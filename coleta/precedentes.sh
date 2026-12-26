#!/usr/bin/env bash
# Baixa as listas de súmulas, temas e teses (STJ, STF e TST). O site publica as listas que usou (dados/precedentes/): quando a fonte recusa
# ou não responde, vale a última que está no ar, com a data dela na página. Assim uma recusa não segura a montagem.
set -euo pipefail
cd "$(dirname "$0")/.."; no_ar=${PRECEDENTES_NO_AR:-https://arthurbcanfild.github.io/projeto-jurisprudencia/dados/precedentes}; mkdir -p dados/precedentes
uma() {
  local t=$1 arq=dados/precedentes/$1.json dia
  if python3 "coleta/precedentes_${t,,}.py" "$arq"; then return 0; fi
  curl -sSf -m 60 --retry 3 -o "$arq.tmp" "$no_ar/$t.json" && dia=$(python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["atualizado"])' "$arq.tmp") ||
    { echo "::error::Sem lista do $t: a fonte não respondeu e não há cópia no ar."; return 1; }
  mv "$arq.tmp" "$arq"; echo "::warning::A fonte das súmulas e temas do $t não respondeu. Usei a lista de $dia, que está no ar."
}
uma STJ & a=$!; uma STF & b=$!; uma TST & c=$!
erro=0; wait $a || erro=1; wait $b || erro=1; wait $c || erro=1; exit $erro
