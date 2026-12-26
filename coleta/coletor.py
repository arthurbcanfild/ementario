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


def gravar_semana(con, sigla, ini, total, itens, converter):
    motivos, gravados = {}, 0
    for b in itens:
        reg, motivo = converter(b)
        if reg and base.gravar(con, reg):
            gravados += 1
        else:
            motivos[motivo or "repetido"] = motivos.get(motivo or "repetido", 0) + 1
    chave, faltam = f"{sigla.lower()}/{ini}", total - len(itens)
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


def rodar(sigla, ler_semana, converter, maximo=0, desde=""):
    """`desde`: não lê antes deste dia. Devolve 0: ainda falta; 3: o site parou de responder; 4: completo ou no limite."""
    a = argparse.ArgumentParser()
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--semana", help="lê só a semana deste dia")
    a.add_argument("--maximo", type=int, default=maximo, help="para ao juntar este número de acórdãos (0: sem limite)")
    a.add_argument("--base", default=f"dados/bases/{sigla}.sqlite")
    a = a.parse_args()
    con = base.abrir(a.base)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    feitos = {r[0] for r in con.execute("SELECT chave FROM arquivos")}
    quantos = lambda: con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    hoje, corte = date.today(), date.fromisoformat(max(base.corte(), desde))
    dia = date.fromisoformat(a.semana) if a.semana else hoje
    seg = dia - timedelta(dia.weekday())  # semanas de segunda a domingo
    fim, aviso, completo = time.time() + a.horas * 3600, None, False
    try:
        while True:
            if seg + timedelta(6) < corte or a.maximo and (hoje - seg).days >= RELER and quantos() >= a.maximo:
                completo = not con.execute("SELECT 1 FROM fora WHERE motivo='não vieram'").fetchone()
                break
            if time.time() > fim:
                break
            if a.semana or f"{sigla.lower()}/{seg}" not in feitos or (hoje - seg).days < RELER:
                total, itens = ler_semana(max(seg, corte), min(seg + timedelta(6), hoje))
                gravar_semana(con, sigla, seg, total, itens, converter)
            if a.semana:
                break
            seg -= timedelta(7)
    except Parar as e:
        con.rollback()
        aviso = str(e)
    print(f"{sigla}: {quantos()} acórdãos na base, até {seg}." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 4 if completo else 0
