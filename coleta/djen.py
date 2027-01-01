"""Acórdãos tirados do Diário de Justiça Eletrônico Nacional (CNJ), que oferece um arquivo por dia e por tribunal.

O arquivo do dia traz tudo o que o tribunal publicou, com o nome das partes e uma cópia de cada acórdão por pessoa intimada. Ficam só os acórdãos, uma vez cada,
e os nomes são apagados. A pasta com os dias baixados não vai para o repositório.

Uso: python3 coleta/djen.py baixar TRT12 PASTA [--desde AAAA-MM-DD]
     python3 coleta/djen.py importar TRT12 PASTA BASE.sqlite
"""
import argparse
import datetime
import difflib
import glob
import gzip
import html
import io
import json
import multiprocessing
import os
import re
import threading
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

import base
import regras
import repojus
import superiores
import tjba

VERSAO = 5  # aumentar quando as regras deste arquivo mudarem
API = "https://comunicaapi.pje.jus.br/api/v1/caderno"
AGENTE = {"User-Agent": "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"}
FILAS = 4
TRIBUNAIS = {"TRT12": {"comeco": "2024-04-17"}}  # primeiro dia em que o diário nacional pode ter o tribunal
_CAMPOS = ("id", "nomeOrgao", "numero_processo", "numeroprocessocommascara", "link", "nomeClasse", "codigoClasse", "data_disponibilizacao", "destinatarios",
           "destinatarioadvogados", "motivo_cancelamento", "status", "texto")


# -------------------------------------------------------------------- baixar
class Parar(Exception):
    pass


_uma, _parou, _recusas = threading.Lock(), threading.Event(), []


def ler(url):
    """Se o site recusar um pedido, espera o que ele mandar e daí em diante vai um pedido por vez."""
    if _recusas:
        with _uma:
            return _ler(url)
    return _ler(url)


def _ler(url):
    for n in range(5):
        if _parou.is_set():
            raise Parar
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=120) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            _recusas.append(e.code)
            espera = int(e.headers.get("Retry-After") or 0) or 60 * (n + 1)
            if e.code == 403 and n or espera > 900:
                break
        except OSError:
            espera = 20 * (n + 1)
        time.sleep(espera)
    _parou.set()
    raise Parar


def separar_dia(itens):
    """Os acórdãos do dia, uma vez cada, com os nomes de todos os intimados."""
    unicos = {}
    for x in itens:
        if not re.search("ac[óo]rd[ãa]o", x.get("tipoDocumento") or "", re.I):
            continue
        s = (x["texto"] or "").split("Intimado(s) / Citado(s)")[0]
        s = re.sub(r"[A-ZÀ-Ü ]{4,40}/[A-Z]{2}, \d{1,2} de [a-zç]+ de \d{4}(?:(?!/[A-Z]{2}, \d).)*$", "", s, flags=re.S)  # data e quem assinou a intimação
        chave = (x["numero_processo"], re.sub(r"<[^>]+>|\W", "", s))
        if chave in unicos:
            unicos[chave]["destinatarios"] += x.get("destinatarios") or []
        else:
            unicos[chave] = {c: x.get(c) for c in _CAMPOS} | {"destinatarios": list(x.get("destinatarios") or [])}
    return list(unicos.values())


def baixar_dia(sigla, dia, pasta):
    arq = os.path.join(pasta, f"{dia}.json.gz")
    if os.path.exists(arq):
        return
    r = ler(f"{API}/{sigla}/{dia}/D")
    c, itens = json.loads(r) if r else {}, []
    if c.get("url") and c.get("total_comunicacoes"):
        z = zipfile.ZipFile(io.BytesIO(ler(c["url"]) or b""))
        for i in z.infolist():
            itens += json.loads(z.read(i))["items"]
        if len(itens) != c["total_comunicacoes"]:
            raise ValueError(f"vieram {len(itens)} de {c['total_comunicacoes']} publicações")
    elif c.get("status") not in (None, "Sem comunicações"):
        raise ValueError(f"situação do arquivo: {c['status']}")
    with gzip.open(arq + ".novo", "wt", encoding="utf-8") as g:
        json.dump({"total": len(itens), "acordaos": separar_dia(itens)}, g, ensure_ascii=False)
    os.replace(arq + ".novo", arq)


def baixar(sigla, pasta, desde):
    os.makedirs(pasta, exist_ok=True)
    fim, falhas = datetime.date.fromisoformat(max(desde or "", TRIBUNAIS[sigla]["comeco"], base.corte())), 0
    dias = [datetime.date.today() - datetime.timedelta(i) for i in range((datetime.date.today() - fim).days + 1)]
    with ThreadPoolExecutor(FILAS) as grupo:
        for dia, f in [(d, grupo.submit(baixar_dia, sigla, d, pasta)) for d in dias]:
            try:
                f.result()
            except Exception as e:  # o dia não é gravado: a próxima execução tenta de novo
                falhas += 1
                print(dia, type(e).__name__, e, flush=True)
    print(f"{len(dias)} dias, {falhas} sem baixar, {len(_recusas)} recusas do site")
    return falhas


# ------------------------------------------------------------------ importar
def texto_limpo(t):
    """O diário perde as quebras de linha, mas deixa espaço duplo ou fixo no lugar delas: viram quebra de novo."""
    t = html.unescape(re.sub(r"<(?:br|p|div|tr|table)[^>]*>|</(?:p|div|tr|table)>", "\n", t or "")).replace("\u00ad", "")
    return re.sub(r"\s*\n\s*", "\n", re.sub(r"[^\S\n]*(?:\xa0|[^\S\n]{2,})\s*", "\n", re.sub(r"<[^>]+>", " ", t))).strip()


_AVISO = re.compile(r"\bRelator(?:a|\(a\))?\s*:\s*([^:]{5,90}?)(?:\s+(?:ED-?)?(?:ROT|RORSum|AP|AR|AI\w{2,5}|MS\w*|Tut\w+|TutCautAnt|IRDR|IAC|ConPag|CC\w*|DC\w*|HC\w*|Rcl\w*|Pet\w*|RecAdm|PAD\w*|ES\w*|AgR\w*|AACC|ACum|SLS\w*|Ag\w*|ReeNec|RemNec\w*|IncSus\w*|\w*[a-z]\w*))?\s+\d{7}-\d\d\.")  # "Relator: FULANO DE TAL ROT 0000000-00..."
_RELATOR = re.compile(r"(?:RELATOR|REDATOR|RELATO)(?:A|\(A\))?(?:[ -]+DESIGNAD[OA]|[ -]+P/ ?AC[ÓO]RD[ÃA]O)?\s*:\s*")
_DISPENSADA = re.compile(r"(?i)ementa[^.\n]{0,40}(?:dispensad|inexigíve)|dispensad[^.\n]{0,40}\bementa")
_FIM = re.compile(r"(?<![A-Za-zÀ-ÿ])R\s?E\s?L\s?A\s?T\s?[ÓO]\s?R\s?I\s?O(?![a-zà-ÿ])|\bV\s?I\s?S\s?T\s?O\s?S?\b(?=[\s,:.]+(?:,|relatad|discutid|e\b|estes|os\b|$))|\bVistos?\b,|\b(?:RELAT[ÓO]RIO|Relat[óo]rio) dispensad"
                  r"|(?:\n|(?<=[.;\"”)]) )(?:RECURSOS? ORDIN[ÁA]RIOS?|AGRAVOS? D[EO]|EMBARGOS (?:DE )?DECLARA|MANDADO DE|A[ÇC][ÃA]O RESCIS|REMESSA|TUTELA|CONFLITO)[A-ZÀ-Ü ]*(?:\([^)]*\))?,? ?(?:n[º°.]|d[aoe] \d|d[aoe] [A-ZÀ-Ü]|proveniente|sendo|opost|interpost|em que)"
                  r"|(?:\n|(?<=[.;\"”)]) )(?:VOTO|V O T O|FUNDAMENTA[ÇC][ÃA]O|JU[ÍI]ZO DE ADMISSIBILIDADE|ADMISSIBILIDADE|M[ÉE]RITO)(?![a-zà-ÿ])|(?:\n|(?<=[.;\"”)]) )(?:Trata-se|Inconformad|Da (?:r\. )?senten[çc]a|Contra a)\b")
_TITULO_DE_JUIZ = re.compile(r"(?i)\b(?:exm[oa]\.?|desembargador(?:a|\(a\))?|des(?:a|ª)?\.|ju[ií]z(?:a|\(a\))?|do trabalho|federal|convocad[oa]|titular|substitut[oa]|dr[aª]?\.)(?=\s|$)[\s,:-]*")
_PARTE = re.compile(r"(?:RECORR|AGRAV|EMBARG|IMPETR|AUTOR|R[ÉE]US?|SUSCIT|REQUER|TERCEIR|LITISCONS|CUSTOS|ADVOGAD)[A-ZÀ-Ü()/ ]{0,24}:")


# depois do resultado: custas (só quando abre a frase), quem participou e o aviso do diário
_RESTO = re.compile(r"(?i)\bparticiparam\b|\bintimem-se\b|(?:(?<=[.;:])|\n)\s*(?:sem )?custas\b|intimado\(s\)|conte[úu]do meramente informativo|(?-i:[A-ZÀ-Ü][A-ZÀ-Ü ]{3,40}/[A-Z]{2}, \d{1,2} de )")


def _nome_no_comeco(resto, esperado):
    """O nome de quem relatou, com os títulos. O aviso no alto traz o mesmo nome, em geral sem acento, e diz onde ele acaba."""
    linha = resto.split("\n", 1)[0]
    if esperado:
        alvo, claro = regras.sem_acento(regras.juntar(esperado)).upper(), regras.sem_acento(resto[:260]).upper()
        if len(claro) == len(resto[:260]) and (m := re.search(r"\s+".join(map(re.escape, alvo.split())), claro)) and m.start() < 90:
            return resto[:m.end()]
    return linha if len(linha) <= 100 else ""


def separar(texto):
    """(relatoria, ementa, decisão, data da sessão, partes do cabeçalho) ou o motivo de não haver ementa."""
    t = texto_limpo(texto)
    acordam = list(re.finditer(r"\bACORDAM?\b", t))
    if not acordam:
        return "despacho ou aviso, não acórdão"
    aviso, topo = _AVISO.search(t[:3000]), t[:acordam[0].start()]
    rotulos = list(_RELATOR.finditer(topo))
    if not rotulos:
        return "sem relatoria no cabeçalho"
    # relatoria e, logo depois, quem redigiu o acórdão: vale a última
    m = [x for x in rotulos if x.start() - rotulos[0].start() < 250][-1]
    resto = topo[m.end():]
    nome = _nome_no_comeco(resto, aviso and aviso[1])
    corpo = "\n" + resto[len(nome):].lstrip()
    fim = _FIM.search(corpo)
    if _DISPENSADA.search(corpo[:(fim.end() if fim else 0) + 400]):
        return "rito sumaríssimo, ementa dispensada por lei"
    if not fim:
        return "ementa sem fim definido"
    ementa = regras.sem_rotulo(regras.juntar(corpo[:fim.start()]))
    ementa = re.sub(r"^(?:E ?M ?E ?N ?T ?A)\b\W*", "", ementa)
    if len(ementa) < 30:
        return "sem ementa"
    if len(ementa) < 130 and re.search(r"(?i)\bsem ementa\b|dispensad|processo sumar[ií]ssimo|895, ?§ ?1", ementa):
        return "rito sumaríssimo, ementa dispensada por lei"
    if not nome:
        return "relatoria sem separação da ementa"
    # "ACORDAM, ainda, por maioria, condenar em multa": o resultado do recurso está no anterior
    inicio = next((m.start() for m in reversed(acordam) if not re.match(r"ACORDAM?\W+(?:ainda|também|outrossim)\b", t[m.start():])), acordam[-1].start())
    ultimo = t[inicio:]
    decisao = _RESTO.split(ultimo, maxsplit=1)[0]
    decisao = re.sub(r"^(?i:ACORDAM?\s+(?:os|as)?[^,]{0,140}?Regi[ãa]o)\s*,\s*", "", regras.juntar(decisao))
    decisao = re.sub(r"^ACORDAM?\b,? (?:os|as) .{0,330}?(?=\b(?:por|[àa]) (?:unanimidade|maioria)\b)", "", decisao)
    sessao = re.search(r"(?i)sess[ãa]o[^.]{0,80}?\b(\d{1,2})\s?[º°]?\s+de\s+([a-zç]+)\s+de\s+(20\d\d)", ultimo)
    mes = sessao and _MESES.get(regras.sem_acento(sessao[2]).lower())
    dia = f"{sessao[3]}-{mes:02}-{int(sessao[1]):02}" if mes else None
    # ressalva de quem votou, no meio do resultado
    decisao = re.sub(r"(?<=\.) (?:[OA]s? )(?:Exm[oa]s?\.? )?(?:Desembargador|Ju[ií]z)[^.]*\.", "", decisao)
    return _TITULO_DE_JUIZ.sub("", regras.juntar(nome)).strip(" ,.-"), ementa, decisao[:1].upper() + decisao[1:], dia, _PARTE.split(regras.juntar(topo[:rotulos[0].start()]))[1:]


_MESES = {m: i for i, m in enumerate("janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split(), 1)}


_NOME = r"[A-ZÀ-Ü][\wà-ÿ'’]+(?:\s+(?:(?:d[aeo]s?|e)\s+)?[A-ZÀ-Ü][\wà-ÿ'’]+){1,6}"
_CARGO = r"(?:Desembargador|Ju[ií]z|Magistrad)"
_TITULO = r"(?:(?:,?\s+|\s?-\s?)(?:d[oa] Trabalho|Federal|Convocad[oa]s?|Relator(?:as|es|a)?|Revisor(?:a|es)?|Titular(?:es)?|Substitut[oa]s?|Presidente))*"
_QUEM_JULGOU = re.compile(rf"\b({_CARGO}(?:a|o)?{_TITULO},?\s+)({_NOME})|\b({_CARGO}(?:es|as|os){_TITULO},?\s+)({_NOME}(?:(?:,| e|, e)\s+{_NOME})*)")

_PEDIU = re.compile(r"\b(?:AUTOR(?:A|ES|AS)?|R[ÉE]U?S?|RECLAMAD[OA]S?|RECLAMANTES?|EXECUTAD[OA]S?|EXEQUENTES?|EMBARGANTES?|PARTES?)\s+e,?\s+(?:REJEIT[ÁA]|ACOLH[ÊE])-L[OA]S?\b")


def _guardar_julgadores(texto, regra):
    """"Vencido o Desembargador do Trabalho Fulano de Tal": quem julgou não é parte, e o nome fica como veio.
    O mesmo vale para "opostos pelo AUTOR e REJEITÁ-LOS", que a busca de nomes em maiúsculas engolia inteiro."""
    nomes = []

    def guardar(m):
        nomes.append(m[2] or m[4] if m.re is _QUEM_JULGOU else m[0])
        return (m[1] or m[3] if m.re is _QUEM_JULGOU else "") + chr(0xE100 + len(nomes) - 1)
    novo = regra(_PEDIU.sub(guardar, _QUEM_JULGOU.sub(guardar, texto)))
    novo = re.sub(r"\[parte\](?:\.?[A-Z]\.)+", "[parte]", novo)  # resto das iniciais: "[parte].N.J.S."
    return re.sub("[\ue100-\uf000]", lambda m: nomes[ord(m[0]) - 0xE100], novo)


_NEGA = re.compile(r"\bneg(?:ar|a|ou|aram)(?:-se)?(?:[- ]?lhes?)?,?(?: integral| total)? provimento")
_PARTE_SIM = re.compile(r"\b(?:dar|da|deu|deram)(?:-se)?(?:[- ]?lhes?)?,? (?:parcial(?:mente)? provimento|provimento,? (?:parcial|em parte)|em parte,? provimento)|\bprove(?:r|-l[oa]s?),? (?:parcialmente|em parte)")
_TODO = re.compile(r"\b(?:dar|da|deu|deram)(?:-se)?(?:[- ]?lhes?)?,?(?: integral| total)? provimento(?!,? (?:parcial|em parte))|\bprove(?:r|-l[oa]s?)\b(?!,? (?:parcialmente|em parte))")
_NAO_CONHECE = re.compile(r"\bnao (?:se )?conhecer? d[oa]s? (?:\w+ )?(?:recursos?|agravos?|embargos|apelos?)\b(?![^.;]{0,90}\b(?:quanto|topicos?|no tocante|em relacao|no ponto|na parte|no que|no aspecto|pedidos?)\b)")
_REJEITA_EMB = re.compile(r"\brejeita-l[oa]s?\b|\brejeitar (?:os|ambos os|integralmente os) (?:embargos|declaratorios|d[aeo]s?\b|opost)|\brejeitar embargos")
_ACOLHE_EMB = re.compile(r"\bacolhe-l[oa]s?\b|\bacolher(?: parcialmente| em parte)?,? (?:os|ambos os|integralmente os) (?:embargos|declaratorios|d[aeo]s?\b|opost)|\bacolher embargos")
_SO_ESCLARECE = re.compile(r"esclarec|fundament|erros? materia|prequestion|integrar|complement|explicit|retific|sanar|suprir|corrig")


def desfecho(decisao):
    """O resultado pelos verbos que o TRT12 usa no fim do acórdão. As preliminares não contam: "rejeitar a preliminar e dar provimento" aceitou.
    None quando o texto não traz nenhum desses verbos."""
    d = re.sub(r"\([^()]*\)", " ", regras.sem_acento(regras.juntar(decisao)).lower().replace("–", "-"))
    d = regras.juntar(re.sub(r"\s+([,.;])", r"\1", d))
    achou = {n for n, x in (("negou", _NEGA), ("em_parte", _PARTE_SIM), ("aceitou", _TODO)) if x.search(d)}
    if achou:
        if _NAO_CONHECE.search(d) and "negou" not in achou:
            return "outro"  # o recurso de um não foi conhecido e o do outro foi aceito
        return "em_parte" if achou == {"em_parte", "aceitou"} else achou.pop() if len(achou) == 1 else "outro"
    rejeita, acolhe = _REJEITA_EMB.search(d), _ACOLHE_EMB.search(d)
    if rejeita or acolhe:
        if not acolhe:
            return "negou"
        muda = re.search(r"modificativ|infringent", d) and not re.search(r"\b(?:sem|nao)\b[^.;]{0,70}(?:modificativ|infringent)", d)
        if rejeita or not muda and (_SO_ESCLARECE.search(d) or re.search(r"modificativ|infringent", d)):
            return "outro"  # só esclarece, sem mexer no que foi decidido
        return "em_parte" if re.search(r"parcialmente|em parte", d[acolhe.start():acolhe.end() + 20]) else "aceitou"
    if m := re.search(r"\b(?:conceder|denegar)\b(,? (?:parcialmente|em parte),?)? (?:em definitivo )?(parcialmente )?a (?:ordem|seguranca)(,? (?:parcialmente|em parte))?", d):
        return "negou" if m[0].startswith("denegar") or d[:m.start()].endswith("nao ") else "em_parte" if m[1] or m[2] or m[3] else "aceitou"
    if _NAO_CONHECE.search(d):
        return "nao_conheceu"
    if re.search(r"\bacolher (?:a |de oficio a )?(?:preliminar|prefacial|arguicao)[^.;]{0,60}\b(?:nulidade|cerce)|\b(?:para|e) declarar a nulidade d[oa] (?:sentenca|julgad|decisao|process)", d) and "de oficio" not in d:
        return "aceitou"
    if re.search(r"\bnulidade\b|\banula", d) and "de oficio" in d:
        return "outro"  # o tribunal anulou por conta própria, sem dar razão ao recurso
    return None


def _so_a_decisao(texto):
    """Fica o resultado, sem quem presidiu ou faltou. Passa de 600 letras só quando o resultado vem depois disso."""
    frases = re.split(r"(?<=[.;])\s+(?=[A-ZÀ-Ü])", regras.juntar(texto))
    d = " ".join([f for f in frases if desfecho(f) or not superiores._VOTACAO.search(f)] or frases[:1]).lstrip(" ,.;")
    d = regras.juntar(re.sub(r",? nos termos do voto d[oa] [^.,;]*", "", d))
    if len(d) <= 600:
        return d
    certo = desfecho(d)
    for fim in [m.end() for m in re.finditer(r"[.;](?=\s)|,(?=\s)|\S(?=\s)", d) if m.end() >= 600 and (m.end() < 640 or m[0] in ".;,")] + [len(d)]:
        if desfecho(d[:fim]) == certo:
            return d[:fim][:3000]
    return d[:3000]


_ONZE = re.compile(r"(?<![\d./-])\d{11}(?![\d/-]|\.\d)")  # CPF sem pontos no nome da empresa de uma pessoa só


_GENTE = r"executad[oa]s?|exequentes?|s[óo]ci[oa]s?(?: retirantes?)?|c[ôo]njuges?|espos[oa]|vi[úu]v[oa]|herdeir[oa]s?|filh[oa]s?|funcion[áa]ri[oa]s?|empregad[oa]s?|trabalhador(?:a|es|as)?|paradigmas?|colegas?|testemunhas?|menor|senhora?|[Ss]r(?:\(?a\)?)?\.?|inventariante"
_LADO = r"autor(?:a|es|as)?|r[ée]us?|reclamad[oa]s?|reclamantes?|agravad[oa]s?|agravantes?|recorrid[oa]s?|recorrentes?|embargantes?|embargad[oa]s?"
_MI, _MA, _LIGA = r"[A-ZÀ-Ü][a-zà-ÿ'’]+", r"[A-ZÀ-Ü][A-ZÀ-Ü'’´]+", r"(?:\s+(?:[Dd][aeoAEO]s?|D[AEO]S|[Ee]))?\s+"
_APOS_PAPEL = re.compile(rf"(?<![\wÀ-ÿ])((?:{_GENTE}|{_LADO}),?\s+[\"“]?)({_MI}(?:{_LIGA}{_MI})*|{_MA}(?:{_LIGA}{_MA})*)(?![\wÀ-ÿ])")
_APOS_MAIUSC = re.compile(rf"(?<![\wÀ-ÿ])((?:{_GENTE.upper()}|{_LADO.upper()}),?\s+[\"“]?)({_MA}(?:{_LIGA}{_MA})+)(?![\wÀ-ÿ])")
_ESPOLIO = re.compile(rf"(?i:(\besp[óo]lios?\s+d[eo]s?\s+))({_MI}(?:{_LIGA}{_MI})*|{_MA}(?:{_LIGA}{_MA})*)(?![\wÀ-ÿ])")
_COLADO = re.compile(rf"(\[parte\])\s?[´'’`]{_MA}(?:{_LIGA}{_MA})*")
_EMPRESA = re.compile(r"(?i)\b(?:ltda|eireli|me|epp|cia|s\.? ?/?a|banco|unibanco|ind[úu]strias?|com[ée]rcio|servi[çc]os?|sindicato|munic[íi]pio|estado|uni[ãa]o|funda[çc][ãa]o|associa[çc][ãa]o|cooperativa|cons[óo]rcio|instituto|companhia|brasil|hospital|caixa|massa|sociedade|grupo|clube|conselho|correios|minist[ée]rio|engenharia|advogad[oa]s?|bombeiro|pcds?|nossa)\b")


_SO_GENTE = re.compile(rf"(?:{_GENTE}|esp[óo]lio)", re.I)


def _esconder_por_papel(texto, marca, na_decisao=True):
    """O nome que sobrou logo depois do papel da pessoa: "a funcionária Fulana", "o executado FULANO DE TAL", "espólio de Fulano".
    Depois de sócio, funcionário ou paradigma vem gente; depois de autor ou réu pode vir empresa, e aí o primeiro nome tem de ser de gente."""
    def de_gente(nome, resto, folga):
        p = [x for x in re.split(r"[^a-z]+", regras.sem_acento(nome).lower()) if x and x not in ("de", "da", "do", "das", "dos", "e")]
        if not p or re.match(r"(?i)(?:d[aeo]s?|e|sra?)(?!\w)", nome) or _EMPRESA.search(nome + re.match(r"[^,;:()]{0,40}", resto)[0].split(". ")[0]) or regras.sem_acento(nome).lower() in regras._JULGADORES:
            return False
        return p[0] in regras._PRENOMES or (folga or len(p) > 1) and not any(x in regras._COMUNS for x in p)

    def troca(m):
        folga = bool(_SO_GENTE.match(m[1]))
        if de_gente(m[2], m.string[m.end():], folga):
            return m[1] + marca
        antes, e, depois = re.split(r"(\s+e\s+)", m[2], maxsplit=1, flags=re.I) if re.search(r"\s+e\s+", m[2], re.I) else (m[2], "", "")
        return m[1] + marca + e + depois if e and de_gente(antes, "", folga) else m[0]  # "os sócios FULANO DE TAL E EMPRESA LTDA"
    texto = _ESPOLIO.sub(troca, _COLADO.sub(r"\1", texto))
    texto = _APOS_PAPEL.sub(troca, texto)
    return _APOS_MAIUSC.sub(troca, texto) if na_decisao else texto


def refazer(ementa, decisao):
    e = _ONZE.sub("[dado omitido]", _guardar_julgadores(regras.sem_rotulo(ementa), lambda t: _esconder_por_papel(regras.esconder_pessoas(tjba.esconder(t, None, "Trabalho")[0]), "[nome omitido]", False)))
    d = _ONZE.sub("[dado omitido]", _guardar_julgadores(decisao, lambda t: _esconder_por_papel(regras.esconder_na_decisao(t, ementa), "[parte]"))) if decisao else decisao
    materia, resultado = superiores.classificar(e, d, "", "", "TST")
    return e, d, materia, desfecho(d or "") or resultado


def apagar_parecidos(texto, nomes):
    """A decisão às vezes traz o nome da parte pela metade ou com uma letra trocada: "ANA DE TAL" por "ANA DE TALL SOUZA"."""
    limpo = regras.sem_acento(texto).lower()
    if len(limpo) != len(texto):
        return texto
    cortes = []
    for n in nomes:
        p = [x for x in regras.sem_acento(n).lower().split() if x not in ("de", "da", "do", "das", "dos", "e")]
        if len(p) < 2 or p[0] not in limpo or p[1] not in limpo or len(p[1]) < 3:
            continue
        for m in re.finditer(rf"(?<!\w){re.escape(p[0])}\s+(?:(?:d[aeo]s?|e)\s+)?{re.escape(p[1])}\d*(?!\w)", limpo):
            fim, iguais = m.end(), 2
            while (x := re.match(r"\s+(?:(?:d[aeo]s?|e|D[AEO]S?|E)\s+)?([A-ZÀ-Ü][\wÀ-ÿ]+)", texto[fim:])) and difflib.get_close_matches(re.sub(r"\d", "", regras.sem_acento(x[1]).lower()), p[2:], 1, 0.8):
                fim, iguais = fim + x.end(), iguais + 1
            if texto[m.start()].isupper() and (iguais > 2 or not x):  # "Carlos Alberto" seguido de outro sobrenome é outra pessoa
                cortes.append((m.start(), fim))
    for a, b in sorted(set(cortes), reverse=True):
        texto = texto[:a] + "[nome omitido]" + texto[b:]
    return texto


def _orgao(x):
    """A turma que julgou. Às vezes o diário traz o gabinete ou o setor que publicou; o acórdão diz a turma."""
    o = x["nomeOrgao"]
    if not re.search(r"(?i)turma|pleno|se[çc][ãa]o|n[úu]cleo", o) and (m := re.search(r"(?i)acordam?\s+(?:os\s+)?membros\s+d[aeo]\s+(\d+ª\s+Turma|Tribunal Pleno|Se[çc][ãa]o Especializada \d)", texto_limpo(x["texto"]))):
        o = regras.juntar(m[1])
    return tjba.titulo(o) if o.isupper() else o


def _numero(x):
    """Desde setembro de 2026 o diário manda o número sem os pontos, e o campo com eles vem vazio."""
    n = re.sub(r"\D", "", x.get("numeroprocessocommascara") or x.get("numero_processo") or "")
    return f"{n[:7]}-{n[7:9]}.{n[9:13]}.{n[13]}.{n[14:16]}.{n[16:]}" if len(n) == 20 else None


def converter(sigla, x):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    if x.get("motivo_cancelamento"):
        return None, "publicação cancelada"
    partes = separar(x["texto"])
    if isinstance(partes, str):
        return None, partes
    if not _numero(x):
        return None, "sem número do processo"
    relator, ementa, decisao, dia, cabecalho = partes
    if len(ementa) > 12000:
        return None, "ementa longa demais: o corte falhou"
    publicado = x["data_disponibilizacao"][:10]
    # a sessão é de poucas semanas antes; quando o texto erra o ano, vale só a data da publicação
    if dia and not (datetime.date.fromisoformat(publicado) - datetime.timedelta(200)).isoformat() < dia <= publicado:
        dia = None
    pessoas = [d["nome"] for d in x["destinatarios"] if d.get("nome")]
    if any(tjba._INICIAIS.match(n.strip()) for n in pessoas):
        return None, "partes só com iniciais: corre em sigilo"
    advogados = [a["advogado"]["nome"] for a in x.get("destinatarioadvogados") or [] if (a.get("advogado") or {}).get("nome")]
    # "FULANA DE TAL 01234567890" e "12.345.678 FULANA DE TAL": empresa de uma pessoa só leva o nome dela
    nomes = repojus.gente([regras.juntar(re.sub(r"\d[\d./-]{5,}", " ", n)) for c in cabecalho for n in re.split(r",\s*", c)] + [regras.juntar(re.sub(r"\d[\d./-]{5,}", " ", n)) for n in pessoas + advogados])
    # "OI S.A. - EM RECUPERAÇÃO JUDICIAL" e "MASSA FALIDA DE": a condição da empresa não é nome de gente
    nomes = {n for n in nomes if not re.search(r"(?i)recupera|judicia|fal[iêe]nc?i|massa|liquida[çc]|extin", n)}
    sem_nomes = lambda t: apagar_parecidos(repojus.apagar(t, nomes), nomes)
    e, d, materia, resultado = refazer(sem_nomes(ementa), _so_a_decisao(sem_nomes(decisao)))
    classe = tjba.titulo(x["nomeClasse"].upper())
    processo = f"{classe} {_numero(x)}"
    return dict(uid=f"{sigla}-{x['id']}", chave=base.chave(sigla, processo, dia or "", ementa), tribunal=sigla, processo=processo, classe=classe, orgao=_orgao(x),
                relator=tjba.titulo(relator.upper()), julgado=dia or "", publicado=publicado, ementa=e, decisao=d or None, materia=materia, resultado=resultado, link=x["link"],
                fonte="Diário de Justiça Eletrônico Nacional (CNJ)"), None


def _dia(a):
    sigla, arq = a
    with gzip.open(arq, "rt", encoding="utf-8") as f:
        return [converter(sigla, x) for x in json.load(f)["acordaos"]]


def acertar_relatores(con):
    """O mesmo nome vem com e sem acento, com o título colado ou com erro de digitação: fica a forma acentuada de quem mais aparece."""
    claro = lambda r: re.sub(r"[^a-z ]", " ", regras.sem_acento(r).lower())
    vezes, formas = {}, {}
    for r, n in con.execute("SELECT relator, count(*) FROM acordaos GROUP BY 1"):
        vezes[claro(r)] = vezes.get(claro(r), 0) + n
        formas.setdefault(claro(r), []).append(r)
    certos = {k: max(f, key=lambda r: (sum(ord(c) > 127 for c in r), r)) for k, f in formas.items()}
    conhecidos = [k for k, n in vezes.items() if n >= 30]
    for k, f in formas.items():
        dono = k
        if vezes[k] < 30:
            dono = next((c for c in conhecidos if c in k), None) or next(iter(difflib.get_close_matches(k, conhecidos, 1, 0.88)), k)
        con.executemany("UPDATE acordaos SET relator=? WHERE relator=?", [(certos[dono], r) for r in f if r != certos[dono]])


def importar(sigla, pasta, destino):
    con = base.abrir(destino)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    motivos, arquivos = {}, sorted(glob.glob(os.path.join(pasta, "*.json.gz")))
    with multiprocessing.get_context("fork").Pool(max(2, (os.cpu_count() or 4) // 2)) as grupo:
        for linhas in grupo.imap(_dia, [(sigla, a) for a in arquivos]):
            for reg, motivo in linhas:
                motivo = motivo or ("gravado" if base.gravar(con, reg) else "repetido")
                motivos[motivo] = motivos.get(motivo, 0) + 1
            con.commit()
    acertar_relatores(con)
    con.execute("DELETE FROM fora")
    con.executemany("INSERT INTO fora VALUES('djen',?,?)", [(m, n) for m, n in motivos.items() if m != "gravado"])
    con.commit()
    con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    print(sigla, f"{len(arquivos)} dias", motivos, "| na base:", con.execute("SELECT count(*) FROM acordaos").fetchone()[0])


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("acao", choices=("baixar", "importar"))
    a.add_argument("sigla", choices=TRIBUNAIS)
    a.add_argument("pasta")
    a.add_argument("base", nargs="?")
    a.add_argument("--desde")
    a = a.parse_args()
    if a.acao == "importar" and not a.base:
        raise SystemExit("falta o nome da base")
    raise SystemExit(1 if a.acao == "baixar" and baixar(a.sigla, a.pasta, a.desde) else importar(a.sigla, a.pasta, a.base) if a.acao == "importar" else 0)
