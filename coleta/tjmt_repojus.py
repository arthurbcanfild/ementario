"""Importa os acórdãos do TJMT da RepoJus (André Badini, CC BY 4.0, huggingface.co/datasets/andrebadini/repojus).

O site do tribunal não responde às máquinas do GitHub. Do inteiro teor saem a ementa, a decisão e os nomes das partes, usados só
para escondê-las. O inteiro teor não é guardado. A RepoJus repete quase metade das linhas: vale uma por documento do tribunal.
Os acórdãos das turmas recursais sem ementa (a lei dos juizados dispensa) ficam de fora.

Uso: python3 coleta/tjmt_repojus.py BASE.sqlite ARQUIVO.parquet [...]     (precisa de: pip install duckdb)
"""
import collections
import multiprocessing
import re
import sys

import base
import regras
import regras_tj
import tjba
import tjms_repojus
import tjsc

SITE = "https://jurisprudencia.tjmt.jus.br/consulta"
_CLASSE = re.compile(r"Classe:\s*([^\n(#]{4,90}?)\s*(?:\(\d+\))?\s*\n")
_PARTES = re.compile(r"(?s)Parte\(s\):\s*\[(.{3,60000}?)\]\s*(?=\n\s*A C Ó R D Ã O)")
_NAO_PARTE = re.compile(r"(?i)advogad|procurador|defensor|custos legis|juiz|ju[íi]zo|perit|promotor")
_DECISAO = re.compile(r"(?is)proferiu a seguinte\s+decis[ãa]o\s*:\s*")
_EMENTA = re.compile(r"(?m)^\s*(?:E\s*M\s*E\s*N\s*T\s*A|Ementa)\b[ \t]*[:.–-]*|\bEMENTA\s*[:–-]")
_FIM = re.compile(r"(?m)^\s*(?:R E L A T [ÓO] R I O|RELAT[ÓO]RIO|Relat[óo]rio|V O T O|VOTO\b|Voto\b|S[ÚU]MULA DO JULGAMENTO|AC[ÓO]RD[ÃA]O\s*$|Vistos,? relatados|Data da sess[ãa]o)")
# o cabeçalho que as turmas recursais repetem dentro da ementa: "Recorrente(s):" e o nome na linha de baixo
_CAMPO = re.compile(r"(?m)^\s*(?:Recurso [^\n:]{0,40}|Classe[^\n:]{0,20}|Origem|Recorrentes?|Recorrid[oa]s?|Recorrente\(s\)|Recorrido\(s\)|Embargantes?|Embargad[oa]s?|Apelantes?|Apelad[oa]s?|Agravantes?|Agravad[oa]s?|Impetrantes?|Impetrad[oa]s?|Pacientes?"
                    r"|Ju[íi]z[a]? Relator[a]?|Relator[a]?|Data do Julgamento|N[úu]mero[^\n:]{0,20}|Processo[^\n:]{0,20}|Advogad[oa][^\n:]{0,8})\s*(?:\n\s*)?:", re.I)


# o mesmo cabeçalho quando não há outro "EMENTA:" depois dele
_CABECALHO = re.compile(r"(?i)^(?:recurso|embargos|agravo|classe|origem|processo|mandado|n[úu]mero)[^:]{0,60}:.{0,900}?\bju[íi]z(?:\(?a\)?)? relator(?:\(?a\)?)?\s*:\s*(?:[A-ZÀ-Ý][\wÀ-ÿ.']+\s+(?:d[aeo]s?\s+)?){2,7}(?:data d[oe] julgamento\s*:?\s*[\d/.]*\s*)?(?:ementa\W*)?(?=[A-ZÀ-Ý])")
_ANTES_DA_EMENTA = re.compile(r"(?i)^.{0,900}?\b(?:a ?pela|recorr|a ?grav|embarga|impetra|pacient)\w*(?: ?(?:ante|ad ?os?|os?)\b)?(?:\s?\(\s?\w+\s?\))?(?: s)?\s*:.{0,900}?\b(?:e ?m ?e ?n ?t ?a|s[úu]mula d[eo] julgamento)\b\W*(?=[A-ZÀ-Ý])")
_LETRA = {"a": "aáàâãä", "e": "eéèêë", "i": "iíìîï", "o": "oóòôõö", "u": "uúùûü", "c": "cç", "n": "nñ"}
_INICIAIS = re.compile(r"(?:[A-ZÀ-Ý]\. ?(?:D[AEO]S?\.? |E )?){2,}")  # "H. G. F. F.": criança, adolescente ou vítima
# o cabeçalho do voto, colado no fim da ementa
_CAUDA = re.compile(r"\b(?:ESTADO DE MATO GROSSO\W+PODER JUDICI[ÁA]RIO|(?:PODER JUDICI[ÁA]RIO\W+)?TRIBUNAL DE JUSTI[ÇC]A (?:DO ESTADO )?DE MATO GROSSO\W+(?=(?:PRIMEIR|SEGUND|TERCEIR|QUART|QUINT|TURMA|GAB|[ÓO]RG[ÃA]O|SE[ÇC][ÃA]O))"
                    r"|(?:PRIMEIRA|SEGUNDA|TERCEIRA|QUARTA|QUINTA) C[ÂA]MARA (?:DE DIREITO (?:PRIVADO|P[ÚU]BLICO(?: E COLETIVO)?)|CRIMINAL)\W+(?:RECURSO|AGRAVO|APELA|EMBARGOS|HABEAS|REMESSA|MANDADO|CONFLITO)[^;]{0,80}?\d{6}"
                    # ou o relatório inteiro: "R E L A T Ó R I O EXMO. SR. DES. ... Egrégia Câmara: Trata-se de"
                    r"|(?<!\bI\. )(?<!\b1\. )R ?[Ee] ?[Ll] ?[Aa] ?[Tt] ?[ÓóOo] ?[Rr] ?[Ii] ?[Oo]\b\W*(?:EXM|Ex[ma]|DES\b|Des\b|(?i:egr[ée]gi|colend|eminente|ilustre|srs?\b|senhor|trata-se|cuida-se|vistos)))")
# o que vem depois da decisão: dados do processo, composição da turma e fala do Ministério Público
_SOBRA = re.compile(r"(?i)\s*(?:\bO REPRESENTANTE DO MINIST[ÉE]RIO P[ÚU]BLICO, D|\bParte Recorrente|\bRecorrentes?(?:\(s\))? ?:|\bOrigem ?:|\bData d[oe] julgamento ?:|\bRelator[a]?(?:\(a\))? ?: ?|"
                    r"\b(?:recurso inominado|recurso c[íi]vel|apela[çc][ãa]o(?: criminal| c[íi]vel)?|embargos de declara[çc][ãa]o|agravo(?: de instrumento| interno)?|mandado de seguran[çc]a|habeas corpus)(?: c[íi]vel| criminal)? ?(?:n[.º°o]* ?|: ?)\d{7}-)")
_CIDADES = """Acorizal|Água Boa|Alta Floresta|Alto Araguaia|Alto Boa Vista|Alto Garças|Alto Paraguai|Alto Taquari|Apiacás|Araguaiana|Araguainha|Araputanga|Arenápolis|Aripuanã|Barão de Melgaço|Barra do Bugres|Barra do Garças|Bom Jesus do Araguaia|Brasnorte|Cáceres|Campinápolis|Campo Novo do Parecis|Campo Verde|Campos de Júlio|Canabrava do Norte|Canarana|Carlinda|Castanheira|Chapada dos Guimarães|Cláudia|Cocalinho|Colíder|Colniza|Comodoro|Confresa|Conquista D'Oeste|Cotriguaçu|Cuiabá|Curvelândia|Denise|Diamantino|Dom Aquino|Feliz Natal|Figueirópolis D'Oeste|Gaúcha do Norte|General Carneiro|Glória D'Oeste|Guarantã do Norte|Guiratinga|Indiavaí|Ipiranga do Norte|Itanhangá|Itaúba|Itiquira|Jaciara|Jangada|Jauru|Juara|Juína|Juruena|Juscimeira|Lambari D'Oeste|Lucas do Rio Verde|Luciara|Marcelândia|Matupá|Mirassol D'Oeste|Nobres|Nortelândia|Nossa Senhora do Livramento|Nova Bandeirantes|Nova Brasilândia|Nova Canaã do Norte|Nova Guarita|Nova Lacerda|Nova Marilândia|Nova Maringá|Nova Monte Verde|Nova Mutum|Nova Nazaré|Nova Olímpia|Nova Santa Helena|Nova Ubiratã|Nova Xavantina|Novo Horizonte do Norte|Novo Mundo|Novo Santo Antônio|Novo São Joaquim|Paranaíta|Paranatinga|Pedra Preta|Peixoto de Azevedo|Planalto da Serra|Poconé|Pontal do Araguaia|Ponte Branca|Pontes e Lacerda|Porto Alegre do Norte|Porto dos Gaúchos|Porto Esperidião|Porto Estrela|Poxoréu|Poxoréo|Primavera do Leste|Querência|Reserva do Cabaçal|Ribeirão Cascalheira|Ribeirãozinho|Rio Branco|Rondolândia|Rondonópolis|Rosário Oeste|Salto do Céu|Santa Carmem|Santa Cruz do Xingu|Santa Rita do Trivelato|Santa Terezinha|Santo Afonso|Santo Antônio do Leste|Santo Antônio de Leverger|Santo Antônio do Leverger|São Félix do Araguaia|São José do Povo|São José do Rio Claro|São José do Xingu|São José dos Quatro Marcos|São Pedro da Cipa|Sapezal|Serra Nova Dourada|Sinop|Sorriso|Tabaporã|Tangará da Serra|Tapurah|Terra Nova do Norte|Tesouro|Torixoréu|União do Sul|Vale de São Domingos|Várzea Grande|Vera|Vila Bela da Santíssima Trindade|Vila Rica"""
_VAZIA = re.compile(r"(?i)^\W*(?:vide s[úu]mula|s[úu]mula d[eo] julgamento|r e l a t|relat[óo]rio|dispensad[oa]|voto\b)")


def _padrao(nome):
    return "".join(f"[{_LETRA[l]}]" if l in _LETRA else r"\s+" if l == " " else re.escape(l) for l in regras.sem_acento(nome).lower())


# cidade, estado e órgão não são gente, mesmo quando a regra de nomes acha que sim ("Comarca de Vera", "Tribunal do Júri")
_LUGAR = re.compile(r"(?i)\b(?:(?<=estado de )|(?<=justi[çc]a de ))mato grosso\b|\btribunal do j[úu]ri\b|\bminist[ée]rio p[úu]blico\b|"
                    r"\b(?:comarca|munic[íi]pio|prefeitura|cidade|c[íi]vel|criminal|vara [úu]nica|p[úu]blica|fazenda|c[âa]mara municipal) (?:da comarca )?d[eao]\s+(?:" + "|".join(map(_padrao, sorted(_CIDADES.split("|"), key=len, reverse=True))) + r")\b(?!\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][a-zà-ÿ])")


def guardar_lugares(texto):
    """Troca os lugares por marcas que as regras de nomes não leem; `devolver` põe de volta."""
    guardados = []

    def marca(m):
        guardados.append(m[0])
        return "qz" + "".join(chr(97 + int(d)) for d in str(len(guardados) - 1)) + "zq"
    return _LUGAR.sub(marca, texto or ""), guardados


def devolver(texto, guardados):
    return re.sub(r"qz([a-j]+)zq", lambda m: guardados[int("".join(str(ord(l) - 97) for l in m[1]))], texto) if texto else texto


def apagar(texto, nomes):
    """A fonte escreve as partes sem acento, e a ementa com: "JOSE" apaga também "José". O "de" e o "da" podem faltar."""
    for n in sorted(nomes, key=len, reverse=True):
        p = [x for x in regras.sem_acento(n).lower().split() if x not in ("de", "da", "do", "das", "dos", "e")]
        if len(p) > 1:
            palavra = lambda x: "".join(f"[{_LETRA[l]}]" if l in _LETRA else re.escape(l) for l in x)
            texto = re.sub(r"(?i)(?<![\wÀ-ÿ])" + r"\s+(?:(?:d[aeo]s?|e)\s+)?".join(map(palavra, p)) + r"(?![\wÀ-ÿ])", "[nome omitido]", texto)
    return texto


def ata(decisao):
    """"PROVEU PARCIALMENTE O RECURSO" nas palavras que as regras conhecem, só para ler o resultado."""
    d = re.sub(r"(?i)\bn[ãa]o (?:proveu|proveram)\b", "negou provimento a", decisao or "")
    d = re.sub(r"(?i)\b(?:proveu|proveram) (?:parcialmente|em parte)|\bparcialmente (?:proveu|proveram)", "deu parcial provimento a", d)
    return re.sub(r"(?i)\b(?:proveu|proveram)\b", "deu provimento a", re.sub(r"(?i)\b(?:desproveu|desproveram|improveu)\b", "negou provimento a", d))


# O gabinete repete o cabeçalho do processo antes da ementa: classe e número, câmara, partes, advogados, relator.
_ROTULO_CAB = re.compile(r"(?i)^\W*(?:[\wº°ª.]+ )?(?:ap(?:ela(?:nte|d[oa])|te|d[oa])|ag(?:rava(?:nte|d[oa])|v(?:te|d[oa]))|recorr(?:ente|id[oa])|recte|recd[oa]|embarga(?:nte|d[oa])|embte|embd[oa]|pacientes?|impetra(?:nte|d[oa])|autoridade|coator|requer(?:ente|id[oa])|reqte|reqd[oa]"
                         r"|suscita(?:nte|d[oa])|autora?|r[ée]us?|r[ée]|a?dvogad[oa]|adv|defensora?|procuradora?|promotora?|relatora?|revisora?|redatora?|magistrad[oa]|ju[íi]za?|origem|ju[íi]zo|comarca|vara|classe|[óo]rg[ãa]o|expediente|interessad[oa]|terceir[oa]|custos|processo|n[úu]mero|represent\w+|v[íi]tima"
                         r"|assistente|litisconsorte|polo|partes?|assunto|data|sess[ãa]o|a p ?te|a pdo|relat\.?)(?:s\b|\(\w+\)|/| |\.|\b)[^:.;]{0,60}:")
_LINHA_CAB = re.compile(r"(?i)^\W*(?:(?:governo do )?estado d[eoa] [\wÀ-ÿ ]{3,25}$|poder judici[áa]rio|(?:egr[ée]gio )?tribunal de justi[çc]a|gabinete d|rua |avenida |av\. |pra[çc]a |cep\b|(?:\d+ª|primeira|segunda|terceira|quarta|quinta|sexta|[úu]nica) (?:c[âa]mara|turma|se[çc][ãa]o|vara)\b[^.]{0,70}$|turma recursal[^.]{0,60}$"
                        r"|n[º°o.]{1,3} *$)|\b\d{7} ?- ?\d\d ?\. ?\d{4}|^[^.:]{4,60}\(\d{2,5}\)\W*(?:n[º°o.]*)?$|\bCEP\W{1,3}\d\d")
_CARA_DE_EMENTA = re.compile(r"(?i)^\W*(?:ementa\W*)?(?:direito|(?:processo|processual|penal|civil|constitucional|administrativo|tribut[áa]rio|previdenci[áa]rio|consumidor|apela[çc]|agravo|recurso|embargos|habeas|mandado|a[çc][ãa]o|conflito|revis|remessa|reexame)\b)[^:]*?[.–-](?:\s|$)")


def sem_cabecalho(bruto):
    """O texto a partir de onde a ementa começa mesmo. Sem cabeçalho repetido, devolve o que recebeu."""
    linhas, ultima, longe, certeza, primeira = bruto.splitlines(True), -1, 0, False, True
    for i, linha in enumerate(linhas[:80]):
        t = linha.strip()
        if not t:
            continue
        if len(t) > 220:
            break
        if _ROTULO_CAB.search(t) or _LINHA_CAB.search(t):
            ultima, longe = i, 0
            certeza = certeza or primeira or bool(_ROTULO_CAB.search(t) or re.search(r"\d{7} ?- ?\d\d", t))
            primeira = False
            continue
        primeira = False
        if re.match(r"(?i)\W*e ?m ?e ?n ?t ?a\b", t) or _CARA_DE_EMENTA.search(t):
            break
        longe += 1
        if longe > 4:
            break
    if ultima < 0 or not certeza:  # "o juízo da / 4ª Vara de Execução", quebrado em duas linhas, é a própria ementa
        return bruto
    resto = "".join(linhas[ultima + 1:])
    titulo = re.match(r"(?i)(?:[^\n]{0,90}\n\s*){0,4}?[ \t]*e ?m ?e ?n ?t ?a\b\W*", resto)
    return resto[titulo.end():] if titulo else resto


_PARTE_OU_JUIZ = re.compile(r"(?i)\b(?:a ?p ?t ?e|a ?p ?d ?[oa]|embt ?e|embd ?[oa]|agvt ?e|agvd ?[oa]|(?:apel|agrav|embarg|suscit|impetr)(?:ante|ad[oa])|recorr(?:ente|id[oa])|requer(?:ente|id[oa])|paciente|interessad[oa]|sentencia(?:nte|d[oa])|advogad[oa]|relator[ae]?|[óo]rg[ãa]o|origem|autora?|r[ée]u?|procuradora?(?: de justi[çc]a)?)s?(?:\(\w+\))* ?:")
_TITULO_EMENTA = re.compile(r"\bE ?M ?E ?N ?T ?A\b\W+(?=[\wÀ-ÿ])|\bEmenta ?[:.]\W*")


def colar_letra(ementa):
    """"D IREITO CIVIL", "A PELAÇÃO": a fonte quebra a linha depois da primeira letra."""
    return re.sub(r"^([A-ZÀ-Ý]) (?=(?:GRAVO|PELA[ÇC]|IREITO|ECURSO|MBARGOS|ABEAS|ROCESS|DMINISTRATIV|ONSUMIDOR|ONSTITUCIONAL|ENAL|IVIL|RIBUT[ÁA]RI|REVIDENCI[ÁA]RI|ANDADO|EMESSA|EEXAME|ONFLITO)\w*)", r"\1", ementa)


def depois_do_titulo(ementa):
    """Já em uma linha só: cabeçalho com partes ou relator e, depois dele, o título "EMENTA"."""
    m = _TITULO_EMENTA.search(ementa, 0, 1500)
    return ementa[m.end():] if m and len(ementa) - m.end() >= 60 and _PARTE_OU_JUIZ.search(ementa, 0, min(m.start(), 300)) and not re.search(r"(?i)(?:nesse|neste) sentido|precedente|jurisprud", ementa[:m.start()]) else ementa


def separar(texto):
    """(classe, nomes das partes, ementa, decisão)."""
    c, p, d = _CLASSE.search(texto, 0, 3000), _PARTES.search(texto), _DECISAO.search(texto)
    nomes = []
    for x in re.split(r"\)\s*,\s*", p[1]) if p else ():  # "FULANO DE TAL - CPF: 000 (APELANTE), ..."
        nome, _, papel = x.rstrip(") ").rpartition("(")
        if nome and not _NAO_PARTE.search(papel):
            nome, cpf = re.split(r"\s+-\s+(?:CNPJ|OAB)\b", nome)[0], " - CPF" in nome
            nome = re.sub(r"(?i)^.*(?:registrad[oa]\s+)?civilmente como\s+|^representad[oa] por\s+|\s+-\s+CPF.*$", "", regras.juntar(nome)).strip()
            nomes.append((nome, cpf))
    classe = c[1].strip() if c else ""
    if not d:
        return classe, nomes, "", ""
    resto = texto[d.end():]
    e = _EMENTA.search(resto, 0, 3500)
    f = _FIM.search(resto)
    decisao = resto[:min([x.start() for x in (e, f) if x] or [1500])]
    if not e or f and f.start() < e.start():
        return classe, nomes, "", regras.juntar(decisao)
    corpo = resto[e.end():]
    dentro = [x for x in _EMENTA.finditer(corpo, 0, 2500)]
    if dentro and _CAMPO.search(corpo, 0, dentro[-1].start()):
        ms = list(_CAMPO.finditer(corpo, 0, dentro[-1].start()))
        nomes += [(regras.juntar(corpo[a.end():b.start()])[:200], False) for a, b in zip(ms, ms[1:]) if re.match(r"(?i)\s*(?:recorr|embarg|apela|agrav|impetrante|paciente)", a[0])]
        corpo = corpo[dentro[-1].end():]
    # turmas recursais: "EMENTA", o cabeçalho inteiro e só então "SÚMULA DO JULGAMENTO", com a ementa embaixo
    s = re.search(r"(?m)^\s*S[ÚU]MULA D[OE] JULGAMENTO\W*$", corpo[:2500])
    if s and _PARTE_OU_JUIZ.search(corpo, 0, s.start()) and len(regras.juntar(sem_cabecalho(corpo[:s.start()]))) < 60:
        corpo = corpo[s.end():]
    f = _FIM.search(corpo, 40)
    ementa = regras.sem_rotulo(re.sub(r"^\W*(?:E M E N T A\W*)+", "", regras.juntar(corpo[:f.start()] if f else corpo)))
    ementa = depois_do_titulo(ementa)
    cab = _ANTES_DA_EMENTA.search(ementa) or _CABECALHO.search(ementa)
    if cab and len(ementa) - cab.end() > 60:
        ementa = ementa[cab.end():]
    if _PARTE_OU_JUIZ.search(ementa, 0, 260) or re.match(r"(?i)\W*(?:estado d|poder judici|tribunal de justi|gabinete)", ementa):
        limpa = regras.sem_rotulo(regras.juntar(sem_cabecalho(corpo[:f.start()] if f else corpo)))
        ementa = limpa if len(limpa) >= 60 else ementa
    ementa = colar_letra(ementa.lstrip(" :.–-"))
    ementa = re.sub(r"^MENTA\W+", "", ementa)
    cauda = _CAUDA.search(ementa, 200)
    if cauda:
        ementa = ementa[:cauda.start()].rstrip()
    if re.search(r"(?i)\b[ée] o (?:breve |sucinto |suficiente |necess[áa]rio )?relat[óo]rio\s*[.,;:]", ementa):
        return classe, nomes, "", ""  # o corte falhou: veio o relatório, com nomes e fatos do processo
    decisao = regras.juntar(decisao)
    for corte in (_CAUDA, _SOBRA):
        if (m := corte.search(decisao, 8)):
            decisao = decisao[:m.start()].rstrip(" .;,-") + "."
    return classe, nomes, "" if _VAZIA.search(ementa) else ementa, decisao


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    processo, tipo, relator, orgao, julgado, publicado, texto, url = r
    if not re.fullmatch(r"20\d\d-\d\d-\d\d", julgado or "") or not orgao or len(orgao) > 90 or len(relator or "") > 80:
        return None, "dados estragados na fonte"
    classe, nomes, ementa, decisao = separar(texto or "")
    if len(ementa) < 30:
        return None, "turma recursal sem ementa" if re.search("(?i)recursa", orgao) else "câmara sem ementa separável"
    if len(ementa) > 20000:
        return None, "ementa longa demais: o corte falhou"
    classe = tjba.titulo((classe or (tipo if tipo != "acordao" else "") or "Acórdão").upper())
    orgao = tjba.titulo(orgao.upper()) if orgao.isupper() else orgao
    # quem tem CPF é gente, mesmo com sobrenome que parece de instituição ("Brasil")
    gente = tjba.pessoas([n for n, cpf in nomes if not cpf]) | {n for n, cpf in nomes if cpf and " " in n and not _INICIAIS.fullmatch(n)}
    ementa, lugares = guardar_lugares(regras.sem_rotulo(ementa))
    ementa, inicial = apagar(ementa, gente), any(_INICIAIS.fullmatch(n) for n, _ in nomes)
    decisao = regras.esconder_na_decisao(apagar(decisao.strip(" ."), gente), ementa) if decisao else None
    ementa = regras_tj.esconder(ementa)
    materia, _ = tjms_repojus.classificar(devolver(ementa, lugares), ata(decisao), orgao, classe)
    ementa, decisao = tjba.esconder(ementa, decisao, materia)
    if inicial:  # o próprio tribunal escondeu alguém: vale a regra de nomes mais dura
        ementa, decisao = regras.esconder_em_segredo(ementa), regras.esconder_em_segredo(decisao, "[parte]")
    ementa = devolver(ementa, lugares)
    materia, resultado = tjms_repojus.classificar(ementa, ata(decisao), orgao, classe)
    nome = f"{classe} {processo}".strip()
    reg = dict(uid="TJMT-" + re.sub(r"\D", "", url), chave=base.chave("TJMT", nome, julgado, ementa), tribunal="TJMT", processo=nome, classe=classe, orgao=orgao,
               relator=tjsc.nome_relator((relator or "").upper()), julgado=julgado, publicado=publicado if re.fullmatch(r"20\d\d-\d\d-\d\d", publicado or "") else None,
               ementa=ementa, decisao=decisao or None, materia=materia, resultado=resultado, link=url, fonte="RepoJus (CC BY 4.0), do site do TJMT")
    return (regras.sob_segredo(reg, SITE) if tjba.diz_sigilo(ementa) else reg), None


def main(destino, arquivos):
    import duckdb
    con, fonte = base.abrir(destino), duckdb.connect()
    regras.registrar_julgadores(n for (n,) in fonte.execute("SELECT DISTINCT relator FROM read_parquet(?) WHERE length(relator) < 80", [arquivos]).fetchall())
    conta = collections.Counter()
    # o mesmo documento vem como "?documento=1" e, desde junho de 2026, "#idDocumento=1"; e quase metade vem duas vezes,
    # uma delas com "6o" no lugar de "6º": fica a que tem mais "º" e "ª"
    fonte.execute("SET preserve_insertion_order = false")
    fonte.execute("""CREATE TEMP TABLE melhor AS SELECT arg_max(struct_pack(f := filename, n := file_row_number), length(texto_integral) - length(translate(texto_integral, 'ºª', ''))) AS m, count(*) AS vezes
        FROM read_parquet(?, filename = true, file_row_number = true)
        WHERE data_julgamento >= ? AND tipo_decisao = 'acordao' AND regexp_matches(url, '(?i)documento=[0-9]+$') GROUP BY regexp_extract(url, '([0-9]+)$', 1)""", [arquivos, base.corte()])
    conta["linha repetida na fonte"] = int(fonte.execute("SELECT coalesce(sum(vezes - 1), 0) FROM melhor").fetchone()[0])
    linhas = fonte.execute("""SELECT processo, tipo, relator, orgao_julgador, data_julgamento, data_publicacao, texto_integral, url
        FROM read_parquet(?, filename = true, file_row_number = true) p JOIN melhor ON p.filename = m.f AND p.file_row_number = m.n""", [arquivos])
    with multiprocessing.get_context("fork").Pool() as grupo:
        while lote := linhas.fetchmany(4000):
            for reg, motivo in grupo.imap(converter, lote, chunksize=100):
                conta[motivo or ("gravado" if base.gravar(con, reg) else "mesmo acórdão em outro documento")] += 1
            con.commit()
    con.execute("INSERT OR REPLACE INTO arquivos(chave, lidos) VALUES('repojus', ?)", (sum(conta.values()),))
    con.commit()
    print(dict(conta))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
