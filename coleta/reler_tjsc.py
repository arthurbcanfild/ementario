"""Lê de novo no portal antigo os acórdãos com nome escondido, com as regras atuais.

A base só guarda o texto já sem nomes. Quando uma regra antiga escondeu palavra demais,
o texto certo só existe na fonte. Uso: python3 coleta/reler_tjsc.py dados/bases/TJSC.sqlite
"""
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import base
import regras
import reprocessar
import tjsc


def trechos(ementa, quantos=3):
    """Sete palavras seguidas da ementa, sem número nem nome: é o que o portal procura."""
    partes = re.findall(r"(?:[A-Za-zÀ-ÿ]{2,} ){6}[A-Za-zÀ-ÿ]{2,}", ementa.replace("[nome omitido]", "|"))
    return sorted(partes, key=len, reverse=True)[:quantos]


def reler(uid, julgado, ementa, parar):
    """O registro de novo, com o texto da fonte; None se não apareceu."""
    for q in trechos(ementa):
        if parar.is_set():
            break
        for b in tjsc.ler_pagina(date.fromisoformat(julgado), 1, parar, q)[1]:
            reg, _ = tjsc.converter(b)
            if reg and reg["uid"] == uid:
                return reg
    return None


def main(arquivo, maximo=0):
    con = base.abrir(arquivo)
    con.execute("CREATE TABLE IF NOT EXISTS relidos(uid TEXT PRIMARY KEY, versao TEXT)")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    v = reprocessar.versao()
    alvo = con.execute("SELECT uid, julgado, ementa FROM acordaos WHERE ementa LIKE '%[nome omitido]%' AND fonte LIKE 'TJSC%' "
                       "AND uid NOT IN (SELECT uid FROM relidos WHERE versao=?) ORDER BY julgado DESC", (v,)).fetchall()
    alvo = alvo[:maximo] if maximo else alvo
    parar, lidos, mudou, faltou = threading.Event(), 0, 0, 0
    with ThreadPoolExecutor(tjsc.LINHAS) as grupo:
        for (uid, _, _), f in [(a, grupo.submit(reler, *a, parar)) for a in alvo]:
            try:
                reg = f.result()
            except tjsc.Parar as e:
                if not parar.is_set():
                    print(f"::warning::O portal pediu para parar: {e}")
                parar.set()
                continue
            if parar.is_set() and not reg:
                continue
            lidos += 1
            if reg:
                antes = con.execute("SELECT ementa FROM acordaos WHERE uid=?", (uid,)).fetchone()[0]
                mudou += antes != reg["ementa"]
                base.gravar(con, reg)
            else:
                faltou += 1
            con.execute("INSERT OR REPLACE INTO relidos VALUES(?,?)", (uid, v))
            if lidos % 500 == 0:
                con.commit()
                print(lidos, "de", len(alvo), flush=True)
    con.commit()
    print(f"{lidos} de {len(alvo)} acórdãos relidos: {mudou} corrigidos, {faltou} não encontrados no portal")
    return 3 if parar.is_set() else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 0))
