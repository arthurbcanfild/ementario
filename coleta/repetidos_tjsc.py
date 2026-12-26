"""Tira da base TJSC-novo os acórdãos que a base TJSC já tem pelos informativos, para não contar duas vezes.

Uso: python3 coleta/repetidos_tjsc.py [dados/bases/TJSC-novo.sqlite] [dados/bases/TJSC.sqlite]
"""
import re
import sys

import base


def numero(processo):
    m = re.search(r"\d{7}-\d{2}\.\d{4}\.8\.24\.\d{4}", processo)
    return m[0] if m else processo


def tirar(con, do_informativo):
    """`do_informativo`: [(processo, julgado)]. Quem sai fica em `removidos` e não volta na próxima leitura."""
    ja = {(numero(p), j) for p, j in do_informativo}
    repetidos = [(u,) for u, p, j in con.execute("SELECT uid, processo, julgado FROM acordaos") if (numero(p), j) in ja]
    con.executemany("DELETE FROM acordaos WHERE uid=?", repetidos)
    con.executemany("INSERT OR IGNORE INTO removidos(uid, motivo) VALUES(?, 'veio no informativo')", repetidos)
    con.commit()
    return len(repetidos)


if __name__ == "__main__":
    novo, antigo = (sys.argv[1:3] + ["dados/bases/TJSC-novo.sqlite", "dados/bases/TJSC.sqlite"][len(sys.argv) - 1:])[:2]
    linhas = base.abrir(antigo).execute("SELECT processo, julgado FROM acordaos WHERE uid LIKE 'TJSC-inf%'").fetchall()
    print(f"TJSC-novo: {tirar(base.abrir(novo), linhas)} repetidos do informativo retirados")
