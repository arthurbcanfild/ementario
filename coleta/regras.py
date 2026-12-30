"""Regras (sem IA) de resultado, matéria e proteção de dados pessoais.

Valem para todos os tribunais. O que não for reconhecido fica como
"não identificado": nunca chutar.
"""
import difflib
import hashlib
import os
import re
import unicodedata

VERSAO = 4  # aumentar quando as regras mudarem: faz a coleta reprocessar tudo
ESCONDE = 24  # aumentar quando basta reprocessar a base (nomes, resultado), sem baixar nem reler
RESULTADOS = ("negou", "aceitou", "em_parte", "nao_conheceu", "outro", "nao_identificado")
MATERIAS = ("Criminal", "Família e sucessões", "Consumidor", "Previdenciário", "Tributário",
            "Administrativo", "Ambiental", "Empresarial", "Trabalho", "Civil",
            "Processo civil", "Não identificada")


_ACENTOS = re.compile("[\u0300-\u036f]+")
_OUTRO_ALFABETO = re.compile("[\u0483-\u1fff\u20d0-\u20ff\u2c00-\U0010ffff]")


def sem_acento(s):
    if s.isascii():
        return s
    s = _ACENTOS.sub("", unicodedata.normalize("NFD", s))
    return "".join(c for c in s if unicodedata.category(c) != "Mn") if _OUTRO_ALFABETO.search(s) else s


def juntar(s):
    return " ".join((s or "").split())


def sem_rotulo(ementa):
    """Tira a palavra "EMENTA" colada no começo do texto."""
    return re.sub(r"^\W*(?i:E\s?MENTA)(?:[\s:.\-–]+|(?=[A-ZÁÂÃÉÊÍÓÔÕÚÇ]{3}))", "", ementa)


# ---------------------------------------------------------------- resultado
_FIM = re.compile(
    r"\b(?:(?:os|as|o|a) (?:srs?|sras?|exm[oa]s?)\.?,? (?:mins?|ministr|desembargador|juiz)[^.]{0,400}?\bvot"
    r"|votaram|votou com|presidiu|presidencia d|lavrara|sustent(?:ou|aram)|ausente|impedid[oa]s? (?:o|a)\b"
    r"|nao participou|dr[a]?\. )")
_LHE = r"(?:-?\s?(?:lhes?|se-lhes?|se)\b,?)?"
_ADV = r"(?: (?:integral|total|tambem|igualmente|ainda|,)+)*"
_EVENTOS = [
    ("de_oficio", r"(?:conced\w*|concessao)[^,;.]{0,80},? (?:de|ex) oficio|de oficio,? (?:para )?(?:conced\w*|determin\w*)[^,;.]{0,60}"),
    ("parcial", r"\bconhec\w* (?:parcialmente|em parte)|parcialmente conhec\w*|conhec\w* (?:d[aeo]s? (?:(?!prov|\bd(?:ar|eu|ando)\b|reform)[^,;.]){3,60}? )(?:parcialmente|em parte)\b"),
    ("nao_conheceu", r"\bnao (?:se )?(?:os? |as? )?conhec\w*|\bnao conhecimento|negar seguimento|negou seguimento|nao (?:os )?admit\w*"),
    ("em_parte", r"(?:dar|deu|deram|dando)" + _LHE + r"(?: lhes?)?,? parcial(?:mente)? provimento"
                 r"|(?:dar|deu|deram|dando)" + _LHE + r",? em parte,? provimento"
                 r"|(?:dar|deu|deram|dando)" + _LHE + _ADV + r" provimento (?:parcial|em parte)"
                 r"|(?:dar|deu|deram|dando)" + _LHE + r" provimento ao[^,;.]{3,60}? em parte\b"
                 r"|parcialmente (?:prover|provid\w*|proced\w*|acolh\w*|conced\w*|defer\w*)|prover (?:parcialmente|em parte)"
                 r"|(?:acolh\w*|conced\w*|defer\w*)" + _LHE + r" (?:parcialmente|em parte|parcial)"
                 r"|(?:acolh\w*|conced\w*|defer\w*) [^,;.]{3,60}? (?:parcialmente|em parte)\b"
                 r"|(?:julg\w* )?parcialmente procedente|procedente em parte|provimento parcial"),
    ("negou", r"(?:se )?neg(?:ar|ou|aram|ando|a|ado)\b" + _LHE + r"(?: lhes?)?" + _ADV + r" provimento"
              r"|neg(?:ar|ou)-?lhes?,?[^,;.]{0,30}, provimento"
              r"|nao (?:prov\w+|dar provimento|acolh\w*|conced\w*)|desprov\w*|improv\w*|deneg\w*|rejeit\w*|indefer\w*"
              r"|(?:julg\w*[^,;.]{0,40} )?improced\w*|mant(?:er|iveram|eve) (?:a|o) (?:decisao|acordao)"),
    ("aceitou", r"(?:dar|deu|deram|dando)" + _LHE + r"(?: lhes?)?" + _ADV + r" (?:total |integral )?provimento"
                r"|\bprover\b|conced\w*|acolh\w*|\bdefer\w*|(?:julg\w*[^,;.]{0,40} )?\bprocedente"),
    ("outro", r"prejudicad\w*|afet(?:ar|ou|aram)\b|homolog\w*|(?:conhec\w*|dirim\w*)[^,;.]{0,30} (?:conflito)|declar\w* (?:a )?(?:competen|competente|extint)"
              r"|extin(?:guir|to|cao)|receb(?:er|eu|eram)a? (?:a )?(?:denuncia|queixa)|julg\w* extint|incompetencia|admitiu o incidente|ratific\w*|cancelamento do tema|desist|questao de ordem|suspen(?:der|sao)"),
]
_RE_EVENTOS = re.compile("|".join(f"(?P<{n}>{p})" for n, p in _EVENTOS))
_SEM_EFEITO = re.compile(r"sem (?:\w+ ){0,3}efeitos? (?:modificativ|infringent)|sem (?:altera|modifica)\w+ (?:d[oe]|no) (?:resultado|julgado)|(?:apenas|somente|tao somente)[^.]{0,40}(?:esclarec|erro material|corrig|sanar)|sem efeitos? (?:modificativ|infringent)")


def dispositivo(decisao):
    """Trecho da decisão que diz o resultado, sem votos, presença e advogados."""
    t = juntar(decisao)
    base = sem_acento(t).lower()
    if len(base) != len(t):  # acento decomposto na origem
        t = unicodedata.normalize("NFC", t)
        base = "".join(sem_acento(c).lower()[:1] or " " for c in t)
    ini = 0
    # "negar provimento, servindo a súmula do julgamento como acórdão": aqui a palavra vem depois do resultado, e não abre a decisão
    m = next((m for m in re.finditer(r"\bacord(?:am|a|ao|aram)\b", base) if m[0] != "acordao" or not _RE_EVENTOS.search(base, 0, m.start())), None)
    if m:
        ini = m.end()
    m = re.search(r"por (?:unanimidade|maioria)|unanimemente|a unanimidade|decid(?:iu|e|em|iram)\b", base[ini:])
    if m:
        ini += m.start()
    f = _FIM.search(base, ini)
    fim = f.start() if f else len(t)
    return t[ini:fim].strip(" ,.;"), base[ini:fim]


# "Dar provimento ao recurso para julgar improcedente o pedido": o recurso foi aceito; "improcedente" é a consequência.
_DO_RECURSO = re.compile(r"provi|prover|desprov|improv")
_CONSEQUENCIA = re.compile(r"\b(?:para|a fim|fim de|de modo|consequen\w*|consectari\w*|corolario|reform\w*|julg\w*)\b")
_ARTIGO = r"^\W*(?:(?:os?|as?|aos?|ambos|tambem|igualmente|integralmente|totalmente|por unanimidade|por maioria)\b\W*){0,3}"
_OBJ_RECURSO = re.compile(_ARTIGO + r"(?:recurso|apela|apelo|agravo|reclamo|insurgencia|remessa|reexame)")
_OBJ_OUTRO = re.compile(_ARTIGO + r"(?:embargos|aclaratorios|ordem|seguranca|writ|habeas|mandado|revisao)")


# aceitar o agravo interno para negar o pedido principal não é aceitar o pedido
_INTERNO = re.compile(r"\bagravos? (?:intern|regiment)|\baos? agravos?\b(?! (?:de|em) )")


def _eventos(texto):
    """Resultados achados no texto, sem o que é só consequência de um recurso já decidido."""
    ms = [m for m in _RE_EVENTOS.finditer(texto) if m.lastgroup != "de_oficio"]
    sao = [bool(_DO_RECURSO.search(m.group(0))) for m in ms]
    ultimo, saida, interno = None, [], _INTERNO.search(texto)
    for i, m in enumerate(ms):
        if sao[i]:
            ultimo = m
        elif m.lastgroup in ("aceitou", "em_parte", "negou") and any(sao) and not interno:
            obj = re.sub(r"^(?:nao )?\w+", "", m.group(0)) + texto[m.end():m.end() + 60]
            if ultimo is None:
                # antes do recurso: "rejeitar a preliminar e dar provimento"
                if m.lastgroup == "negou" and not (_OBJ_RECURSO.search(obj) or _OBJ_OUTRO.search(obj)):
                    continue
            elif not _OBJ_RECURSO.search(obj) and (_CONSEQUENCIA.search(texto, ultimo.end(), m.end()) or not _OBJ_OUTRO.search(obj)):
                continue
        saida.append(m.lastgroup)
    return saida


def _combinar(texto):
    ev = _eventos(texto)
    parcial = "parcial" in ev
    ev = [e for e in ev if e != "parcial"]
    if not ev:
        return None
    s = set(ev)
    if s == {"outro"}:
        return "outro"
    s.discard("outro")
    if s == {"aceitou"}:
        if re.search(r"acolh", texto) and _SEM_EFEITO.search(texto) and "provimento" not in texto:
            return "outro"  # embargos só para esclarecer: o resultado não mudou
        return "em_parte" if parcial else "aceitou"
    if len(s) == 1:
        if s == {"em_parte"} and _SEM_EFEITO.search(texto) and "provimento" not in texto:
            return "outro"
        return s.pop()
    if s == {"negou", "nao_conheceu"}:
        return "negou"
    if s == {"aceitou", "em_parte"}:
        return "em_parte"
    return "outro"  # recursos diferentes com resultados diferentes no mesmo acórdão


_FIM_EMENTA = re.compile(
    r"(?:agravos?|recursos?|embargos|ordem|habeas corpus|writ|apelac\w+|pedido|remessa|mandado|seguranca|reclamacao|acao|incidente)"
    r"[^.;:]{0,140}")


_SO_AGRAVO = re.compile(r"(?:agravo (?:interno|regimental)|embargos(?: de declaracao)?)[^.;]{0,60}(?:provid|acolhid)")
_DEPOIS_NEGA = re.compile(r"(?:para|e|\.) (?:[^.]{0,80} )?(?:nao conhecer|negar(?:-lhe)? provimento|nao conhecido|desprovido|nao provido)|(?:recurso especial|agravo em recurso especial) (?:nao (?:conhecid|provid)|desprovid)")


def resultado(decisao, ementa=""):
    r = _combinar(dispositivo(decisao)[1]) if decisao else None
    if r == "aceitou" and ementa:
        # agravo interno aceito só para, em seguida, rejeitar o recurso principal
        fim = sem_acento(juntar(ementa)).lower()[-420:]
        m = _SO_AGRAVO.search(fim)
        if m and "nao" not in m.group(0) and "desprov" not in m.group(0) and _DEPOIS_NEGA.search(fim, m.end()):
            return "outro"
    return r or resultado_ementa(ementa) or "nao_identificado"


def resultado_ementa(ementa):
    """Última frase da ementa ("Agravo interno não provido.")."""
    base = sem_acento(juntar(ementa)).lower()
    frases = [f for f in re.split(r"(?<=[a-z)])[.;](?:\s|$)", base[-420:]) if len(f) > 8]
    for f in reversed(frases[-2:]):
        m = _FIM_EMENTA.search(f)
        if not m:
            continue
        x = m.group(0)
        x = re.sub(r"\bparcialmente conhecido e,? (?:nessa|nesta) (?:parte|extensao),? ", "", x)
        x = re.sub(r"\bconhecido (?:em parte|parcialmente),? e,? (?:nessa|nesta) (?:parte|extensao),? ", "", x)
        if re.search(r"nao conhecid", x) and not re.search(r"provid", x):
            return "nao_conheceu"
        if re.search(r"parcialmente (?:provid|conced|acolhid)|(?:provid|conced|acolhid)\w* em parte|provimento parcial|parcial provimento", x):
            return "em_parte"
        if re.search(r"nao provid|desprovid|improvid|denegad|rejeitad|indeferid|improcedente|nega(?:do|-se) provimento|a que se nega|nao acolhid", x):
            return "negou"
        if re.search(r"\bprovid|concedid|\bacolhid|\bdeferid|\bprocedente|da-se provimento", x):
            return "aceitou"
        if re.search(r"prejudicad", x):
            return "outro"
    return None


# ----------------------------------------------------------------- matéria
# (peso no começo da ementa, peso no resto)
_TEMAS = {
    "Criminal": r"direito penal|\bpenal\b|processo penal|processual penal|execucao penal|habeas corpus|trafico|estupro|homicidio|roubo|furto|prisao preventiva|dosimetria|lei maria da penha|estelionato|tribunal do juri|organizacao criminosa|crime|latrocinio|receptacao|entorpecente",
    "Família e sucessões": r"direito de familia|\bfamilia\b|alimentos|alimenticia|alimentante|guarda (?:compartilhada|unilateral|d[aeo])|divorcio|uniao estavel|partilha|inventario|sucessoes|heranca|herdeir|testament|paternidade|curatela|interdicao|adocao|regime de bens|visitas|alienacao parental|poder familiar|investigacao de paternidade|sucessao legitima",
    "Consumidor": r"consumidor|consumerista|relacao de consumo|plano de saude|codigo de defesa|\bcdc\b|fornecedor|negativacao|cadastro de inadimplentes|vicio do produto|transporte aereo|cobranca indevida|fortuito interno|operadora de (?:plano|saude)|fraude bancaria",
    "Previdenciário": r"previdenciari|aposentadoria|auxilio-doenca|auxilio-acidente|beneficio assistencial|\bbpc\b|\bloas\b|pensao por morte|\binss\b|segurado especial|salario-maternidade|\brgps\b|incapacidade (?:laborativa|temporaria|permanente)|tempo de (?:servico|contribuicao)|atividade especial|periodo de carencia|previdencia (?:complementar|privada)",
    "Tributário": r"tributari|execucao fiscal|\bicms\b|\bipi\b|\biss\b|\bissqn\b|\biptu\b|\bitbi\b|\bitcmd\b|\bpis\b|cofins|imposto|credito tributario|\bcsll\b|\birpj\b|\birpf\b|contribuicao (?:previdenciaria|social)|\bcda\b|taxa de|isencao|\bcarf\b",
    "Administrativo": r"administrativ|servidor|concurso publico|improbidade|licitac|desapropria|militar|fornecimento de medicamento|responsabilidade civil do estado|mandado de seguranca|poder de policia|conselho (?:regional|profissional)|contrato administrativo|ensino superior|agencia reguladora|\banatel\b|\bans\b|\baneel\b|\bsus\b",
    "Ambiental": r"ambiental|desmatamento|area de preservacao|codigo florestal|poluicao|\bibama\b|licenciamento ambiental|reserva legal",
    "Empresarial": r"empresarial|recuperacao judicial|falencia|falimentar|falid|societari|propriedade industrial|\bmarca\b|patente|\binpi\b|sociedade anonima|acionista|titulo de credito|duplicata|desconsideracao da personalidade|franquia|sociedade limitada|cedula de credito",
    "Trabalho": r"direito do trabalho|reclamante|reclamada|verbas rescisorias|horas extras|vinculo empregaticio|\bclt\b|justa causa|insalubridade|adicional de periculosidade|\bfgts\b|terceirizacao",
    "Civil": r"direito civil|direito privado|(?<!processo )(?<!processual )\bcivil\b(?! publica| e processual civil\. agravo)|responsabilidade civil|sistema financeiro da habitacao|busca e apreensao|contratual|mutuo|corretagem|hipoteca|direitos autorais|direito de vizinhanca|associacao de moradores|acidente de (?:transito|veiculo)|dever de reparar|erro medico|usucapiao|possessori|reintegracao de posse|condomini|locacao|contratos?\b(?! administrativ)|compra e venda|danos? mora|imobiliari|seguro|promessa de compra|alienacao fiduciaria|indenizac|arrendamento",
    "Processo civil": r"processual civil|processo civil|direito processual|embargos de declaracao|impugnacao especifica|art(?:igo|s)?\.? (?:489|1\.?022|932)|sumulas? n?[.ºos ]*(?:182|115|187|168|315)|desercao|preparo|intempestiv|honorarios (?:recursais|advocaticios|de sucumbencia|sucumbenciais)|cumprimento de sentenca|recurso extraordinario|dissidio jurisprudencial|admissibilidade|prequestionamento|negativa de prestacao",
}
_TEMAS = {k: re.compile(v) for k, v in _TEMAS.items()}
_LEIS = {
    "Criminal": r"DEL:002848|DEL:003689|LEI:011343|LEI:007210|LEI:012850|LEI:010826|LEI:011340",
    "Consumidor": r"LEI:008078|LEI:009656",
    "Previdenciário": r"LEI:008213|LEI:008212|LEI:008742",
    "Tributário": r"LEI:005172|LEI:006830",
    "Administrativo": r"LEI:008112|LEI:008429|LEI:008666|LEI:014133|LEI:012016",
    "Ambiental": r"LEI:012651|LEI:009605|LEI:006938",
    "Empresarial": r"LEI:011101|LEI:009279|LEI:006404",
    "Trabalho": r"DEL:005452",
}
_LEIS = {k: re.compile(v) for k, v in _LEIS.items()}
_ESPECIFICAS = ("Família e sucessões", "Previdenciário", "Consumidor", "Empresarial", "Ambiental",
                "Tributário", "Trabalho", "Administrativo", "Civil")


def materia(ementa, orgao="", classe="", leis="", permitidas=None):
    """`permitidas`: competência do órgão, quando ela define a matéria."""
    if permitidas and len(permitidas) == 1:
        return permitidas[0]
    base = sem_acento(juntar(ementa)).lower()
    # títulos da ementa: até a primeira tese numerada
    m = re.search(r"\s(?:1\s?[.\-)]|i\s?[.\-)]|i\. caso em exame)\s", base[:1500])
    titulo = base[: m.start() if m and m.start() > 25 else 350]
    resto = base[len(titulo):]
    pontos = {}
    for nome, r in _TEMAS.items():
        if permitidas and nome not in permitidas:
            continue
        no_titulo = {x.group(0) for x in r.finditer(titulo)}
        # rótulo do ramo na abertura ("TRIBUTÁRIO.", "DIREITO DO CONSUMIDOR.") vale mais
        abre = bool(r.search(titulo[:90]))
        p = 3 * len(no_titulo) + 2 * abre + min(3, len(r.findall(resto)) * 0.5)
        if nome in _LEIS and leis and _LEIS[nome].search(leis):
            p += 2
        if p:
            pontos[nome] = p
    proc = pontos.pop("Processo civil", 0)
    pontos = {k: v for k, v in pontos.items() if v >= 2}
    if pontos:
        # "Civil" é genérica: um ramo específico no título ganha dela
        espec = {k: v for k, v in pontos.items() if k != "Civil"}
        if espec and max(espec.values()) >= 3:
            pontos = espec
        return max(pontos, key=lambda k: (pontos[k], -MATERIAS.index(k)))
    return "Processo civil" if proc else "Não identificada"


# -------------------------------------------------------- dados pessoais
_CPF = re.compile(r"\b\d{3}\.?\d{3}\.?\d{3}-\d{2}\b")
_RG = re.compile(r"\b(RG|CPF|CTPS|CNH|NIT|PIS/PASEP)((?:/MF)?\s*(?:n[.ºo°]*\s*)?:?\s*)[\d][\d.\-/xX]{4,}")
# "conta corrente n. 1.234-5": número de conta de banco. A agência sozinha é pública; conta judicial e "prestação de contas n. <processo>" ficam.
_CONTA = re.compile(r"(?i)\b(conta(?:[- ]?(?:corrente|poupan[çc]a|sal[aá]rio|banc[aá]ria|digital))?\s*(?:sob o )?(?:n[.ºo°]{1,3}|n[uú]mero)\s*(?:n[.ºo°]{1,3}\s*)?:?\s*)(?!\d{7}-\d{2}\.\d{4})\d[\d.\-/]{2,}[\dxX](?:-?[A-Z]\b)?")
_EMAIL = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
_FONE = re.compile(r"\(\d{2}\)\s?9?\d{4}[-\s]?\d{4}\b")
_NOME_P = r"(?:[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ][a-záâãàéêíóôõúçü]+|[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ]{3,}|[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ]\.)"
_NOME = _NOME_P + r"(?:\s+(?:d[aeo]s?|DA|DE|DO|DOS|DAS|e|E)\s+" + _NOME_P + r"|\s+" + _NOME_P + r"){1,6}"
_PAPEL = (r"(?:[Pp]aciente|[Rr]éus?|[Rr]é|[Cc]orréus?|[Cc]orré|[Vv]ítimas?|[Aa]cusad[oa]s?|[Dd]enunciad[oa]s?|[Ss]entenciad[oa]s?"
          r"|[Cc]ondenad[oa]s?|[Aa]utor(?:a|es|as)?|[Aa]gravantes?|[Aa]gravad[oa]s?|[Rr]ecorrentes?|[Rr]ecorrid[oa]s?|[Ee]mbargantes?|[Ee]mbargad[oa]s?"
          r"|[Aa]pelantes?|[Aa]pelad[oa]s?|[Ii]mpetrantes?|[Rr]equerentes?|[Rr]equerid[oa]s?|[Ee]xecutad[oa]s?|[Ee]xequentes?|[Ii]nvestigad[oa]s?"
          r"|[Tt]estemunhas?|[Gg]enitora?|[Mm]enor|[Ff]alecid[oa]|[Dd]e cujus|[Ss]egurad[oa]|[Ss]ra?\.|[Ss]enhora?|[Dd]ra?\.|[Aa]dvogad[oa]s?"
          r"|em favor d[eo]|nome d[eo])")
_CITA_NOME = re.compile(r"\b(" + _PAPEL + r")(,?\s+)(" + _NOME + r")")
# palavras com inicial maiúscula que não são nome de pessoa
_NAO_NOME = re.compile(
    r"(?i)\b(?:min(?:istr[oa])?s?|desembargador\w*|ju[ií]z\w*|rel(?:ator\w*)?|tribuna\w*|turma|se[çc][ãa]o|c[âa]mara|corte|superior|supremo|federa\w*|estad\w*|uni[ãa]o"
    r"|fazenda|p[úu]blic\w*|minist[ée]rio|procurador\w*|defensor\w*|munic[ií]pio|distrito|justi[çc]a|c[óo]digo|lei|constitui\w*|s[úu]mula|tema|art|artigo|banco|caixa"
    r"|instituto|inss|companhia|cia|ltda|s\.?/?a|eireli|associa\w*|sindicato|conselho|funda[çc]\w*|empresa|cooperativa|seguradora|sa[úu]de|recurso|agravo|especial"
    r"|habeas|corpus|embargos|apela\w*|a[çc][ãa]o|direito|processo|civil|penal|estatuto|regimento|carta|magna|pol[ií]cia|delegad\w*|receita|ag[êe]ncia|secretaria|governo|presidente"
    r"|provid\w*|desprovid\w*|conhecid\w*|parcial\w*|n[ãa]o|preliminar\w*|m[ée]rito|alega\w*|incid[êe]ncia|inciso|c\.?|cpc|cpp|stj|stf|universidade|escola|hospital|condom[ií]nio|esp[óo]lio|sociedade|servi[çc]os?|com[ée]rcio|ind[úu]stria"
    r"|cervejaria|fertilizantes|centro|cl[íi]nicas?|hotel|hot[ée]is|restaurante|padaria|lojas?|f[áa]brica|gr[áa]fica|editora|frigor[íi]fico|oncol[óo]gic\w*|ltda|engenharia|constru\w*|incorpora\w*|imobili[áa]ri\w*|transport\w*|telecom\w*|seguros?|energia|supermercado\w*|produtos|participa[çc]\w*|administra\w*|holding|comiss[ãa]o|territ[óo]rios?|autarqui\w*|departamento|superintend[êe]ncia|assembleia|prefeitura|c[âa]mbio|cr[ée]dito|consórcio|clube|igreja|col[ée]gio|laborat[óo]rio|farm[áa]cia|na[çc]\w*|brasil\w*|consumidor\w*|servidor\w*|trabalhador\w*|contribuinte\w*|parte|outros?|outras?"
    r"|dano\w*|prova\w*|pretens\w*|aus[êe]ncia|viola[çc]\w*|benef[ií]cio|pris[ãa]o|crime\w*|pena|absolvi\w*|preenchi\w*|requisito\w*|pedido|decis[ãa]o|ac[óo]rd[ãa]o|senten[çc]a|reexame|necessidade|possibilidade|impossibilidade"
    r"|segur\w+|contrat\w*|respons\w*|legitimidade|ilegitimidade|prescri\w*|execu[çc]\w*|condena\w*|multa|reincident\w*|prim[áa]ri\w*|r[ée]u\w*|pessoa|menor\w*|idos\w*|advogad\w*|honor[áa]rios)\b")


with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "prenomes.txt"), encoding="utf-8") as _f:
    _PRENOMES = frozenset(_f.read().split())
# Palavras que aparecem em minúsculas nas ementas, tiradas da própria base. Em texto todo em
# maiúsculas é o que mostra onde acaba o nome: "JOÃO E MARIA VENDIAM" para em "VENDIAM".
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "comuns.txt"), encoding="utf-8") as _f:
    _COMUNS = frozenset(_f.read().split())
_TOKEN = re.compile(r"[A-Za-zÀ-ÿ]+\.?|\S")
_INICIAL = re.compile(r"\b[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ][A-Za-zÀ-ÿ]{2,}")
_LIGA = {"da", "de", "do", "das", "dos", "e"}
# antes de um nome que deve ficar: julgador, doutrina com cargo, lugar, lei, instituição
_ANTES_MANTER = re.compile(
    r"(?i)(?<![\w])(?:min(?:istr[oa])?s?\.?|rela?(?:tor)?(?:a)?\.?|relator\w*|relator\(a\):?|ac[óo]rd[ãa]o|desembargador\w*|des\.?|ju[ií]z\w*|vista|p/|lei|leis|munic[ií]pios?|cidades?|comarcas?|foro|rua|avenida|av\.|bairro|localidade|distrito|loteamento|praia|balne[áa]rio"
    r"|s[ãa]o|san|santo|santa|porto|hospital|funda[çc][ãa]o|universidade|instituto|escola|caso|penitenci[áa]ri[ao]|pres[ií]dio|opera[çc][ãa]o|projeto|aeroporto|rodovia|fazenda|usina|col[ée]gio"
    r"|marca|tecnol[óo]gica|portos|dom|doutrina|professor\w*|prof\.|in|apud|editora|casa|banco|lojas?|grupo|construtora|empresa|sociedade|companhia)"
    r"(?:,?\s+(?:o|a|d[aeo]s?|para|convocad\w+|municipal|regional|fed(?:eral|\.:?)|tjsp|tjrs|trf\w*|\())*[\s,:(\"“'‘–-]*$")
_JULGADORES = {sem_acento(n).lower() for n in (
    "Roberto Barroso", "Luís Roberto Barroso", "Gilmar Mendes", "Edson Fachin", "Luiz Edson Fachin", "Ricardo Lewandowski",
    "André Mendonça", "Flávio Dino", "Alexandre de Moraes", "Cármen Lúcia", "Luiz Fux", "Joaquim Barbosa", "Celso de Mello",
    "Marco Aurélio", "Marco Aurélio Mello", "Dias Toffoli", "Nunes Marques", "Cristiano Zanin", "Rosa Weber", "Teori Zavascki",
    "Diva Malerbi", "Enrico Tullio Liebman", "Nídia Corrêa Lima", "Cezar Peluso", "Ellen Gracie", "Ayres Britto", "Eros Grau", "Sepúlveda Pertence", "Helio Tornaghi")}


def registrar_julgadores(nomes):
    """Relatores conhecidos nunca são escondidos."""
    _JULGADORES.update(sem_acento(juntar(n)).lower() for n in nomes if n)


_EMPRESA = re.compile(r"\b(?:LTDA|S\.?/?A|EIRELI|EPP|CIA|COMPANHIA)\b")


_VERBO = re.compile(r"\w{3,}(?:avam?|aram|eram|iram)|(?:vend|faz|traz|hav|sab|pod|dev|diz|receb)iam?|(?:man|re)?tinham?")


def _comum(palavra):
    p = sem_acento(palavra).lower().strip(".'")
    return _VERBO.fullmatch(p) and p not in _PRENOMES or p in _COMUNS and p not in _PRENOMES or p in ("a", "o", "as", "os", "ao", "aos") or palavra in ("É", "À", "E")


def so_o_nome(nome):
    """Em maiúsculas, a parte inicial que é nome; vazio se começa por palavra comum."""
    if not nome.isupper():
        return nome
    fim = 0
    for m in re.finditer(r"\S+", nome):
        p = m.group(0)
        if fim and p.lower() in _LIGA:
            continue  # "DA", "E": só contam se vier outro nome depois
        if _comum(p.strip(",;:()")):
            break
        fim = m.end()
    so = nome[:fim]
    # uma palavra só que não é prenome, ou começo de razão social: "CARBONO QUÍMICA LTDA."
    if fim < len(nome) and (" " not in so and sem_acento(so).lower() not in _PRENOMES or _EMPRESA.search(nome[fim:])):
        return ""
    return so


def _estender_nome(t, i):
    """A partir de i, avança por palavras de nome próprio. Devolve (fim, quantas)."""
    fim, n, pos = i, 0, i
    maiusc = None
    while pos < len(t):
        m = re.compile(r"[A-Za-zÀ-ÿ']+").match(t, pos)
        if not m:
            break
        p = m.group(0)
        if p.lower() in _LIGA and n:
            pos = m.end() + 1
            if t[m.end():pos] != " ":
                break
            continue
        if not p[0].isupper() or _NAO_NOME.fullmatch(p) or (len(p) == 1 and n == 0):
            break
        if maiusc is None:
            maiusc = p.isupper()
        elif maiusc != p.isupper() and len(p) > 1:
            break
        if maiusc and n and _comum(p) and (len(p) > 3 or t[m.end():m.end() + 1] != "."):  # "S." pode ser inicial
            break
        fim, n = m.end(), n + 1
        if n == 7:
            break
        prox = t[fim:fim + 2]
        if prox[:1] == " ":
            pos = fim + 1
        elif len(p) == 1 and prox == ". ":
            pos = fim + 2
        else:
            break
    return fim, n


# nome sozinho só some quando o papel vem colado: "o adolescente Fulano", "RÉU FULANO", "a outra vítima, Fulano,"
_PAPEL_SO = (r"(?i:\b(?:infantes?|menor(?:es)?|crian[çc]as?|filh[oa]s?|adolescentes?|genitor(?:a|es|as)?|m[ãa]e|pai|irm[ãa]os?|irm[ãa]s?|espos[oa]|companheir[oa]|v[íi]timas?|(?:cor)?r[ée]us?|autor(?:a|es|as)?|pacientes?"
             r"|apelad[oa]s?|apelantes?|agravad[oa]s?|agravantes?|embargantes?|embargad[oa]s?|acusad[oa]s?|informantes?|testemunhas?(?: (?:presencia(?:l|is)|ocular(?:es)?|policia(?:l|is)|sigilosas?|protegidas?))?|denunciad[oa]s?|condenad[oa]s?|sentenciad[oa]s?|recorrentes?|recorrid[oa]s?"
             r"|requerid[oa]s?|requerentes?|exequentes?|executad[oa]s?|inventariantes?|herdeir[oa]s?|segurad[oa]s?|demandad[oa]s?|demandantes?)|\[nome omitido\](?:,| e))")
_SO_COLADO, _SO_VIRGULA = re.compile(_PAPEL_SO + " $"), re.compile(_PAPEL_SO + ", $")
_MARCO = re.compile(r"(?i)marcos? (?:tempora|inicia|fina|interrupt|suspensiv|modulat|estabelecid|fixad|definid|legal|civil|regulat|zero|prescri|para|d[aeo])")


# "Rel. Minª. Maria Thereza", "Rel.ª Des.ª Fulana", "Rel. Des. Aiston Henrique", "lição de Fulano", "(NEVES, Daniel Amorim": julgador e autor de livro ficam
_ANTES_JULGADOR = re.compile(r"(?:(?<![\wÀ-ÿ])(?i:min(?:a|i|is|istr[oa])?|rela?(?:tor)?a?|desa?(?:embargador|emb)?a?|ju[ií]za?|cons(?:elheir[oa])?)(?:\s?\(a\)|[ªº.])*(?i:\s*(?:fed(?:eral|\.)|conv(?:ocad[oa]|\.)|designad[oa]|p/ ?ac[óo]rd[ãa]o))*:?\s*)+(?:[A-ZÀ-Ü][A-Za-zÀ-ÿ]+ |(?:[A-Z]\. ?)+)?$")
_ANTES_CITADO = re.compile(r"(?i:\b(?:li[çc][ãa]o|li[çc][õo]es|magist[ée]rio|esc[óo]lio|ensinamentos?|obra|palavras|doutrina) d[aeo]s? |\b(?:ensina|leciona|preleciona|esclarece o professor|adverte o professor)m? )$"
                           r"|(?:[(;“\"]|\b[Ii]n:|\bCf\.) ?[A-ZÀ-Ü]{3,}(?: [A-ZÀ-Ü]{3,})?, $")
_DEPOIS_EMPRESA = re.compile(r"\s*(?:&|(?i:ltda|eireli|epp|spe|com[ée]rcio|ind[úu]stria|engenharia|transportes|construtora|constru[çc][õo]es|empreendimentos|advogados|advocacia|incorpora[çc]|im[óo]veis|ve[íi]culos|alimentos|confec[çc][õo]es|servi[çc]os|holdings?|participa[çc][õo]es|securitizadora|ar condicionado|de seguridade)\b|-(?i:moldados|m[óo]veis)\b|S\.? ?/?A\b|ME\b)")


def _esconder_por_prenome(t):
    saida, ult, pular = [], 0, 0
    for m in _INICIAL.finditer(t):
        if m.start() < max(ult, pular):
            continue
        if sem_acento(m.group(0)).lower() not in _PRENOMES:
            continue
        if _MARCO.match(t, m.start()):
            continue
        fim, n = _estender_nome(t, m.start())
        pular = fim
        antes = t[max(0, m.start() - 45):m.start()]
        if n < 2:
            # prenome sozinho: só quando o contexto deixa claro que é parte
            if n == 1 and m.group(0).lower() != "abril" and (_SO_COLADO.search(antes) or not m.group(0).isupper() and _SO_VIRGULA.search(antes) or re.search(r"(?:" + _PAPEL + r"|[Rr]ecursos?(?: especia(?:l|is))?(?: d[eo])|[Aa]gravos?(?: \w+)? de|RECURSO(?: ESPECIAL)? DE|\[nome omitido\](?:,| e)) $", antes)):
                saida += [t[ult:m.start()], "[nome omitido]"]
                ult = fim
            continue
        nome = sem_acento(t[m.start():fim]).lower()
        if _ANTES_MANTER.search(antes) or _ANTES_JULGADOR.search(antes) or _ANTES_CITADO.search(antes) and not t[m.start():fim].isupper() or nome.startswith(("maria da penha", "carolina dieckmann", "john deere")):
            continue
        if any(nome.startswith(j) or j.startswith(nome) or j.endswith(" " + nome) for j in _JULGADORES):
            continue
        if _DEPOIS_EMPRESA.match(t, fim) or nome.endswith(" s") and re.match(r"\s?/?A\b", t[fim:]):
            continue
        saida += [t[ult:m.start()], "[nome omitido]"]
        ult = fim
    return "".join(saida) + t[ult:] if saida else t


_INTERPOSTO = re.compile(r"\b((?:[Ii]nterpost\w+|[Oo]post\w+|[Ii]mpetrad\w+|[Aa]juizad\w+|[Pp]ropost\w+|INTERPOST\w+|OPOST\w+|IMPETRAD\w+) (?:por|pel[oa]|POR|PEL[OA]) )(" + _NOME + ")")
_LISTA = re.compile(r"(\[nome omitido\])((?:,| e| E) )(" + _NOME + ")")


# primeiro nome raro que sobrou antes do trecho já escondido: "de Franco [nome omitido]"
_SOBRA_ANTES = re.compile(r"(\b(?:d[aeo]|por|em favor de|e|a|ao)\s)([A-ZÁÂÃÉÊÍÓÔÕÚÇ][a-záâãéêíóôõúçü]+)\s\[nome omitido\]")


# "APELO DE LUCAS", "RÉ PATRÍCIA", "DROGAS QUE BRUNO GUARDAVA": em maiúsculas, prenome sozinho no meio da frase
_SOLTO = re.compile(r"(?<![\wÀ-ÿ])((?:DE|POR|COM|À|A|O|AO|E|PARA|QUE|CONTRA|ENTRE|ENQUANTO|(?:COR)?R[ÉE]S?|OFENDID[OA]|REEDUCAND[OA]|INSURGENTE|INTERESSAD[OA]|EXECUTAD[OA]|FORNECEDOR|DEVEDORA?),? \(?)([A-ZÀ-Ü]{3,})(?![\wÀ-ÿ-])")
_SOLTO_MIN = re.compile(r"(?<![\wÀ-ÿ])((?:de|por|com|à|a|ao|e|para|que|contra|entre|(?:cor)?ré),? \(?)([A-ZÀ-Ü][a-zà-ÿ]{2,})(?=[ .,;)]|$)(?!(?: d[aeo]s?)? [A-ZÀ-Ü])")
_SOLTO_NAO = {"marco", "marcos", "rosa", "conceicao", "lourdes", "aurora", "salete", "marina", "maria", "vitoria", "gloria", "socorro", "neves", "luz", "cruz", "edel", "abril", "domingos", "augusta", "salvador", "olinda", "catarina"}
_SOLTO_LUGAR = re.compile(r"(?:MUNIC[ÍI]PIOS?|MUNICIPAL|MUNICIPALIDADE|CIDADES?|COMARCAS?|PREFEITURA|C[ÂA]MARA|BAIRRO|DISTRITO|LOCALIDADE|HOSPITAL|TRIBUNAL|JUSTI[ÇC]A|TABELIONATO|NOTAS|COL[ÉE]GIO|ESCOLA|RUA|AVENIDA|RODOVIA|PONTE|LOTEAMENTO|EDIF[ÍI]CIO|RESIDENCIAL|CONDOM[ÍI]NIO"
                          r"|VARAS?(?: [ÚU]NICA| C[ÍI]VEL| CRIMINAL)?|FORO|PRAIA|ESTADO|REGI[ÃA]O|CORA[ÇC][ÃA]O|SENHORA|FUNDA[ÇC][ÃA]O|INSTITUTO|LEI|SERRA|VALE|PORTO|PRES[ÍI]DIO|PENITENCI[ÁA]RIA|P[ÚU]BLICOS?|DOUTRINA|DIC[ÇC][ÃA]O|LI[ÇC][ÃA]O|LI[ÇC][ÕO]ES|FL[ÁA]VIO|SANTO|S[ÃA]O|GERCINO)"
                          r"(?: D[EAO]| E)? $|(?:\bREL|\bDES|\bMIN|\bRELATOR\w*|\bRELA|\bMINISTR[OA]S?|\bDESEMBARG\w+|\bJU[ÍI]ZA?|\bIN|\bAPUD)\b[^;]{0,45}$", re.I)
_SOLTO_EMPRESA = re.compile(r"\s*&|[^.;]{0,40}?\b(?:LTDA|EIRELI|S\.?/?A|CIA|ME|EPP|NEG[ÓO]CIOS|RESTAURANTE|COM[ÉE]RCIO|IM[ÓO]VEIS|TRANSPORTES)\b")
_PAR_ANTES = re.compile(r"(?<![\wÀ-ÿ])((?:DE|POR|COM|A|AO|ENTRE|PARA|QUE|R[ÉE]US?|R[ÉE]S?|APELANTES|ACUSADOS|CORR[ÉE]US|[A-ZÀ-Ü]{3,},) )([A-ZÀ-Ü]{4,})(,| E) \[nome omitido\]")
_PAR_DEPOIS = re.compile(r"(\[nome omitido\](?:,| E) )([A-ZÀ-Ü]{4,})(?=[ .,;)]|$)(?! (?:TURMA|SE[ÇC][ÃA]O|C[ÂA]MARA|VARA|GRUPO|IND[ÚU]STRIA|COM[ÉE]RCIO|LTDA))")


_CARGO = re.compile(r"(?:EX-?)?(?:PREFEIT|VEREADOR|SECRET[ÁA]RI|GOVERNADOR|DEPUTAD|S[ÓO]CI|DIRETOR|GERENTE)")


def _raro(p):
    """Palavra em maiúsculas que nunca aparece em minúsculas nas ementas: ao lado de um nome, é outro nome."""
    return sem_acento(p).lower() not in _COMUNS and sem_acento(p).lower() not in _SOLTO_NAO and not _NAO_NOME.fullmatch(p) and not _CARGO.match(p)


def _esconder_soltos(t):
    def troca(m):
        nome = sem_acento(m[2]).lower()
        if m.start(2) < fim[0] or nome not in _PRENOMES or nome in _COMUNS or nome in _SOLTO_NAO or nome in _MARCAS or _SOLTO_LUGAR.search(t[max(0, m.start() - 60):m.start(2)]):
            return None
        f, _ = _estender_nome(t, m.start(2))
        inteiro = sem_acento(t[m.start(2):f]).lower()
        if f < m.end() or any(j == inteiro or j.startswith(inteiro + " ") and " " in inteiro or inteiro.startswith(j) or j.endswith(" " + inteiro) and " " in inteiro for j in _JULGADORES):
            return None
        return None if _SOLTO_EMPRESA.match(t, f) or _DEPOIS_EMPRESA.match(t, f) else f
    for padrao in (_SOLTO, _SOLTO_MIN):
        saida, fim = [], [0]
        for m in padrao.finditer(t):
            f = troca(m)
            if f:
                saida += [t[fim[0]:m.start(2)], "[nome omitido]"]
                fim[0] = f
        t = "".join(saida) + t[fim[0]:]
    for _ in range(4):  # "RÉUS DOGLAS E [nome omitido]": o vizinho de um nome é outro nome
        n = _PAR_ANTES.sub(lambda m: f"{m[1]}[nome omitido]{m[3]} [nome omitido]" if _raro(m[2]) else m[0], t)
        n = _PAR_DEPOIS.sub(lambda m: f"{m[1]}[nome omitido]" if _raro(m[2]) else m[0], n)
        if n == t:
            break
        t = n
    return t


_LUGAR = re.compile(r"(?i)\b(?:rua|avenida|bairro|loteamento|edif[ií]cio|residencial|comarca|vara|rio|serra|santa catarina|florian[óo]polis|joinville|blumenau|chapec[óo]|crici[úu]ma|itaja[ií]|lages|jaragu[áa]|balne[áa]rio|palho[çc]a|festival|programa|projeto|plano|registro|cart[óo]rio|emenda|decreto|resolu[çc][ãa]o|portaria|norma|teoria|princ[ií]pio|termo|medida|laudo|taxa|certid[ãa]o|poder|edital|curso|zona|[áa]rea|unidade|centro|grupo|marca|plataforma|sistema|cadastro|celesc|casan|detran|samae|marketplace|mercado|google|facebook|serasa|loja\w*|auto|motors|ve[ií]culos)\b")

# Nome completo no meio da frase, sem o papel ao lado: "instituída por Fulana de Tal", "caso Fulano de Tal seja solto".
# Precisa começar por um prenome ou ter um sobrenome comum, e não ser lugar, empresa, julgador nem autor de livro.
_SOBRENOMES = set("""almeida alves amaral andrade antunes araujo azevedo barbosa barcelos barros becker bezerra bittencourt borges brandao camargo cardoso carvalho cavalcante cavalcanti coelho correa correia costa cunha dantas dias domingues duarte evangelista farias
fernandes ferreira figueiredo fonseca furtado gomes goncalves guimaraes hoffmann lacerda lima lopes macedo machado magalhaes marques martins mattos medeiros melo mello mendes menezes mesquita monteiro moraes morais moreira moura muller nascimento nogueira novaes nunes
oliveira pacheco peixoto pereira pinheiro pinto pires queiroz ramos rezende resende ribeiro rocha rodrigues sampaio santos schmidt schmitz schneider silva silveira siqueira soares souza sousa tavares teixeira vasconcelos vieira weber xavier""".split())
_LIVRE = re.compile(r"(?<![\wÀ-ÿ])([a-zà-ÿ]{1,14},? )([A-ZÀ-Ü][a-zà-ÿ]+(?: (?:d[aeo]s? )?[A-ZÀ-Ü][a-zà-ÿ]+){1,6})(?![\wÀ-ÿ]|/[A-Z]{2}\b| ?[-–(] ?[A-Z]{2}\b)")
_LIVRE_COMECO = {"sao", "san", "santa", "santo", "santana", "montes", "monte", "belo", "porto", "ribeirao", "campo", "campos", "rio", "vila", "serra", "barra", "lagoa", "usina", "subsecao", "jurisprudencia", "doutrina",
    "casa", "bar", "mercearia", "mina", "corrego", "chacara", "granja", "comunidade", "certidao", "certidoes", "nova", "novo", "universidad", "chico", "edital", "termo", "nota", "supermercado", "mercado", "farmacia", "sindrome", "sitio", "capao", "fazenda", "rancho", "escola", "instituto", "projeto"}
_LIVRE_ANTES = re.compile(r"(?i)(?:\b(?:in|apud|rel|relator\w*|min|ministr\w+|des|desembargador\w*|desa|ju[ií]z\w*|dra?|prof|professor\w*|procurador\w*|ac[óo]rd[ãa]o|voto|li[çc][ãa]o|li[çc][õo]es|leciona|ensina|doutrina\w*|autores|obra|livro|magist[ée]rio|escólio|segundo|conforme|dizeres|citad\w+ por)\b[^;]{0,60}"
    r"|\b(?:munic[íi]pio\w*|comarca\w*|cidade|distrito|prefeit\w+|c[âa]mara|rua|avenida|pra[çc]a|rodovia|ponte|bairro|fazendas?|s[íi]tio|escola|col[ée]gio|usina|barragem|hospital|maternidade|santa casa|sindicato|associa[çc][ãa]o|par[óo]quia|subse[çc][ãa]o|se[çc][ãa]o|vara\w*|ssj|regi[ãa]o|campus|instituto|funda[çc][ãa]o|universidade|faculdade|centro|unidade|presídio|penitenci[áa]ria|parque|aeroporto|edif[íi]cio|residencial|loteamento|condom[íi]nio|terra ind[íi]gena|comunidade|quilomb\w+|empresa|banco|loja|caso|opera[çc][ãa]o|programa|projeto|pr[êe]mio|lei|teoria|s[íi]ndrome|doen[çc]a|teste|m[ée]todo|de [A-ZÀ-Ü][\wÀ-ÿ]+(?:,| e))\b[^.;]{0,30})$")
_LIVRE_MEIO = re.compile(r"(?<![\wÀ-ÿ])(?!(?:Apela|Recurso|Agravo|Embargo|Esp[óo]lio|Defesa|Remessa|Pedido|Reclamo))[A-ZÀ-Ü][a-zà-ÿ]+ d[aeo]s? $")
_LIVRE_CASO = re.compile(r" (?:seja|sejam|venha|venham|esteja|estejam|fique|fiquem|volte|voltem|permane[çc]am?)\b")
_LIVRE_EMPRESA = re.compile(r"[^.;,]{0,60}?(?:&|(?i:\bltda|\beireli|\bcia\b)|S\.? ?/?A\b|\bME\b|\bEPP\b|\bSPE\b)")


# o que ainda sobrava: "defensor dativo Ito de Sá", "extinta a punibilidade de Zoe Domingues", "(Luana, Joelso e [nome omitido])",
# "da primeira recorrente (Mariana)", "OAB/SC 19.508" e placa de veículo
_DATIVO = re.compile(r"(?i:(?<![\wÀ-ÿ])(?:defensora?|advogad[oa]|curadora?)(?: especial)? (?:dativ[oa]|nomead[oa]),? (?:dra?\.? )?)(" + _NOME + ")")
_PUNIBILIDADE = re.compile(r"(?i:\bpunibilidade d[aeo]s? (?:r[ée]us? |acusad[oa] |agente |apelante |paciente |sentenciad[oa] |recorrente )?)(" + _NOME + ")")
_PAR_MINUSCULO = re.compile(r"(?<![\wÀ-ÿ.])([A-ZÀ-Ü][a-zà-ÿ]{2,})(, e | e |, )(?=\[nome omitido\])")
_ENTRE_PARENTESES = re.compile(r"(?i:\b(?:recorrentes?|recorrid[oa]s?|apelantes?|apelad[oa]s?|agravantes?|agravad[oa]s?|embargantes?|r[ée]us?|corr[ée]us?|autora?|v[íi]timas?|acusad[oa]s?|pacientes?|testemunhas?|filh[oa]s?|menor|crian[çc]a|genitora?|m[ãa]e|pai|ofendid[oa]s?) )\(([A-ZÀ-Ü][a-zà-ÿ]{2,})\)")
_OAB = re.compile(r"(\bOAB(?: ?[/-]? ?[A-Z]{2}\b)?(?:,? (?:sob )?(?:o )?n[.ºo°]*)? ?)(?!8\.?906)\d{1,3}\.?\d{3}(?:-?[A-Z]\b)?")


def _esconder_sobras(t):
    def nome_de_gente(m):
        nome = so_o_nome(m[1])
        p = [x for x in sem_acento(nome).lower().split() if len(x) > 3 or x not in ("da", "de", "do", "das", "dos", "e")]
        if len(p) < 2 or _NAO_NOME.search(nome) or _LUGAR.search(nome) or not (p[0] in _PRENOMES or _raro(p[0])) or not (m.re is _DATIVO or _raro(p[-1]) or p[-1] in _SOBRENOMES):
            return m[0]
        return m[0][:-len(m[1])] + "[nome omitido]" + m[1][len(nome):]
    t = _PUNIBILIDADE.sub(nome_de_gente, _DATIVO.sub(nome_de_gente, t))
    t = _ENTRE_PARENTESES.sub(lambda m: m[0].replace("(" + m[1] + ")", "([nome omitido])") if sem_acento(m[1]).lower() in _PRENOMES else m[0], t)
    for _ in range(4):
        def vizinho(m):
            p = sem_acento(m[1]).lower()
            return "[nome omitido]" + m[2] if p not in _SOLTO_NAO and p not in _MARCAS and (p in _PRENOMES or m[2] == " e " and re.search(r"[(,] $", m.string[:m.start()]) and _raro(m[1])) else m[0]
        n = _PAR_MINUSCULO.sub(vizinho, t)
        if n == t:
            break
        t = n
    return t


def _esconder_livres(t):
    achados = set()

    def troca(m):
        nome, antes = so_o_nome(m[2]), m.string[max(0, m.start() - 90):m.end(1)]
        p = [x for x in sem_acento(nome).lower().split() if x not in ("da", "de", "do", "das", "dos")]
        if len(p) < 2 or p[0] in _LIVRE_COMECO or not (p[0] in _PRENOMES or p[-1] in _SOBRENOMES or p[0] not in _COMUNS and len(set(p[1:]) & _SOBRENOMES)):
            return m[0]
        if p[:2] == ["marco", "legal"] or _NAO_NOME.search(nome) or _LUGAR.search(nome) or sem_acento(nome).lower() in _JULGADORES or set(p) & _MARCAS or _LIVRE_EMPRESA.match(m.string[m.start(2) + len(nome):]):
            return m[0]
        if m[1] in ("da ", "de ", "do ", "das ", "dos ") and _LIVRE_MEIO.search(antes):  # "Hélio do Valle Pereira": é o meio de um nome
            return m[0]
        caso = m[1] == "caso " and _LIVRE_CASO.search(m.string[m.end():m.end() + 80])
        if not caso and not antes.endswith("[nome omitido] e ") and _LIVRE_ANTES.search(antes):
            return m[0]
        achados.add(nome)
        return m[1] + "[nome omitido]" + m[2][len(nome):]
    t = _LIVRE.sub(troca, _LIVRE.sub(troca, t))  # na segunda vez, "[nome omitido] e Beltrano"
    for nome in achados:
        t = t.replace(nome, "[nome omitido]")
    return t


# Iniciais de pessoa ("M. H. DE A."). O tribunal as usa no lugar do nome, e em geral elas ficam. Saem em infância, família,
# violência doméstica e crime sexual, e em qualquer texto quando são da criança ou da vítima: junto com a cidade ou a escola, apontam a pessoa.
_SENSIVEL = re.compile(r"ato infracional|atos infracionais|socioeducativ|poder familiar|acolhimento institucional|\bguarda (?:compartilhada|unilateral|provisoria|d[oa]s? (?:menor|filh|crianca|infante|adolescente))|acao de guarda|alienacao parental|paternidade|acao de alimentos|estupro|vulneravel|dignidade sexual|(?:importunacao|assedio|abuso|exploracao|violencia) sexual|violencia domestica|maria da penha|pornograf")
_L = "[A-ZÁÂÃÀÉÊÍÓÔÕÚÇ]"
_ENTRE = r"(?:(?:d[aeo]s?|e|D[AEO]S?|E) )?"
_DE_QUEM = (r"(?<![\wÀ-ÿ])(?:(?i:pacientes?|menor(?:es)?|crian[çc]as?|adolescentes?|v[íi]timas?|infantes?|ofendid[oa]s?|(?:cor)?r[ée]us?|acusad[oa]s?|representad[oa]s?|apelantes?|agravantes?|recorrentes?|embargantes?|testemunhas?|genitora?|filh[oa]s?)|por|POR|favor de|FAVOR DE),? ")
_INICIAIS = re.compile(rf"(?<![\wÀ-ÿ.])(?<![\dº°ª]-)(?:{_L}\. ?{_ENTRE})+(?:{_L}\.(?![\wÀ-ÿ])|(?![AEOÉÀÓ]){_L}(?=[,;:)]| [a-zà-ÿ]))")
_INICIAIS_SOLTAS = re.compile(rf"({_DE_QUEM})((?:{_L}\.? {_ENTRE}){{2,}}{_L})(?![\wÀ-ÿ])\.?")
_INICIAIS_JUNTAS = re.compile(rf"(\b(?:[Pp]acientes|[Mm]enores|[Cc]rianças|[Aa]dolescentes|[Vv]ítimas|[Ff]ilh[oa]s),? )((?:{_L}{{3,6}}, )*{_L}{{3,6}} e {_L}{{3,6}})(?![\wÀ-ÿ])")
_SIGLA = set("SA CC CP CPC CPP CF CR CTN CDC ECA PU VG AM AA NN DE TJ TJSC STJ STF MP MPF RE HC DJ DJE DO DOU OAB INSS EUA USA US SMJ QO AC AR VU MM ID IP CI RI AI PRI PJ RG PM PF BO ME CV CE PCC TCP PGC".split())
_TERMINA_EM_PAPEL = re.compile(_DE_QUEM + "$")
_TERMINA_EM_CRIANCA = re.compile(r"(?i)(?:\bmenor(?:es)?|crian[çc]as?|adolescentes?|infantes?|v[íi]timas?|ofendid[oa]s?|\bfilh[oa]s?),? (?:d[aeo]s? iniciais )?$")
_AUTOR_CITADO = re.compile(r"[A-ZÀ-Ü]{3,}, $")


def sensivel(texto):
    return bool(_SENSIVEL.search(sem_acento(texto or "").lower()))


_FILHO_SOBRENOME = re.compile(r"(?<![\wÀ-ÿ])[A-ZÀ-Ü][a-zà-ÿ]{2,} Filho,? $")  # "Bezerra Filho, D.E. 17.10.2016": é o Diário Eletrônico


def _esconder_iniciais(t, sempre=False):
    if not (_INICIAIS.search(t) or _INICIAIS_SOLTAS.search(t) or _INICIAIS_JUNTAS.search(t)):
        return t
    tudo = sempre or sensivel(t)

    def troca(m):
        antes = m.string[max(0, m.start() - 30):m.start()]
        if not (tudo or _TERMINA_EM_CRIANCA.search(antes)) or _AUTOR_CITADO.search(antes):
            return m[0]
        if _FILHO_SOBRENOME.search(antes):
            return m[0]
        letras = re.sub(r"\b(?:d[aeo]s?|e|D[AEO]S|D[AEO](?= )|E(?= ))\b|[^A-ZÀ-Ü]", "", m[0])
        if sem_acento(re.sub(r"[^A-ZÀ-Ü]", "", m[0])) in _SIGLA | {"SAE", "CCE", "AME", "AAE"} and not (letras not in ("SA", "CC") and _TERMINA_EM_PAPEL.search(antes)):
            return m[0]
        return "[nome omitido]"
    t = _INICIAIS.sub(troca, t)
    t = _INICIAIS_SOLTAS.sub(lambda m: m[0] if not (tudo or _TERMINA_EM_CRIANCA.search(m[1])) or len(re.findall(rf"\b(?![AEO]\b){_L}\b", m[2])) < 2 else m[1] + "[nome omitido]", t)
    return _INICIAIS_JUNTAS.sub(lambda m: m[1] + "[nome omitido]", t)


# "Pessoa" também é sobrenome. Só vale com prenome na frente, três palavras ou mais e nenhuma palavra comum no meio.
_P_NOME = r"[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-Za-zÀ-ÿ]+"
_SOBRENOME_PESSOA = re.compile(rf"\b{_P_NOME}(?:\s(?:d[aeo]s?\s|D[AEO]S?\s)?{_P_NOME}){{0,3}}?\s(?:de\s|DE\s)?(?:Pessoa|PESSOA)\b(?:\s(?:d[aeo]s?\s|D[AEO]S?\s)?{_P_NOME}){{0,3}}")


_ANTES_RELATOR = re.compile(r"(?i)\brel(?:a|ator|atora)?\.?\s*(?:\(\s*a\s*\))?\s*:?\s*(?:desa?\.?)?\s*$")


def _esconder_pessoa_sobrenome(t):
    def troca(m):
        antes = t[max(0, m.start() - 80):m.start()]
        p = [sem_acento(x).lower() for x in m[0].split() if x.lower() not in _LIGA]
        inteiro = " ".join(sem_acento(x).lower() for x in m[0].split())
        fica = (len(p) < 3 or p[0] not in _PRENOMES or p[1] == "pessoa" and p[0] == "joao" or any(x in _COMUNS for x in p if x != "pessoa")
                or any(j in inteiro or inteiro in j for j in _JULGADORES if "pessoa" in j) or _ANTES_MANTER.search(antes) or _ANTES_RELATOR.search(antes))
        return m[0] if fica else "[nome omitido]"
    return _SOBRENOME_PESSOA.sub(troca, t)


_PAPEL_SOBRENOME = re.compile(_PAPEL_SO.replace("(?:cor)?r[ée]us?", "(?:cor)?r[ée](?:us?|s)?").replace("|\\[nome omitido\\](?:,| e))", ")") + r",? (?:(?i:d[ae] )?(?i:sra?\.?|senhora?) )?(?=[A-ZÀ-Ý])")


def _antes_de_sobrenome(resto):
    """"PAES" é nome em "PAES DA SILVA"."""
    m = re.match(r" (?:(?i:d[aeo]s?) )?([A-ZÀ-Ý][A-Za-zÀ-ÿ]+)", resto)
    return bool(m) and sem_acento(m[1]).lower() in _SOBRENOMES


def _esconder_por_sobrenome(t):
    """"VÍTIMA EDIVALNA FICTA DE SOUSA": depois do papel, prenome fora da lista conta se vier com um sobrenome conhecido."""
    saida, ult, nomes = [], 0, set()
    for m in _PAPEL_SOBRENOME.finditer(t):
        if m.end() < ult:
            continue
        palavras, fim, tem = re.finditer(r"[A-Za-zÀ-ÿ'’-]+", t[m.end():m.end() + 90]), m.end(), False
        for i, p in enumerate(palavras):
            w, simples = p[0], sem_acento(p[0]).lower()
            if m.end() + p.start() > fim + 1:
                break  # pontuação no meio: acabou o nome
            if i and simples in ("de", "da", "do", "dos", "das"):
                prox = re.match(r" ([A-Za-zÀ-ÿ]+)", t[m.end() + p.end():])
                if not prox or not prox[1][0].isupper() or sem_acento(prox[1]).lower() not in _SOBRENOMES and not _raro(prox[1]):
                    break
                fim = m.end() + p.end()
                continue
            if not w[0].isupper() or len(w) < 3 or simples not in _SOBRENOMES | _PRENOMES and not _raro(w) and not (i and _antes_de_sobrenome(t[m.end() + p.end():])) or not i and simples in _SOBRENOMES and simples in _COMUNS:
                break
            tem, fim = tem or i > 0 and simples in _SOBRENOMES, m.end() + p.end()
        if tem and not _EMPRESA.search(t[m.end():fim]) and not re.match(r"\s*(?:&|(?:LTDA|S\.?/?A|EIRELI|ME|EPP|ADVOGAD\w+|ADVOCACIA|COM[ÉE]RCIO|IND[ÚU]STRIA)\b)", t[fim:], re.I):
            saida += [t[ult:m.end()], "[nome omitido]"]
            ult = fim
            nomes.add(t[m.end():fim])
    t = "".join(saida) + t[ult:] if saida else t
    for n in sorted(nomes, key=len, reverse=True):  # o mesmo nome, mais adiante, sem o papel ao lado
        t = re.sub(r"(?i)(?<![\wÀ-ÿ])" + re.escape(n) + r"(?![\wÀ-ÿ])", "[nome omitido]", t)
    return t


# "RECURSO DE DORGEVAL", "RÉU GLEUDES", "condenou Pedro": prenome sozinho, mesmo raro. Empresa e órgão não são dado pessoal: ficam
_QUEM = r"(?:(?:cor)?r[ée]us?|(?:cor)?r[ée]|(?:cor)?rés|(?:acusad|apelad|sentenciad|denunciad|condenad)[oa]s?|apelantes?|r[ée]us apelantes)"
_RECORRENTE = re.compile(r"(?<![\wÀ-ÿ])((?i:(?:recursos?|apelos?|apela[çc](?:[ãa]o|[õo]es)|agravos?|embargos|insurg[êe]ncias?|irresigna[çc][ãa]o|penas?|condena[çc][ãa]o|absolvi[çc][ãa]o|pron[úu]ncia|defesa)"
                         r" (?:(?:interpost|opost|manejad|apresentad|aplicad|impost)[oa]s? |defensiv[oa]s? )?(?:de|por|a) (?:" + _QUEM + r" )?|(?:d[oa]s? |ao |[àa]s? |pel[oa]s? |[oa]s? )" + _QUEM + r" ))([A-ZÀ-Ü][A-Za-zÀ-ÿ]{3,})(?![\wÀ-ÿ/-])")
_RECORRENTE_VERBO = re.compile(r"(?<![\wÀ-ÿ])((?i:condenou|condenar|absolveu|absolver|pronunciou|impronunciou|denunciou|autuou|(?:recursos?|apelos?|apela[çc][ãa]o) d[oa]|em favor d[oa])(?i: o r[ée]u| a r[ée])? )([A-ZÀ-Ü][A-Za-zÀ-ÿ]{3,})(?![\wÀ-ÿ/-])")
_CRIME = re.compile(r"(?i)\b(?:penal|penas?|crimes?|crimina(?:l|is)|den[úu]ncia|delitos?|tr[áa]fico|r[ée]u preso|corr[ée]us?)\b")
_SO_CRIME = re.compile(r"(?i)(?:corr[ée]us?|corr[ée]|acusad[oa]s?|sentenciad[oa]s?|denunciad[oa]s?|condenad[oa]s?|r[ée]us?) $")
_RAMO = re.compile(r"(?i)[^.;]{0,45}?(?:&|\bltda|\beireli|\bcia\b|\bs\.? ?/?a\b|\bepp\b|\bspe\b|\b(?:com[ée]rci|ind[úu]stri|cooperativ|transport|engenhari|constru|servi[çc]os|associa[çc]|funda[çc]|institut|sociedade|advogados|advocacia|empreendiment|distribuidor|administra(?:dora|[çc][ãa]o de)|segur(?:os|adora)|banco|unibanco|bank|incorpora|fundo|consultoria|participa[çc][õo]es|alimentos|energ|centrais|hospital|cl[íi]nica|centro|usina|via[çc][ãa]o|minera[çc]|confedera|sindicato|multimarcas|tecnologia|telecom|internet|brasil|empresa|companhia|editora|assessoria|cr[ée]dito|imobili[áa]ri|agropecu[áa]ri|loca[çc][ãa]o|franchis|qu[íi]mic|farmac|residencial|condom[íi]nio|limitada))| ?[-–(] ?[A-ZÀ-Ü]")
_MARCAS = set("""deere sanepar copel clinipam amil samae raizen econorte microsoft bytedance tiktok nubank unipar cohapar paranaprevidencia parana hammer qualicorp unimed mpdft mpsc mpf itau terracap neoenergia detran bradesco pasep amil novacap inas previ ceam facebook geap cebraspe uber caixa caesb allcare santander
inss pagseguro aymore jari fgts azul iprev multimarcas picpay decolar funcef facta mastercard latam mapfre igesdf iges stellantis cassi cardif notre serasa booking gotogate quallity codhab amazon petrobras
petros hapvida premiere samedil aerovias premium direcional crefisa samsung brasilseg ebac fundefe allianz ibram stone yamaha servix pjbank expedia sistel avianca unity ecad eventim generali urbanizadora
google itaucard fidc mercadolivre delta ibfc funger renault hyundai porsche americanas anhanguera ticketmaster agibank assefaz equatorial shineray pirelli sabemi mondelez globalbev ipanema eletrobras infraero
anatel incra funasa cefet unirio petros sabesp cedae cemig telemar embrapa ebct ecovix economus comlurb emgea cimed tenda kobrasco xerox gerdau celesc casan deinfra portonave whatsapp instagram telegram
telefonica claro vivo oi tim banrisul nubank olx ifood airbnb netflix tesla toyota honda fiat chevrolet volkswagen ford nissan peugeot citroen jeep bmw samarco vale braskem localiza movida unidas azul gol
adidas motors general sinttel wilmar sebrae senai senac sesc sesi funai ibama icmbio antt anvisa cade crea coren crefito cremesc oab fies fnde capes cnpq ufsc udesc furb acafe epagri cidasc unipac interlagos""".split())
_LETRAS = "abcdefghijklmnopqrstuvwxyz"
_TITULOS = {"repetitivo", "repetitivos", "civel", "civeis", "fazenda", "ministerio", "defensoria", "uniao", "distrito", "estado", "municipio", "superior", "inominado", "inominados"}


# "O ACUSADO GOLPEOU A VÍTIMA", "O RÉU LOGRASSE": em maiúsculas, o verbo parece nome
_VERBO_MAI = re.compile(r"\w{2,}(?:ou|eu|iu|[aei]sse|[aei]ssem|avam?|[aei]ram|[aei]ndo|ar|er|ir|[ao]rem|em)|\w+(?:mente|cao|coes|idade|ivel|aveis|avel|ada|adas|ado|ados)")
_RESTO_MAI = {"nesse", "nessa", "neste", "nesta", "deste", "desta", "desse", "dessa", "assim", "entretanto", "todavia", "contudo", "filho", "filha", "filhos", "reveis", "revel", "empos", "apos", "como", "comos",
              "confitente", "confitentes", "coembargante", "embas", "monografia", "prefacio", "desarmonicas", "roboradas", "encceja", "enem", "multirreincidente", "multirreincidentes"}


def _erro_de_digitacao(p):
    """"INTRUMENTO", "DECLARACAOEM": uma letra trocada, a mais ou a menos numa palavra comum. Só palavra longa: "alef" não é "alem"."""
    if len(p) < 7:
        return False
    c = [(p[:i], p[i:]) for i in range(len(p) + 1)]
    perto = {a + b[1:] for a, b in c if b} | {a + b[1] + b[0] + b[2:] for a, b in c if len(b) > 1} | {a + l + b[1:] for a, b in c if b for l in _LETRAS} | {a + l + b for a, b in c for l in _LETRAS}
    return any(x in _COMUNS or x in _TITULOS for x in perto) or any(a in _COMUNS and b in _COMUNS for a, b in c if len(a) > 5 and b)


# "[nome omitido] Diniz": o sobrenome que sobrou
_SOBROU_FICA = {"assim", "rica", "dumont", "janeiro", "into", "actros", "axor", "axoit", "atego", "catarina", "aparecida"}
_SOBROU = re.compile(r"\[nome omitido\]( (?:d[aeo]s? |D[AEO]S? )?)([A-ZÀ-Ü][A-Za-zÀ-ÿ]{3,})(?![\wÀ-ÿ/-])")


def _esconder_recorrente(t):
    crime = _CRIME.search(t)
    for padrao in (_RECORRENTE, _RECORRENTE_VERBO):
        saida, fim = [], 0
        for m in padrao.finditer(t):
            p = sem_acento(m[2]).lower()
            conhecido = p in _PRENOMES
            if m.start(2) < fim or p in _TITULOS or p in _MARCAS or not _raro(m[2]) or not conhecido and (padrao is _RECORRENTE_VERBO or len(p) < 5):
                continue
            # "a ré Tiger", "da ré QUALILOG": fora do crime, quase sempre é empresa
            if not conhecido and re.search("(?i)" + _QUEM + " $", m[1]) and not (crime or _SO_CRIME.search(m[1])):
                continue
            antes = sem_acento(m[1]).lower()
            if re.match("(?:pena|condenacao|absolvicao|pronuncia|defesa)s? ", antes) and (" por " in antes or t[max(0, m.start() - 4):m.start()].lower() == "sob ") or p in _LIVRE_COMECO or t[max(0, m.start() - 9):m.start()].lower().endswith(("turma de ", "junta de ")):
                continue  # "absolvição por anemia probatória", "sob pena de..."
            if not conhecido and (p in _RESTO_MAI or p.endswith(("cao", "coes", "mento", "mentos")) or m[2].isupper() and _VERBO_MAI.fullmatch(p) and re.search("(?i)" + _QUEM + " $", m[1])):
                continue
            junto = re.match(r" ([A-Za-zÀ-ÿ]{3,})", t[m.end():m.end() + 25])
            if junto and p + sem_acento(junto[1]).lower() in _COMUNS or any(x.endswith(p) for x in ("declaracao", "instrumento", "apelacao")):
                continue  # "EMBARGOS DE DECLA RAÇÃO"
            f, _ = _estender_nome(t, m.start(2))
            f = max(f, m.end())
            palavras = sem_acento(t[m.start(2):f]).lower().split()
            inteiro = " ".join(palavras)
            if (_RAMO.match(t, m.end()) or _erro_de_digitacao(p) or any(x in _MARCAS or x in _COMUNS and x not in _PRENOMES and x not in _SOBRENOMES and x not in _LIGA for x in palavras[1:])
                    or any(j == inteiro or " " in inteiro and j.startswith(inteiro + " ") for j in _JULGADORES)):
                continue
            saida += [t[fim:m.start(2)], "[nome omitido]"]
            fim = f
        t = "".join(saida) + t[fim:]
    return t


# o sobrenome que ficou para trás: "[nome omitido] FERREIRA JUNIOR", de "MARCELO DIAS FERREIRA JUNIOR"
_SOBRENOME_SOLTO = re.compile(r"(?i)(?<=\[nome omitido\])(?: (?:d[aeo]s? )?(?:" + "|".join(sorted(_SOBRENOMES, key=len, reverse=True)) + r")\b)+(?: (?:j[uú]nior|filho|neto|sobrinho)\b)?")


_INEP = re.compile(r"(?i)\b(pesquisas educacionais )\[nome omitido\]")


def devolver(t):
    """O nome da instituição, que não é parte: "Estudos e Pesquisas Educacionais Anísio Teixeira"."""
    return _INEP.sub(lambda m: m[1] + ("ANÍSIO TEIXEIRA" if m[1].isupper() else "Anísio Teixeira"), t) if "omitido" in t else t


def esconder_pessoas(texto):
    """Troca nomes de partes por [nome omitido] e apaga documentos e contatos."""
    if not texto:
        return texto
    t = _CPF.sub("[dado omitido]", texto)
    t = _RG.sub(r"\1\2[dado omitido]", t)
    t = _CONTA.sub(r"\1[dado omitido]", t)
    t = _EMAIL.sub("[dado omitido]", t)
    t = _FONE.sub("[dado omitido]", t)
    if "Pessoa" in t or "PESSOA" in t:
        t = _esconder_pessoa_sobrenome(t)

    def troca(m):
        nome = m.group(m.lastindex)
        so = so_o_nome(nome)
        if not so or _NAO_NOME.search(so) or len(so.replace(" ", "")) < 6:
            return m.group(0)
        if m.re is _CITA_NOME and m.group(1).isupper():
            return m.group(0)  # título em maiúsculas: não dá para separar nome de assunto
        if sem_acento(nome).lower() in _JULGADORES or re.search(r"\sS\.?$", nome) and re.match(r"\s?/?A\b", m.string[m.end():]) or _DEPOIS_EMPRESA.match(m.string, m.end()) or set(sem_acento(so).lower().split()) & _MARCAS or re.match(r"SI(?:N[DTP]|ND)[A-Z]+\b", so):
            return m.group(0)  # "Samarco Mineração S.A."
        return m.group(0)[:-len(nome)] + "[nome omitido]" + nome[len(so):]
    t = _CITA_NOME.sub(troca, t)
    t = _INTERPOSTO.sub(troca, t)
    for _ in range(3):  # "RÉUS ANTÔNIO E MÁRIO": o segundo só aparece depois que o primeiro some
        novo = _esconder_por_prenome(t)
        if novo == t:
            break
        t = novo
    for _ in range(6):  # listas: "[nome omitido], Fulano e Beltrano"
        novo = _LISTA.sub(troca, t)
        if novo == t:
            break
        t = novo
    t = _esconder_por_sobrenome(t)
    t = _SOBRA_ANTES.sub(lambda m: m.group(0) if _NAO_NOME.search(m.group(2)) else m.group(1) + "[nome omitido]", t)
    t = _esconder_iniciais(_esconder_livres(_esconder_soltos(_esconder_recorrente(t))))
    t = _SOBROU.sub(lambda m: "[nome omitido]" if sem_acento(m[2]).lower() in _SOBRENOMES or _raro(m[2]) and sem_acento(m[2]).lower() not in _SOBROU_FICA | _MARCAS else m[0], t)
    t = _SOBRENOME_SOLTO.sub(lambda m: "" if m[0].split()[-1][0].isupper() else m[0], t)
    t = _OAB.sub(r"\1[número omitido]", _PLACA.sub("[dado omitido]", _esconder_sobras(t)))
    return devolver(re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", "[nome omitido]", t))


_DISP_NOME = re.compile(r"\b((?:interposto|oposto|opostos|impetrado|agravo\w*|recurso\w*|embargos|interno|regimental|especial)[^,.;]{0,25}?\s(?:d[aeo]s?|por|pel[ao])\s)(" + _NOME + r"(?:\s(?:S\.?/?A\.?|LTDA\.?|Ltda\.?))?)")


_ADVOGADO = re.compile(r"[^,;]*\b(?:Dr[a]?\.|advogad[oa]|OAB)[^;]*")


def esconder_na_decisao(decisao, ementa=""):
    """Para decisão já limpa: só procura de novo os nomes."""
    return _esconder_iniciais(esconder_pessoas(decisao), sensivel(ementa)).replace("[nome omitido]", "[parte]")


_NUMERO = re.compile(r"(?<=MPPR-)\d[\d.-]*\d|(?<!\d)(?:\d{6,8}- ?\d{2} ?\.\d{4}(?:\.[\d.]*\d)?|(?:\d{4,5}- ?|\d{6,8}\.)\d{2}\.(?:19|20)\d{2}(?:\.[\d.]*\d)?|\d{1,5}- ?\d{2}\.\d{4}\.\d[\d.]*\d)|(?<![\d.])(?:\d{7,8}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}|\d{4}\.\d{2}\.(?:\d\.)?\d{6}-?\d)(?!\d)")  # há quem escreva um zero a mais no começo, só a primeira parte ("0025579-60.2022") ou sem os zeros ("1833-22.2021.8.16")
SEGREDO = "em segredo de justiça"
# "Petição 6.485", "Inq. 4.781", "Pet STF n. 0123119/2023": no STF, o próprio processo costuma ser citado assim. E placa de veículo.
_PETICAO = re.compile(r"\b(P(?:et|ET)(?:i[çc](?:[ãa]o|[õo]es)|I[ÇC](?:[ÃA]O|[ÕO]ES))?|I(?:nq|NQ)(?:u[ée]ritos?|U[ÉE]RITOS?)?)(\.?(?: STF| PGR)?(?: [nN][.ºo°s]*)? ?)\d[\d.]*(?:/\d{2,4})?")
_PLACA = re.compile(r"\b[A-Z]{3}-?\d[A-Z]\d{2}\b|(?<=[Pp]laca )[A-Z]{3}[- ]?\d{4}\b|(?<=PLACA )[A-Z]{3}[- ]?\d{4}\b")  # sem "placa" ao lado, "ADI 7265" é processo


# Em segredo, o tribunal não informa as partes, e um nome incomum passa pelas regras gerais. Aqui vale o contrário:
# sai toda sequência com cara de nome, em qualquer caixa, a menos que seja de julgador. Pode sumir uma cidade ou uma operação.
_S_MIN = re.compile(r"(?<![\wÀ-ÿ])[A-ZÀ-Ü][a-zà-ÿ'’]+(?: (?:d[aeo]s? |e )?[A-ZÀ-Ü][a-zà-ÿ'’]+){1,7}(?![\wÀ-ÿ])")
_S_MAI = re.compile(r"(?<![\wÀ-ÿ])[A-ZÀ-Ü'’]{3,}(?: (?:D[AEO]S? )?[A-ZÀ-Ü'’]{3,})+(?![\wÀ-ÿ])")
_S_BAIXA = re.compile(r"(?<![\wÀ-ÿ])[a-zà-ÿ]{3,}(?= [a-zà-ÿ]{2,})")
_S_JULGADOR = re.compile(r"(?i)\b(?:min(?:istr[oa]s?)?|rel(?:ator[a]?)?|des(?:embargador[a]?)?|li[çc][ãa]o|doutrina)\b[.:\s(]*(?:p/ ?|para )?(?:o |a )?(?:ac[óo]rd[ãa]o:? ?)?(?:min(?:istr[oa])?\.? ?)?$")
_S_ANTES = re.compile(r"(?<![\wÀ-ÿ.])([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,}) (?:(?i:d[aeo]s?) )?\[nome omitido\]")
_S_DEPOIS = re.compile(r"\[nome omitido\] (?:(?i:d[aeo]s?) )?([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,})(?![\wÀ-ÿ])")
_S_ENTRE = re.compile(r"\[nome omitido\] ([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,}) (?i:d[aeo]s?) \[nome omitido\]")  # prenome que também é palavra, entre dois pedaços
_S_LISTA_ANTES = re.compile(r"(?<![\wÀ-ÿ.])([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,})((?:, e| [eE]|,|/) ?)(?=\[nome omitido\])")
_S_LISTA_DEPOIS = re.compile(r"(\[nome omitido\](?:, e| [eE]|,|/) ?)([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,})(?=[,;)\]/]| [eE] |\. )")
_S_NO_MEIO = re.compile(r"(?<=[a-zà-ÿ,:] )[A-ZÀ-Ü][a-zà-ÿ]{2,}(?![\wÀ-ÿ]|(?: d[aeo]s?)? [A-ZÀ-Ü]|-[A-ZÀ-Ü]|/[A-ZÀ-Ü0-9])")
_S_PAPEL = re.compile(r"(?<![\wÀ-ÿ])((?:v[íi]tima|testemunha|informante|agente|policial(?: militar| civil| penal)?|menor|adolescente|crian[çc]a|infante|genitora?|filh[ao]|irm[ãa]o?|ti[ao]|sobrinh[ao]|av[óô]|vizinh[ao]|companheir[ao]|padrasto|madrasta"
                      r"|corr[ée]u?|acusad[ao]|denunciad[ao]|r[ée]u?|usu[áa]ri[ao] denominad[ao]|chamad[ao]|de nome|(?:inform|relat|diss|narr|confirm|declar|cont)(?:ou|e|aram|eram) que),? )(?!Todavia|Major|Sra?\b|Dra?\b)([A-ZÀ-Ü][a-zà-ÿ]{2,})(?![\wÀ-ÿ]|/[A-ZÀ-Ü0-9])")
# nome incomum que só aparece ao lado do papel: "(RÉU JOELSO)", "RÉU ALEFF (APELO 2)", "1. APELANTE EROS.", "do paciente Ivalcir é justificada"
_S_PARTE = r"(?:(?:COR)?R[ÉE]U|(?:COR)?R[ÉE]|V[ÍI]TIMA|OFENDID[OA]|APELANTE|APELAD[OA]|AGRAVANTE|AGRAVAD[OA]|RECORRENTE|RECORRID[OA]|EMBARGANTE|EMBARGAD[OA]|PACIENTE|ACUSAD[OA]|DENUNCIAD[OA]|SENTENCIAD[OA]|REQUERID[OA]|REQUERENTE|INVESTIGAD[OA]|ALIMENTAND[OA]|ALIMENTANTE|EXECUTAD[OA]|EXEQUENTE)"
_S_PARTE_MAI = re.compile(r"(?:(\(" + _S_PARTE + r" (?:\d{1,2} )?)([A-ZÀ-Ý]{3,})(?=\))|((?<![\wÀ-ÿ])" + _S_PARTE + r" )([A-ZÀ-Ý]{3,})(?= \((?:APEL|REC|FATO|\d))|((?<!\d)\d{1,2}[.)] ?" + _S_PARTE + r" )([A-ZÀ-Ý]{3,})(?=[.:]))")
_S_PARTE_MIN = re.compile(r"((?<![\wÀ-ÿ])[dopa]*[ao] (?:" + _S_PARTE.lower() + r") )([A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,})(?=[,.;:)]| [a-zà-ÿ(])(?! (?:e|&) [A-Z]|[.]com)")
_S_COMUM_ANTES = re.compile(r"(?<![\wÀ-ÿ])(?:[a-zà-ÿ][\wà-ÿ-]*|Já|Então|Depois|Ainda|\d[\d/]*)(?:\[?[),:]*)? $")
_S_LUGAR = re.compile(r"Salvador|Noel|Max|Mar[çc]o|Abril|Mercedes|Santiago|Bento|Belmiro|Vit[óo]ria|Concei[çc][ãa]o|Aparecida|Get[úu]lio|Israel|Penha")
_S_CITADO = re.compile(r"(?:[(“\"]|\b[Ii]n:? |\bCf\. ?|; )[A-ZÀ-Ü][A-Za-zÀ-ÿ]+(?: [A-ZÀ-Ü][A-Za-zÀ-ÿ]+)?, $|\bS[ãa]o $|\b(?:professor|autor|doutrinador|mestre)a? $")
_S_SOZINHO = re.compile(r"\(([A-ZÀ-Ü][A-Za-zÀ-ÿ]{2,})\)")
_S_APELIDO = re.compile(r"(\[nome omitido\] ?\()([A-ZÀ-Ü][^()\[\]]{2,40})(?=\))")


# palavras das ementas do STF que faltam em comuns.txt, tirado do TJSC
_S_FICA = re.compile(r"[óo]dio|discursos?|poder(?:es)?|judici[áa]ri\w*|legislativ\w*|executiv\w*|rio|janeiro|rep[úu]blica|gabinetes?|deputad\w*|senador\w*|governador\w*|pal[áa]cio|planalto|presid[êe]ncia|chefe|diretor\w*|regiona\w*|secret[áa]ri\w*"
    r"|recogni[çc][ãa]o|visuogr\w*|(?:des)?informa[çc]\w*|corroer|extremistas?|populistas?|digita\w*|maci[çc]a|divulga[çc]\w*|quart[ée]\w*|generais|twitter|facebook|instagram|whatsapp|telegram|google|educa[çc]\w*|comarcas?|prefeituras?|vara|monitoramento|dispositivos"
    r"|c[íi]ve(?:l|is)|primeir[ao]|segund[ao]|terceir[ao]|quart[ao]|quint[ao]|sext[ao]|s[ée]tim[ao]|oitav[ao]|non[ao]|d[ée]cim[ao]|trma|circunscri[çc]\w*|portarias?|promotorias?|[óo]rf[ãa]os|sucess[õo]es|suscita(?:nte|d[oa])s?|bombeiros?|militares|pra[çc]as"
    r"|bras[íi]lia|taguatinga|samambaia|ceil[âa]ndia|[áa]guas|claras|guar[áa]|planaltina|sobradinho|gama|brazl[âa]ndia|parano[áa]|santa|catarina|porto|alegre|tj[a-z]{2,3}|stj|stf|toyota|fiat|honda|ford|chevrolet|volkswagen|corolla|civic|siena|corsa|classic"
    r"|sisbajud|renajud|infojud|sniper|times|roman|acetato|ciproterona|fonoaudiol[óo]gic\w*|m[ée]todo|prompt|compliance|bahia|marechal|c[âa]ndido|rondon|peru|portugal|lisboa|r[úu]ssia|argentina|espanha|it[áa]lia", re.I)


def _forte(p):
    """Palavra que só pode ser nome: a que nunca aparece em minúsculas nas ementas."""
    q = sem_acento(p).lower().strip("'’")
    return q not in _LIGA and q not in _COMUNS and not _NAO_NOME.fullmatch(p) and not _S_FICA.fullmatch(p)


# prenome sozinho que sobrou: alcunha entre aspas, "recorrente/Fulano", ". Fulano xingou", "voz de prisão a FULANO e"
_S_SOLTO = re.compile(r"""(?:(?<=[“"'‘/])|(?<=[.,;:] )|(?<=(?<![\wÀ-ÿ])a )|(?<=(?<![\wÀ-ÿ])(?:de|do|da|ao) )|(?<=(?<![\wÀ-ÿ])(?:por|com|que) ))([A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,})(?=[”"'’]| (?:se|e|foi|era|estava|tinha|não|[a-zà-ÿ]{2,}(?:ou|eu|iu|ava|ia)) )""")
_S_SOLTO_BARRA = re.compile(r"(?<=[a-zà-ÿ]/)([A-ZÀ-Ý][a-zà-ÿ]{2,})(?= [a-zà-ÿ])")


# "que FULANA esteja sendo citada", "QUE FULANO FOI AUTOR", "alimentado FULANO que conta", ". Fulana, à época dos fatos,"
_S_SOLTO_QUE = re.compile(r"(?:(?<=(?<![\wÀ-ÿ])(?:que|QUE) )|(?<=(?:vulgo|sogra|sogro) )|(?<=(?:avó|avô|tia|tio) )|(?<=(?:ALIMENTAD[OA]|alimentad[oa]) ))([A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,})(?= (?:[a-zà-ÿ]|FOI\b|ERA\b|É\b|ESTAVA\b|QUE\b|SE\b|TERIA\b|TINHA\b|NÃO\b|CONTA\b)|,)"
                          r"|(?<=[a-zà-ÿ]\. )([A-ZÀ-Ý][a-zà-ÿ]{2,})(?=, (?:à|ao|que|por|em|no|na|então|sua|seu|mãe|pai|tia|tio) )")


# o que vem antes de um prenome que pode ficar: quem julgou, quem escreveu, lugar
_S_PRENOME_FICA = re.compile(r"(?i)(?<![\wÀ-ÿ])(?:rel(?:ator\w*|ª|a|atoria)?|red(?:ator\w*)?|des(?:embargador\w*|ª|a)?|min(?:istr\w+)?|ju[íi]z\w*|procurador\w*|promotor\w*|professor\w*|prof|doutrina\w*|autor(?:es)? cit\w*|li[çc][ãa]o|ensina\w*|leciona\w*|in|apud|coord|org|curso|manual|c[óo]digo|ed|editora|presidente)"
                              r"(?![\wÀ-ÿ])(?: ?\([ao]s?\))?(?:[^;()“”\[\]]| p/)*$")
# lugar e instituição: só colado no nome, sem ponto nem vírgula no meio ("região do matagal. Segundo narrado por JONAS" não é lugar)
_S_LUGAR_ANTES = re.compile(r"(?i)(?<![\wÀ-ÿ])(?:lei|s[úu]mula|hospital|cl[íi]nica|escola|col[ée]gio|creche|rua|avenida|av\.?|rodovia|pra[çc]a|bairro|vila|jardim|parque|condom[íi]nio|loteamento|comarca|cidade|munic[íi]pio|foro|regi[ãa]o|regional|distrito|vara|turma|c[âa]mara|santa|santo|s[ãa]o|nova|porto|dona|coronel|doutor|general|marechal|sistema|papai|visual anal[óo]gica|maria da penha)"
                            r"(?: (?!(?:é|era|foi) )[^\s.,;()“”\[\]]+){0,4} $")
_S_PAPEL_ANTES = ("declarante", "depoente", "vitima", "ofendida", "ofendido", "menor", "adolescente", "crianca", "acusado", "acusada", "reu", "re", "denunciado", "denunciada", "paciente", "apelante", "recorrente",
                  "representado", "representada", "testemunha", "informante", "genitor", "genitora", "mae", "pai", "padrasto", "madrasta", "avo", "tio", "tia", "irmao", "irma", "filho", "filha", "companheiro", "companheira", "delegado", "delegada")
_S_CITACAO_ANTES = re.compile(r"(?:[A-ZÀ-Ý]{3,}|[A-ZÀ-Ý][a-zà-ÿ]+|\[nome omitido\])(?: (?:JR|JÚNIOR|Júnior|FILHO|Filho|NETO|Neto)\.?)?[,.;] $")
_S_CITACAO_DEPOIS = re.compile(r"(?: (?:[A-ZÀ-Ý]\.|[A-ZÀ-Ý][A-Za-zà-ÿ]+|d[aeo]s?|e))*(?:[.;:,)] ?(?:\(|[“\"]|[A-ZÀ-Ý][a-zà-ÿ]*|\[nome omitido\]|\[\.\.\.)|\[\.\.\.)")
_S_AUTOR_ANTES = re.compile(r"[”\"’.] ?\($")  # ...se pretende impugnar” (Fulano, Beltrano. Novo código
_S_PRENOME = re.compile(r"(?<![\wÀ-ÿ/-])[A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,}(?![\wÀ-ÿ-])")


def _esconder_todo_prenome(t):
    """Em segredo, some todo prenome da lista que sobrou, salvo quem julgou, quem escreveu e lugar."""
    def troca(m):
        w, antes = sem_acento(m[0]).lower(), t[max(0, m.start() - 75):m.start()]
        if w not in _PRENOMES or w in _COMUNS or w in _SOLTO_NAO or _NAO_NOME.fullmatch(m[0]) or _S_FICA.fullmatch(m[0]) or _S_LUGAR.fullmatch(m[0]):
            return m[0]
        if _S_PRENOME_FICA.search(antes) or _S_LUGAR_ANTES.search(antes) or _S_JULGADOR.search(antes[-40:]) or re.match(r"(?: [A-ZÀ-Ý][\wÀ-ÿ]+)? ?[/(–-] ?[A-Z]{2}\b|(?: d[aeo]s?| [A-ZÀ-Ý][\wÀ-ÿ]+)* - Rel\b", t[m.end():]):  # a última: "- Jussara - Rel.", a comarca
            return m[0]
        autor = re.sub(r"(?<=, )(?:[A-ZÀ-Ý][a-zà-ÿ]+ ){1,2}$", "", antes)  # "FACHIN, Luiz Edson."
        if (_S_CITACAO_ANTES.search(autor) and autor[-2:] == ", " and not re.match(",", t[m.end():]) or _S_AUTOR_ANTES.search(antes)) and _S_CITACAO_DEPOIS.match(t, m.end()) and not m[0].isupper():
            return m[0]
        resto = sem_acento(t[m.start():m.start() + 40]).lower()
        if any(resto.startswith(j) or j.startswith(w + " ") and resto.startswith(j[:len(w) + 4]) for j in _JULGADORES):
            return m[0]
        # palavra em maiúscula colada antes ("Edson" em "Luiz Edson") ou depois: nome composto que as outras regras decidiram manter
        vizinho = lambda v: v and (p := sem_acento(v[1]).lower()) not in _PRENOMES and p not in ("para", "quanto", "por", "com", "que", "segundo", "conforme", "contra", "entre", *_S_PAPEL_ANTES)
        if vizinho(re.search(r"(?<![.!?:] )(?<![\wÀ-ÿ])([A-ZÀ-Ý][a-zà-ÿ]+) $", antes)) and not m[0].isupper() or vizinho(re.match(r" ([A-ZÀ-Ý][a-zà-ÿ]+)", t[m.end():])):
            return m[0]
        return "[nome omitido]"
    return _S_PRENOME.sub(troca, t)


def _esconder_solto_em_segredo(t):
    def troca(m):
        p = next(filter(None, m.groups()))
        w = sem_acento(p).lower()
        if w not in _PRENOMES or w in _COMUNS or w in _SOLTO_NAO or _S_FICA.fullmatch(p) or _S_LUGAR.fullmatch(p) or _S_JULGADOR.search(t[max(0, m.start() - 40):m.start()]) or _S_CITADO.search(t, max(0, m.start() - 60), m.start()):
            return m[0]
        return "[nome omitido]"
    return _esconder_todo_prenome(_S_SOLTO_QUE.sub(troca, _S_SOLTO_BARRA.sub(troca, _S_SOLTO.sub(troca, t))))


# nome de usuário e e-mail: usuário “fulano_12”, @fulano, fulano@site.com
_USUARIO = re.compile(r"(?<![\w.%+-])[\w.%+-]*[A-Za-z0-9]@[\w-]+(?:\.\w+)+|(?<![\w.@/])@[A-Za-z][\w.]{2,}|(?i:(?<=usu[áa]rio )|(?<=usu[áa]ria )|(?<=perfil )|(?<=login )|(?<=nickname ))[\"“][^\"”\s]{3,40}[\"”]"
                      r"|(?<![\w./?=&-])[A-Za-zÀ-ÿ]{3,}[_.]?[A-Za-zÀ-ÿ]*_\w*\d\w*(?![\w/=&])")


# a alcunha, com ou sem aspas, e o resto do sobrenome com apóstrofo: vulgo “Fulaninho da 12”, alcunha Fulano, "[nome omitido]’Anna"
_ALCUNHA = re.compile(r"(?i:(?<![\wÀ-ÿ])((?:vulgo|alcunhas?|apelidos?|apelidad[oa]s?)(?: (?:de|por|como|era|é|seria))?,?:? ))(?:([\"“'‘])(?!\[)[^\"”'’\n]{1,40}([\"”'’])|(?!\[|(?:D[AEO]S?|QUE|OU|E|N[AO]S?|COM|POR|AOS?|EM|PARA|SER|N[ÃA]O|É)\b)[A-ZÀ-Ý][\wÀ-ÿ]+(?: (?:d[aeo]s? )?[A-ZÀ-Ý][\wÀ-ÿ]+)*)")
_APOSTROFO = re.compile(r"\[nome omitido\]['’´`][A-ZÀ-Ý][A-Za-zÀ-ÿ]+")


# "Mato" e "Grosso" passam por nome e sobrenome; depois destas palavras, é o Estado
_MATO_GROSSO = re.compile(r"(?i)(?<![\wÀ-ÿ])((?:estado|justi[çc]a) d[aeo] |em )(mato grosso(?: do sul)?)(?![\wÀ-ÿ])")


def esconder_em_segredo(t, marca="[nome omitido]"):
    """`marca`: o que o texto usa no lugar do nome ("[parte]" nas decisões)."""
    if not t:
        return t
    t = _PLACA.sub("[dado omitido]", _PETICAO.sub(r"\1\2[número omitido]", _NUMERO.sub("[número omitido]", t)))
    t = t.replace(marca, "[nome omitido]")
    t = re.sub(r"([A-ZÀ-Ü]{4,})(?=[a-zà-ÿ]{2})(?!sps?\b)", r"\1 ", t)  # "SOBRENOMEem": o espaço some em algumas ementas
    t = _USUARIO.sub("[dado omitido]", t)
    achados, citados, dos_julgadores = set(), set(), {x for j in _JULGADORES for x in j.split()}
    estados = []

    def guardar(m):
        estados.append(m[2])
        return m[1] + chr(0xE100 + len(estados) - 1)
    t = _MATO_GROSSO.sub(guardar, t)

    def nome(partes):
        limpas = [p for p in partes if p.lower() not in _LIGA]
        inteiro = sem_acento(" ".join(partes)).lower()
        return len(limpas) > 1 and any(map(_forte, limpas)) and not any(j == inteiro or inteiro in j or j in inteiro for j in _JULGADORES)

    def troca(m):
        partes = m[0].split()
        while partes and (partes[0].lower() in _LIGA or _NAO_NOME.fullmatch(partes[0]) or not _forte(partes[0]) and sem_acento(partes[0]).lower() not in _PRENOMES):
            partes.pop(0)
        while partes and (partes[-1].lower() in _LIGA or _NAO_NOME.fullmatch(partes[-1]) or not _forte(partes[-1]) and sem_acento(partes[-1]).lower() not in _SOBRENOMES | _PRENOMES):
            partes.pop()
        if " ".join(partes).lower() in ("maria da penha", "mato grosso", "mato grosso do sul") or not nome(partes):  # a lei e os Estados não são gente
            return m[0]
        achado = re.search(r"\s".join(map(re.escape, partes)), m[0])
        inicio = m.start() + achado.start()  # o cargo pode estar na própria sequência: "Relator Ministro Fulano de Tal"
        if _S_JULGADOR.search(m.string[max(0, inicio - 40):inicio]):
            citados.add(sem_acento(" ".join(partes)).lower())
            return m[0]
        achados.add(achado[0])
        return m[0][:achado.start()] + "[nome omitido]" + m[0][achado.end():]
    t = _S_MAI.sub(troca, _S_MIN.sub(troca, t))
    saida, fim = [], 0
    for m in _S_BAIXA.finditer(t):  # "prisão temporária de fulano de tal em prisão preventiva"
        if m.start() < fim or not (sem_acento(m[0]) in _PRENOMES and _forte(m[0])):
            continue
        partes = [m[0]]
        for p in re.findall(r"[^ ]+", t[m.end():m.end() + 80])[:6]:
            if not re.fullmatch(r"[a-zà-ÿ]+", p) or not (p in _LIGA - {"e"} or _forte(p) or sem_acento(p) in _SOBRENOMES | _PRENOMES):
                break
            partes.append(p)
        while partes[-1] in _LIGA:
            partes.pop()
        if nome(partes):
            achados.add(" ".join(partes))
            saida += [t[fim:m.start()], "[nome omitido]"]
            fim = m.start() + len(" ".join(partes))
    t = "".join(saida) + t[fim:]
    achados = {n for n in achados if sem_acento(n).lower() not in citados}  # o ministro de outro tribunal, citado de novo sem o cargo
    for n in sorted(achados, key=len, reverse=True):  # o mesmo nome em outra caixa, e o sobrenome raro sozinho
        t = re.sub(r"(?i)(?<![\wÀ-ÿ])" + re.escape(n) + r"(?![\wÀ-ÿ])", "[nome omitido]", t)
        for p in n.split():
            if len(p) > 3 and _forte(p) and sem_acento(p).lower() not in dos_julgadores:
                t = re.sub(r"(?i)(?<![\wÀ-ÿ])" + re.escape(p) + r"(?![\wÀ-ÿ])", "[nome omitido]", t)
    t = _S_APELIDO.sub(lambda m: m[0] if _NAO_NOME.search(m[2]) else m[1] + "[nome omitido]", t)
    # o pedaço que ficou ao lado: "Fulano [nome omitido]", "[nome omitido] da Silva"
    resto = lambda p: _forte(p) or sem_acento(p).lower() in _SOBRENOMES | _PRENOMES
    t = _S_ANTES.sub(lambda m: "[nome omitido]" if resto(m[1]) else m[0], t)
    t = _S_DEPOIS.sub(lambda m: "[nome omitido]" if resto(m[1]) else m[0], t)
    vizinho = lambda p: resto(p) and not _NAO_NOME.fullmatch(p) and not _S_FICA.fullmatch(p) and (p.isupper() or sem_acento(p).lower() in _PRENOMES)
    soltos = set()

    def da_lista(p):
        if vizinho(p):
            soltos.add(p)
            return True
    while True:  # prenomes soltos em lista: "(ANDERSON, ANGELA, [nome omitido])"
        novo = _S_LISTA_ANTES.sub(lambda m: "[nome omitido]" + m[2] if da_lista(m[1]) else m[0], t)
        novo = _S_LISTA_DEPOIS.sub(lambda m: m[1] + "[nome omitido]" if da_lista(m[2]) else m[0], novo)
        for p in soltos:  # e o mesmo prenome sozinho adiante
            if len(p) > 3 and _forte(p) and sem_acento(p).lower() not in dos_julgadores:
                novo = re.sub(r"(?<![\wÀ-ÿ])" + p + r"(?![\wÀ-ÿ])", "[nome omitido]", novo)
        if novo == t:
            break
        t = novo
    t = _S_SOZINHO.sub(lambda m: "([nome omitido])" if sem_acento(m[1]).lower() in _PRENOMES and vizinho(m[1]) else m[0], t)
    # nome incomum logo depois do papel no processo: "a testemunha Fulana informou"
    t = _S_PAPEL.sub(lambda m: m[1] + "[nome omitido]" if _forte(m[2]) and not _S_LUGAR.fullmatch(m[2]) else m[0], t)
    incomum = lambda antes, p: antes + ("[nome omitido]" if _forte(p) and sem_acento(p).lower() not in _MARCAS and not _S_FICA.fullmatch(p) and not _S_LUGAR.fullmatch(p) else p)
    t = _S_PARTE_MIN.sub(lambda m: incomum(m[1], m[2]), _S_PARTE_MAI.sub(lambda m: incomum(*[g for g in m.groups() if g]), t))
    # prenome sozinho no meio da frase ("entregou a criança a Fulano"); autor de livro citado e lugar ficam
    t = _S_NO_MEIO.sub(lambda m: "[nome omitido]" if sem_acento(m[0]).lower() in _PRENOMES and vizinho(m[0]) and not _S_LUGAR.fullmatch(m[0]) and _S_COMUM_ANTES.search(t, max(0, m.start() - 60), m.start())
                       and not _ANTES_JULGADOR.search(t, max(0, m.start() - 60), m.start()) and not _S_CITADO.search(t, max(0, m.start() - 60), m.start()) else m[0], t)
    t = _esconder_solto_em_segredo(t)
    t = _S_ENTRE.sub(lambda m: m[0] if _NAO_NOME.fullmatch(m[1]) or _S_FICA.fullmatch(m[1]) else "[nome omitido]", t)
    t = _APOSTROFO.sub("[nome omitido]", _ALCUNHA.sub(lambda m: f"{m[1]}{m[2] or ''}[nome omitido]{m[3] or ''}", t))
    t = re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", "[nome omitido]", t).replace("[nome omitido]", marca)
    return re.sub("[\ue100-\uf8ff]", lambda m: estados[ord(m[0]) - 0xE100] if ord(m[0]) - 0xE100 < len(estados) else m[0], t)


_DEPOIS_DE_ALCUNHA = re.compile(r"(?i)(?<![\wÀ-ÿ])(?:vulgo|alcunhas?|apelidos?|apelidad[oa]s?)(?: (?:de|por|como|era|é|seria))?,?:? $")

_P_FICA = re.compile(r"^\W*(?:MINA?|Mina?)[.ª]* |(?i:cannabis|sativa)|[/–-] ?[A-Z]{2}\b|^\W*(?:Santo|Santa|S[ãa]o|San|Avenida|Av\.|Rua|Travessa|Viaduto|Morro|Pra[çc]a|Borracharia|Fazenda|Povoado|Loteamento|Conjunto|Residencial|Edif[íi]cio|Est[áa]dio|Aeroporto|Terminal|Esta[çc][ãa]o|Monte|regi[ãa]o)\b|^\([A-ZÀ-Ý]{3,}, ")
_P_FICA_ANTES = re.compile(r"(?i)(?<![\wÀ-ÿ])(?:(?:rel|min|des|conv|desa|mina)(?:\w*)[.ªa]*(?: (?:p/|para) ac[óo]rd[ãa]o)?:?|(?:relatora?|ju[íi]z[a]?|desembargadora?|ministr[oa]|procuradora?|promotora?)\.?:?(?: (?:substitut[oa]|convocad[oa]|federal|plantonista|de direito|titular|subst\.|conv\.|de justi[çc]a|:))*|(?:rel|min|des)\w*\.? (?:subst|conv|fed)\w*\.?|relator\(a\):|professora?|cidade:|(?:li[çc][õo]es|li[çc][ãa]o|magist[ée]rio|ensinamentos?|doutrina) d[aeo]s?|segundo leciona|viaduto|travessa|fazenda|povoado|conjunto|residencial|edif[íi]cio|est[áa]dio|largo d[aeo]|morro d[aeo]) $")


# "Rel. Substituta Angela Regina Ramina de Lucca": o nome da relatora começa antes do pedaço que a regra tiraria
_C_JULGADOR = re.compile(r"(?:(?<![\wÀ-ÿ])(?i:rel(?:ator[a]?)?|min(?:istr[oa])?|des(?:embargador[a]?|a|ª)?|ju[íi]z[a]?)(?![\wÀ-ÿ])[.ª]*:?|\bRel\. M\.) (?:(?:(?i:desa?|desª|min|substª?|substitut[oa]|convocad[oa]|conv|federal)[.ª]*|(?i:de direito|em segundo grau|d[eo] TJ[A-Z]{2})|\[nome omitido\][.]?|[A-ZÀ-Ý][A-Za-zÀ-ÿ]*\.?|d[aeo]s?|D[AEO]S?) ){0,9}$")
_C_LUGAR = re.compile(r"^[\W\d]*(?:(?i:j[úu]ri d[eo]|pacto d[eo]|vila) )?(?:Santo|SANTO|Santa|SANTA|S[ãa]o|S[ÃA]O|San|SAN) [A-ZÀ-Ý]")
_C_ANTES = re.compile(r"(?i)(?:opera[çc][ãa]o [\"“'‘]?|(?:firmad|assinad|celebrad)[oa]s? em |doutrina \((?:[\wÀ-ÿ]+ ){0,3})$")
_C_LIVRO = re.compile(r"(?i)\b(?:curso|manual|c[óo]digo|tratado|coment[áa]rios|teoria|contraven[çc][õo]es penais|editora|ed\.|economia|processo penal|direito|\(?org\.)")
_C_OBRA = re.compile(r"\b(?:Manual|Curso|Tratado) de |volume único|\d\. ?ed\b")
_C_MARCA = re.compile(r"(?i)\bmercedes[- ]benz|\bjohn deere\b|\btexto magno\b|\bcarta magna\b")


def _fica_no_criminal(antes, velho, depois):
    """Julgador, autor de livro, lugar, operação policial e marca: não são gente do processo."""
    if _C_JULGADOR.search(antes) or _C_LUGAR.search(velho) or _C_ANTES.search(antes) or re.search(r"\bCaso:? $", antes) and re.match(r"(?:versus|vs?\.?) ", depois) or _C_MARCA.search(antes[-12:] + velho + depois[:12]):
        return True
    if re.search(r"(?<![\wÀ-ÿ])[A-ZÀ-Ý]{3,}(?: JR\.?)?, [A-ZÀ-Ý][a-zà-ÿ]+", antes[-25:] + velho) and _C_LIVRO.search(depois[:80]):  # NUCCI, Guilherme de Souza. Código...
        return True
    return len(re.findall(r"[A-ZÀ-Ý][a-zà-ÿ]{2,}", velho)) > 1 and bool(_C_OBRA.search(depois[:45]) or _C_OBRA.search(antes[-60:]))


def esconder_no_criminal(t):
    """Criminal comum: da regra dura do segredo, fica só o que é prenome ou alcunha. Lugar, "Júri" e número de precedente continuam."""
    duro = esconder_em_segredo(t)
    if not t or duro == t:
        return t
    a, b, saida = re.findall(r"\S+\s*|\s+", t), re.findall(r"\S+\s*|\s+", duro), []
    pessoas = set()
    for tipo, i, j, k, q in difflib.SequenceMatcher(None, a, b, False).get_opcodes():
        velho = "".join(a[i:j])
        if tipo == "equal":
            saida.append(velho)
            continue
        antes = "".join(a[max(0, i - 12):i])
        palavras = [w for w in re.findall(r"[A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,}", velho) if (x := sem_acento(w).lower()) in _PRENOMES and x not in _COMUNS and x not in _SOLTO_NAO]
        lugar = re.match(r"(?i)rel(?:\.|atora?\b)|\d{4}\)", "".join(a[j:j + 1])) or _S_LUGAR_ANTES.search(antes) or _P_FICA.search(velho) or _P_FICA_ANTES.search(antes) or _fica_no_criminal(antes, velho, "".join(a[j:j + 12]))
        novo = "".join(b[k:q])
        if "[nome omitido]" in novo and (palavras and not lugar or _DEPOIS_DE_ALCUNHA.search(antes) and not re.match(r"(?i)d[aeo]s? (?:cor)?(?:r[ée]u|acusad|apelant|pacient)", velho)):
            saida.append(novo)
            pessoas.update(palavras)
        else:
            saida.append(velho)
    t = "".join(saida)
    dos_julgadores = {x for j in _JULGADORES for x in j.split()}
    for p in sorted(pessoas):  # o mesmo prenome em outro ponto da ementa
        if sem_acento(p).lower() not in dos_julgadores:
            t = re.sub(r"(?<![\wÀ-ÿ])" + p + r"(?![\wÀ-ÿ/]| (?:d[aeo]s? )?[A-ZÀ-Ý])",
                       lambda m: m[0] if _S_LUGAR_ANTES.search(t, max(0, m.start() - 75), m.start()) or _P_FICA_ANTES.search(t, max(0, m.start() - 75), m.start())
                       or re.search(r"[A-ZÀ-Ý][a-zà-ÿ]+ $", t[max(0, m.start() - 20):m.start()]) else "[nome omitido]", t)
    return re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", "[nome omitido]", t)


def sob_segredo(reg, pagina):
    """Processo que o tribunal marca como segredo, com a ementa publicada: entra sem número, sem link direto, sem iniciais e com a regra de nomes mais dura.

    `pagina`: a pesquisa do tribunal, no lugar do link. O uid vira um código, porque o da fonte leva ao processo.
    A chave continua a do número verdadeiro: é por ela que a cópia antiga, com número, sai da base (base.gravar).
    """
    digitos = re.sub(r"\D", "", (re.findall(r"\d[\d.\-/]*", reg["processo"]) or [""])[0])
    proprio = re.compile(r"(?<![\d.])" + r"[.\-/]?".join(digitos) + r"(?!\d)" if len(digitos) > 2 else r"(?!)")
    sem = lambda t: t and esconder_em_segredo(_esconder_iniciais(proprio.sub("[número omitido]", _NUMERO.sub("[número omitido]", t)), True))
    return dict(reg, uid=f"{reg['tribunal']}-{hashlib.sha256(('segredo:' + reg['uid']).encode()).hexdigest()[:32]}", processo=f"{reg['classe'] or 'Processo'} {SEGREDO}",
                ementa=sem(reg["ementa"]), decisao=reg["decisao"] and sem(reg["decisao"]).replace("[nome omitido]", "[parte]"), link=pagina, segredo=True)


def limpar_decisao(decisao, ementa=""):
    """Só votação e resultado: advogados, votos e presença ficam de fora."""
    d = dispositivo(decisao)[0]
    d = re.sub(r",?\s*n?os termos do voto.*$", "", d)
    d = re.sub(r",?\s*vencid[oa]s?,? .*?(?=, (?:n[ãa]o|dar|negar|conhecer|acolher|rejeitar|conceder|denegar|julgar)|$)", "", d)
    def troca(m):
        return m.group(0) if _NAO_NOME.search(m.group(2)) else m.group(1) + "[parte]"
    d = _ADVOGADO.sub("", d)
    d = _DISP_NOME.sub(troca, _esconder_iniciais(esconder_pessoas(d), sensivel(ementa))).replace("[nome omitido]", "[parte]")
    return d[:600].strip(" ,.;")
