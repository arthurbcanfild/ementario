"""Coleta os acórdãos do TJRR na pesquisa pública, com retomada.

São cerca de 8 mil por ano. O site guarda a pesquisa na sessão: cada semana abre a sua e segue as páginas de 30 em 30. Ele marca quais
correm em segredo de justiça: entram sem número e sem link. Não há endereço próprio por acórdão, então o link é o da pesquisa.

Uso: python3 coleta/tjrr.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import hashlib
import html
import http.cookiejar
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
import tjto
from tjsc import Parar

SITE = "https://jurisprudencia.tjrr.jus.br/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
FILAS = 3
PAUSA = 1
POR_PAGINA = 30      # o maior que o site oferece
_ESTADO = re.compile(r'ViewState"[^>]*value="([^"]+)')
_TABELA = re.compile(r'id:"(formPesquisa:\w+:dataTablePesquisa)",paginator.*?rowCount:(\d+)')


def abrir(sessao, url, campos=None):
    dados = urllib.parse.urlencode(campos).encode() if campos else None
    with sessao.open(url, dados, timeout=90) as r:
        return r.read().decode("utf-8", "replace")


def pesquisar(ini, fim):
    sessao = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    sessao.addheaders = [("User-Agent", AGENTE)]
    p = abrir(sessao, SITE)
    acao, estado, termo, botao = (re.search(e, p) for e in (r'<form id="menuinicial"[^>]*action="([^"]+)', _ESTADO, r'<input name="([^"]+)"[^>]*id="consultaAtual"', r'<button type="submit" name="([^"]+)"'))
    if not (acao and estado and termo and botao):
        raise ValueError("a página de pesquisa mudou de formato")
    time.sleep(PAUSA)
    r = abrir(sessao, urllib.parse.urljoin(SITE, html.unescape(acao[1])), {
        "menuinicial": "menuinicial", "javax.faces.ViewState": html.unescape(estado[1]), termo[1]: "", botao[1]: "", "menuinicial:tipoProcedimento": "JULGAMENTO", "menuinicial:tipoClasseList": "0",
        "menuinicial:datainicial_input": f"{ini:%d/%m/%Y}", "menuinicial:datafinal_input": f"{fim:%d/%m/%Y}"})
    total, tabela, estado = re.search(r"AC[ÓO]RD[ÃA]OS \((\d+)\)", html.unescape(r)), _TABELA.search(r), _ESTADO.search(r)
    if not total and re.search(r"(?i)nenhum (?:registro|resultado|documento)|n[ãa]o (?:foi|foram) encontrad", html.unescape(r)):
        return 0, []
    if not total or not estado or (int(total[1]) and not tabela):
        raise ValueError("resposta fora do formato")
    total, itens = int(total[1]), []
    for inicio in range(0, total, POR_PAGINA):
        t = tabela[1]
        time.sleep(PAUSA)
        pagina = abrir(sessao, SITE + "index.xhtml", {
            "javax.faces.partial.ajax": "true", "javax.faces.source": t, "javax.faces.partial.execute": t, "javax.faces.partial.render": t, t: t, t + "_pagination": "true", t + "_first": inicio,
            t + "_rows": POR_PAGINA, t + "_skipChildren": "true", t + "_encodeFeature": "true", "formPesquisa": "formPesquisa", "javax.faces.ViewState": html.unescape(estado[1])})
        novos = partes(pagina)
        if not novos:
            raise ValueError("página vazia no meio da pesquisa")
        itens += novos
    return total, itens


def partes(pagina):
    itens = []
    for bloco in pagina.split('<div class="tituloDocumento">')[1:]:
        campos = {tjto.limpo(a).rstrip(": "): b for a, b in re.findall(r'<div class="docTitulo">(.*?)</div>\s*<div class="docTexto"[^>]*>(.*?)</div>', bloco, re.S)}
        processo = [x for x in (tjto.limpo(x) for x in re.split(r"<br\s*/?>", campos.get("PROCESSO", ""))) if x]
        itens.append({"classe": processo[0] if processo else "", "numero": next((x for x in processo[1:] if re.fullmatch(r"[\d.-]+", x)), ""), "segredo": "segredoJustica" in bloco,
                      "relator": tjto.limpo(campos.get("RELATOR") or campos.get("RELATORA") or ""), "orgao": tjto.limpo(campos.get("ÓRGÃO JULGADOR", "")),
                      "julgado": tjto.limpo(campos.get("DATA DO JULGAMENTO", "")), "publicado": tjto.limpo(campos.get("DATA DA PUBLICAÇÃO", "")), "ementa": tjto.limpo(campos.get("EMENTA", ""))})
    return itens


def ler(ini, fim, vistos):
    """Soma a `vistos` o que a pesquisa trouxer; devolve o total do site e quantas linhas vieram."""
    for espera in (15, 60, 240, None):
        try:
            total, lista = pesquisar(ini, fim)
            break
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)
    for r in lista:
        r["uid"] = hashlib.sha256("|".join((r["numero"], r["julgado"], r["classe"], r["ementa"])).encode()).hexdigest()[:24]
        vistos[r["uid"]] = r
    return total, len(lista)


def ler_semana(ini, fim):
    """O site às vezes muda a ordem entre uma página e outra: repete uns e pula outros. Se algum se repetiu, lê de novo dia por dia, até três vezes."""
    vistos = {}
    total, vieram = ler(ini, fim, vistos)
    for _ in range(3):
        antes, d = len(vistos), ini
        while len(vistos) < total and d <= fim:
            ler(d, d, vistos)
            d += timedelta(1)
        if len(vistos) >= total or len(vistos) == antes:
            break
    return total, [*vistos.values(), *[None] * max(0, vieram - len(vistos))]


def numero_cnj(n):
    m = re.fullmatch(r"(\d{7})(\d\d)(\d{4})(\d)(\d\d)(\d{4})", n)
    return "{}-{}.{}.{}.{}.{}".format(*m.groups()) if m else n


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    if r is None:
        return None, "repetido no site"
    julgado, ementa = tjto.dia(r["julgado"]), regras.sem_rotulo(r["ementa"])
    if len(ementa) < 30 or not julgado or not r["numero"]:
        return None, "sem dados"
    classe, orgao, relator = re.sub(r"^\S{1,12} - ", "", r["classe"]), r["orgao"], tjsc.nome_relator(r["relator"].upper())
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero_cnj(r['numero'])}".strip()
    materia, resultado = tjto.classificar(ementa, None, orgao, classe)
    reg = dict(uid="TJRR-" + r["uid"], chave=base.chave("TJRR", processo, julgado, ementa), tribunal="TJRR", processo=processo, classe=classe, orgao=orgao, relator=relator, julgado=julgado,
               publicado=tjto.dia(r["publicado"]), ementa=tjba.esconder(regras_tj.esconder(ementa), None, materia)[0], decisao=None, materia=materia, resultado=resultado, link=SITE, fonte="TJRR pesquisa pública")
    return regras.sob_segredo(reg, SITE) if r["segredo"] or tjba.diz_sigilo(ementa) else reg, None


if __name__ == "__main__":
    sys.exit(coletor.rodar("TJRR", ler_semana, converter, marca="tjrr-2", filas=FILAS))
