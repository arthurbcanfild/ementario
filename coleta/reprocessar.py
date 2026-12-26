"""Reaplica as regras (matéria, resultado e nomes ocultos) a uma base estadual já coletada, sem baixar nada.

Uso: python3 coleta/reprocessar.py dados/bases/TJSC.sqlite
Sai com código 0 e escreve "nada a fazer" se a base já está na versão atual das regras.
"""
import sys
import time

import base
import regras
import regras_tj
import tjsc


def main(arquivo):
    con = base.abrir(arquivo)
    con.execute("CREATE TABLE IF NOT EXISTS feito(nome TEXT PRIMARY KEY, versao TEXT)")
    quero = f"r{regras.VERSAO}t{regras_tj.VERSAO}"
    total, maior = con.execute("SELECT count(*), max(rowid) FROM acordaos").fetchone()
    marca = f"{quero}#{total}#{maior}"
    if con.execute("SELECT versao FROM feito WHERE nome='regras'").fetchone() == (marca,):
        print("nada a fazer")
        return
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    t0, mudou, ultimo = time.time(), 0, 0
    while True:
        lote = con.execute("SELECT rowid, classe, orgao, ementa, materia, resultado FROM acordaos WHERE rowid>? ORDER BY rowid LIMIT 20000", (ultimo,)).fetchall()
        if not lote:
            break
        novos = []
        for rid, classe, orgao, ementa, m, r in lote:
            e = regras_tj.esconder(ementa)
            m2, r2 = regras_tj.materia(e, orgao, classe, tjsc.competencia(orgao)), regras_tj.resultado(e)
            if (e, m2, r2) != (ementa, m, r):
                novos.append((e, m2, r2, rid))
        con.executemany("UPDATE acordaos SET ementa=?, materia=?, resultado=? WHERE rowid=?", novos)
        con.commit()
        mudou += len(novos)
        ultimo = lote[-1][0]
    con.execute("INSERT OR REPLACE INTO feito VALUES('regras',?)", (marca,))
    con.commit()
    print(f"{total} acórdãos revistos, {mudou} atualizados em {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1])
