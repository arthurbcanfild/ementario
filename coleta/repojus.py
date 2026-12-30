"""Importa os acórdãos de vários tribunais da RepoJus (André Badini, CC BY 4.0, huggingface.co/datasets/andrebadini/repojus).

Do inteiro teor saem a ementa, a decisão e os nomes das partes, usados só para escondê-las. O inteiro teor não é guardado.
O que muda de um tribunal para outro fica em TRIBUNAIS e em separar(). TJMS e TJMT têm importador próprio e usam daqui só refazer().
As cidades de cidades.json são as do IBGE.

Uso: python3 coleta/repojus.py SIGLA BASE.sqlite ARQUIVO.parquet [...]     (precisa de: pip install duckdb)
"""
import collections
import datetime
import functools
import json
import multiprocessing
import pathlib
import re
import sys

import base
import regras
import regras_tj
import tjba
import tjms_repojus
import tjmt_repojus
import tjsc
from tjmt_repojus import colar_letra, depois_do_titulo, sem_cabecalho

VERSAO = 1  # muda quando mudam as regras de nomes daqui: as bases se refazem
# pagina: a pesquisa do tribunal, para quando a fonte não dá um link que abra a decisão no navegador; abre: começo do link que abre
TRIBUNAIS = {
    "TJMT": dict(uf="MT", estado="mato grosso", pagina=tjmt_repojus.SITE),
    "TJCE": dict(uf="CE", estado="ceará", pagina="https://sjuris.tjce.jus.br/"),
    "TJPE": dict(uf="PE", estado="pernambuco", pagina="https://consultajurisprudencia.app.tjpe.jus.br/"),
    "TJRO": dict(uf="RO", estado="rondônia", pagina="https://juris.tjro.jus.br/"),
    "TJRN": dict(uf="RN", estado="rio grande do norte", pagina="https://jurisprudencia.tjrn.jus.br/"),
    "TJES": dict(uf="ES", estado="espírito santo", pagina="https://sistemas.tjes.jus.br/consulta-jurisprudencia/"),
    "TJPA": dict(uf="PA", estado="pará", pagina="https://jurisprudencia.tjpa.jus.br/", abre="https://jurisprudencia.tjpa.jus.br/documento/"),
    "TJPI": dict(uf="PI", estado="piauí", pagina="https://jurisprudencia.tjpi.jus.br/", abre="https://jurisprudencia.tjpi.jus.br/jurisprudences/"),
    "TJAC": dict(uf="AC", estado="acre", pagina="https://esaj.tjac.jus.br/cjsg/consultaCompleta.do", abre="https://esaj.tjac.jus.br/cposg5/show.do?"),
}
_CIDADES = json.loads((pathlib.Path(__file__).parent / "cidades.json").read_text("utf-8"))
_EMENTA = re.compile(r"(?m)^[ \t]*(?:E ?M ?E ?N ?T ?A|Ementa)\b[ \t]*(?:[:.–-]+|(?=\n))|\bEMENTA[ \t]*[:–-]")
_ACORDAO = r"(?:A ?C ?[ÓO] ?R ?D ?[ÃA] ?O|Ac[óo]rd[ãa]o)"
_VOTO = r"(?:R ?E ?L ?A ?T ?[ÓO] ?R ?I ?O|Relat[óo]rio|V ?O ?T ?O|Voto(?: vencedor| do relator)?)"
_FIM = re.compile(rf"(?m)^[ \t]*(?:{_ACORDAO}|{_VOTO})[ \t]*(?:\(\d+\)[ \t]*)?(?::|$)|^[ \t]*(?:ACORDAM|Acordam|A ?C ?O ?R ?D ?A ?M)\b|\b(?:Vistos|VISTOS),? (?:e )?(?:relatad|discutid|RELATAD|DISCUTID)|^[ \t]*Proclama[çc][ãa]o da decis[ãa]o|^[ \t]*\(?(?:Local e data|Fortaleza|Recife)\b[^\n]{0,50}(?:data|20\d\d|sistema|digital|eletr[ôo]nica)|^[ \t]*(?:Magistrados: \[|Des(?:embargador|embargadora|\.|ª)\.? .{5,60}\n\s*Relator)")
_COMECO_DO_VOTO = re.compile(rf"(?m)^[ \t]*{_VOTO}[ \t]*(?::|$)")
_SO_ACORDAO = re.compile(rf"\s*(?:{_ACORDAO}|ACORDAM|Acordam|Vistos|VISTOS)")
# o PJe do Ceará abre com as seções vazias e, só depois, o documento inteiro
_VAZIAS = re.compile(rf"EMENTA:\s*{_ACORDAO}:\s*(.{{0,1500}}?)\s*RELAT[ÓO]RIO:\s*VOTO:", re.S)
_PROCLAMACAO = re.compile(r"(?s)Proclama[çc][ãa]o da decis[ãa]o:\s*(.{4,1500}?)\s*(?:\n\s*Magistrados:|\Z)")
_PARTE = re.compile(r"(?im)^[ \t]*(?:autora?(?:es)?|r[ée]u?s?|v[íi]tima|menor|representantes?|representad[oa]s?|curatelad[oa]|interditand[oa]|interessad[oa]s?|terceir[oa] interessad[oa]|recorrente|recorrid[oa]|apelante|apelad[oa]|agravante|agravad[oa]|embargante|embargad[oa]|paciente|impetrante|requerente|requerid[oa]|suscitante|suscitad[oa])(?: ?\(\w+\))?s?[ \t]*:[ \t]*\n?[ \t]*([^\n]{5,400})")
# rodapé e cabeçalho que o e-SAJ do Acre repete no meio do texto, a cada página
_PAGINA = re.compile(r"Para conferir o original, acesse o site[^\n]*\n(?:Este documento é cópia[^\n]*\n?)?(?:\s*fls\. ?\d+[ \t]*\n?)?(?:\s*PODER JUDICIÁRIO DO ESTADO DO ACRE\s*\n[^\n]*\n\s*\d+\s*\n\s*Endereço:[\s\S]{0,260}?Autos n\.º [\d.-]+[ \t]*\n?)?")
_POLO = re.compile(r"(?i)\n\s*(?:polo (?:ativo|passivo)|autora?|r[ée]us?)\s*:?\s*\n([^\n:]{4,300})")
# "VOTO SERVINDO COMO EMENTA": o Espírito Santo não escreveu ementa
_ASSINATURA = re.compile(r"(?<=[.;”\")])\s*(?:Vit[óo]ria|Porto Velho|Rio Branco|Bel[ée]m|Natal|Teresina|Fortaleza|Recife)(?:\s*[/(–-]+\s*[A-Za-zÀ-ÿ]+\)?)?,? (?:data |\d{1,2}º? de \w+ de 20\d\d|\d\d/\d\d/20\d\d)[^\n]{0,160}$")
_SEM_EMENTA = re.compile(r"(?i)^\W*(?:o )?(?:voto|ac[óo]rd[ãa]o|s[úu]mula)[^.]{0,40}\b(?:como|de) (?:ementa|ac[óo]rd[ãa]o)|^\W*(?:ementa )?(?:dispensad|n[ãa]o h[áa] ementa)")
_DECISAO_ES = re.compile(r"\nAC[ÓO]RD[ÃA]O\s*\n\s*Decis[ãa]o\s*:\s*([\s\S]{8,700}?)\s*(?:\n\s*[ÓO]rg[ãa]o julgador vencedor|\n\s*_{5}|\n\s*VOTOS? )")
_DECISAO_RO = re.compile(r"na conformidade da ata [\s\S]{0,160}?(?:\bem,|seguinte decis[ãa]o:)\s*[“\"]?\s*([\s\S]{8,500}?)[”\"]?\s*\.?\s*(?:\.\s*)?(?:\n\s*Porto Velho|\bNOS TERMOS DO VOTO|\Z)")
_DECISAO_AC = re.compile(r"[“\"]\s*((?:DECID|ACORDA)[^”\"]{20,900})[”\"]")
_RUIM = re.compile(r"(?i)\b[ée] o (?:breve |sucinto |suficiente |necess[áa]rio )?relat[óo]rio\s*[.,;:]|\b[ée] como voto\b|\binclua-se em pauta\b")
_ORGAO = re.compile(r"(?m)^[ \t]*((?:\d+ª|Primeira|Segunda|Terceira|Quarta|Quinta) [^\n]{0,25}?(?:C[âa]mara|Turma|Se[çc][ãa]o)[^\n]{0,50}?)(?: - [A-Z][\wà-ÿ ]{3,30})?[ \t]*$", re.I)
_PREFIXO_ATA = re.compile(r"(?is)^.*?\bacord(?:am|a|ou|aram)\b.{0,400}?(?=\b(?:por (?:unanimidade|maioria|vota[çc][ãa]o)|[àa] unanimidade|em (?:conhecer|n[ãa]o conhecer|negar|dar|rejeitar|acolher|julgar|denegar|conceder)|pel[oa]))")


@functools.lru_cache(None)
def _lugares(sigla):
    t = TRIBUNAIS[sigla]
    nomes = "|".join(map(tjmt_repojus._padrao, sorted(_CIDADES[t["uf"]], key=len, reverse=True)))
    return re.compile(rf"(?i)\b(?:estado|justi[çc]a|governo) d[eoa] {tjmt_repojus._padrao(t['estado'])}\b|\btribunal do j[úu]ri\b|\bminist[ée]rio p[úu]blico\b|"
                      rf"\b(?:comarca|munic[íi]pio|prefeitura(?: municipal)?|cidade|c[íi]vel|criminal|vara [úu]nica|p[úu]blica|fazenda|c[âa]mara municipal) (?:da comarca )?d[eao]\s+(?:{nomes})\b(?!\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][a-zà-ÿ])")


def sem_lugares(sigla, texto, regra):
    """Aplica a regra de nomes com os lugares guardados: cidade, Estado e órgão não são gente."""
    if not texto:
        return texto
    guardados = []

    def marca(m):
        guardados.append(m[0])
        return "qz" + "".join(chr(97 + int(d)) for d in str(len(guardados) - 1)) + "zq"
    return tjmt_repojus.devolver(regra(_lugares(sigla).sub(marca, texto)), guardados)


def resultado_da_ata(decisao):
    """"RECURSO CONHECIDO E NÃO PROVIDO": só quando a ata diz uma coisa só. A preliminar não conta."""
    t = regras.sem_acento(decisao or "").lower()
    t = re.sub(r"\bpreliminar(?:es)?\b[^.;]{0,60}?(?:rejeitad|afastad|acolhid|superad)\w+", "", t)
    nega = re.search(r"\bnao (?:foi |foram |sao )?(?:provid|acolhid|concedid)|\b(?:desprovi|improvi|rejeitad|denegad)", t)
    parte = re.search(r"\bparcial|\bem parte\b", t)
    aceita = re.search(r"\b(?:provid|acolhid|concedid)[oa]", re.sub(r"\bnao (?:foi |foram |sao )?(?:provid|acolhid|concedid)\w*", "", t))
    if nega:
        return "nao_identificado" if aceita else "negou"
    if re.search(r"\bnao conhecid", t):
        return "nao_identificado" if aceita else "nao_conheceu"
    return "em_parte" if parte and aceita else "aceitou" if aceita else "nao_identificado"


def refazer(sigla, ementa, decisao, orgao, classe, inicial=False):
    """As regras de nomes, da mesma forma na importação e em reprocessar.py."""
    ata = tjmt_repojus.ata
    materia, _ = tjms_repojus.classificar(ementa, ata(decisao), orgao, classe)
    decisao = sem_lugares(sigla, decisao, lambda d: regras.esconder_na_decisao(d, ementa))
    dura = lambda e: regras.esconder_em_segredo(e) if inicial else e
    nova = sem_lugares(sigla, regras.sem_rotulo(ementa), lambda e: dura(tjba.esconder(regras_tj.esconder(e), None, materia)[0]))
    if decisao and (inicial or materia == "Família e sucessões" or tjba._DELICADO.search(ementa)):
        decisao = sem_lugares(sigla, decisao, lambda d: regras.esconder_em_segredo(d, "[parte]"))
    materia, resultado = tjms_repojus.classificar(nova, ata(decisao), orgao, classe)
    return nova, decisao, materia, resultado_da_ata(decisao) if resultado == "nao_identificado" else resultado


_CABECA = re.compile(r"(?i)poder judici[áa]rio|tribunal de justi[çc]a|^\W*(?:gabinete|f[óo]rum|estado d|processo|n[úu]mero|origem|ju[íi]zo|classe|local|data|sess[ãa]o)\b|:\s*\S|:\s*$|\d{7}-?\d\d|^\W*(?:\w+ª?|primeira|segunda|terceira|quarta|quinta|sexta|s[ée]tima|oitava) (?:c[âa]mara|turma|se[çc][ãa]o)\b[^.]{0,60}$")
_JURIDICO = re.compile(r"(?i)\b(?:recurso|apela[çc]|agravo|direito|process|a[çc][ãa]o|embargos|habeas|penal|civil|constitucional|consumidor|administrativo|tribut[áa]ri|previdenci[áa]ri)")


def sem_titulo(corpo):
    """A ementa que vem sem o título "EMENTA", entre o cabeçalho das partes e o acórdão."""
    f, voto = re.search(rf"(?m)^[ \t]*(?:{_ACORDAO}[ \t]*(?::|$)|ACORDAM|Acordam|Vistos,|VISTOS,)", corpo), _COMECO_DO_VOTO.search(corpo)
    if not f or voto and voto.start() < f.start():
        return -1, ""
    onde = 0
    for linha in corpo[:f.start()].splitlines(True):
        t = linha.strip()
        if len(t) >= 40 and (not _CABECA.search(t[:70]) or re.match(r"(?i)direito\b", t)) and _JURIDICO.search(t[:160]) and "." in t:
            letras = [c for c in t[:80] if c.isalpha()]
            if citada(corpo, onde):
                return -1, ""
            if sum(c.isupper() for c in letras) > 0.7 * len(letras) or re.match(r"(?i)(?:direito|processo|penal|apela|agravo|recurso|embargos|habeas|civil)", t):
                return onde, regras.juntar(corpo[onde:f.start()])
        onde += len(linha)
    return -1, ""


_TOPO = re.compile(rf"(?i)^\W*(?:estado d[oe] |poder judici|tribunal de justi|gabinete|processo n|{_ACORDAO}\b|embargos de declara[çc][ãa]o (?:no|na|em) [^.]{{0,60}} n[.º°])")
_ULTIMA = re.compile(r"(?im)^[ \t]*ementa[ \t]*:?[ \t]*(?=\n)|^[ \t]*EMENTA[ \t]*:")


# "Nesse sentido, a jurisprudência: EMENTA: ...": é a ementa de outro processo, transcrita no voto
_CITADA = re.compile(r"(?i)nesse sentido|neste sentido|mesmo sentido|in verbis|precedentes?\b|jurisprud[êe]n|vejamos|vide|confir[ae]|a prop[óo]sito|colh[eo]\b|colaciono|transcrev|entendimento d|arestos?\b|embargad[oa]\b[^.]{0,30}:|julgados?\b[^.]{0,40}:|[“\"]\s*$")


def citada(corpo, onde):
    antes = regras.juntar(corpo[max(0, onde - 400):onde])[-130:]
    if re.search(r"(?i)(?:como voto|ementa|inteiro teor)\W*$", antes):
        return False
    # dois-pontos também anuncia citação, menos depois de rótulo de cabeçalho ("Custos Legis:")
    return bool(_CITADA.search(antes) or re.search(r":\s*$", antes) and not re.search(r"(?:^|[.;:] )[A-ZÀ-Ý][\wÀ-ÿ() ]{3,30}:\s*$", antes))


def depois_do_voto(corpo):
    """Rondônia (e parte do Espírito Santo) põe a ementa no fim, depois do "É como voto"."""
    for m in reversed(list(_ULTIMA.finditer(corpo))):
        f = _FIM.search(corpo, m.end())
        if (f and _SO_ACORDAO.match(corpo, f.start()) or re.search(r"(?i)como voto|\bvoto\.\s*$|\(vogal\)", corpo[max(0, m.start() - 260):m.start()])) and not citada(corpo, m.start()):
            return m.start(), regras.juntar(corpo[m.end():f.start() if f else len(corpo)]).lstrip(" :.–-")
    return -1, ""


def achar_ementa(corpo):
    """(começo, texto) da ementa do próprio acórdão. As que o voto transcreve de outros julgados não valem."""
    voto = _COMECO_DO_VOTO.search(corpo)
    for m in _EMENTA.finditer(corpo):
        f = _FIM.search(corpo, m.end())
        bruto = corpo[m.end():f.start() if f else len(corpo)]
        limpo = sem_cabecalho(bruto)
        texto = regras.juntar(limpo).lstrip(" :.–-")
        if limpo != bruto and len(texto) < 60 and f and re.match(rf"\s*{_ACORDAO}[ \t]*:?[ \t]*\n", corpo[f.start():]):
            # Espírito Santo: "EMENTA", o cabeçalho, "ACÓRDÃO" e só então a ementa
            g = _FIM.search(corpo, f.end())
            depois = regras.juntar(sem_cabecalho(corpo[f.end():g.start() if g else len(corpo)])).lstrip(" :.–-")
            if len(depois) >= 60 and _JURIDICO.search(depois[:160]) and not re.match(r"(?i)acorda|vistos|decis[ãa]o", depois):
                return f.end(), depois
        if _TOPO.match(texto) and _EMENTA.search(corpo, m.end(), f.start() if f else len(corpo)):
            continue  # é o cabeçalho; a ementa vem no próximo título
        if (m.start() > 2500 or voto and m.start() > voto.start()) and citada(corpo, m.start()):
            continue
        if _TOPO.match(texto):
            onde, melhor = sem_titulo(corpo[m.end():])
            if melhor:
                return m.end() + onde, melhor
            continue
        if len(texto) >= 60 and (not voto or m.start() < voto.start() or f and _SO_ACORDAO.match(corpo, f.start())):
            return m.start(), texto
    onde, texto = sem_titulo(corpo)
    return (onde, texto) if texto else depois_do_voto(corpo)


def so_cabecalho(ementa):
    """Sobrou só o cabeçalho do processo: classe, número e partes, sem uma frase de ementa."""
    fim = max((m.end() for m in re.finditer(r"(?i)\b(?:apela(?:nte|d[oa])|ap[td][eoa]|agrava(?:nte|d[oa])|recorr(?:ente|id[oa])|embarga(?:nte|d[oa])|paciente|coator|relatora?|advogad[oa]|requer(?:ente|id[oa])|sentencia(?:nte|d[oa])|impetra(?:nte|d[oa]))s?(?:\(\w+\))? ?:", ementa)), default=0)
    return bool(fim) and not re.search(r"[a-zà-ÿA-ZÀ-Ý]{4,}\.\s+[A-ZÀ-Ý\d]", ementa[fim:]) and bool(re.search(r"(?i)^\W*(?:estado d|poder jud|tribunal|gabinete|apela|agrava|embarga|recorr|pacient)|\d{7} ?-? ?\d\d", ementa[:fim]))


def ata_propria(sigla, texto):
    """O que ficou decidido, pelo "acordam" deste tribunal. O de julgado citado, de outro Estado, não vale."""
    for m in re.finditer(r"(?i)\bacorda(?:m|ram)?\b", texto):
        trecho = re.sub(r"(?i)^acorda\b", "acordam", regras.juntar(texto[m.start():m.start() + 1800]))
        dono = re.search(r"(?i)\bestado (?:de |do |da )?([A-ZÀ-Ýa-zà-ÿ]+(?: [A-ZÀ-Ýa-zà-ÿ]+){0,3})", trecho[:420])
        if dono and not regras.sem_acento(dono[1]).lower().startswith(regras.sem_acento(TRIBUNAIS[sigla]["estado"]).lower()):
            continue
        if d := tjba.decidir(trecho):
            return d
        resto = _PREFIXO_ATA.sub("", trecho, count=1)
        if resto != trecho and (d := re.match(r"(.{12,500}?)(?:\.(?=\s|$)|;|,? (?:tudo )?(?:nos termos|em conformidade|de acordo|conforme|na forma)\b)", resto)) and re.search(r"(?i)recurso|apela|agravo|embargos|ordem|senten|provi|pedido|seguran|conflito|a[çc][ãa]o", d[1]):
            return d[1]
    return ""


def separar(sigla, texto):
    """(nomes das partes, ementa, decisão)."""
    decisao, corpo = "", texto
    if sigla == "TJPE":
        p, i = _PROCLAMACAO.search(texto), [m.end() for m in re.finditer(r"(?m)^Ementa:[ \t]*$", texto)]
        decisao = p[1] if p else ""
        corpo = texto[i[-1]:p.start() if p else len(texto)] if i else ""
    elif sigla == "TJAC":
        texto = corpo = _PAGINA.sub("\n", texto)
        if t := re.search(r"(?i)\n\s*Assunto\s*:[^\n]*\n\s*(?:_{5,}\s*)?|_{20,}\s*", texto):
            corpo, f = texto[t.end():], re.compile(rf"(?m)^[ \t]*(?:Vistos|VISTOS|ACORDAM|Acordam|{_VOTO}[ \t]*:?[ \t]*$)|[“\"]?(?:DECIDE|Decide|DECIDIU|Decidiu) [aoAO] |_{{20,}}").search(texto, t.end())
            if f and f.start() - t.end() > 80:  # quase sempre a ementa vem sem o título
                corpo = "EMENTA: " + re.sub(r"(?i)^\s*ementa\W*", "", texto[t.end():f.start()]) + "\n" + texto[f.start():]
        if d := _DECISAO_AC.search(texto):
            decisao = d[1]
    elif sigla == "TJES":
        if d := _DECISAO_ES.search(texto):
            decisao = d[1]
    elif sigla == "TJRO":
        if d := _DECISAO_RO.search(texto):
            decisao = d[1]
    elif v := _VAZIAS.search(texto):
        decisao, corpo = v[1], texto[v.end():]
    # em Rondônia a ementa vem no fim: procurar do começo acharia a de um julgado citado no voto
    onde, ementa = depois_do_voto(corpo) if sigla == "TJRO" else (-1, "")
    if not ementa:
        onde, ementa = achar_ementa(corpo)
    if sigla == "TJPI":  # o próprio site repete no fim de quem é o acórdão
        ementa = re.sub(r"\s*\(TJPI - [^()]{20,300}\)\s*$", "", ementa)
    ementa = colar_letra(depois_do_titulo(ementa))
    if len(ementa) < 400 and so_cabecalho(ementa):
        ementa = ""
    ementa = _ASSINATURA.sub("", re.sub(r"\s*_{5,}\s*", " ", ementa)).strip()
    if _SEM_EMENTA.search(ementa):
        ementa = ""
    if sigla == "TJPE" and not ementa and not re.search(r"(?i)poder judici[áa]rio|tribunal de justi[çc]a de|relatora?(?:\(a\))? ?:", corpo[:600]):
        f = _FIM.search(corpo)
        onde, ementa = 0, regras.juntar(corpo[:f.start()] if f else corpo)
    if not decisao:
        decisao = ata_propria(sigla, texto)
    if not decisao:
        f = _FIM.search(corpo, onde + 10 if onde >= 0 else 0)
        decisao = tjba.decidir(re.sub(r"(?i)\bacorda\b", "acordam", regras.juntar(corpo[f.start():f.start() + 2500]))) if f else ""
    decisao = re.sub(r"(?i),? (?:(?:tudo )?(?:nos (?:exatos )?termos|em conformidade|de conformidade|na conformidade|de acordo) (?:com )?(?:d?o|d?a) (?:voto|relat|ementa)).*$", "", _PREFIXO_ATA.sub("", re.sub(r"\bNAO\b", "NÃO", regras.juntar(decisao))))
    cabecalhos = texto[:3000] + "\n" + (corpo[max(0, onde - 1500):onde] if onde > 0 else "")
    campos = [m[1] for m in _PARTE.finditer(cabecalhos)] + [m[1] for m in _POLO.finditer(cabecalhos)]
    rotulos = [m for linha in cabecalhos.split("\n") for m in [list(tjba._ROTULO.finditer(linha))] if m]  # "Apelante: Fulano. Apelado: Beltrano"
    for ms in rotulos:
        for a, b in zip(ms, [*ms[1:], None]):
            if a["parte"]:
                campos.append(a.string[a.end():b.start() if b else len(a.string)][:300])
    return campos, "" if _RUIM.search(ementa) or tjmt_repojus._VAZIA.search(ementa) else ementa, decisao[:900].strip(" .;,\"“”")


def gente(campos):
    """Só as pessoas. "MINISTÉRIO PÚBLICO e FULANO DE TAL": o segundo também conta."""
    campos = [re.sub(r"(?i)\bS ?/ ?A\b", "S.A.", c) for c in campos]
    # "Companhia de Água e Esgoto do Ceará": o pedaço só conta se começar com nome de gente
    pedacos = [x.strip() for c in campos for x in re.split(r"(?i)\s+e\s+|\.\s+", c)[1:] if x.strip()]
    return tjba.pessoas(campos) | tjba.pessoas([x for x in pedacos if regras.sem_acento(x.split()[0]).lower() in regras._PRENOMES])


def apagar(texto, nomes):
    """tjmt_repojus.apagar, sem montar a busca de nome que nem aparece no texto."""
    limpo = regras.sem_acento(texto).lower()
    return tjmt_repojus.apagar(texto, [n for n in nomes if regras.sem_acento(n).lower().split()[-1] in limpo])


def converter(sigla, r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    processo, tipo, relator, orgao, julgado, publicado, texto, url = r
    if re.match(r"(?i)relat[óo]rio|voto\b", relator or ""):  # campo errado na fonte: o nome está no cabeçalho
        r2 = re.search(r"(?im)^[ \t]*relatora?(?:\(a\))?[ \t]*:[ \t]*\n?[ \t]*([^\n:]{8,70})$", texto or "")
        relator = r2[1] if r2 else ""
    relator = re.sub(r"(?i)^relatora?\s*:\s*", "", relator or "")
    codigo = re.search(r"[#?&](?:id|chave|documento|cdAcordao|id_processo_documento|hit|processo\.codigo)=([\w-]+)|/(?:documento|jurisprudences)/(\d+)", url or "")
    data = re.compile(r"20\d\d-\d\d-\d\d").fullmatch
    publicado = publicado if data(publicado or "") else None
    julgado = "" if not julgado and publicado else julgado  # sem a data do julgamento, o site diz "publicado em"
    if not (data(julgado or "") or julgado == "") or (julgado or publicado) > datetime.date.today().isoformat() or not codigo or not processo or not orgao or not relator or len(orgao) > 110 or len(relator or "") > 80:
        return None, "dados estragados na fonte"
    campos, ementa, decisao = separar(sigla, texto or "")
    if len(ementa) < 30:
        return None, "turma recursal sem ementa" if re.search("(?i)recursa", orgao) else "câmara sem ementa separável"
    if len(ementa) > 20000:
        return None, "ementa longa demais: o corte falhou"
    if re.match("(?i)gabinete|vice", orgao) and (o := _ORGAO.search(texto, 0, 400)):  # a fonte traz o gabinete; o cabeçalho, a câmara
        orgao = o[1]
    classe, orgao = tjba.titulo((tipo or "Acórdão").upper()), tjba.titulo(orgao) if orgao.isupper() else regras.juntar(orgao)
    nomes = gente(campos)
    inicial = any(tjba._INICIAIS.match(c.strip()) for c in campos)  # o próprio tribunal escondeu alguém: vale a regra mais dura
    ementa, decisao, materia, resultado = refazer(sigla, apagar(ementa, nomes), apagar(decisao, nomes) or None, orgao, classe, inicial)
    abre = TRIBUNAIS[sigla].get("abre")
    nome = f"{classe} {processo}".strip()
    reg = dict(uid=f"{sigla}-{codigo[1] or codigo[2]}" + (f"-{julgado}" if sigla == "TJAC" else ""), chave=base.chave(sigla, nome, julgado, ementa), tribunal=sigla, processo=nome, classe=classe, orgao=orgao,
               relator=tjsc.nome_relator(re.sub(r"(?i)\s+-\s+port\b.*$", "", tjms_repojus._TITULO.sub("", relator or "")).strip(" .").upper()), julgado=julgado, publicado=publicado,
               ementa=ementa, decisao=decisao or None, materia=materia, resultado=resultado, link=url if abre and url.startswith(abre) else TRIBUNAIS[sigla]["pagina"], fonte=f"RepoJus (CC BY 4.0), do site do {sigla}")
    return (regras.sob_segredo(reg, TRIBUNAIS[sigla]["pagina"]) if tjba.diz_sigilo(ementa) else reg), None


def main(sigla, destino, arquivos):
    import duckdb
    con, fonte = base.abrir(destino), duckdb.connect()
    fonte.execute("SET threads = 2")
    regras.registrar_julgadores(tjms_repojus._TITULO.sub("", n) for (n,) in fonte.execute("SELECT DISTINCT relator FROM read_parquet(?) WHERE length(relator) < 80", [arquivos]).fetchall())
    _lugares(sigla)  # pronto antes de dividir o trabalho
    conta = collections.Counter()
    linhas = fonte.execute("SELECT processo, tipo, relator, orgao_julgador, data_julgamento, data_publicacao, texto_integral, url FROM read_parquet(?) WHERE coalesce(nullif(data_julgamento, ''), data_publicacao) >= ? AND tipo_decisao = 'acordao'", [arquivos, base.corte()])
    with multiprocessing.get_context("fork").Pool() as grupo:
        while lote := linhas.fetchmany(6000):
            for reg, motivo in grupo.imap_unordered(functools.partial(converter, sigla), lote, chunksize=60):
                conta[motivo or ("gravado" if base.gravar(con, reg) else "repetido")] += 1
            con.commit()
    con.execute("INSERT OR REPLACE INTO arquivos(chave, lidos) VALUES('repojus', ?)", (sum(conta.values()),))
    con.commit()
    print(sigla, dict(conta), "| na base:", con.execute("SELECT count(*) FROM acordaos").fetchone()[0])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
