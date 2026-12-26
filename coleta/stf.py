"""Coleta os acórdãos do STF na pesquisa pública de jurisprudência, com retomada.

O site só responde a um navegador. Por isso os pedidos passam pelo trawl
(https://github.com/germondai/trawl), que precisa estar rodando em TRAWL (padrão
http://127.0.0.1:8191): ele abre a página da pesquisa e a consulta é feita de dentro dela.

Um pedido por vez, com pausa. Cada semana é conferida com o total que o site informa.

Uso: python3 coleta/stf.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import json
import re
import sys
import time

import base
import coletor
import navegador
import regras
import regras_tj
import superiores
import tjsc
from tjsc import Parar

PAGINA = "https://jurisprudencia.stf.jus.br/pages/search"
PAUSA = 2
POR_PAGINA = 100
CAMPOS = ["id", "titulo", "processo_classe_processual_unificada_classe_sigla", "processo_classe_processual_unificada_extenso", "relator_processo_nome",
          "relator_acordao_nome", "julgamento_data", "publicacao_data", "orgao_julgador", "ementa_texto", "acordao_ata", "partes_lista_texto"]
_SIGILO = re.compile(r"(?i)sob sigilo|segredo de justi[çc]a|em sigilo")
# quem não é pessoa física nas listas de partes do STF
_ENTIDADE = re.compile(r"(?i)\b(?:partido|relator\w*|governador\w*|prefeit\w*|mesa|congresso|senado|confedera\w*|federa\w*|ordem dos|uni[ãa]o|cong[êe]nere|central|movimento|rede|s/a|me|epp|sem representa\w*|n[ãa]o indicad\w*|minist\w*)\b")


def corpo(ini, fim, de):
    return {"query": {"bool": {"filter": [{"term": {"base": "acordaos"}}, {"range": {"julgamento_data": {"gte": str(ini), "lte": str(fim)}}}]}},
            "size": POR_PAGINA, "from": de, "track_total_hits": True, "_source": CAMPOS, "sort": [{"julgamento_data": "desc"}, {"old_seq_sjur": "desc"}]}


def ler_semana(aba, ini, fim):
    itens, total, de = {}, None, 0
    while total is None or de < total:
        d = aba.json("/api/search/search", corpo(ini, fim, de))
        time.sleep(PAUSA)
        achados = d.get("result", {}).get("hits") if isinstance(d, dict) else None
        if not achados:
            raise Parar(f"resposta fora do formato em {ini}: {str(d)[:200]}")
        total = achados["total"]["value"]
        itens.update({h["_source"]["id"]: h["_source"] for h in achados["hits"]})
        de += POR_PAGINA
    return total, list(itens.values())


def pessoas(partes):
    """Nomes de pessoas físicas na lista de partes, sem advogados e procuradores."""
    achadas = re.findall(r"^([^:\n]*?)\s*:\s*([^\n]+)", partes or "", re.M)
    nomes = {re.sub(r"\s+E OUTR[OA].*$", "", n).strip(" .") for papel, n in achadas if not re.match(r"ADV|PROC|DEF|AM\.", papel)}
    return {n for n in nomes if len(n) > 7 and " " in n and not regras._NAO_NOME.search(n) and not _ENTIDADE.search(n)}


def esconder(texto, nomes):
    """O STF informa as partes: primeiro saem esses nomes, depois valem as regras gerais."""
    for n in sorted(nomes, key=len, reverse=True):
        texto = re.sub(r"(?i)(?<!\w)" + r"\s+".join(map(re.escape, n.split())) + r"(?!\w)", "[nome omitido]", texto)
    return regras_tj.esconder(texto)


def converter(s):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ementa = regras.juntar(s.get("ementa_texto") or "")
    if len(ementa) < 30 or not s.get("julgamento_data") or not s.get("titulo"):
        return None, "sem dados"
    relator = tjsc.nome_relator(re.sub(r"\s*\(.*", "", s.get("relator_acordao_nome") or s.get("relator_processo_nome") or ""))
    regras.registrar_julgadores([relator])
    processo, classe, orgao, julgado = s["titulo"], s.get("processo_classe_processual_unificada_classe_sigla") or "", s.get("orgao_julgador") or "", s["julgamento_data"][:10]
    nomes = pessoas(s.get("partes_lista_texto"))
    decisao = superiores.so_a_decisao(s.get("acordao_ata"))
    decisao = esconder(decisao, nomes).replace("[nome omitido]", "[parte]") if decisao else None
    materia, resultado = superiores.classificar(ementa, decisao, orgao, classe, "STF")
    reg = dict(uid="STF-" + s["id"], chave=base.chave("STF", processo, julgado, ementa), tribunal="STF", processo=processo,
               classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=(s.get("publicacao_data") or "")[:10] or None,
               ementa=esconder(regras.sem_rotulo(ementa), nomes), decisao=decisao, materia=materia, resultado=resultado,
               link=f"https://jurisprudencia.stf.jus.br/pages/search/{s['id']}/false", fonte="STF pesquisa pública")
    sigilo = _SIGILO.search(s.get("partes_lista_texto") or "") or _SIGILO.search(ementa[:200])
    return regras.sob_segredo(reg, PAGINA) if sigilo else reg, None


if __name__ == "__main__":
    aba = navegador.Aba("stf", PAGINA)
    sys.exit(coletor.rodar("STF", lambda i, f: ler_semana(aba, i, f), converter, marca="stf-2"))
