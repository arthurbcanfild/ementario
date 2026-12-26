"""Laço comum dos coletores por semana: retomada, conferência com o total do site e limites.

Cada tribunal entrega duas funções: ler_semana(inicio, fim) -> (total que o site diz ter, itens)
e converter(item) -> (registro, motivo). Vai da semana mais recente para a mais antiga; semana
completa fica anotada, e uma nova execução continua de onde parou.
"""
import argparse
import time
from datetime import date, timedelta

import base
import regras
from tjsc import Parar

RELER = 60  # dias: semanas mais novas que isso são lidas de novo, porque os tribunais publicam com atraso


def gravar_semana(con, marca, ini, total, itens, converter):
    motivos, gravados = {}, 0
    for b in itens:
        reg, motivo = converter(b)
        if reg and base.gravar(con, reg):
            gravados += 1
        else:
            motivos[motivo or "repetido"] = motivos.get(motivo or "repetido", 0) + 1
    chave, faltam = f"{marca}/{ini}", total - len(itens)
    if faltam > max(3, total * 0.01):
        motivos["não vieram"] = faltam  # a semana não conta como lida: a próxima execução tenta de novo
        con.execute("DELETE FROM arquivos WHERE chave=?", (chave,))
    else:
        if faltam > 0:
            motivos["não veio na pesquisa"] = faltam
        con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", (chave, base.versao(str(total)), total))
    con.execute("DELETE FROM fora WHERE chave=?", (chave,))
    con.executemany("INSERT INTO fora VALUES(?,?,?)", [(chave, m, q) for m, q in motivos.items()])
    con.commit()
    print(ini, total, gravados, motivos or "", flush=True)
    return gravados


def rodar(sigla, ler_semana, converter, marca="", desde="", por_ano=False):
    """Lê da semana mais nova para a mais antiga.

    `marca`: nome com que as semanas prontas ficam anotadas. Mudou o que se lê do site, muda a marca;
    senão as semanas já lidas são puladas e o resto nunca vem.
    `por_ano`: uma base por ano (TST-2026), escolhido com --ano. `desde`: não lê antes deste dia.
    Devolve 0: ainda falta; 3: o site parou de responder; 4: completo.
    """
    a = argparse.ArgumentParser()
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--semana", help="lê só a semana deste dia")
    a.add_argument("--base")
    if por_ano:
        a.add_argument("--ano", type=int, required=True)
    a = a.parse_args()
    marca, hoje, ate = marca or sigla.lower(), date.today(), date.today()
    if por_ano:
        sigla, desde, ate = f"{sigla}-{a.ano}", f"{a.ano}-01-01", min(hoje, date(a.ano, 12, 31))
    con = base.abrir(a.base or f"dados/bases/{sigla}.sqlite")
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    feitos = {r[0] for r in con.execute("SELECT chave FROM arquivos")}
    corte = date.fromisoformat(max(base.corte(), desde))
    dia = date.fromisoformat(a.semana) if a.semana else ate
    seg = dia - timedelta(dia.weekday())  # semanas de segunda a domingo
    fim, aviso = time.time() + a.horas * 3600, None
    try:
        while seg + timedelta(6) >= corte and time.time() < fim:
            if a.semana or f"{marca}/{seg}" not in feitos or (hoje - seg).days < RELER:
                total, itens = ler_semana(max(seg, corte), min(seg + timedelta(6), ate))
                gravar_semana(con, marca, seg, total, itens, converter)
            if a.semana:
                break
            seg -= timedelta(7)
    except Parar as e:
        con.rollback()
        aviso = str(e)
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    faltou = con.execute("SELECT 1 FROM fora WHERE motivo='não vieram' AND chave LIKE ?", (marca + "/%",)).fetchone()
    print(f"{sigla}: {n} acórdãos na base, até {seg}." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 4 if seg + timedelta(6) < corte and not faltou else 0
