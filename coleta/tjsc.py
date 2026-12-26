"""Coleta os acórdãos do TJSC na pesquisa pública antiga, com retomada.

O portal antigo (busca.tjsc.jus.br) parou em outubro de 2025. O novo usa captcha
e não é acessado. Vai do dia mais recente para o mais antigo; cada dia completo
fica anotado, então uma nova execução continua de onde parou.

Lê poucas páginas ao mesmo tempo. Se o site demora a responder, espera mais; se recusa
ou pede verificação, para tudo na hora.

Uso: python3 coleta/tjsc.py [--horas 5] [--maximo 440000] [--dia AAAA-MM-DD] [--base arquivo]
"""
import argparse
import html
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import base
import regras
import regras_tj

URL = "https://busca.tjsc.jus.br/jurisprudencia/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
ULTIMO_DIA = date(2025, 10, 8)
PAUSA = 0.3          # segundos entre uma resposta e o próximo pedido da mesma linha
LINHAS = 6           # páginas lidas ao mesmo tempo; no teste, o portal respondeu no mesmo tempo com 1 e com 6
POR_PAGINA = 50      # máximo aceito pelo portal
MESES = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
CIVIL = ("Família e sucessões", "Consumidor", "Empresarial", "Civil", "Ambiental", "Previdenciário", "Processo civil")
PUBLICO = ("Previdenciário", "Tributário", "Administrativo", "Ambiental", "Processo civil", "Família e sucessões")
COMERCIAL = ("Empresarial", "Consumidor", "Civil", "Processo civil")


class Parar(Exception):
    """O site pediu para parar, ou mudou: não insistir."""


def pedir(dia, pagina, trecho=""):
    br = dia.strftime("%d/%m/%Y")
    corpo = urllib.parse.urlencode({
        "q": f'"{trecho}"' if trecho else "", "only_ementa": "", "frase": "", "excluir": "", "qualquer": "", "prox1": "", "prox2": "", "proxc": "",
        "sort": "dtJulgamento desc", "ps": POR_PAGINA, "busca": "avancada", "pg": pagina, "flapto": 1,
        "datainicial": br, "datafinal": br, "radio_campo": "ementa", "categoria[]": "acordaos", "faceta": "false"}, encoding="cp1252", errors="ignore").encode()
    ped = urllib.request.Request(URL + "buscaajax.do?&categoria=acordaos", corpo, {"User-Agent": AGENTE})
    for espera in (30, 120, 300, None):
        try:
            with urllib.request.urlopen(ped, timeout=90) as r:
                t = r.read().decode("cp1252", "replace")
            if re.search(r"(?i)captcha|verifica..o de seguran", t[:20000]):
                raise Parar("o portal pediu verificação de segurança")
            return t
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Parar(f"o portal recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        time.sleep(espera)


def _campo(bloco, nome):
    m = re.search(r"<strong>" + nome + r":</strong>(.*?)(?:<br|</div)", bloco, re.S)
    return regras.juntar(html.unescape(re.sub(r"<[^>]+>", " ", m[1]))) if m else ""


def _titulo(s):
    """"APELAÇÃO CRIMINAL" e "Apelação Criminal" viram a mesma classe."""
    p = regras.juntar(s).title().split()
    return " ".join(x.lower() if i and x.lower() in {"da", "de", "do", "das", "dos", "e", "em", "com", "a", "à", "ao", "no", "na"} else x
                    for i, x in enumerate(p))


def nome_relator(s):
    """"LUIZ DE BORBA" e "Luiz de Borba" são a mesma pessoa no filtro."""
    s = regras.juntar(s)
    return _titulo(s) if s.isupper() else s


def competencia(orgao):
    o = regras.sem_acento(orgao).lower()
    if "criminal" in o:
        return ("Criminal",)
    return CIVIL if "direito civil" in o else PUBLICO if "publico" in o else COMERCIAL if "comercial" in o else None


def converter(bloco):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    m = re.search(r"<textarea[^>]*>(.*?)</textarea>", bloco, re.S)
    ident = re.search(r"html\.do\?[^\"']*?&(?:amp;)?id=(\d+)&(?:amp;)?categoria=(\w+)", bloco)
    # Família, infância e crimes sexuais: o portal publica a ementa, já sem as partes, mas não abre o inteiro teor.
    # Entram pela ementa, com os nomes escondidos; não há página direta, e o link leva à pesquisa do portal.
    so_ementa = "integra.do?rowid" not in bloco
    if so_ementa:
        ident = re.search(r"abreIntegra\('\d+','(\d+)','(\w+)'", bloco)
    if not m or not ident:
        return None, "sem dados"
    texto = html.unescape(m[1])
    corte = texto.rfind("(TJSC,")
    ementa = regras.juntar(texto[:corte] if corte > 0 else texto)
    quando = re.search(r"\w{3} (\w{3}) (\d\d) [\d:]+ \S+ (\d{4})", _campo(bloco, "Julgado em"))
    numero = re.search(r"\d{7}-\d{2}\.\d{4}\.8\.24\.\d{4}|[\d.\-/]{8,}", _campo(bloco, "Processo"))
    if len(ementa) < 30 or not quando or not numero:
        return None, "sem dados"
    julgado = f"{quando[3]}-{MESES[quando[1]]:02d}-{quando[2]}"
    classe, orgao, relator = _titulo(_campo(bloco, "Classe")), _campo(bloco, r"Org.o Julgador"), nome_relator(_campo(bloco, "Relator"))
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero[0]}"
    return dict(uid="TJSC-" + ident[1], chave=base.chave("TJSC", processo, julgado, ementa), tribunal="TJSC", processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=None,
                ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=None,
                materia=regras_tj.materia(ementa, orgao, classe, competencia(orgao)), resultado=regras_tj.resultado(ementa),
                link=URL if so_ementa else f"{URL}html.do?q=&only_ementa=&frase=&id={ident[1]}&categoria={ident[2]}", fonte="TJSC pesquisa pública"), None


def ler_pagina(dia, pagina, parar, trecho=""):
    """Baixa uma página. Devolve (total do dia, itens da página)."""
    if parar.is_set():
        raise Parar("interrompido porque outro pedido foi recusado")
    antes = time.time()
    t = pedir(dia, pagina, trecho)
    demora = time.time() - antes
    time.sleep(PAUSA if demora < 4 else min(20, demora))  # site lento: espera mais
    m = re.search(r"<b>([\d.]+)</b>\s*resultados? encontrad", t)
    if not m:
        if pagina == 1 and re.search(r"n.o encontrou resultados", t):
            return 0, []
        raise Parar(f"resposta fora do formato em {dia}, página {pagina}")
    return int(m[1].replace(".", "")), re.split(r'<div class="resultados">', t)[1:]


def juntar(dia, primeira, outras):
    """Junta as páginas de um dia. Se faltar algum acórdão, o dia não vale."""
    total, itens = primeira
    for f in outras:
        t, novos = f.result()
        if t != total:
            raise Parar(f"{dia}: o total mudou de {total} para {t} durante a leitura")
        itens = itens + novos
    if len(itens) != total:
        raise Parar(f"{dia}: vieram {len(itens)} de {total}")
    return total, itens


def gravar_dia(con, dia, total, itens):
    """Converte e grava um dia completo. Devolve quantos entraram."""
    motivos, gravados = {}, 0
    for b in itens:
        reg, motivo = converter(b)
        if reg and base.gravar(con, reg):
            gravados += 1
        else:
            motivos[motivo or "repetido"] = motivos.get(motivo or "repetido", 0) + 1
    chave = f"tjsc/{dia}"
    con.execute("DELETE FROM fora WHERE chave=?", (chave,))
    con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", (chave, base.versao(str(total)), total))
    con.executemany("INSERT OR REPLACE INTO fora VALUES(?,?,?)", [(chave, m, q) for m, q in motivos.items()])
    con.commit()
    if total:
        print(dia, total, gravados, motivos or "", flush=True)
    return gravados


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--maximo", type=int, default=440000)  # o que cabe no site grátis, com folga; o mesmo teto está em tribunais.json
    a.add_argument("--linhas", type=int, default=LINHAS)
    a.add_argument("--dia")
    a.add_argument("--base", default="dados/bases/TJSC.sqlite")
    a = a.parse_args()
    con = base.abrir(a.base)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    feitos = {r[0] for r in con.execute("SELECT chave FROM arquivos")}
    # até dezembro de 2026 os acórdãos só com ementa (família, crimes sexuais) eram pulados: esses dias são lidos de novo
    reler = {r[0] for r in con.execute("SELECT chave FROM fora WHERE motivo='segredo' AND n>0 AND chave LIKE 'tjsc/%'")}
    fim, corte = time.time() + a.horas * 3600, date.fromisoformat(base.corte())
    dia = date.fromisoformat(a.dia) if a.dia else ULTIMO_DIA
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    aviso, parar, fila = None, threading.Event(), deque()

    def sair(e):
        nonlocal aviso
        parar.set()
        aviso = aviso or str(e)

    def seguinte():
        """O próximo dia que falta, ou None."""
        nonlocal dia
        while dia >= corte:
            d, dia = dia, (corte if a.dia else dia) - timedelta(1)
            if f"tjsc/{d}" in reler or n < a.maximo and f"tjsc/{d}" not in feitos:
                return d
        return None

    # Primeiro a página 1 de cada dia, que diz o total; depois as outras, repartidas entre as linhas.
    with ThreadPoolExecutor(a.linhas) as grupo:
        abertos = deque()  # dias com a página 1 pedida
        while True:
            while not aviso and len(abertos) + len(fila) < a.linhas * 2 and time.time() < fim and (d := seguinte()):
                abertos.append((d, grupo.submit(ler_pagina, d, 1, parar)))
            if not abertos and not fila:
                break
            try:
                while abertos and (not fila or abertos[0][1].done()) and sum(len(o) for _, _, o in fila) < a.linhas * 8:
                    d, f = abertos.popleft()
                    primeira = f.result()
                    paginas = -(-primeira[0] // POR_PAGINA)
                    fila.append((d, primeira, [grupo.submit(ler_pagina, d, p, parar) for p in range(2, paginas + 1)]))
                d, primeira, outras = fila.popleft()  # grava na ordem, do mais recente para o mais antigo
                gravar_dia(con, d, *juntar(d, primeira, outras))
                n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
            except Parar as e:
                con.rollback()
                sair(e)
    print(f"TJSC: {n} acórdãos na base, até {dia}." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 4 if dia < corte or n >= a.maximo else 0  # 3: o site pediu para parar; 4: terminou ou chegou ao máximo


if __name__ == "__main__":
    sys.exit(main())
