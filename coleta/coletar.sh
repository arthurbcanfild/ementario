#!/usr/bin/env bash
# Coleta um tribunal dentro do limite de 6 horas do GitHub: baixa a base, continua a leitura,
# reaplica as regras e guarda. Uso: coletar.sh SIGLA coletor.py [por-ano [primeiro ano] | ano-N]
# ano-N: só a base de N anos atrás (ano-0 é o ano atual), para rodar um ano em cada máquina.
set -euo pipefail
sigla=$1; coletor=$2; fim=$(( $(date +%s) + ${HORAS:-5} * 3600 ))
bases=("$sigla")
if [ "${3:-}" = por-ano ]; then
  ano=$(date +%Y); bases=(); for a in 0 1 2 3 4 5; do [ $((ano - a)) -lt "${4:-0}" ] || bases+=("$sigla-$((ano - a))"); done
elif [[ "${3:-}" = ano-* ]]; then bases=("$sigla-$(( $(date +%Y) - ${3#ano-} ))"); fi
for b in "${bases[@]}"; do
  falta=$(( fim - $(date +%s) ))
  if [ $falta -lt 120 ]; then echo "::notice::$b fica para a próxima execução."; break; fi
  op=(); [ "$b" = "$sigla" ] || op=(--ano "${b##*-}")
  coleta/estado.sh baixar "$b"
  c=0; python3 "coleta/$coletor" "${op[@]}" --horas "$(python3 -c "print($falta / 3600)")" || c=$?
  case $c in
    0) echo "::notice::$b: ainda faltam semanas. Rode de novo para continuar." ;;
    4) echo "::notice::$b: completo." ;;
    3) echo "::warning::$b: o site pediu para parar ou não respondeu. O que já veio fica guardado." ;;
    *) exit "$c" ;;
  esac
  python3 coleta/reprocessar.py "dados/bases/$b.sqlite"
  if [ "$b" = TJSC-novo ]; then coleta/estado.sh baixar TJSC; python3 coleta/repetidos_tjsc.py; fi
  coleta/estado.sh enviar "$b"
  rm -f "dados/bases/$b.sqlite"
  if [ $c = 3 ]; then break; fi
done
