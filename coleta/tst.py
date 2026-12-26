"""Coleta os acórdãos do TST na pesquisa pública de jurisprudência, com retomada.

São cerca de 743 mil acórdãos em cinco anos; por isso, uma base por ano (TST-2026).

Até três semanas ao mesmo tempo, cada uma com um pedido por vez e pausa. Cada semana é conferida com o total que o site informa.

Uso: python3 coleta/tst.py --ano 2026 [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request

import base
import coletor
import regras
import regras_tj
import superiores
import tjsc
from tjsc import Parar

API = "https://jurisprudencia-backend.tst.jus.br/rest/pesquisa-textual"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
ORGAOS = [69, 74, 79, 84, 89, 516, 517, 518, 53, 58, 519, 47, 360, 41, 364, 405]  # todos os da lista do site
PAUSA = 2
POR_PAGINA = 500


def pedir(ini, fim, de, orgaos):
    corpo = {"ou": "", "e": "", "termoExato": "", "naoContem": "", "ementa": "", "dispositivo": "",
             "numeracaoUnica": {"numero": "", "digito": "", "ano": "", "orgao": "5", "tribunal": "", "vara": ""},
             "orgaosJudicantes": orgaos, "ministros": [], "convocados": [], "classesProcessuais": [], "codigosClassesPrecedentes": [], "indicadores": [],
             "assuntos": [], "tipos": ["ACORDAO"], "orgao": "TST", "publicacaoInicial": "", "publicacaoFinal": "", "julgamentoInicial": str(ini), "julgamentoFinal": str(fim)}
    ped = urllib.request.Request(f"{API}/{de}/{POR_PAGINA}", json.dumps(corpo).encode(), {"Content-Type": "application/json", "User-Agent": AGENTE})
    for espera in (15, 60, 240, None):
        try:
            with urllib.request.urlopen(ped, timeout=120) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def ler_semana(ini, fim):
    """Entre uma página e outra o site muda a ordem dos empates, repete uns e pula outros: lê de novo até completar."""
    total, itens = ler(ini, fim, [], {})
    for orgao in ORGAOS * 2:
        if len(itens) >= total:
            break
        ler(ini, fim, [orgao], itens)
    return total, list(itens.values())


def ler(ini, fim, orgaos, itens):
    total, de = None, 1
    while total is None or de <= total:
        d = pedir(ini, fim, de, orgaos)
        time.sleep(PAUSA)
        if "totalRegistros" not in d:
            raise Parar(f"resposta fora do formato em {ini}")
        total = d["totalRegistros"]
        itens.update({x["registro"]["id"]: x["registro"] for x in d.get("registros") or []})
        de += POR_PAGINA
    return total, itens


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ementa, julgado, num = regras.juntar(r.get("ementa") or ""), r.get("dtaJulgamento"), r.get("numFormatado") or ""
    if re.search(r"(?i)segredo de justi[çc]a", ementa[:200] + num):
        return None, "segredo"
    if len(ementa) < 30 or not julgado or not num:
        return None, "sem dados"
    classe, _, numero = num.rpartition(" - ")
    processo = f"{classe} {numero}".strip()
    relator, orgao = tjsc.nome_relator((r.get("nomRelatorSemTratamento") or r.get("nomRelator") or "").upper()), (r.get("orgaoJudicante") or {}).get("descricao") or ""
    regras.registrar_julgadores([relator])
    decisao = superiores.so_a_decisao(r.get("dispositivo"))
    materia, resultado = superiores.classificar(ementa, decisao, orgao, classe, "TST")
    return dict(uid="TST-" + r["id"], chave=base.chave("TST", processo, julgado, ementa), tribunal="TST", processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=r.get("dtaPublicacao"),
                ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=decisao, materia=materia, resultado=resultado,
                link=f"https://jurisprudencia.tst.jus.br/#{r['id']}", fonte="TST pesquisa pública"), None


if __name__ == "__main__":
    sys.exit(coletor.rodar("TST", ler_semana, converter, marca="tst-todos", por_ano=True, filas=3))
