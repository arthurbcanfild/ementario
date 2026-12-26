"""Acrescenta à base do TJSC os acórdãos da pesquisa nova. Pode rodar de novo sem repetir nada.

Uso: python3 coleta/juntar_tjsc.py [dados/bases/TJSC.sqlite] [dados/bases/TJSC-novo.sqlite]
"""
import re
import sys

import base


def numero(processo):
    m = re.search(r"\d{7}-\d{2}\.\d{4}\.8\.24\.\d{4}", processo)
    return m[0] if m else processo


def main(destino="dados/bases/TJSC.sqlite", novos="dados/bases/TJSC-novo.sqlite"):
    con = base.abrir(destino)
    con.execute("ATTACH ? AS novo", (novos,))
    campos = ",".join(base.CAMPOS)
    # o informativo traz alguns dos mesmos acórdãos, com outro id: fica o da pesquisa, que tem a decisão
    chaves = {(numero(p), j) for p, j in con.execute("SELECT processo, julgado FROM novo.acordaos")}
    repetidos = [(u,) for u, p, j in con.execute("SELECT uid, processo, julgado FROM acordaos WHERE julgado>='2025-10-09' AND uid NOT IN (SELECT uid FROM novo.acordaos)") if (numero(p), j) in chaves]
    con.executemany("DELETE FROM acordaos WHERE uid=?", repetidos)
    antes = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    con.execute(f"INSERT OR IGNORE INTO acordaos({campos}) SELECT {campos} FROM novo.acordaos WHERE uid NOT IN (SELECT uid FROM removidos)")
    con.commit()
    depois = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    print(f"TJSC: {depois - antes} acórdãos novos, {len(repetidos)} repetidos do informativo trocados, {depois} no total")


if __name__ == "__main__":
    main(*sys.argv[1:3])
