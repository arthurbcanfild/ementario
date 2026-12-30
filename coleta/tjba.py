"""Coleta os acórdãos do TJBA no serviço de dados da pesquisa pública, com retomada.

São cerca de 200 a 260 mil por ano, com as turmas recursais. O site informa a data da publicação, não a do
julgamento: `julgado` fica vazio e as semanas são as da publicação.
O campo "ementa" traz também o cabeçalho, com os nomes das partes. O cabeçalho sai, e os nomes de pessoas que
estavam nele são apagados do resto do texto.

Poucos pedidos ao mesmo tempo, com pausa: em 26/12/2026 o site respondeu em 2 s com um ou com cinco, e cortou uma conexão em 90 pedidos
com sete. `FILAS` escolhe quantos (padrão: 3). Cada semana é conferida com o total que ele informa.

Uso: python3 coleta/tjba.py --ano 2026 [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import hashlib
import json
import os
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

API = "https://jurisprudenciaws.tjba.jus.br/graphql"
PESQUISA = "https://jurisprudencia.tjba.jus.br/"
INTEIRO_TEOR = "https://jurisprudenciaws.tjba.jus.br/inteiroTeor/"  # abre a decisão direto
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
PAUSA = 2
LIMITE = 10000
POR_PAGINA = 1000
_CONSULTA = """query filter($decisaoFilter: DecisaoFilter!,$pageNumber: Int!,$itemsPerPage: Int!) {
filter(decisaoFilter: $decisaoFilter,pageNumber: $pageNumber,itemsPerPage: $itemsPerPage) {
decisoes { dataPublicacao relator { nome } orgaoJulgador { nome } classe { descricao } ementa hash numeroProcesso } itemCount } }"""

_S = r"(?: ?\( ?(?:s|a|as|es|o|os|a/s) ?\))*"
_PAPEIS = r"(?:RECORRENTE|RECORRID[OA]|APELANTE|APELAD[OA]|AGRAVANTE|AGRAVAD[OA]|EMBARGANTE|EMBARGAD[OA]|IMPETRANTE|IMPETRAD[OA]|PACIENTE|REQUERENTE|REQUERID[OA]|SUSCITANTE|SUSCITAD[OA]|AUTORA?|R[ÉE]U|INTERESSAD[OA]|EXEQUENTE|EXECUTAD[OA]|RECLAMANTE|RECLAMAD[OA]|PARTE RE|PARTE AUTORA|PARTE R[ÉE]|APTE|APDO|LITISCONSORTE|ASSISTENTE|TERCEIR[OA] INTERESSAD[OA])S?"
_OUTROS = (r"(?:ADVOGAD[OA]S?|DEFENSORA?S?(?: P[ÚU]BLIC[OA])?|PROCURADORA?S?(?: DE JUSTI[ÇC]A)?|PROMOTORA?(?: DE JUSTI[ÇC]A)?|RELATORA?|JU[ÍI]ZA?(?: PROLATORA?| RELATORA?| SENTENCIANTE)?|JU[ÍI]ZO(?: DE ORIGEM)?|ORIGEM|COMARCA|CLASSE|ASSUNTO|PROCESSO(?: N[º°.O]*:?)?|RECURSO N[º°.O]*"
           r"|[ÓO]RG[ÃA]O(?: JULGADOR)?|A[ÇC][ÃA]O|MAGISTRAD[OA]|VARA(?: DE ORIGEM)?|REPRESENTANTE|CUSTOS LEGIS)")
_ROTULO = re.compile(rf"(?<![\wÀ-ÿ])(?:(?P<parte>{_PAPEIS})|{_OUTROS}){_S} ?:", re.I)
_MARCA = re.compile(r"(?:\b(?:EMENTA|Ementa|E M E N T A|AC[ÓO]RD[ÃA]O|ACORD[ÃA]O|Ac[óo]rd[ãa]o|A C [ÓO] R D [ÃA] O|VOTO ?[-–¿] ?EMENTA|DECIS[ÃA]O MONOCR[ÁA]TICA(?= (?:EMENTA|RECURSO)))\b\s*[:.–¿-]*\s*)+")
# como as ementas começam, quando não há a palavra "ementa"
_COMECO = re.compile(r"(?<![\wÀ-ÿ])(?:RECURSOS? (?:INOMINADOS?|SIMULT[ÂA]NEOS|EM SENTIDO|DE APELA|ESPECIAL|EXTRAORDIN|C[ÍI]VE|D[AO]S? )|EMBARGOS (?:DE DECLARA|INFRING)|AGRAVOS? (?:INTERNO|REGIMENTAL|DE INSTRUMENTO|EM )|DIREITO |APELA[ÇC](?:[ÃA]O|[ÕO]ES)\b|DECIS[ÃA]O MONOCR[ÁA]TICA|MANDADO DE SEGURAN"
                     r"|HABEAS CORPUS|CONSUMIDOR\b|JUIZADOS? ESPECIA|A[ÇC][ÃA]O (?!:)[A-ZÀ-Ý]{4}|REMESSA NECESS|REEXAME NECESS|CONFLITO |PROCESS(?:O|UAL) (?:CIVIL|PENAL)|PENAL\b|CIVIL\b|ADMINISTRATIVO\b|TRIBUT[ÁA]RIO\b|DEMANDAS? REPETITIVA|RELA[ÇC][ÃA]O DE CONSUMO|S[ÚU]MULA DE JULGAMENTO|RELAT[ÓO]RIO\b|Trata-se |Vistos|Dispensado )")
_FIM = re.compile(r"(?<![\wÀ-ÿ])(?:AC[ÓO]RD[ÃA]O|ACORD[ÃA]O|A C [ÓO] R D [ÃA] O|RELAT[ÓO]RIO|R E L A T [ÓO] R I O|V O T O|VOTO|Realizado (?:o )?julgamento|Vistos, relatados|Salas? d[ae]s? Sess[õo]es)(?![\wÀ-ÿ])")
_INICIAIS = re.compile(r"(?:(?:[A-ZÀ-Ý]\. ?){2,}|(?:[A-ZÀ-Ý] ){1,}[A-ZÀ-Ý])(?:$|[,;(]| ?e outr| ?registrad| ?representad)")
_NO_MEIO = re.compile(r"(?i)(?<![\wÀ-ÿ])(?:n?[oa]s?|d[aeo]s?|aos?|à|pel[ao]|em|seu|n?este|n?esse|e|ou|com|por|v\.|r\.|presente|referido|mesmo|próprio|embargado|qualidade de|contra|conforme|entre|segundo|sobre|sob|que|como|reformou|anulou|cassou|manteve|proferiu|integra|integrar|sanar|respeitável|venerando|atacado|aludido|citado|novo|cujo|para|sem) $")  # "VÍCIOS NO ACÓRDÃO"
_FRASE = re.compile(r"[^\d\s)], $")  # "Diante do exposto, VOTO no sentido de": o verbo, não o título
_INSTITUICAO = re.compile(r"(?i)\b(?:banco|fundo|investimentos?|institui[çc][ãa]o|ensino|s\.? ?/? ?a\.?|ltda|eireli|epp|me|mei|cia|companhia|munic[ií]pio|estado|uni[ãa]o|instituto|funda[çc][ãa]o|associa[çc][ãa]o|sindicato|minist[ée]rio|defensoria|caixa|seguros?|seguradora|telef[ôo]nica|telecom\w*|empresa|condom[ií]nio|cooperativa|universidade"
                          r"|faculdade|hospital|igreja|secret[áa]ri[oa]|governador|prefeit\w+|presidente|diretor\w*|comandante|superintend\w+|departamento|servi[çc]os|com[ée]rcio|comercio|ind[úu]stria|industria|transportes?|tecnologia|participa[çc][õo]es|participacoes|brasil|bahia|holding|financeira|cr[ée]dito|credito|energia|eletricidade|juiz\w*|ju[ií]zo|vara|tribunal|pol[ií]cia|clube|col[ée]gio|escola|cart[ãa]o|pagamentos?|sociedade|cons[óo]rcio|consorcio|planos?|sa[úu]de|saude|viagens|linhas|a[ée]reas|loja\w*|digital|online|internet|solu[çc][õo]es)\b")


# lugar ou patrono de instituição que sobra sozinho no cabeçalho
_LUGAR = re.compile(r"(?i)(?:governo d[oe] )?(?:acre|alagoas|amap[áa]|amazonas|cear[áa]|distrito federal|esp[íi]rito santo|goi[áa]s|maranh[ãa]o|mato grosso(?: do sul)?|minas gerais|par[áa]|para[íi]ba|paran[áa]|pernambuco|piau[íi]"
                    r"|rio de janeiro|rio grande do (?:norte|sul)|rond[ôo]nia|roraima|santa catarina|s[ãa]o paulo|sergipe|tocantins|campo grande|cuiab[áa]|an[íi]sio teixeira)(?: ?/ ?[a-z]{2})?")
_DE_LUGAR = re.compile(r"(?i)\b(?:munic[íi]pio|comarca|estado|cidade|prefeitura(?: municipal)?|foro|distrito) d[aeo] $")


def pedir(ini, fim, pagina):
    filtro = {"assunto": "", "orgaos": [], "relatores": [], "classes": [], "segundoGrau": True, "turmasRecursais": True, "tipoAcordaos": True, "tipoDecisoesMonocraticas": False,
              "ordenadoPor": "dataPublicacao", "dataInicial": f"{ini}T03:00:00.000Z", "dataFinal": f"{fim}T03:00:00.000Z"}
    corpo = {"operationName": "filter", "query": _CONSULTA, "variables": {"decisaoFilter": filtro, "pageNumber": pagina, "itemsPerPage": POR_PAGINA}}
    ped = urllib.request.Request(API, json.dumps(corpo).encode(), {"Content-Type": "application/json", "User-Agent": AGENTE})
    for espera in (15, 60, 240, None):
        try:
            with urllib.request.urlopen(ped, timeout=90) as r:
                d = ((json.load(r).get("data") or {}).get("filter") or {})
                if "itemCount" in d and d.get("decisoes") is not None:
                    return d
                erro = "resposta fora do formato"  # acontece de vez em quando; pedindo de novo, vem certa
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, ValueError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def identificar(r):
    """A mesma decisão pode valer para mais de um processo, e alguns vêm sem o código do inteiro teor."""
    return hashlib.sha1(f"{r.get('hash') or r.get('ementa')}|{r.get('numeroProcesso')}".encode()).hexdigest()


def de_passagem(r):
    """Órgão por onde o recurso só passou: a decisão repetida fica com o que julgou."""
    return bool(re.search(r"ADMISSIBILIDADE|PRESID", ((r.get("orgaoJulgador") or {}).get("nome") or "").upper()))


def linhas(ini, fim):
    """Total e linhas do período; o site só entrega as primeiras LIMITE de cada busca, então o período maior vai em partes."""
    vieram, total, pagina = [], None, 0
    while total is None or pagina * POR_PAGINA < total:
        d = pedir(ini, fim, pagina)
        time.sleep(PAUSA)
        total = d["itemCount"]
        if total > LIMITE:
            if ini == fim:
                raise Parar(f"{ini} tem {total} acórdãos, e o site só entrega {LIMITE} por busca")
            meio = ini + (fim - ini) // 2
            (a, x), (b, y) = linhas(ini, meio), linhas(meio + timedelta(1), fim)
            if a + b != total:
                raise Parar(f"{ini} a {fim}: as partes somam {a + b}, e o site informa {total}")
            return total, x + y
        vieram += d["decisoes"]
        pagina += 1
    return total, vieram


def ler_semana(ini, fim):
    """O site repete a mesma decisão (até metade dos itens de um dia) e conta as repetições no total."""
    itens = {}
    total, vieram = linhas(ini, fim)
    for r in vieram:
        i = identificar(r)
        if i not in itens or de_passagem(itens[i]) and not de_passagem(r):
            itens[i] = r
    return total, [*itens.values(), *[None] * (len(vieram) - len(itens))]


def separar(texto, relator=""):
    """(nomes de pessoas do cabeçalho, ementa, resto do acórdão)."""
    t = regras.juntar(texto)
    # os rótulos do cabeçalho vêm um perto do outro; o primeiro intervalo grande é o começo do texto
    rotulos, fim = [], 0
    for m in _ROTULO.finditer(t[:6000]):
        if rotulos and m.start() - rotulos[-1].end() > 700 or not rotulos and m.start() > 700 or rotulos and _MARCA.search(t[rotulos[-1].end():m.start()]) and _COMECO.search(t[rotulos[-1].end():m.start()]):
            break
        rotulos.append(m)
        fim = m.end()
    marca, comeco = _MARCA.search(t, fim), _COMECO.search(t, fim)
    # o nome do relator é o último campo de quase todo cabeçalho
    if marca and marca.start() - fim < 900 and not (comeco and comeco.start() < marca.start() and marca.start() - comeco.start() > 120):
        ini = marca.end()
    elif comeco and comeco.start() - fim < 900:
        ini = comeco.start()
    else:
        ini = 0 if not rotulos else None
    nomes = []
    for m, prox in zip(rotulos, [r.start() for r in rotulos[1:]] + [ini if ini is not None else fim + 200]):
        if m["parte"]:
            nomes.append(re.split(r"\b(?:EMENTA|AC[ÓO]RD[ÃA]O|ACORD[ÃA]O)\b", t[m.end():prox])[0].strip(" .:-–"))
    if ini is None:
        return nomes, "", ""
    corpo = _MARCA.sub("", t[ini:], count=1) if _MARCA.match(t[ini:]) else t[ini:]
    f = next((m for m in _FIM.finditer(corpo, 150) if not (_NO_MEIO.search(corpo[max(0, m.start() - 14):m.start()]) or _FRASE.search(corpo[max(0, m.start() - 3):m.start()]) and m[0].upper().startswith(("VOTO", "AC")))), None)
    return nomes, (corpo[:f.start()] if f else corpo).strip(), corpo[f.start():].strip() if f else ""


def pessoas(campos):
    """Só gente: empresas, bancos e órgãos públicos ficam."""
    r = set()
    for c in campos:
        for n in re.split(r"(?i)[;,/]| e outr[oa]s?\b|\(|\)| [-–¿] | registrado | representad[oa]|\bRE[AL]{1,2}TORA?\b|\bDECIS[ÃA]O\b|\bADVOGAD[OA]\b|\bJU[ÍI]ZA?\b|\bV[OÓ]TO\b|\bRECURSOS?\b", c):
            n = regras.juntar(n).strip(" .:-–")
            if 5 <= len(n) <= 90 and " " in n and not _INSTITUICAO.search(n) and not _LUGAR.fullmatch(n) and not re.search(r"\d", n) and not re.search(r"(?<![\wÀ-ÿ])(?!(?:d[aeo]s?|e)\b)[a-zà-ÿ]{2,}", n if not n.islower() else ""):
                r.add(n)
    return r


def apagar(texto, nomes):
    for n in sorted(nomes, key=len, reverse=True):
        # "Município de Coronel Fulano": aí é o lugar
        texto = re.sub(r"(?i)(?<![\wÀ-ÿ])" + r"\s+".join(map(re.escape, n.split())) + r"(?![\wÀ-ÿ])", lambda m: m[0] if _DE_LUGAR.search(m.string[max(0, m.start() - 26):m.start()]) else "[nome omitido]", texto)
    return texto


VERSAO = 2  # aumente ao mudar esconder() ou no_cabecalho(): as bases destes tribunais são revistas
_OMITIDO = "[nome omitido]"
_TESE = re.compile(r"(?i)[a-zà-ÿ]{3}(?:[çc][ãa]o|[çc][õo]es|mentos?|dades?|[êe]ncias?)\b")  # "1ª APELANTE: RECONHECIMENTO DA ATENUANTE"


def no_cabecalho(texto):
    """Às vezes a ementa traz junto o cabeçalho do processo, dela ou de outro citado: "RECORRENTE: FULANA DE TAL RECORRIDO: BANCO X". Sai o nome da pessoa, ali e no resto do texto."""
    rotulos, nomes, campos = list(_ROTULO.finditer(texto)), set(), []
    for m, prox in zip(rotulos, rotulos[1:] + [None]):
        ini = m.end()
        if not m["parte"]:
            continue
        fim = min([ini + 130] + [x.start() for x in (prox, _MARCA.search(texto, ini, ini + 160)) if x])
        if fim == ini + 130:
            continue  # sem outro rótulo logo depois, não é cabeçalho: "1º APELANTE: PLEITO DE ABSOLVIÇÃO..."
        campo = texto[ini:fim].strip()
        if _OMITIDO in campo:  # sobrou um pedaço do nome ao lado do que já saiu
            resto = campo.replace(_OMITIDO, " ")
            if re.fullmatch(r"[A-ZÀ-Ý' .-]*[A-ZÀ-Ý]{3}[A-ZÀ-Ý' .-]*", resto) and not _INSTITUICAO.search(resto) and not regras._NAO_NOME.search(resto):
                campos.append((ini, fim))
        else:
            campo = re.sub(r"(?i)\bS ?/ ?A\b", "S.A.", campo)
            nomes |= {n for n in pessoas([campo]) if len(n.split()) <= 8 and not regras._NAO_NOME.search(n) and not _TESE.search(n)}
    for ini, fim in reversed(campos):
        texto = f"{texto[:ini]} {_OMITIDO} {texto[fim:]}"
    return apagar(texto, nomes) if nomes else texto


_DELICADO = re.compile(r"(?i)estupro|abusos? sexua|importuna[çc][ãa]o sexual|ass[ée]dio sexual|pornografia|explora[çc][ãa]o sexual|viol[êe]ncia dom[ée]stica|maria da penha|medidas? protetivas?|feminic[íi]dio|maus[- ]tratos|direito de fam[íi]lia|a[çc][ãa]o de alimentos|execu[çc][ãa]o de alimentos|pens[ãa]o aliment[íi]cia"
                       r"|\bguarda (?:compartilhada|unilateral|d[aeo]s? )|poder familiar|paternidade|div[óo]rcio|uni[ãa]o est[áa]vel|ado[çc][ãa]o de (?:crian|menor)|interdi[çc][ãa]o|curatela|alien[ãa]?[çc][ãa]o parental|ato infracional|crian[çc]as?\b|adolescentes?\b|\bmenor(?:es)? (?:de idade|impúbere|portador)|transtorno do espectro")


def esconder(ementa, decisao, materia=""):
    """O site não marca o segredo de justiça: em família, criança e violência doméstica ou sexual vale a regra de nomes mais dura; no resto do criminal, só a parte dela que trata de pessoas."""
    ementa = no_cabecalho(ementa)
    if materia == "Família e sucessões" or _DELICADO.search(ementa):
        return regras.esconder_em_segredo(ementa), regras.esconder_em_segredo(decisao, "[parte]")
    if materia == "Criminal":
        return regras.esconder_no_criminal(ementa), decisao
    return ementa, decisao


def diz_sigilo(ementa):
    return re.search(r"(?i)(?:processo|feito|autos|tramita\w*|corre\w*) (?:que tramita )?(?:em|sob) (?:segredo de justi[çc]a|sigilo)", ementa)


def decidir(resto):
    """O dispositivo do acórdão: "ACORDAM ..., à unanimidade, CONHECER E NEGAR PROVIMENTO ao recurso"."""
    m = re.search(r"(?i)\b(?:acordam|decid\w+|resolve\w*|proferiu a seguinte decis[ãa]o)\b.{0,400}?((?:(?:por |[àa] )?(?:unanimidade|maioria)\b.{0,60}?)?\b(?:conhecer|n[ãa]o conhecer|negar|dar (?:parcial |total )?provimento|julgar|rejeitar|acolher|conceder|denegar|n[ãa]o conhecimento|recursos? (?:conhecido|n[ãa]o (?:conhecid|provid)\w*))\b.{5,260}?)(?:\.(?=\s|$)|;|, nos termos|, pel[ao]s raz|, conforme|,? condenando|,? com condena[çc])", resto)
    return m[1].strip(" ,") if m else ""


_FORMULA = re.compile(r"Vistos,? (?:relatados )?e discutidos[^.]{0,60}\.|Julgamento (?:em segunda inst[âa]ncia,? )?conforme[\s\S]{0,420}?(?:ac[óo]rd[ãa]o|verbis)\b|[“\"]O julgamento em segunda[\s\S]{0,330}?ac[óo]rd[ãa]o")
_DECIDIRAM = re.compile(r"(?i)decidi(?:ram|u)[^.]{0,60}? (?:pel[oa] |conhecer e )?(?:(improvimento|desprovimento|n[ãa]o provimento|negar(?:-lhe)? provimento)|(provimento parcial|(?:dar )?parcial provimento)|(?<=pelo )provimento)\b(?! (?:do recurso )?em parte)")
# "decido, monocraticamente, CONHECER e NEGAR PROVIMENTO ao recurso"
_DECIDO = re.compile(r"(?i)\b(?:decido|voto|entendo|julgo)\b[^.“\"]{0,60}?\b(?:(negar(?:-lhes?)? (?:seguimento|provimento)|rejeitar os embargos)|(dar(?:-lhes?)? (?:parcial provimento|provimento (?:em parte|parcial))))\b"
                     r"|\b(?:decido|voto|entendo|julgo)\b[^.“\"]{0,60}?\bdar(?:-lhes?)? provimento\b(?! (?:ao recurso )?(?:em parte|parcial))")
_EU_VOTO = re.compile(r"(?<![“\"])\b(?:(NEGO(?:-LHES?)? (?:SEGUIMENTO|PROVIMENTO)|nego(?:-lhes?)? provimento|(?:REJEITO|rejeito) (?i:os (?:presentes )?(?:embargos|aclarat[óo]rios)))|(DOU(?:-LHES?)? (?:PARCIAL PROVIMENTO|PROVIMENTO (?:EM PARTE|PARCIAL))|dou(?:-lhes?)? (?:parcial provimento|provimento (?:em parte|parcial)))|DOU(?:-LHES?)? PROVIMENTO|dou(?:-lhes?)? provimento)\b")
_ACORDO = re.compile(r"(?i)homolog\w+ [^.]{0,60}(?:acordo|transa[çc][ãa]o|desist[êe]ncia)|(?:acordo|transa[çc][ãa]o|desist[êe]ncia)[^.]{0,60} homolog|art(?:igo)?\.? ?487, ?(?:inc(?:iso)?\.? ?)?III|extingo a via recursal")


def so_formula(ementa, decisao):
    """"Vistos, relatados e discutidos... servindo a presente súmula de julgamento como acórdão", e nada sobre o caso."""
    return not decisao and ementa.startswith("SÚMULA DE JULGAMENTO") and len(ementa) < 1100 and len(_FORMULA.sub("", ementa[20:]).strip(" .:”\"")) < 110


def classificar(ementa, decisao, orgao, classe):
    materia, resultado = _classificar(ementa, decisao, orgao, classe)
    if resultado == "nao_identificado":
        # o voto do relator no meio do texto, antes das notas de rodapé: vale o último
        votou = _DECIDIRAM.search(ementa) or next(reversed(list(_DECIDO.finditer(ementa))), None) or next(reversed(list(_EU_VOTO.finditer(ementa))), None)
        resultado = ("negou" if votou[1] else "em_parte" if votou[2] else "aceitou") if votou else "outro" if _ACORDO.search(ementa) else resultado
    return materia, resultado


def _classificar(ementa, decisao, orgao, classe):
    crime = re.search(r"(?i)criminal|penal|habeas corpus|sentido estrito", f"{orgao} {classe}")
    r = regras.resultado(decisao) if decisao else "nao_identificado"
    # "dar provimento para julgar improcedentes os pedidos" confunde a regra da decisão; a ementa diz só o resultado
    if r in ("nao_identificado", "outro"):
        r = regras_tj.resultado(ementa) if regras_tj.resultado(ementa) != "nao_identificado" else r
    return (regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else _FORA_CRIMINAL),
            r if r != "nao_identificado" else regras_tj.resultado(ementa))


def titulo(s):
    return re.sub(r"(?<=\s)(?:De|Da|Do|Das|Dos|E)(?=\s)", lambda m: m[0].lower(), " ".join(p.capitalize() for p in (s or "").split())).replace("Camara", "Câmara").replace("Secao", "Seção").replace("Publico", "Público")


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    if r is None:
        return None, "repetido no site"
    publicado, numero = (r.get("dataPublicacao") or "")[:10], r.get("numeroProcesso") or ""
    relator = tjsc.nome_relator(((r.get("relator") or {}).get("nome") or "").upper())
    campos, ementa, resto = separar(r.get("ementa") or "", relator)
    if not publicado or not numero:
        return None, "sem dados"
    if len(ementa) < 60:
        return None, "sem ementa separada"  # na dúvida sobre onde acaba o cabeçalho, com os nomes, não entra
    regras.registrar_julgadores([relator])
    gente = pessoas(campos)
    classe, orgao = regras.juntar((r.get("classe") or {}).get("descricao") or ""), titulo((r.get("orgaoJulgador") or {}).get("nome"))
    if "Presid" in orgao and (m := re.search(r"Órgão Julgador: ?((?:\w+ ){1,2}(?:Câmara|Turma|Seção)[^:]{0,45}?) ?(?=[A-ZÀ-Ý]{4,}[^:]{0,20}:)", regras.juntar(r.get("ementa") or "")[:600])):
        orgao = m[1]  # o recurso passou pela vice-presidência, mas quem julgou foi a câmara
    processo = f"{classe} {numero}".strip()
    decisao = regras.esconder_na_decisao(apagar(decidir(resto or (ementa if ementa.startswith("SÚMULA DE") else "")), gente), ementa) or None
    if so_formula(ementa, decisao):
        return None, "só a fórmula, sem o assunto"
    materia, resultado = classificar(ementa, decisao, orgao, classe)
    reg = dict(uid="TJBA-" + identificar(r), chave=base.chave("TJBA", processo, publicado, ementa), tribunal="TJBA", processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado="", publicado=publicado, ementa=regras_tj.esconder(regras.sem_rotulo(apagar(ementa, gente))),
                decisao=decisao, materia=materia, resultado=resultado, link=INTEIRO_TEOR + r["hash"] if r.get("hash") else PESQUISA, fonte="TJBA pesquisa pública")
    # o site não marca o segredo; as partes só por iniciais (crianças, saúde, família) são o sinal dele
    reg["ementa"], reg["decisao"] = esconder(reg["ementa"], reg["decisao"], materia)
    sigilo = any(_INICIAIS.match(c) for c in campos) or diz_sigilo(ementa)
    return regras.sob_segredo(reg, PESQUISA) if sigilo else reg, None


if __name__ == "__main__":
    sys.exit(coletor.rodar("TJBA", ler_semana, converter, marca="tjba-2", por_ano=True, filas=int(os.environ.get("FILAS") or 3)))
