"""Deixa em uma base só os acórdãos de alguns anos, para dividir um tribunal grande em dois repositórios de dados.

Uso: python3 coleta/recortar.py dados/bases/TJDFT.sqlite 2022-2023   (ou "2024-", de 2024 em diante)
A base vira dados/bases/TJDFT-2022a2023.sqlite: o nome é o da parte na pesquisa.
"""
import os
import re
import sqlite3
import sys

DATA = "substr(coalesce(nullif(julgado,''),publicado),1,4)"


def recortar(arquivo, anos):
    m = re.fullmatch(r"(20\d\d)-(20\d\d)?", anos)
    if not m or m[2] and m[2] < m[1]:
        raise SystemExit(f"anos inválidos: {anos}")
    de, ate = m[1], m[2] or "9999"
    novo = arquivo.removesuffix(".sqlite") + f"-{de}a{m[2] or 'hoje'}.sqlite"
    con = sqlite3.connect(arquivo)
    with con:
        con.execute(f"DELETE FROM acordaos WHERE {DATA} NOT BETWEEN ? AND ?", (de, ate))
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    con.close()
    if not n:
        raise SystemExit(f"{arquivo}: nenhum acórdão em {anos}")
    os.rename(arquivo, novo)
    print(f"{novo}: {n} acórdãos")
    return novo


if __name__ == "__main__":
    recortar(*sys.argv[1:3])
