"""Importa os acórdãos do TRE-SC e do TSE exportados da pesquisa oficial da Justiça Eleitoral.

O site não responde às máquinas do GitHub e pede uma confirmação de que há uma pessoa: a exportação é feita no navegador, em
CSV, uma página de cada vez. Os arquivos trazem o nome das partes, usado aqui só para escondê-lo do texto: nunca vão para o repositório.

Uso: python3 -I coleta/eleitoral.py BASE.sqlite PASTA_COM_CSV [PASTA_DO_OUTRO_TRIBUNAL]      (uma base para cada tribunal: TRESC.sqlite e TSE.sqlite)
"""
import collections
import csv
import functools
import multiprocessing
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import base
import regras
import regras_tj
import superiores
import tjsc

SIGLA = {"TRE-SC": "TRESC", "TSE": "TSE"}
PAGINA = {"TRESC": "https://jurisprudencia.tre-sc.jus.br/", "TSE": "https://jurisprudencia.tse.jus.br/"}
OMITIDO = "[nome omitido]"
_LIGACAO = {"de", "da", "do", "das", "dos", "e"}
_PEQUENAS = _LIGACAO | {"em", "no", "na", "com", "contra", "ou", "por"}


# ----------------------------------------------------------------- texto
VERSAO = 2  # aumentar quando refazer() mudar: é o que faz a base já pronta ser revista
# O portal apaga a palavra "EMENTA" até de dentro de outra: "LEI COMPLR", "SUPLÇÃO". Só há um jeito de completar cada uma.
_SEM_MIOLO = re.compile(r"\b(COMPL|SUPL|IMPL)(R|RES|ÇÃO|ÇÕES|D[AO]S?|NDO)\b")


def com_miolo(t):
    return _SEM_MIOLO.sub(r"\1EMENTA\2", t)


def arrumar(t):
    """O portal troca o travessão e o hífen: "vice¿prefeito", "negou–se", "Res.–TSE". E cola uma frase na outra: "PROVIDO.1. O agravo"."""
    t = re.sub(r"(?i)\b(sant|d)¿(?=[A-ZÀ-Ý])", r"\1'", regras.juntar(t))  # "Sant'Ana"
    t = re.sub(r"(?<=[\wÀ-ÿ.])[¿–](?=[\wÀ-ÿ])", "-", t)
    t = re.sub(r"¿(?=[^¿]{1,400}¿)([^¿]*)¿(?![\wÀ-ÿ])", r"“\1”", t).replace("¿", "–")
    t = re.sub(r"(?<=[A-Za-zÀ-ÿ]{2}[.;:])(?=[A-ZÀ-Ý][A-Za-zÀ-ÿ]|\d{1,2}(?:\.\d{1,2})*[.)]? ?[A-ZÀ-Ý])", " ", t)
    return re.sub(r"(?<=[)\]”%\d][.;])(?=[A-ZÀ-Ý][a-zà-ÿ]|\d{1,2}\. ?[A-ZÀ-Ý])", " ", t).strip()


_CABECALHO = re.compile(r"(?i)^.{0,400}?\b(?:relator|agravante|recorrente|embargante)s?(?:\(a\))?: ")
_ABRE = re.compile(r"(?:EMENTA|Ementa)\b|(?:ELEI[ÇC](?:[ÕO]ES|[ÃA]O)|Elei[çc](?:[õo]es|[ãa]o))(?: [A-ZÀ-Ý]\w+)? \d{4}\b|DIREITO ELEITORAL|Direito [Ee]leitoral")
_ABRE_2 = re.compile(r"(?:E OUTR[OA]S?|e outr[oa]s?|OAB[/ -]*[A-Z]{2}[ n.º°]*[\d.]+(?:-?[A-Z])?\)?|Eleitoral|ELEITORAL) (?=(?:AGRAVO|RECURSO|EMBARGOS|REPRESENTA|PRESTA|REGISTRO|MANDADO|SEGUND|PRIMEIR|A[ÇC][ÃA]O|TUTELA|DIREITO|CONSULTA|PROCESS|Referendo|Segund|Primeir|A[çc][ãa]o|Tutela|Direito|Consulta|Process|Agravo|Recurso|Embargos|Representa|Presta|Registro|Mandado|PARTIDO|Partido)\w* )")


def sem_cabecalho(t):
    """Algumas ementas do TSE trazem a capa do acórdão: número, relator, partes e advogados. Fica só a ementa."""
    c = _CABECALHO.match(t[:600])
    if not c:
        return t
    m = _ABRE.search(t, c.end(), c.end() + 1500)
    if m:
        return t[m.start():]
    ms = [m for m in _ABRE_2.finditer(t, c.end(), c.end() + 900) if re.search(r"(?i)advogad|procurador", t[c.end():m.start()])]
    return t[ms[-1].end():] if ms else t


def titulo(s):
    """"PETIçãO CRIMINAL" -> "Petição Criminal"."""
    p = regras.juntar(s).lower().split()
    return " ".join(x if i and x in _PEQUENAS else "/".join(y[:1].upper() + y[1:] for y in x.split("/")) for i, x in enumerate(p))


_CLASSE = {"REC": "Recurso Eleitoral", "EMB": "Embargos de Declaração", "REP": "Representação", "ADM": "Processo Administrativo", "PC": "Prestação de Contas", "PCE": "Prestação de Contas Eleitorais",
           "PC-PP": "Prestação de Contas Anual", "REl": "Recurso Eleitoral", "Rp": "Representação", "HCCrim": "Habeas Corpus Criminal", "RHC": "Recurso em Habeas Corpus",
           "AJDesCargEle": "Ação de Perda de Cargo Eletivo por Desfiliação Partidária"}
_TIPO = {"RPREST": "Recurso em Prestação de Contas", "RREP": "Recurso em Representação", "RAIM": "Recurso em Ação de Impugnação de Mandato Eletivo", "RCRIME": "Recurso Criminal", "RDJE": "Recurso Eleitoral",
         "RADM": "Recurso Administrativo", "PROCED": "Embargos de Declaração"}


_GRAFIA = {x.lower(): x for x in "AgR ED Ref Rec REspEl AREspE AREspEl TutCautAnt RE ARE".split()} | {"tutcauant": "TutCautAnt", "respe": "REspEl"}


def _sigla_tse(s):
    """A mesma classe aparece escrita de vários jeitos: "AgR no(a) AREspE", "AgR-ARESPE" e "AgR-AREspE" viram a última."""
    return "-".join(_GRAFIA.get(p.lower(), p) for p in re.split(r"-| no\(a\) ", s))


def classe(r, tribunal):
    """No TSE, a sigla que o próprio tribunal cita ("AgR-REspEl"). No TRE-SC, a classe por extenso, com o recurso na frente."""
    sigla, tipo = r["siglaClasse"].strip(), r["siglaTipoProcesso"].strip()
    if tribunal == "TSE":
        return _sigla_tse(tipo or sigla)
    nome = _CLASSE.get(sigla) or titulo(r["descricaoClasse"])
    m = re.match(r"(ED|AgR|REC) no\(a\) (\S+)$", tipo)
    if m:
        principal = _CLASSE.get(m[2]) or nome
        return {"ED": "Embargos de Declaração", "AgR": "Agravo Regimental", "REC": "Recurso"}[m[1]] + (" na " if re.match(r"Representação|Prestação|Ação|Petição|Propaganda|Consulta|Tutela|Suspensão|Instrução", principal) else " no ") + principal
    return _TIPO.get(tipo, nome)


def numero(r):
    n = re.sub(r"\D", "", r["numeroUnico"] or "")
    if len(n) == 20:
        return f"{n[:7]}-{n[7:9]}.{n[9:13]}.{n[13]}.{n[14:16]}.{n[16:]}"
    c = re.sub(r"\D", "", r["numeroProcesso"] or "") or n
    return f"{c[:7]}-{c[7:]}" if len(c) == 9 else c


def link(tribunal, n):
    """A pesquisa do portal já com o número: ele não informa, na exportação, o endereço de cada decisão."""
    d = re.sub(r"\D", "", n)
    return f"{PAGINA[tribunal]}#/jurisprudencia/pesquisa?numero={d}&params=s" if len(d) >= 9 else PAGINA[tribunal]


def relator(s):
    """Com relator designado para o acórdão, vale ele: foi quem escreveu a ementa."""
    nomes = re.findall(r"(Relator(?: Designado)?)\(a\) (?:(?:Des|Min|Dr|Ju[ií]za?)\.? )?([^,]+)", s or "")
    nomes.sort(key=lambda x: "Designado" not in x[0])
    return re.sub(r"_\d+$", "", nomes[0][1]).strip() if nomes else ""


def nomes_unicos(todos):
    """"OTAVIO JOSE MINATTO" e "Otávio José Minatto" são a mesma pessoa no filtro: vale a grafia com mais acentos e, entre elas, a mais usada."""
    grupos = collections.defaultdict(collections.Counter)
    for n in todos:
        t = tjsc.nome_relator(n) if n.isupper() else n
        t = " ".join(x.lower() if x.lower() in _LIGACAO else x for x in t.split())
        grupos[regras.sem_acento(n).lower()][t] += 1
    melhor = {k: max(c, key=lambda t: (sum(ord(x) > 127 for x in t), c[t])) for k, c in grupos.items()}
    return {n: melhor[regras.sem_acento(n).lower()] for n in todos}


# ----------------------------------------------------------------- partes
_PALAVRA = re.compile(r"[A-Za-zÀ-ÿ]+")
_ENTIDADE = re.compile(r"(?i)[(\[]|\b(?:partido|coliga[çc][ãa]o|federa[çc][ãa]o|diret[óo]rio|comiss[ãa]o|movimento|procurador\w*|minist[ée]rio|tribunal|ju[íi]zo|zona|cart[óo]rio|terceiro interessado|sigiloso|destinat[áa]rio|ltda|s\.?/?a\.?|eireli|me|epp|r[áa]dio|tv|televis[ãa]o|jornal|editora"
                       r"|gr[áa]fica|instituto|sindicato|associa[çc][ãa]o|funda[çc][ãa]o|servi[çc]os|online|facebook|google|instagram|twitter|tiktok|bytedance|whatsapp|telegram|youtube|comunica[çc][õoãa]\w*|pesquisas?|publicidade|empresa|banco|munic[íi]pio|estado|uni[ãa]o|c[âa]mara|prefeitura|advocacia"
                       r"|defensoria|pol[íi]cia|delegad\w+|frente|juntos|unidos|povo|mudan[çc]a|futuro|trabalho|esperan[çc]a|progresso|perfil|respons[áa]vel|portal|site|blog|igreja|brasil da|pelo|para|pra|mais|n[ãa]o|com a|por um\w*)\b")
_CARGO = re.compile(r"(?i)^(?:elei[çc][ãa]o|elei[çc][õo]es)\s+(?:suplementar\w*\s+)?\d{4}\s+|\s+(?:vice-?\s?)?(?:deputad[oa] (?:estadual|federal|distrital)|senador[a]?|governador[a]?|prefeit[oa]|vereador[a]?|presidente|\d?.?\s?suplente.*)$|\s*\bOAB/?.*$|\s+-\s+[A-Z]{2}$|\s+registrad[oa] civilmente.*$")


def pessoas(campo):
    """Nomes de gente na coluna de partes. Partido, coligação, empresa e órgão público ficam no texto."""
    saida = set()
    for p in re.split(r", (?![^(\[]*[)\]])", campo or ""):
        n = regras.juntar(p)
        for _ in range(3):
            n = _CARGO.sub("", n).strip(" .-")
        for x in re.split(r"(?i)\s+(?:registrad[oa] civilmente como|vulgo|conhecid[oa] (?:como|por))\s+", n):
            ps = [w for w in _PALAVRA.findall(x) if regras.sem_acento(w).lower() not in _LIGACAO]
            if len(ps) < 2 or regras.sem_acento(ps[0]).lower() not in regras._PRENOMES and any(regras._comum(w) for w in ps):
                continue  # "Desenvolvimento com Respeito e Liberdade" é coligação
            if 5 <= len(x) <= 90 and not _ENTIDADE.search(x) and not re.search(r"\d", x):
                saida.add(x)
    return saida


_JULGADOR = re.compile(r"(?i:\bmin(?:istr[oa]s?)?\b\.?|\brel(?:ator[a]?)?\b\.?(?:\(a\))?|\bdes(?:embargador[a]?)?\b\.?(?:\(a\))?|\bju[íi]z[ae]?s?\b|\bdoutrina(?: de)?|\blei)(?i:[\s:]|p/|designad[oa]|para|o |a |ac[óo]rd[ãa]o|eleitoral|federal|substitut[oa]|convocad[oa]|min\.|ministr[oa]|des\.|desembargador[a]?|\(a\))*"
                       r"(?P<nome>[A-ZÀ-Ý][A-Za-zÀ-ÿ'’]+(?: (?:d[aeo]s?|D[AEO]S?|e|E|[A-ZÀ-Ý][A-Za-zÀ-ÿ'’.]*)(?=[\s,.;:)\]]))*)")
_PAPEL = re.compile(r" (?:(?:PRIMEIR|SEGUND)[OA] )?(?:AGRAV|RECORR|EMBARG|REPRESENT|REQUER|IMPETR|ADVOGAD|INTERESSAD|PACIENTE|Agrav|Recorr|Embarg|Represent|Requer|Impetr|Advogad|Interessad|Paciente)")


def apagar(texto, nomes, palavras=frozenset(), julgadores=()):
    """Tira o nome da parte mesmo quando vem encurtado ("Jair Bolsonaro") ou só pelo sobrenome incomum.

    `palavras`: as dos nomes de cidades e julgadores, que sozinhas não dizem de quem se fala. `julgadores`: os nomes inteiros, que ficam.
    """
    if not nomes or not texto:
        return texto
    chaves = [[c for c in (regras.sem_acento(x).lower() for x in _PALAVRA.findall(n)) if c not in _LIGACAO and len(c) > 1] for n in nomes]
    todas = {c for k in chaves for c in k}
    ps = [(m.start(), m.end(), regras.sem_acento(m[0]).lower(), m[0][0].isupper()) for m in _PALAVRA.finditer(texto)]
    # "Rel. Min. Tarcisio Vieira de Carvalho Neto": o nome inteiro do julgador fica, mesmo com sobrenome igual ao da parte
    juizes = [(m.start("nome"), m.start("nome") + len(_PAPEL.split(m["nome"])[0])) for m in _JULGADOR.finditer(texto)]
    cortes, i = [], 0
    while i < len(ps):
        ini, fim, c, maiuscula = ps[i]
        if not maiuscula or c not in todas:
            i += 1
            continue
        # vai até onde o texto continua a ser nome: "Jair Messias Bolsonaro", "MARIA DA SILVA"
        j, ultimo = i, i
        while j + 1 < len(ps) and re.fullmatch(r"[ .]{1,2}|['’]", texto[ps[j][1]:ps[j + 1][0]]) and (ps[j + 1][2] in _LIGACAO or ps[j + 1][3] and ps[j + 1][2] in todas):
            j += 1
            if ps[j][2] not in _LIGACAO:
                ultimo = j
        achadas = {ps[k][2] for k in range(i, ultimo + 1)} - _LIGACAO
        inteiro = regras.sem_acento(texto[ini:ps[ultimo][1]]).lower()
        dono = max(len(achadas & set(k)) for k in chaves)
        if any(a <= ini < b for a, b in juizes) or len(achadas) > 1 and any(inteiro in j for j in julgadores):
            pass
        elif dono >= 2 or len(achadas) == 1 and len(c) > 3 and c not in palavras and regras._raro(texto[ini:fim]) and not regras._comum(texto[ini:fim]):
            cortes.append((ini, ps[ultimo][1]))
        i = ultimo + 1
    for ini, fim in reversed(cortes):
        texto = texto[:ini] + OMITIDO + texto[fim:]
    return re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", OMITIDO, texto)


_FICA = r"\b(?:[Pp]artido|PARTIDO)(?: (?:d[aeo]s?|[A-ZÀ-Ý][A-Za-zÀ-ÿ]*)){1,7}(?= \([A-Z][A-Za-z]{1,14}\))|\bPartido Liberal\b|\bDIRETÓRIOS?\b|\b[Dd]iretório (?:Municipal|Estadual|Regional|Nacional)\b|\bPresidência da República\b|\bNossa Senhora Aparecida\b"


def guardar(texto, cidades):
    """Cidade e partido com cara de nome de gente ("Rosário do Catete/SE", "Partido Liberal") saem do texto enquanto os nomes são escondidos. Devolve o texto e como desfazer."""
    achados = []

    def troca(m):
        if m.lastgroup == "cidade" and cidades is not None and regras.sem_acento(m["cidade"]).lower() not in cidades:
            return m[0]
        achados.append(m[0])
        return f"\ue010{chr(0xe100 + len(achados) - 1)}\ue011" if len(achados) < 4000 else m[0]
    t = re.sub(r"(?P<cidade>[A-ZÀ-Ý][A-Za-zÀ-ÿ'’]+(?: (?:d[aeo]s? )?[A-ZÀ-Ý][A-Za-zÀ-ÿ'’]+){0,5})(?=/[A-Z]{2}\b)|" + _FICA, troca, texto)
    return t, lambda x: re.sub("\ue010(.)\ue011", lambda m: achados[ord(m[1]) - 0xe100], x)


def por_inicio(nomes):
    """Índice dos nomes de três palavras ou mais, pelas três primeiras."""
    indice = collections.defaultdict(set)
    for n in nomes:
        k = tuple(regras.sem_acento(n).lower().split())
        if len(k) >= 3 and not re.match(r"ministr|juiz|desembargador|presidente|corregedor|procurador|promotor", k[0]):
            indice[k[:3]].add(k)
    return indice


def de_outros(texto, indice):
    """Partes de outro processo citadas por inteiro neste texto."""
    ps = [regras.sem_acento(x).lower() for x in _PALAVRA.findall(texto)]
    return {" ".join(k) for i in range(len(ps) - 2) for k in indice.get(tuple(ps[i:i + 3]), ()) if tuple(ps[i:i + len(k)]) == k}


# "candidatura de Fulana de Tal", "esposa de Beltrano Tal", "Sicrano da Silva ME": gente que não é parte, e por isso não está na lista de nomes.
_PISTA = re.compile(r"(?i)\b(?:(?:registro de )?candidatura d[eoa]|campanha d[eoa]|candidat[oa]s?|espos[oa](?: d[eoa])?|marido d[eoa]|mulher d[eoa]|filh[oa] d[eoa]|irm[ãa]o? d[eoa]|genro d[eoa]|nora d[eoa]|sogr[oa] d[eoa]|sobrinh[oa] d[eoa]|cunhad[oa] d[eoa]|união estável com|companheir[oa](?: d[eoa])?"
                    r"|sr[ªa]?\.?|senhora?|caso(?: d[eoa])?|indicad[oa]s?,|pessoa d[eoa]|em nome d[eoa]|desfavor d[eoa]|testemunhas?|depoimento d[eoa]|assessora?|servidora?|vereadora?|(?:ex-?|vice-?)*prefeit[oa]|empresári[oa]|cabo eleitoral|eleitora?|empresa|(?:vice-?)?presidência(?: da República)?|nome omitido\]|(?:contra|por|com|e|e de)),? $")
# Pista que só vem antes de gente: aqui vale também o nome que não está nas listas ("candidatura de Bartolomeu Landim").
_PISTA_FORTE = re.compile(r"(?i)\b(?:candidatura d[eoa]|espos[oa] d[eoa]|marido d[eoa]|mulher d[eoa]|filh[oa] d[eoa]|irm[ãa]o? d[eoa]|união estável com|desfavor d[eoa]|terceir[oa] indicad[oa],|cassação do diploma d[eoa]|servidora?|(?:ex-?|vice-?)*prefeit[oa]|vereadora?|(?:pré-?)?candidat[oa]|R\$ [\d.,]+;|vice-?prefeit[oa],|prefeit[oa] municipal,|nome omitido\]\s?/?[A-Z]*,|/[A-Z]{2},) $")
_FIRMA = re.compile(r"(?: |\s?-\s?)(?:ME|Me|EPP|MEI|EIRELI|Eireli|Epp)\b| \(R\$")
_SOLTO = re.compile(r"\b[A-ZÀ-Ý][a-zà-ÿ'’]+(?: (?:d[aeo]s? |e )?[A-ZÀ-Ý][a-zà-ÿ'’]+){1,6}")
_NAO_GENTE = re.compile(r"(?i)\b(?:" + "|".join("""tribuna\\w* regiona\\w* eleitora\\w* federa\\w* estadua\\w* distrita\\w* municip\\w* naciona\\w* brasileir\\w* público pública recurso agravo especial código lei leis súmula súmulas corte cortes justiça tesouro fundo secretári\\w* secretaria desembargador\\w* ministr\\w* juiz juíza relator\\w* plenário
    resolução estado estados embargos ordinário autos conselho constitui\\w* emendas? processo regimento eleições eleição social trabalhista democr\\w* cristã\\w* republican\\w* progressistas liberal verde solidariedade podemos cidadania avante novo nova campanha financiamento centro casa civil penal poder executivo legislativo judiciário internet corregedor\\w*
    turno turma seção sessão segundo primeir\\w* sistema tese dispositivo repercussão geral tema suplentes? senador governador\\w* prefeit\\w* vice cargo direitos humanos comando vermelho nossa senhora santa santo são san independência aplicação mandado segurança ação programa projeto operação escola avenida rua bairro povoado aldeia terra festa carnaval
    super\\w* unid\\w* renovação saúde educação cultura agricultura desenvolvimento assistência meio ambiente convenção estatuto internacional americana artes construções comércio indústria combustíveis transportes propaganda marketing consultoria produções eventos soluções tecnologia pesquisa supermercado posto restaurante hotel cooperativa gestão
    palácio palácios fazenda porto monte rio campo campos vila serra lagoa ilha barra morro cidade capital norte sul leste oeste minas gerais grande nacional presidente deputad\\w* vereador\\w* marechal coronel major professor doutor governo mural termo relatório balanço demonstrativo ata boletim diário biblioteca marco cantinho sociedade advogados""".split()) + r")\b|\bmaria da penha\b")


def soltos(texto, cidades=frozenset(), julgadores=(), palavras=frozenset()):
    """Nome completo de quem não é parte: só com uma pista por perto (o papel da pessoa antes, ou "ME" depois) e sem palavra de órgão, lugar ou julgador."""
    juizes, achados = [(m.start("nome"), m.end("nome")) for m in _JULGADOR.finditer(texto)], set()

    def troca(m):
        antes, nome = texto[max(0, m.start() - 48):m.start()], m[0]
        ps = [regras.sem_acento(p).lower() for p in nome.split() if p not in _LIGACAO]
        firma = _FIRMA.match(texto, m.end())
        inteiro = regras.sem_acento(nome).lower()
        if not (firma or _PISTA.search(antes)) or _NAO_GENTE.search(nome) or _ENTIDADE.search(nome) or inteiro in cidades or re.match(r"/[A-Z]{2}\b| ?&| Ltda| LTDA", texto[m.end():]):
            return nome
        if any(a <= m.start() < b for a, b in juizes) or any(inteiro in j or j in inteiro for j in julgadores if " " in j) or all(regras._comum(p) for p in ps):
            return nome
        if not any(p in regras._PRENOMES or p in regras._SOBRENOMES for p in ps) and not (_PISTA_FORTE.search(antes) and not regras._comum(ps[0])):
            return nome
        achados.add(nome)
        return OMITIDO
    texto = _SOLTO.sub(troca, texto)
    return re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", OMITIDO, apagar(texto, achados, palavras, julgadores))


_ROTULO = re.compile(r"(?P<rotulo>\b(?i:recorrentes?|recorrid[oa]s?|agravantes?|agravad[oa]s?|embargantes?|embargad[oa]s?|requerentes?|requerid[oa]s?|impetrantes?|impetrad[oa]s?|pacientes?|respons[áa]ve(?:l|is)|representantes?|representad[oa]s?|interessad[oa]s?|advogad[oa]s?(?: indicad[oa]s?)?)(?:\((?i:[oae]?s)\))? ?: ?)"
                     r"(?P<nome>[A-ZÀ-Ý][A-Za-zÀ-ÿ'’]+(?: (?:d[aeo]s?|D[AEO]S?|e|E|[A-ZÀ-Ý][A-Za-zÀ-ÿ'’]+)\b(?! ?:)){1,7})")


def _na_capa(m):
    """ "Recorrente: Fulana de Tal", num pedaço de capa que ficou no texto."""
    ps = m["nome"].split()
    if re.search(r"(?i) (?:silva|santos|sou[zs]a|oliveira|pereira|s[áa]|lima|costa|ferreira|alves|rodrigues)$", m["nome"]) and not _ENTIDADE.search(m["nome"]):
        return m["rotulo"] + OMITIDO
    if _ENTIDADE.search(m["nome"]) or regras.sem_acento(ps[0]).lower() not in regras._PRENOMES and any(regras._comum(w) for w in ps if len(w) > 3):
        return m[0]
    return m["rotulo"] + OMITIDO


def esconder(texto, gente, regra, cidades=frozenset(), palavras=frozenset(), julgadores=()):
    t, volta = guardar(texto, cidades)
    return volta(soltos(regra(_ROTULO.sub(_na_capa, apagar(t, gente, palavras, julgadores))), cidades, julgadores, palavras))


# ----------------------------------------------------------------- decisão e resultado
_INICIO = re.compile(r"\b(?:ACORDAM|Acordam|RESOLVEM|Resolvem)\b|\bO Tribunal,? (?:por|preliminarmente|julg|resolv|,)")
_CORTE = re.compile(r"(?i),? ?nos termos d[oa]s? voto|,? ?vencid[oa]s?\b|[.;)]?\s*(?:participaram|acompanh(?:ou|aram)|votaram|composi[çc][ãa]o|presente[s]? o|o advogado|a advogada|os advogados|falou|falaram|ac[óo]rd[ãa]o publicado|impediment|suspei[çc]|afirmou|n[ãa]o integr|ausente|registrad[oa] a presen|redigir|lavrar|e, para constar)\b")


_VOTACAO = re.compile(r"(?i)\b(?:à unanimidade|por unanimidade|por maioria)\b")


def limpar_decisao(t):
    """Só a votação e o resultado."""
    t = arrumar(t)
    m = _INICIO.search(t)
    if not m and "Secretaria Judiciária" in t[:200]:
        m = _VOTACAO.search(t)  # certidão do TRE-SC: a capa inteira vem antes da votação
    t = t[m.start():] if m else t
    c = _CORTE.search(t, 40)
    return (t[:c.start()] if c else t).strip(" ,.;(")[:1200]


_CONTAS = re.compile(r"(?i)\b(?:(n[ãa]o prestadas)|(desaprov\w+)|(aprov\w+))[^.;]{0,220}")


def resultado(decisao, ementa):
    """Prestação de contas julgada direto no tribunal não tem recurso: aprovar é aceitar, aprovar com ressalvas é aceitar em parte, desaprovar é negar."""
    d = decisao or ""
    # "deu provimento ao agravo para negar provimento ao recurso especial": quem perdeu foi o recurso
    d = re.sub(r"(?i)\b(?:deu|dar|dando)(?:-lhes?)? provimento aos? agravos?(?: internos?| regimenta(?:l|is))? (?:para|e),? (?=(?:neg|deu|dar|n[ãa]o conhec))", "", d)
    if re.search(r"(?i)\bcontas\b", d) and not re.search(r"(?i)provi(?:mento|d[oa])|\brecurso|\bembargos|\bagravo|desprov", d):
        m = _CONTAS.search(d)
        if m:
            return "negou" if m[1] or m[2] else "em_parte" if re.search(r"(?i)ressalva", d) else "aceitou"
    if re.search(r"(?i)\breferend\w+", d) and not re.search(r"(?i)provimento", d):
        return "negou" if re.search(r"(?i)indefer|n[ãa]o concess|neg(?:ou|ativa)", d) else "em_parte" if re.search(r"(?i)parcial|em parte", d) else "aceitou" if re.search(r"(?i)defer|conce(?:d|ss)|liminar|tutela", d) else "outro"
    if re.search(r"(?i)\b(?:lista tr[íi]plice|requisi[çc][ãa]o de for[çc]a|minuta|resolu[çc][ãa]o)\b", d) and not re.search(r"(?i)recurso|agravo|embargos", d):
        return "outro"
    return superiores.classificar(ementa, d, "", "", "TST")[1]


def classificar(ementa, decisao, orgao="", classe=""):
    return "Eleitoral", resultado(decisao, ementa)


def refazer(ementa, decisao):
    """Regras novas sobre a base já tratada: a lista de partes não é guardada, então aqui só valem as regras gerais. O que sobrou antes de "/SC" é cidade."""
    ementa = com_miolo(ementa)
    t, volta = guardar(ementa, None)
    e = volta(regras_tj.esconder(t))
    if decisao:
        t, volta = guardar(decisao, None)
        decisao = volta(regras.esconder_na_decisao(t, ementa))
    return e, decisao, *classificar(e, decisao)


# ----------------------------------------------------------------- registro
def converter(r, relatores, todas={}, **conhecidos):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    tribunal = SIGLA[r["siglaTribunalJE"]]
    ementa, d = sem_cabecalho(com_miolo(arrumar(r["textoEmenta"]))), r["dataDecisao"]
    if len(ementa) < 30:
        return None, "sem ementa"
    if r["descricaoTipoDecisao"] != "Acórdão" or not re.fullmatch(r"\d\d/\d\d/20\d\d", d):
        return None, "fora do formato"
    julgado = f"{d[6:]}-{d[3:5]}-{d[:2]}"
    if julgado < base.corte():
        return None, "fora dos cinco anos"
    gente = pessoas(r["partes"])
    decisao = limpar_decisao(r["textoDecisao"])
    _, result = classificar(ementa, decisao)
    gente |= de_outros(f"{ementa} . {decisao}", todas)
    ementa = esconder(regras.sem_rotulo(ementa), gente, regras_tj.esconder, **conhecidos)
    decisao = esconder(decisao, gente, lambda t: regras.esconder_na_decisao(t, ementa), **conhecidos)[:600]
    n, c = numero(r), classe(r, tribunal)
    processo = f"{c} {n}".strip()
    # o portal não dá um código por decisão, e o mesmo processo pode ter duas no mesmo dia: o código vem do que não muda
    chave = base.chave(tribunal, processo, julgado, r["textoEmenta"])
    reg = dict(uid=f"{tribunal}-{chave[:16]}", chave=chave, tribunal=tribunal, processo=processo, classe=c, orgao="Plenário", relator=relatores.get(relator(r["relatores"]), ""), julgado=julgado,
               publicado=julgado if "PSESS" in (r["publicacoes"] or "") else None, ementa=ementa, decisao=decisao or None, materia="Eleitoral", resultado=result,
               link=link(tribunal, n), fonte="Pesquisa de jurisprudência da Justiça Eleitoral")
    return (regras.sob_segredo(reg, PAGINA[tribunal]) if re.search(r"(?i)\bsigilos[oa]\b", r["partes"] or "") else reg), None


def ler(pasta):
    csv.field_size_limit(10 ** 9)
    for f in sorted(pathlib.Path(pasta).rglob("*.csv")):
        with open(f, encoding="utf-8-sig", newline="") as h:
            yield from csv.DictReader(h)


def main(destino, pasta, *outras):
    """`outras`: pastas de onde vêm só os nomes das partes. O TSE cita gente de processo do TRE-SC."""
    linhas = list(ler(pasta))
    relatores = nomes_unicos([relator(r["relatores"]) for r in linhas if r["relatores"]])
    regras.registrar_julgadores(relatores.values())
    cidades = {regras.sem_acento(r["nomeMunicipio"]).lower() for r in linhas if r["nomeMunicipio"]}
    julgadores = {regras.sem_acento(n).lower() for n in relatores.values()}
    todas = por_inicio(set().union(*(pessoas(r["partes"]) for p in (pasta, *outras) for r in ler(p))) - set(relatores.values()))
    um = functools.partial(converter, relatores=relatores, todas=todas, cidades=cidades, julgadores=julgadores, palavras={p for n in cidades | julgadores for p in n.split()})
    con, conta = base.abrir(destino), collections.Counter()
    with multiprocessing.get_context("fork").Pool() as fila:  # esconder nomes é a parte demorada
        for reg, motivo in fila.imap(um, linhas, 100):
            conta[motivo or ("gravado" if base.gravar(con, reg) else "repetido")] += 1
    con.commit()
    print(dict(conta))


if __name__ == "__main__":
    main(*sys.argv[1:])
