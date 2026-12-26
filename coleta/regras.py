"""Regras (sem IA) de resultado, matéria e proteção de dados pessoais.

Valem para todos os tribunais. O que não for reconhecido fica como
"não identificado": nunca chutar.
"""
import re
import unicodedata

RESULTADOS = ("negou", "aceitou", "em_parte", "nao_conheceu", "outro", "nao_identificado")
MATERIAS = ("Criminal", "Família e sucessões", "Consumidor", "Previdenciário", "Tributário",
            "Administrativo", "Ambiental", "Empresarial", "Trabalho", "Civil",
            "Processo civil", "Não identificada")


def sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def juntar(s):
    return " ".join((s or "").split())


# ---------------------------------------------------------------- resultado
_FIM = re.compile(
    r"\b(?:(?:os|as|o|a) (?:srs?|sras?|exm[oa]s?)\.?,? (?:mins?|ministr|desembargador|juiz)[^.]{0,400}?\bvot"
    r"|votaram|votou com|presidiu|presidencia d|lavrara|sustent(?:ou|aram)|ausente|impedid[oa]s? (?:o|a)\b"
    r"|nao participou|dr[a]?\. )")
_LHE = r"(?:-?\s?(?:lhes?|se-lhes?|se)\b,?)?"
_ADV = r"(?: (?:integral|total|tambem|igualmente|ainda|,)+)*"
_EVENTOS = [
    ("de_oficio", r"(?:conced\w*|concessao)[^,;.]{0,80}(?:de|,) oficio|de oficio,? (?:para )?(?:conced\w*|determin\w*)[^,;.]{0,60}"),
    ("parcial", r"conhec\w* (?:parcialmente|em parte)|parcialmente conhec\w*|conhec\w* (?:d[aeo]s? [^,;.]{3,60}? )(?:parcialmente|em parte)\b"),
    ("nao_conheceu", r"nao (?:se )?conhec\w*|nao conhecimento|negar seguimento|negou seguimento|nao (?:os )?admit\w*"),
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
              r"|extin(?:guir|to|cao)|receb(?:er|eu|eram) a (?:denuncia|queixa)|desist|questao de ordem|suspen(?:der|sao)"),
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
    m = re.search(r"\bacord(?:am|a|ao|aram)\b", base)
    if m:
        ini = m.end()
    m = re.search(r"por (?:unanimidade|maioria)|unanimemente|a unanimidade|decid(?:iu|e|em|iram)\b", base[ini:])
    if m:
        ini += m.start()
    f = _FIM.search(base, ini)
    fim = f.start() if f else len(t)
    return t[ini:fim].strip(" ,.;"), base[ini:fim]


def _combinar(texto):
    ev = []
    for m in _RE_EVENTOS.finditer(texto):
        if m.lastgroup != "de_oficio":
            ev.append(m.lastgroup)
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


def resultado(decisao, ementa=""):
    r = _combinar(dispositivo(decisao)[1]) if decisao else None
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
    "Previdenciário": r"previdenciari|aposentadoria|auxilio-doenca|auxilio-acidente|beneficio assistencial|\bbpc\b|\bloas\b|pensao por morte|\binss\b|segurado especial|salario-maternidade|\brgps\b|incapacidade (?:laborativa|temporaria|permanente)|tempo de (?:servico|contribuicao)|atividade especial|carencia",
    "Tributário": r"tributari|execucao fiscal|\bicms\b|\bipi\b|\biss\b|\bissqn\b|\biptu\b|\bitbi\b|\bitcmd\b|\bpis\b|cofins|imposto|credito tributario|\bcsll\b|\birpj\b|\birpf\b|contribuicao (?:previdenciaria|social)|\bcda\b|taxa de|isencao|\bcarf\b",
    "Administrativo": r"administrativ|servidor|concurso publico|improbidade|licitac|desapropria|militar|fornecimento de medicamento|responsabilidade civil do estado|mandado de seguranca|poder de policia|conselho (?:regional|profissional)|contrato administrativo|ensino superior|agencia reguladora|\banatel\b|\bans\b|\baneel\b|\bsus\b",
    "Ambiental": r"ambiental|desmatamento|area de preservacao|codigo florestal|poluicao|\bibama\b|licenciamento ambiental|reserva legal",
    "Empresarial": r"empresarial|recuperacao judicial|falencia|falimentar|falid|societari|propriedade industrial|\bmarca\b|patente|\binpi\b|sociedade anonima|acionista|titulo de credito|duplicata|desconsideracao da personalidade|franquia|sociedade limitada|cedula de credito",
    "Trabalho": r"direito do trabalho|reclamante|reclamada|verbas rescisorias|horas extras|vinculo empregaticio|\bclt\b|justa causa|insalubridade|adicional de periculosidade|\bfgts\b|terceirizacao",
    "Civil": r"direito civil|\bcivil\b(?! publica)|responsabilidade civil|usucapiao|possessori|reintegracao de posse|condomini|locacao|contrato|compra e venda|dano[s]? mora|imobiliari|seguro|promessa de compra|alienacao fiduciaria|indenizac|arrendamento",
    "Processo civil": r"processual civil|processo civil|direito processual",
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
    r"|dano\w*|prova\w*|pretens\w*|aus[êe]ncia|viola[çc]\w*|benef[ií]cio|pris[ãa]o|crime\w*|pena|absolvi\w*|preenchi\w*|requisito\w*|pedido|decis[ãa]o|ac[óo]rd[ãa]o|senten[çc]a|reexame|necessidade|possibilidade|impossibilidade"
    r"|segur\w+|contrat\w*|respons\w*|legitimidade|ilegitimidade|prescri\w*|execu[çc]\w*|condena\w*|multa|reincident\w*|prim[áa]ri\w*|r[ée]u\w*|pessoa|menor\w*|idos\w*|advogad\w*|honor[áa]rios)\b")


def esconder_pessoas(texto):
    """Troca nomes de partes por [nome omitido] e apaga documentos e contatos."""
    if not texto:
        return texto
    t = _CPF.sub("[dado omitido]", texto)
    t = _RG.sub(r"\1\2[dado omitido]", t)
    t = _EMAIL.sub("[dado omitido]", t)
    t = _FONE.sub("[dado omitido]", t)

    def troca(m):
        nome = m.group(3)
        if _NAO_NOME.search(nome) or len(nome.replace(" ", "")) < 6:
            return m.group(0)
        # título todo em maiúsculas não permite separar nome de assunto
        if m.group(1).isupper():
            return m.group(0)
        return m.group(1) + m.group(2) + "[nome omitido]"
    return _CITA_NOME.sub(troca, t)


_DISP_NOME = re.compile(r"\b((?:interposto|oposto|opostos|impetrado|agravo\w*|recurso\w*|embargos|interno|regimental|especial)[^,.;]{0,25}?\s(?:d[aeo]s?|por|pel[ao])\s)(" + _NOME + r"(?:\s(?:S\.?/?A\.?|LTDA\.?|Ltda\.?))?)")


def limpar_decisao(decisao):
    """Só votação e resultado: advogados, votos e presença ficam de fora."""
    d = dispositivo(decisao)[0]
    d = re.sub(r",?\s*n?os termos do voto.*$", "", d)
    d = re.sub(r",?\s*vencid[oa]s?,? .*?(?=, (?:n[ãa]o|dar|negar|conhecer|acolher|rejeitar|conceder|denegar|julgar)|$)", "", d)
    def troca(m):
        return m.group(0) if _NAO_NOME.search(m.group(2)) else m.group(1) + "[parte]"
    d = _DISP_NOME.sub(troca, esconder_pessoas(d))
    return d[:600].strip(" ,.;")
