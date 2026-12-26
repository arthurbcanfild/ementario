"""Coleta os acórdãos do TJSC na pesquisa pública antiga, devagar e com retomada.

O portal antigo (busca.tjsc.jus.br) parou em outubro de 2025. O novo usa captcha
e não é acessado. Vai do dia mais recente para o mais antigo; cada dia completo
fica anotado, então uma nova execução continua de onde parou.

Uso: python3 coleta/tjsc.py [--horas 5] [--maximo 440000] [--dia AAAA-MM-DD] [--base arquivo]
"""
import argparse
import html
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

import base
import regras
import regras_tj

URL = "https://busca.tjsc.jus.br/jurisprudencia/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
ULTIMO_DIA = date(2025, 10, 8)
PAUSA = 1.0          # segundos, no mínimo, entre uma resposta e o próximo pedido; um pedido por vez
POR_PAGINA = 50      # máximo aceito pelo portal
MESES = {m: i + 1 for i, m in enumerate("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split())}
CIVIL = ("Família e sucessões", "Consumidor", "Empresarial", "Civil", "Ambiental", "Previdenciário", "Processo civil")
PUBLICO = ("Previdenciário", "Tributário", "Administrativo", "Ambiental", "Processo civil", "Família e sucessões")
COMERCIAL = ("Empresarial", "Consumidor", "Civil", "Processo civil")


class Parar(Exception):
    """O site pediu para parar, ou mudou: não insistir."""


def pedir(dia, pagina):
    br = dia.strftime("%d/%m/%Y")
    corpo = urllib.parse.urlencode({
        "q": "", "only_ementa": "", "frase": "", "excluir": "", "qualquer": "", "prox1": "", "prox2": "", "proxc": "",
        "sort": "dtJulgamento desc", "ps": POR_PAGINA, "busca": "avancada", "pg": pagina, "flapto": 1,
        "datainicial": br, "datafinal": br, "radio_campo": "ementa", "categoria[]": "acordaos", "faceta": "false"}).encode()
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


def competencia(orgao):
    o = regras.sem_acento(orgao).lower()
    if "criminal" in o:
        return ("Criminal",)
    return CIVIL if "direito civil" in o else PUBLICO if "publico" in o else COMERCIAL if "comercial" in o else None


def converter(bloco):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    m = re.search(r"<textarea[^>]*>(.*?)</textarea>", bloco, re.S)
    ident = re.search(r"html\.do\?[^\"']*?&(?:amp;)?id=(\d+)&(?:amp;)?categoria=(\w+)", bloco)
    # Processo em segredo de justiça: o próprio portal não abre o inteiro teor.
    if "integra.do?rowid" not in bloco:
        return None, "segredo"
    if not m or not ident:
        return None, "sem dados"
    texto = html.unescape(m[1])
    corte = texto.rfind("(TJSC,")
    ementa = regras.juntar(texto[:corte] if corte > 0 else texto)
    if re.search(r"(?i)segredo de justi[çc]a", ementa[:200]):
        return None, "segredo"
    quando = re.search(r"\w{3} (\w{3}) (\d\d) [\d:]+ \S+ (\d{4})", _campo(bloco, "Julgado em"))
    numero = re.search(r"\d{7}-\d{2}\.\d{4}\.8\.24\.\d{4}|[\d.\-/]{8,}", _campo(bloco, "Processo"))
    if len(ementa) < 30 or not quando or not numero:
        return None, "sem dados"
    julgado = f"{quando[3]}-{MESES[quando[1]]:02d}-{quando[2]}"
    classe, orgao, relator = _titulo(_campo(bloco, "Classe")), _campo(bloco, r"Org.o Julgador"), _campo(bloco, "Relator")
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero[0]}"
    return dict(uid="TJSC-" + ident[1], chave=base.chave("TJSC", processo, julgado, ementa), tribunal="TJSC", processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=None,
                ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=None,
                materia=regras_tj.materia(ementa, orgao, classe, competencia(orgao)), resultado=regras_tj.resultado(ementa),
                link=f"{URL}html.do?q=&only_ementa=&frase=&id={ident[1]}&categoria={ident[2]}", fonte="TJSC pesquisa pública"), None


def ler_dia(con, dia):
    """Baixa e grava um dia inteiro. Devolve (total informado, gravados, motivos)."""
    pagina, total, blocos, motivos, gravados = 1, None, 0, {}, 0
    while True:
        antes = time.time()
        t = pedir(dia, pagina)
        time.sleep(max(PAUSA, min(20, (time.time() - antes) / 2)))  # site lento: espera mais
        m = re.search(r"<b>([\d.]+)</b>\s*resultados? encontrad", t)
        if not m:
            if pagina == 1 and re.search(r"n.o encontrou resultados", t):
                return 0, 0, {}
            raise Parar(f"resposta fora do formato em {dia}, página {pagina}")
        total = int(m[1].replace(".", ""))
        itens = re.split(r'<div class="resultados">', t)[1:]
        blocos += len(itens)
        for b in itens:
            reg, motivo = converter(b)
            if reg and base.gravar(con, reg):
                gravados += 1
            else:
                motivos[motivo or "repetido"] = motivos.get(motivo or "repetido", 0) + 1
        if blocos >= total or not itens:
            if blocos < total:
                raise Parar(f"{dia}: vieram {blocos} de {total}")
            return total, gravados, motivos
        pagina += 1


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--maximo", type=int, default=440000)  # o que cabe no site grátis, com folga; o mesmo teto está em tribunais.json
    a.add_argument("--dia")
    a.add_argument("--base", default="dados/bases/TJSC.sqlite")
    a = a.parse_args()
    con = base.abrir(a.base)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    feitos = {r[0] for r in con.execute("SELECT chave FROM arquivos")}
    fim, corte = time.time() + a.horas * 3600, date.fromisoformat(base.corte())
    dia = date.fromisoformat(a.dia) if a.dia else ULTIMO_DIA
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    aviso = None
    while dia >= corte and time.time() < fim and n < a.maximo:
        chave = f"tjsc/{dia}"
        if chave not in feitos:
            try:
                total, gravados, motivos = ler_dia(con, dia)
            except Parar as e:
                con.rollback()
                aviso = str(e)
                break
            con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", (chave, base.versao(str(total)), total))
            con.executemany("INSERT OR REPLACE INTO fora VALUES(?,?,?)", [(chave, m, q) for m, q in motivos.items()])
            con.commit()
            n += gravados
            if total:
                print(dia, total, gravados, motivos or "", flush=True)
        if a.dia:
            break
        dia -= timedelta(1)
    print(f"TJSC: {n} acórdãos na base, até {dia}." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 4 if dia < corte or n >= a.maximo else 0  # 3: o site pediu para parar; 4: terminou ou chegou ao máximo


if __name__ == "__main__":
    sys.exit(main())
