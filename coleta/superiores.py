"""O que STF e TST têm em comum: a decisão vem em campo próprio e a matéria depende do tribunal."""
import re

import regras
import regras_tj

_VOTACAO = re.compile(r"(?i)\b(?:fal(?:ou|aram)|afirm(?:ou|aram) (?:suspei|impedi)|n[ãa]o (?:participou|participaram|votou|votaram)|ausentes?|impedid[oa]s?|presid[êe]ncia|plen[áa]rio,|(?:primeira|segunda) turma,|sess[ãa]o virtual|bras[íi]lia,)")


_NEGOU = re.compile(r"\bneg(?:ou|aram)(?: negou)?(?:-lhes?)? (?:provimento|seguimento)|\bneg(?:ou|aram)-lhes? provimento|\bindefer(?:iu|iram)\b|\bdeneg(?:ou|aram)\b|\bdesprove(?:u|ram)\b")
_ACEITOU = re.compile(r"\b(?:deu|deram|dar|dando)\b[^.;]{0,30}provimento|\bprover\b|\bconced\w+|\bacolh\w+|\bproced(?:ente|encia)\b|\bdefer(?:iu|iram|ir)\b|\breform\w+|\bparcial\w*|\bem parte\b|\bcass\w+|\banul\w+|\brecebe(?:u|ram)\b|\brestabelec\w+")
_NAO_CONHECEU = re.compile(r"\bnao conhece(?:u|ram)\b")


def _reler(decisao):
    """Segunda leitura, só para o que a regra geral não resolveu: "negou provimento ao agravo e majorou os honorários"
    negou. Se o texto traz mais de um desfecho, ou é só o voto antes de um pedido de vista, não decide."""
    d = regras.sem_acento(decisao).lower()
    d = re.sub(r",? (?:vencid[oa]s?|o ministro \w+(?: \w+)? votou)\b[^.;]*", "", d)
    if re.match(r"\W*(?:decisao: ?)?apos o", d) or len(re.findall(r"\bpor (?:unanimidade|maioria)\b", d)) > 1:
        return None
    achou = [r for r, x in (("negou", _NEGOU), ("aceitou", _ACEITOU), ("nao_conheceu", _NAO_CONHECEU)) if x.search(d)]
    return achou[0] if len(achou) == 1 and achou != ["aceitou"] else None


def _sem_consequencia(decisao, tribunal):
    """"Conhecer dos embargos e não os acolher" é negar. No TST, "dar provimento ao agravo e ao recurso
    para julgar improcedente a ação" é aceitar o recurso: a improcedência é o efeito, não outro resultado."""
    d = re.sub(r"(?i)\bn[ãa]o (?:[oa]s?|lhes?) (acolh|prov|conced)", r"não \1", decisao)
    if tribunal == "TST" and re.search(r"(?i)\bprovimento\b", d):
        d = re.sub(r"(?i)(?:\bjulg\w+[^.;]{0,90}? )?\b(?:im)?proced(?:entes?|[êe]ncia)\b", "", d)
    return d


def classificar(ementa, decisao, orgao, classe, tribunal):
    """(matéria, resultado). No TST tudo é Trabalho, menos o que é só regra de processo."""
    decisao = _sem_consequencia(decisao, tribunal) if decisao else decisao
    r = regras.resultado(decisao) if decisao else "nao_identificado"
    if decisao and r in ("outro", "nao_identificado"):
        r = _reler(decisao) or r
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
