"""Confere uma base da RepoJus antes de ela ser guardada. Um número fora do esperado para tudo, e nada é publicado.

Uso: python3 coleta/conferir_repojus.py SIGLA BASE.sqlite
"""
import re
import sqlite3
import sys

# o mínimo de acórdãos fica uns 10% abaixo do que a conferência de 30/12/2026 achou
MINIMO = {"TJMT": 280000, "TJCE": 235000, "TJPE": 213000, "TJPA": 123000, "TJRN": 187000, "TJPI": 140000, "TJRO": 202000, "TJES": 110000, "TJAC": 28000}
CABECALHO = re.compile(r"(?i)^\W*(?:estado d[eo] [\wÀ-ÿ ]{4,30} poder judici|poder judici[áa]rio|gabinete d)|^.{0,200}?\b(?:APELANTE|APTE|AGRAVANTE|RECORRENTE|EMBARGANTE|IMPETRANTE)S?(?:\(S\))? ?:")
CPF = re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d\d\b")


def conferir(sigla, con):
    """(números, o que está errado)."""
    n, de, ate, curtas = con.execute("SELECT count(*), min(nullif(julgado, '')), max(julgado), sum(length(ementa) < 60) FROM acordaos").fetchone()
    sem = con.execute("SELECT count(*) FROM acordaos WHERE resultado = 'nao_identificado'").fetchone()[0]
    outra = con.execute("SELECT count(*) FROM acordaos WHERE tribunal <> ?", (sigla,)).fetchone()[0]
    cabecalho = cpf = 0
    for ementa, decisao in con.execute("SELECT ementa, coalesce(decisao, '') FROM acordaos"):
        cabecalho += bool(CABECALHO.search(ementa[:400]))
        cpf += bool(CPF.search(ementa) or CPF.search(decisao))
    numeros = dict(acordaos=n, de=de, ate=ate, sem_resultado=sem, comeca_pelo_cabecalho=cabecalho, com_cpf=cpf, ementa_curta=curtas or 0)
    erros = [frase for ruim, frase in (
        (n < MINIMO[sigla], f"menos acórdãos que o esperado ({MINIMO[sigla]})"),
        (outra, "há acórdão de outro tribunal"),
        (sem > n * 0.06, "resultado não identificado em mais de 6%"),
        (cabecalho > n * 0.015, "ementa que começa pelo cabeçalho em mais de 1,5%"),
        (cpf, "sobrou CPF"),
    ) if ruim]
    return numeros, erros


if __name__ == "__main__":
    numeros, erros = conferir(sys.argv[1], sqlite3.connect(sys.argv[2]))
    print(f"- {sys.argv[1]}:", ", ".join(f"{k.replace('_', ' ')} {v}" for k, v in numeros.items()))
    if erros:
        sys.exit(f"::error::{sys.argv[1]}: " + "; ".join(erros) + ". Não guardei.")
