"""Coleta os acórdãos do TJTO na pesquisa pública, com retomada.

PARADO em 26/12/2026: o site pede verificação contra robôs (AWS WAF, resposta 202 "challenge") até com um pedido por vez. O coletor para
quando ela aparece e não tenta de novo; por isso está fora do agendamento. Só volta com autorização do tribunal ou se a verificação sair.

São cerca de 50 mil por ano, com as turmas recursais. O filtro de datas da página não funciona, mas a caixa de pesquisa aceita o
intervalo de julgamento; a contagem bate com a que a própria página mostra para cada mês. A decisão vem só na ementa.

O site não marca o segredo de justiça, a não ser no nome da classe ("processo originário sigiloso"): esses entram sem número e sem
link. Família, criança e violência doméstica ou sexual passam pela regra de nomes mais dura.

Uso: python3 coleta/tjto.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import html
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

import base
import coletor
import regras
import regras_tj
import tjba
import tjsc
from tjsc import Parar
from trf4 import _FORA_CRIMINAL

SITE = "https://jurisprudencia.tjto.jus.br/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
FILAS = 5
PAUSA = 1
POR_PAGINA = 100
_TOTAL = re.compile(r"Ac[óo]rd[ãa]os\s*(?:<[^>]+>\s*)*\(([\d.]+)\)")
_CITACAO = re.compile(r"\s*\d*\s*\(\s*TJTO\s*,[^()]*(?:\([^()]*\)[^()]*)*julgado em (\d\d)/(\d\d)/(\d{4})(?:, juntado aos autos em (\d\d)/(\d\d)/(\d{4})[^()]*)?\)\s*$")


def pedir(ini, fim, inicio):
    corpo = urllib.parse.urlencode({"q": f"data_julgamento:[{ini}T00:00:00Z TO {fim}T23:59:59Z]", "start": inicio, "rows": POR_PAGINA, "type_minuta_selected": 1, "tip_criterio_data": "DESC"}).encode()
    ped = urllib.request.Request(SITE + "consulta.php", corpo, {"User-Agent": AGENTE})
    for espera in (15, 60, 240, None):
        try:
            with urllib.request.urlopen(ped, timeout=90) as r:
                if r.status == 202 or r.headers.get("x-amzn-waf-action"):
                    raise Parar("o site pediu verificação contra robôs")
                pagina = r.read().decode("utf-8", "replace")
            if (m := _TOTAL.search(pagina)) and "</html>" in pagina[-300:].lower():
                return int(m[1].replace(".", "")), partes(pagina)
            erro = "resposta fora do formato"
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def limpo(t):
    return regras.juntar(html.unescape(re.sub(r"<[^>]+>", " ", t)))


def partes(pagina):
    """Os acórdãos da página: {id, numero, ementa e os campos da tabela}."""
    itens = []
    for bloco in pagina.split('<div class="panel-heading panel_doc">')[1:]:
        ident, numero = re.search(r'data-id="(\w+)"', bloco), re.search(r"setcopiarConteudo\('([^']+)'", bloco)
        texto = re.search(r'class="content_ementa"[^>]*>(.*?)</div>', bloco, re.S)
        campos = {limpo(a): limpo(b) for a, b in re.findall(r"<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*</tr>", bloco, re.S)}
        itens.append({"id": ident and ident[1], "numero": numero and numero[1], "ementa": limpo(texto[1]) if texto else "", **campos})
    return itens


def ler(ini, fim, itens):
    total, inicio = None, 0
    while total is None or inicio < total:
        total, novos = pedir(ini, fim, inicio)
        time.sleep(PAUSA)
        itens.update({r["id"]: r for r in novos})
        inicio += POR_PAGINA
    return total


def ler_semana(ini, fim):
    """Se a ordem mudar entre uma página e outra e faltar algum, lê de novo dia por dia."""
    itens = {}
    total, d = ler(ini, fim, itens), ini
    while len(itens) < total and d <= fim:
        ler(d, d, itens)
        d += timedelta(1)
    return total, list(itens.values())


def dia(t):
    m = re.fullmatch(r"(\d\d)/(\d\d)/(\d{4})", t or "")
    return f"{m[3]}-{m[2]}-{m[1]}" if m else None


def classificar(ementa, decisao, orgao, classe):
    crime = re.search(r"(?i)criminal|penal|habeas corpus(?! c[íi]vel)|sentido estrito|jurisdi[çc][ãa]o|nulidade", f"{orgao} {classe}")
    return regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else _FORA_CRIMINAL), regras_tj.resultado(ementa)


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    julgado, numero, bruta = dia(r.get("Data Julgamento")), r.get("numero") or "", r.get("Classe") or ""
    ementa = regras.sem_rotulo(re.sub(r"^RE(?=REMENTA)", "", r["ementa"]))
    citacao = _CITACAO.search(ementa)
    ementa = _CITACAO.sub("", ementa).strip()
    if len(ementa) < 30 or not julgado or not numero or not r.get("id"):
        return None, "sem dados"
    classe = regras.juntar(re.sub(r"\((?:PROCESSO|DISTRIBUI)[^)]*\)", "", bruta, flags=re.I))
    classe = tjba.titulo(classe) if classe.isupper() else classe
    orgao, relator = tjba.titulo(r.get("Competência") or ""), tjsc.nome_relator((r.get("Relator") or "").upper())
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero}".strip()
    materia, resultado = classificar(ementa, None, orgao, classe)
    reg = dict(uid="TJTO-" + r["id"], chave=base.chave("TJTO", processo, julgado, ementa), tribunal="TJTO", processo=processo, classe=classe, orgao=orgao, relator=relator,
               julgado=julgado, publicado=f"{citacao[6]}-{citacao[5]}-{citacao[4]}" if citacao and citacao[4] else None, ementa=tjba.esconder(regras_tj.esconder(ementa), None, materia)[0],
               decisao=None, materia=materia, resultado=resultado, link=f"{SITE}viewFileDoc.php?uuid={r['id']}", fonte="TJTO pesquisa pública")
    sigilo = re.search(r"(?i)sigilos|segredo", bruta) or tjba.diz_sigilo(ementa)
    return regras.sob_segredo(reg, SITE) if sigilo else reg, None


if __name__ == "__main__":
    sys.exit(coletor.rodar("TJTO", ler_semana, converter, filas=FILAS))
