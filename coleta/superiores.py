"""O que STF e TST têm em comum: a decisão vem em campo próprio e a matéria depende do tribunal."""
import re

import regras
import regras_tj

_VOTACAO = re.compile(r"(?i)\b(?:fal(?:ou|aram)|afirm(?:ou|aram) (?:suspei|impedi)|n[ãa]o (?:participou|participaram|votou|votaram)|ausentes?|impedid[oa]s?|presid[êe]ncia|plen[áa]rio,|(?:primeira|segunda) turma,|sess[ãa]o virtual|bras[íi]lia,)")


def classificar(ementa, decisao, orgao, classe, tribunal):
    """(matéria, resultado). No TST tudo é Trabalho, menos o que é só regra de processo."""
    r = regras.resultado(decisao) if decisao else "nao_identificado"
    r = r if r != "nao_identificado" else regras_tj.resultado(ementa)
    if tribunal == "TST":
        return "Trabalho", r
    crime = re.match(r"(?i)(?:R?HC|AP|INQ|EXT|EP|RVC|PPE)\b", classe)
    return regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else None), r


def so_a_decisao(texto, ementa=""):
    """Tira sustentação oral, ausências e data da sessão: ficam a votação e o resultado."""
    frases = re.split(r"(?<!\bDr\.)(?<!\bDra\.)(?<!\bDrs\.)(?<!\bMin\.)(?<=[.;])\s+(?=[A-ZÀ-Ü])", regras.juntar(texto or ""))
    boas = [f for f in frases if not _VOTACAO.search(f)] or frases[:1]
    d = regras.juntar(" ".join(boas)).lstrip(" ,.;")
    d = re.sub(r"\s+(?:[A-ZÀ-Ü][A-ZÀ-Ü.']*\s+(?:D[AEO]S?\s+)?){2,8}(?:Ministr|Desembargador|Ju[ií]z)\w*.*$", "", d)  # assinatura
    return regras.esconder_na_decisao(re.sub(r",? nos termos do voto d[oa] [^.;]*", "", d), ementa)[:600] if d else None
