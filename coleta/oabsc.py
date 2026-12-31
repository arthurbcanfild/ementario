"""OAB/SC: as ementas do Tribunal de Ética e Disciplina, que julga a conduta de quem advoga.

O site publica as partes só pelas iniciais. Aqui nem elas ficam: do cabeçalho saem o número, a turma, a relatoria e a data; iniciais e cidade
são descartadas, porque juntas poderiam apontar a pessoa. "Aceitou" quer dizer que a representação contra o advogado foi julgada procedente.

Uso: python3 coleta/oabsc.py BASE.sqlite [--tudo] [--pasta PASTA]
Lê da decisão mais nova para a mais antiga, uma página por vez, até o começo da janela de cinco anos. Sem --tudo, para na primeira página já conhecida.
--pasta guarda as páginas lidas, e as que já estão lá não são pedidas de novo.
"""
import argparse
import json
import os
import re
import time
import urllib.request

import base
import regras
import regras_tj

VERSAO = 2  # aumentar quando as regras deste arquivo mudarem
SITE = "https://oab-sc.org.br/ted-ementarios"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
PAUSA = 2
MATERIA = "Ética da advocacia"
_MESES = {m: i for i, m in enumerate("janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split(), 1)}


def itens(pagina):
    """As decisões de uma página. O texto longo vem separado, como "$19", com o tamanho em bytes."""
    p = "".join(json.loads(f'"{x}"') for x in re.findall(r'self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)', pagina))
    if '"digests":' not in p:
        raise ValueError("a página da OAB/SC mudou de formato")
    lista, _ = json.JSONDecoder().raw_decode(p, p.index('"digests":') + 10)
    b, textos = p.encode(), {}
    for m in re.finditer(rb"([0-9a-f]{1,3}):T([0-9a-f]+),", b):
        textos.setdefault(m[1].decode(), b[m.end():m.end() + int(m[2], 16)].decode("utf-8", "replace"))
    for x in lista:
        if re.fullmatch(r"\$[0-9a-f]+", x["information"]):
            x["information"] = textos.get(x["information"][1:], "")
    return lista


def data(texto):
    """A última data por extenso: é a da sessão. As outras podem ser de lei ou de fato narrado."""
    achou = re.findall(r"(\d{1,2})\s*[º°]?\s+de\s+([a-zç]+)\s+(?:de\s+)?(20\d\d)", regras.sem_acento(texto).lower())
    for dia, mes, ano in reversed(achou):
        if mes in _MESES and 1 <= int(dia) <= 31:
            return f"{ano}-{_MESES[mes]:02}-{int(dia):02}"
    return None


_ACORDAM = re.compile(r"(?i)\bvistos,?\s+(?:relatad|discutid|e\s+relatad)|\bacordam\s+os\s+integrantes")
_VOTACAO = re.compile(r"(?i)\bpor\s+(?:unanimidade|maioria)(?:\s+de\s+votos)?|\bà\s+unanimidade")


def separar(texto):
    """(relatoria, ementa, votação e resultado, turma, data) de uma decisão."""
    t = re.sub(r"\s+", " ", texto).strip()
    ini = re.search(r"(?i)\bementa\s*[:.\-–]?\s*", t)
    if not ini:
        return None
    cabeca, resto = t[:ini.start()], t[ini.end():]
    # o acórdão começa no último "Vistos": a ementa pode transcrever a fórmula de outro julgado
    cortes = [m.start() for m in _ACORDAM.finditer(resto) if m.start() > 20]
    vistos = [m.start() for m in _ACORDAM.finditer(resto) if m.start() > 20 and m[0].lower().startswith("vistos")]
    fim = (vistos or cortes or [len(resto)])[-1]
    ementa, acordao = resto[:fim].strip(' .“”"\'') + ".", resto[fim:]
    rel = re.search(r"(?i)\brelator(?:a|\(a\))?\s*(?:designad[oa]\s*|p/ ?ac[óo]rd[ãa]o\s*|d[oe]\s+(?:voto|pedido)[\s\-][^:]{3,20})?[:.]?\s*(?:dra?\.?\s+)?([^\W\d_][^:;()\d]{4,60}?)\s*[.,;–-]*\s*(?:ac[óo]rd[ãa]o\b|$)", cabeca)
    turma = re.search(r"(?i)\b(\d{1,2})[ªa°º]\s*turma\b", acordao)
    voto = _VOTACAO.search(acordao)
    decisao = ""
    if voto:
        decisao = re.split(r"(?i),?\s+nos termos d|(?<=[a-zç])\.\s+[A-ZÀ-Ý][a-zà-ÿ]+", acordao[voto.start():], maxsplit=1)[0].strip(" ,.;")
        decisao = decisao[:1].upper() + decisao[1:] + "."
    return rel and " ".join(rel[1].split()), ementa, decisao, turma and f"{int(turma[1])}ª Turma", data(acordao)


_SORTE = [(r, re.compile(p)) for r, p in (
    ("nao_conheceu", r"\bnao (?:se )?(?:conhec|admit)|\bnao conhecimento|\bnega(?:r|do)? seguimento"),
    ("em_parte", r"\bparcialmente|\bem parte\b|\bparcial\b"),
    ("negou", r"\bimproced|\brejei|\bneg(?:a|ar|ado|ou)\b|\bindefer|\bdesprov|\bnao (?:provi|acolh)|\babsolv"),
    ("aceitou", r"\bproced(?:ent|encia)|\bacolh|\bdefer|\bprovi(?:do|mento)|\bexclusao aplicada"),
    ("outro", r"\bprescri|\bdecad|\bnulidade|\bextin|\barquiv|\bdesist|\bacordo\b|\bconcilia|\bdiligencia|\bretorno|\bconhec|\bilegitimidade|\bcomposicao"))]
_PUNIU = re.compile(r"\b(?:pena|penalidade|sancao|condenacao)\b[^.]{0,40}\b(?:suspensao|censura|exclusao|multa|advertencia)|\binfrac(?:ao|oes)[^.]{0,60}\b(?:configurad|caracterizad|comprovad)|\bincorre\b|\bcaracterizacao de infracao")
_NAO_PUNIU = re.compile(r"\bilegitimidade|\bilegitimdade|\bnao (?:configura|caracteriza|comprova|constitu)|\binexist|\binfrac(?:ao|oes) nao\b|\bpreventiva")
_PARCIAL = re.compile(r"\bparcial(?:mente)? proced|\bproced(?:ente|encia),? (?:em parte|parcial)")


def resultado(ementa, decisao):
    """Primeiro o que a turma decidiu; quando ela só escreve "julgar a representação", o fim e o título da ementa."""
    e, d = (regras.sem_acento(x or "").lower() for x in (ementa, decisao))
    r = next((nome for nome, p in _SORTE if p.search(d)), None)
    if r == "aceitou" and _PARCIAL.search(e):
        return "em_parte"
    if r and not (r == "outro" and re.search(r"\bconhec", d)):
        return r
    e = re.sub(r"\b(?:preliminar|prejudicial)[^.]*\.", " ", e)
    if _PARCIAL.search(e):
        return "em_parte"
    # vale a palavra escrita por último: a ementa fecha com a sorte da representação
    vistas = [(m.start(), nome) for nome, p in _SORTE if nome != "em_parte" for m in p.finditer(e)
              if nome in ("nao_conheceu", "outro") or re.match(r"(?:im)?proced", m[0].strip())]
    if vistas:
        fim, ultima = max(vistas)
        # "desistência" é fato narrado quando a pena vem depois dela
        return "aceitou" if ultima == "outro" and re.search(r"\baplic\w+(?: d?[aeo])? (?:pena|penalidade|sancao)\b", e[fim:]) and not _NAO_PUNIU.search(e[fim:]) else ultima
    # sem a palavra "procedente", a pena aplicada ou a infração reconhecida diz o mesmo
    return "aceitou" if _PUNIU.search(e) and not _NAO_PUNIU.search(e) else r or "nao_identificado"


# cabeçalho repetido dentro da ementa ("Repte: A. B. Repdo: C. D.") e assinatura que veio com ela
_CABECALHO = re.compile(r"\bRep(?:(?:te|d[oa])s?\s*:?|resenta(?:nte|d[oa])s?\s*:)\s*(?:(?:[A-ZÀ-Ý]\.?\s*|[Oo]utr[oa]s?\s*|e\s+|,\s*){1,14}(?=Rep|[A-ZÀ-Ý]{3}|$))")
_ASSINATURA = re.compile(r"[A-ZÀ-Ý][\wÀ-ÿ ]{3,30}, \d{1,2}[º°]? de [a-zç]+ de 20\d\d\. [^.]{5,60}, President[ea]\b.*$")


def esconder(ementa):
    ementa = re.sub(r"\b(E\. ?A\. ?)?O\. ?A\. ?B\b\.?", lambda m: "EAOAB" if m[1] else "OAB", ementa)  # a sigla com pontos parece iniciais de pessoa
    ementa = _ASSINATURA.sub("", _CABECALHO.sub("", ementa)).strip()
    ementa = re.sub(r"\b\d{7}-\d\d\.\d{4}\.\d\.\d\d\.\d{4}\b", "[número omitido]", ementa)  # o processo na Justiça levaria ao cliente
    return regras.esconder_no_criminal(regras_tj.esconder(regras._esconder_iniciais(ementa, sempre=True)))


def refazer(ementa, decisao):
    e = esconder(ementa)
    return e, decisao, MATERIA, resultado(e, decisao)


def converter(x):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    partes = separar(x["information"] or "")
    if not partes or len(partes[1]) < 30:
        return None, "sem ementa"
    relator, ementa, decisao, turma, dia = partes
    if not dia:
        return None, "sem data de julgamento"
    if abs(int(dia[:4]) - x["year"]) > 1:
        return None, "data que não combina com o ano do acórdão"
    if dia < base.corte():
        return None, "fora dos cinco anos"
    numero = re.search(r"\d[\d.]*/\d{4}", x["processNumber"])
    classe = "Consulta" if re.search(r"(?i)consulta", x["processNumber"]) else "Representação"
    acordao = f"{int(re.sub(r'[^0-9]', '', x['acordaoNumber']) or 0)}/{x['year']}"
    processo = f"{classe} {numero[0] if numero else x['processNumber']}"
    e, d, m, r = refazer(ementa, decisao)
    return dict(uid=f"OABSC-{x['id']}", chave=base.chave("OABSC", processo + " " + acordao, dia, ementa), tribunal="OABSC", processo=processo, classe=classe,
                orgao=turma or "Tribunal de Ética e Disciplina", relator=relator, julgado=dia, publicado=None, ementa=e, decisao=d or None, materia=m, resultado=r,
                link=f"{SITE}?search={acordao.replace('/', '%2F')}&yearStart={x['year']}&yearEnd={x['year']}", fonte="Ementário do Tribunal de Ética e Disciplina da OAB/SC"), None


def ler(n, pasta=None):
    arq = pasta and os.path.join(pasta, f"{n:03}.html")
    if arq and os.path.exists(arq):
        with open(arq, encoding="utf-8") as f:
            return f.read()
    with urllib.request.urlopen(urllib.request.Request(f"{SITE}?page={n}", headers={"User-Agent": AGENTE}), timeout=60) as r:
        pagina = r.read().decode("utf-8", "replace")
    time.sleep(PAUSA)
    if arq:
        with open(arq, "w", encoding="utf-8") as f:
            f.write(pagina)
    return pagina


def main():
    a = argparse.ArgumentParser()
    a.add_argument("base")
    a.add_argument("--tudo", action="store_true")
    a.add_argument("--pasta")
    a = a.parse_args()
    con = base.abrir(a.base)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    conhecidos, motivos, primeiro_ano, n = {r[0] for r in con.execute("SELECT uid FROM acordaos")}, {}, int(base.corte()[:4]), 1
    while True:
        lista = itens(ler(n, a.pasta))
        if not lista:
            break
        novos = [x for x in lista if f"OABSC-{x['id']}" not in conhecidos]
        for x in lista:
            reg, motivo = converter(x)
            motivo = motivo or (None if base.gravar(con, reg) else "repetido")
            motivos[motivo or "gravado"] = motivos.get(motivo or "gravado", 0) + 1
        con.commit()
        # o ano é o do acórdão, em ordem: passou um ano inteiro da janela, acabou
        if max(x["year"] for x in lista) < primeiro_ano or (not novos and not a.tudo):
            break
        n += 1
    con.execute("DELETE FROM fora")
    con.executemany("INSERT INTO fora VALUES('oabsc',?,?)", [(m, q) for m, q in motivos.items() if m != "gravado"])
    con.commit()
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    print(f"páginas {n}", motivos, "| na base:", con.execute("SELECT count(*) FROM acordaos").fetchone()[0])


if __name__ == "__main__":
    main()
