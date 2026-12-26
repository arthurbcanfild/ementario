"""Coleta os acórdãos do TJDFT na pesquisa pública (JurisDF), com retomada.

São cerca de 540 mil em cinco anos, com as turmas recursais. O site marca quais correm em segredo
de justiça (cerca de 10%) e publica só a ementa deles: são lidos depois, à parte, e entram sem número e sem link.

Até oito semanas ao mesmo tempo, cada uma com um pedido por vez e pausa. Cada semana é conferida com o total que o site informa.

Uso: python3 coleta/tjdft.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import timedelta

import base
import coletor
import regras
import regras_tj
import tjsc
from tjsc import Parar
from trf4 import _FORA_CRIMINAL

API = "https://jurisdf.tjdft.jus.br/api/v1/pesquisa"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
PESQUISA = "https://jurisdf.tjdft.jus.br/"
FILAS = 8
PAUSA = 1
POR_PAGINA = 40      # máximo aceito pelo site
# A pesquisa devolve só o código da classe (tabela do CNJ). Nomes conferidos no filtro do próprio site em 26/12/2026.
CLASSES = {
    198: "Apelação Cível", 202: "Agravo de Instrumento", 1689: "Embargos de Declaração Cível", 417: "Apelação Criminal",
    460: "Recurso Inominado Cível", 413: "Agravo de Execução Penal", 1208: "Agravo Interno Cível", 307: "Habeas Corpus Criminal",
    420: "Embargos de Declaração Criminal", 221: "Conflito de Competência Cível", 426: "Recurso em Sentido Estrito",
    1728: "Apelação / Remessa Necessária", 325: "Conflito de Jurisdição", 12394: "Revisão Criminal", 120: "Mandado de Segurança Cível",
    199: "Remessa Necessária Cível", 12122: "Reclamação Criminal", 206: "Agravo Regimental Cível", 1729: "Agravo Interno Criminal",
    427: "Remessa Necessária Criminal", 421: "Embargos Infringentes e de Nulidade", 47: "Ação Rescisória", 1269: "Habeas Corpus Cível",
    212: "Recurso Extraordinário", 12375: "Reclamação", 1710: "Mandado de Segurança Criminal", 213: "Recurso Especial",
    204: "Agravo de Instrumento em Recurso Extraordinário", 1727: "Petição Criminal", 95: "Direta de Inconstitucionalidade",
    1299: "Recurso Administrativo", 118: "Mandado de Injunção", 12085: "Incidente de Resolução de Demandas Repetitivas", 418: "Carta Testemunhável",
    1298: "Processo Administrativo", 11955: "Cautelar Inominada Criminal", 1711: "Agravo de Instrumento em Recurso Especial",
    12357: "Pedido de Efeito Suspensivo à Apelação", 12081: "Incidente de Suspeição Cível", 241: "Petição Cível", 318: "Exceção de Suspeição",
    216: "Incidente de Arguição de Inconstitucionalidade Cível", 11035: "Representação p/ Declaração de Indignidade/Incompatibilidade",
    988: "Dissídio Coletivo de Greve", 457: "Pedido de Uniformização de Interpretação de Lei Cível", 432: "Desaforamento de Julgamento",
    119: "Mandado de Segurança Coletivo", 46: "Restauração de Autos"}


def pedir(ini, fim, pagina, segredo=False):
    corpo = {"query": "", "pagina": pagina, "tamanho": POR_PAGINA, "termosAcessorios": [
        {"campo": "base", "valor": "acordaos"}, {"campo": "segredoJustica", "valor": str(segredo).lower()},
        {"campo": "dataJulgamento", "valor": f"entre {ini} e {fim}"}]}
    ped = urllib.request.Request(API, json.dumps(corpo).encode(), {"Content-Type": "application/json", "User-Agent": AGENTE})
    for espera in (15, 60, 240, None):
        try:
            with urllib.request.urlopen(ped, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def ler(ini, fim, itens, segredo=False):
    total, pagina = None, 0
    while total is None or pagina * POR_PAGINA < total:
        d = pedir(ini, fim, pagina, segredo)
        time.sleep(PAUSA)
        if "hits" not in d or "registros" not in d:
            raise Parar(f"resposta fora do formato em {ini}")
        total = d["hits"]["value"]
        itens.update({r["uuid"]: r for r in d["registros"]})
        pagina += 1
    return total


def ler_semana(ini, fim, segredo=False):
    """Se a ordem mudar entre uma página e outra e faltar algum, lê de novo dia por dia."""
    itens = {}
    total = ler(ini, fim, itens, segredo)
    dia = ini
    while len(itens) < total and dia <= fim:
        ler(dia, dia, itens, segredo)
        dia += timedelta(1)
    return total, list(itens.values())


def titulo(s):
    """"1ª TURMA CÍVEL" -> "1ª Turma Cível"."""
    return re.sub(r"(?<=\s)(?:De|Da|Do|Das|Dos|E)(?=\s)", lambda m: m[0].lower(), " ".join(p.capitalize() for p in (s or "").split()))


def classificar(ementa, decisao, orgao, classe):
    crime = re.search(r"(?i)criminal|penal|jurisdi[çc][ãa]o|habeas corpus criminal|sentido estrito|nulidade", f"{orgao} {classe}")
    # o site escreve no particípio: "CONHECIDO. PROVIDO. UNÂNIME", "RECURSO CONHECIDO E DESPROVIDO. MAIORIA"
    d = re.sub(r"(?i)[\s.,;]*\b(?:un[âa]nime|(?:por )?maioria|decis[ãa]o un[âa]nime|un[âa]nimidade)\b.*$", "", decisao or "")
    d = re.sub(r"(?i)\b(conhecid[oa]s?)\.\s+", r"\1 e ", d)
    if re.search(r"(?i)prov", d):  # "NEGAR PROVIMENTO AO AGRAVO DE INSTRUMENTO, JULGAR PREJUDICADO O AGRAVO INTERNO": vale o recurso principal
        d = re.sub(r"(?i)[\s,;.]*\b(?:e )?(?:(?:julgar |declarar )?prejudicad[oa]s? os? agravos? internos?|agravos? internos? (?:julgados? )?prejudicados?)\b", "", d)
    if re.search(r"(?i)(?<!não )\bprovid", d) and re.search(r"(?i)desprovid|improvid|não provid", d):
        return regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else _FORA_CRIMINAL), "outro"     # um recurso sim, outro não
    r = d and (regras.resultado_ementa("Recurso " + d) or regras.resultado(d)) or "nao_identificado"
    return (regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else _FORA_CRIMINAL),
            r if r != "nao_identificado" else regras_tj.resultado(ementa))


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ementa, julgado, numero = regras.juntar(r.get("ementa") or ""), (r.get("dataJulgamento") or "")[:10], r.get("processo") or ""
    if len(ementa) < 30 or not julgado or not numero:
        return None, "sem dados"
    classe, orgao = CLASSES.get(r.get("codigoClasseCnj"), ""), titulo(r.get("descricaoOrgaoJulgador"))
    relator = tjsc.nome_relator((r.get("nomeRelatorDesignado") or r.get("nomeRelator") or "").upper())
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero}".strip()
    decisao = regras.esconder_na_decisao(regras.juntar(r["decisao"])) if r.get("decisao") else None
    materia, resultado = classificar(ementa, decisao, orgao, classe)
    reg = dict(uid="TJDFT-" + r["uuid"], chave=base.chave("TJDFT", processo, julgado, ementa), tribunal="TJDFT", processo=processo,
               classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=(r.get("dataPublicacao") or "")[:10] or None,
               ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=decisao, materia=materia, resultado=resultado,
               link=f"https://jurisdf.tjdft.jus.br/acordaos/{r['identificador']}/inteiro-teor/{r['uuid']}", fonte="TJDFT JurisDF")
    # sem a marca, na dúvida, vale como segredo
    return reg if r.get("segredoJustica") is False else regras.sob_segredo(reg, PESQUISA), None


if __name__ == "__main__":
    fim = coletor.rodar("TJDFT", ler_semana, converter, filas=FILAS)
    if fim == 4:
        fim = coletor.rodar("TJDFT", lambda i, f: ler_semana(i, f, True), converter, marca="tjdft-segredo", filas=FILAS)
    sys.exit(fim)
