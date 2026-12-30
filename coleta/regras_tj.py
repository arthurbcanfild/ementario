"""Resultado e matéria quando só existe a ementa (tribunais estaduais).

As ementas novas seguem o modelo do CNJ: título, "I. Caso em exame" ... "IV. Dispositivo e tese",
e depois listas de leis e julgados citados. As antigas são um bloco único, com o resultado no fim.
"""
import re
from pathlib import Path

import regras
from regras import juntar, sem_acento

VERSAO = 7  # aumentar quando estas regras mudarem: coleta/reprocessar.py refaz a base

# o que vem depois disto fala de outros processos
_CAUDA = re.compile(r"(?:dispositivos?|legislacao|normas?)(?: \w+)? (?:relevantes? )?citad[oa]s?|jurisprudencias? (?:\w+ )?(?:relevantes? )?citadas?|(?:precedentes|doutrina)(?: \w+)? citad[oa]s?|ementa (?:elaborada|redigida|produzida)|_{4,}|\* ?\* ?\*")
_DISPOSITIVO = re.compile(r"\b(?:[ivx]+|\d)\s?[.\-–)]+\s?(?:do )?(?:dispositivo|conclusao)\b[^a-z]{0,4}(?:e teses?(?: de julgamento)?\b)?|\bdispositivo e teses?\b|\bdispositivo:")
_TESE = re.compile(r"teses? (?:de|do) julgamento|teses? (?:fixada|firmada|juridica)|\btese:")
_CASO = re.compile(r"\b(?:i|1)\s?[.\-–)]+\s?(?:do )?caso em exame|\bcaso em exame\b")

_RECURSO = (r"(?:recursos?|apelos?|apelac\w+|agravos?|embargos|aclaratorios?|declaratorios|insurgencias?|inconformismos?|irresignac\w+|reclamos?|reclamac\w+|ordem|writ|habeas corpus"
            r"|remessas?|reexames?|seguranca|mandado|mandamus|pedidos?|impugnac\w+|incidentes?|correic\w+|revis(?:ao|ional)(?: criminal)?|pretens(?:ao|oes)|conflito|excecao|agr(?:avo)?s?|pleitos?|suspeicao|preliminar|rebeldia|impetracao)")
_RECURSAL = re.compile(r"\b(?:recursos?|apelos?|apelac\w+|agravos?|embargos|aclaratorios?|declaratorios|insurgencias?|inconformismos?|irresignac\w+|reclamos?|remessas?|reexames?)\b")
_NEGA = r"desprovi\w+|improvi\w+|\bnao (?:provid|acolhid|concedid)\w*|\bnao (?:provimento|acolhimento)|rejei?ti?ad\w+|rejeicao|denegad\w+|denegacao|\bdenego\b|\brejeito (?:os|ambos|estes)\b[^.;]{0,20} ?(?:embargos|aclaratorios)|desacolhid\w+|desacolhimento|neg(?:ado|a-se|ar|ou|o|a)(?:-lhes?)? (?:seguimento e )?provimento|improceden\w+|indeferid\w+|inacolhid\w+|provimento negado"
_PARTE = (r"(?:parcialmente|em parte|parcial) (?:provid|acolhid|concedid|procedente|provimento|acolhimento|reformad)\w*|(?:provid|acolhid|concedid|procedente)\w*,? (?:parcialmente|em parte)\b|(?:provimento|acolhimento)(?:,? (?:parcial|em parte))|parcial(?:mente)? provimento"
          r"|(?:provid|acolhid|concedid)\w* (?:apenas |somente |tao somente )?(?:parcialmente|em parte)")
_ACEITA = r"\bprovid\w+|\bacolhid\w+|\bacolhimento|\bconcedid\w+|\bconcessao da (?:ordem|seguranca)|(?:da-se|dar|deu|dado|da)(?:-lhes?)? (?:integral |total )?provimento|\bprovimento\b|\bprocedente"
_NAOCONH = r"\bnao (?:se )?conhec\w+|nao conhecimento|inadmitid\w+|inadmissivel|nao admitid\w+"
_OUTRO = r"prejudicad\w+|homologad\w+|perda (?:superveniente )?d[eo] objeto|anulad\w+ de oficio|extint\w+|competencia d[oa]|conflito (?:conhecid|improceden|proceden)\w+|desistencia"
_EV = re.compile("|".join(f"(?P<{n}>{p})" for n, p in (("naoconh", _NAOCONH), ("parte", _PARTE), ("nega", _NEGA), ("aceita", _ACEITA), ("outro", _OUTRO))))
_TEM_RECURSO = re.compile(r"\b" + _RECURSO + r"\b")
# frases que contam o que a decisão anterior fez, ou a sorte de um ponto só
_OUTRA_DECISAO = re.compile(r"\b(?:sentenca|decisao|acordao|decisum|pronunciamento|togad[oa]|juiz\w*|magistrad\w|juizo)\b[^.;]{0,90}\b(?:que|de|a)\b|\bque (?:deu|negou|acolh\w+|rejeit\w+|julg\w+|conhec\w+|indefer\w+|defer\w+)\b"
                            r"|\b(?:preliminar(?:es)?|prefacial|prejudicial|tese|teses|contradita|arguicao|alegac\w+)\b[^.;]{0,60}(?:rejeitad|afastad|acolhid|desacolhid)|\bcontrarrazoes\b|pedidos? de (?:tutela|efeito suspensivo|justica gratuita|antecipacao)|justica gratuita (?:conced|indefer|defer)|tutela (?:de urgencia |antecipada |provisoria )?(?:conced|indefer|defer)|honorarios|gratuidade")
_SO_PONTO = re.compile(r"no ponto|neste ponto|nesse ponto|no topico|neste topico|nesse topico|nesse aspecto|neste aspecto|no particular")
_CONHECIDO_PARTE = re.compile(r"(?:parcialmente conhecid\w+|conhecid\w+ (?:em parte|parcialmente|na parte[^,;.]{0,30}))(?:,? e)?,? ?(?:(?:nessa|nesta|na)(?: (?:parte|extensao|medida|porcao))?(?: conhecida| admitida)?,? ?)?")
_FRASE = re.compile(r"(?<=\))\s(?=(?:recursos?|apelos?|aclaratorios|embargos) )|(?<=[a-z0-9)\"\]])[.;](?:\s|$)|\s[-–]\s|(?<=[a-z])\.(?=[a-z]{4})|\s(?=\d{1,2}\.\s)")


# "provido para julgar improcedente o pedido": o que vem depois do resultado é consequência
_CONSEQUENCIA = re.compile(r"((?:provid|acolhid|rejeitad|concedid|denegad|conhecid)\w*(?:,? (?:parcialmente|em parte))?),? (?:para|a fim de|julgando|com (?:a )?(?:reforma|rejeicao|a consequente)|e,? no merito,? julgar|e julgad|declarando|reformando|determinando|extinguindo|apenas para|tao somente para)\b(?:(?!(?:,| e) (?:recursos?|apelos?|reclamos?|insurgencia|desprovid|provid) ?).)*")
_PRELIMINAR = re.compile(r"(?:(?:nao )?(?:acolhid|rejeitad|afastad|conhecid)\w+ (?:as|a) (?:preliminar(?:es)?|prefacia(?:l|is)|prejudicia(?:l|is))|(?:as|a)? ?(?:preliminar(?:es)?|prefacia(?:l|is))[^,;.]{0,30}(?:rejeitad|afastad|nao acolhid)\w+),?(?: e,?)?")
_RETRATACAO = re.compile(r"juizo de (?:retratacao|adequacao|conformacao|readequacao)[^.;]{0,30} (?:negativ|positiv|nao exercid|exercid)")
_SECO = re.compile(r"(?:conhecimento e |parcial )?(?:desprovimento|improvimento|provimento(?: parcial)?|rejeicao|acolhimento(?: parcial)?|nao conhecimento|nao provimento|denegacao|rejeitados|acolhidos|(?:conhecidos,? e |nao )(?:rejeitados|acolhidos|conhecidos))")


_DIRETA = re.compile(r"(?:" + _RECURSO + r")\b[^,;]{0,60}?(?:conhecid\w+,? (?:e,? )?)?(?:nao |parcialmente )?(?:provid|desprovid|improvid|acolhid|rejeitad|denegad|concedid|conhecid)\w+(?: em parte| parcialmente)?")

# "improvimento da insurgência", "rejeição que se impõe"
_NOMINAL = re.compile(r"(?:(?:conhecimento e )?(?:parcial |integral |total )?(?:desprovimento|improvimento|provimento|rejeicao|acolhimento|nao conhecimento|nao acolhimento)(?: parcial)?)"
                      r"(?: (?:d[oa]s? )(?:" + _RECURSO + r")(?: (?:defensiv\w+|ministerial|interpost\w+|recursal|de declaracao))?(?: que se impoe| impositiv\w)?| que se impoe| impositiv\w)")
_EMBARGOS = re.compile(r"\W*(?:(?:processual )?civil[ .\-]+)?(?:(?:segundos |novos )?embargos de declaracao|embargos d[oa])")
_AGRAVO_INTERNO = re.compile(r"\W*(?:direito[^.]{0,60}\. ?)?agravo (?:interno|regimental)")


# escrita da fonte que escondia o resultado: palavra grudada ou partida, ponto duplo, erro de digitação, espaço que falta
_SORTE = r"(?:conhecid|provid|desprovid|improvid|rejeitad|acolhid|nao ?conhecid|nao ?provid)[oa]s?"
_ESCRITA = tuple((re.compile(a), b) for a, b in (
    (r"\b(?:r e j e i t a d o s)\b", "rejeitados"), (r"\b(rejeita|desprovi|provi|conheci|acolhi)-\s?(d[oa]s?)\b", r"\1\2"),
    (r"\b(?:recuros|recuso|reurso|recusro|rercurso|recurs)\b(?= (?:conhecid|provid|desprov|improv|nao |parcial|especial|inominad))", "recurso"),
    (r"\b(?:desperovid|despovid|desprvid|desprivid|dessprovid|desprovd|deprovid|desporvid)i?([oa]s?)\b", r"desprovid\1"), (r"\bimprovdi?([oa]s?)\b", r"improvid\1"),
    (r"\b(recursos?|apelos?|embargos|agravos?|aclaratorios)(?=" + _SORTE + r"\b)", r"\1 "), (r"\bnao(?=(?:conhecid|provid|acolhid)[oa]s?\b)", "nao "),
    (r"\be(?=(?:provid|desprovid|improvid|rejeitad|acolhid)[oa]s?\b)", "e "),
    (r"(?<=[a-z0-9)])\.\.(?=\s|$)", "."),
    (r"(?<=[a-z0-9)\]])\.(?=(?:\d{1,2}\.\s?)?(?:recursos?|apelos?|apelac(?:ao|oes)|embargos|agravos?|aclaratorios|rejeitados)\b)", ". "),
    (r"(?<=[a-z]{4})(?<!art)(?<!arts) (?=(?:recursos?|apelos?) (?:parcialmente |nao )?(?:conhecid|provid|desprovid|improvid)[oa]s?(?:,? e (?:parcialmente |nao )?(?:provid|desprovid|improvid)[oa]s?)?\W*$)", ". "),
))


def _arrumar(t):
    for r, por in _ESCRITA:
        t = r.sub(por, t)
    return t


def _titulo_antigo(ementa):
    """Cabeçalho em maiúsculas das ementas antigas, antes do texto corrido."""
    m = re.search(r"(?:\b\w*[a-zà-ú]{3,}\w*\b[^A-ZÀ-Ú]{0,12}){3}", juntar(ementa))
    return _arrumar(sem_acento(juntar(ementa)[:m.start()]).lower()) if m and m.start() > 40 else ""


def _eventos(frase):
    """Resultados ditos na frase, com o conhecimento parcial tratado à parte."""
    f = _CONSEQUENCIA.sub(r"\1", _PRELIMINAR.sub(" ", frase))
    f = _CONHECIDO_PARTE.sub(" #parcial# ", f)
    ev = [m.lastgroup for m in _EV.finditer(f)]
    if "#parcial#" in f and "aceita" in ev and "nega" not in ev:
        ev = ["parte" if e == "aceita" else e for e in ev]
    return ev


_SUJEITO = re.compile(r"\b(?:recursos?|apelos?|apelac\w+|reclamos?|insurgencias?|inconformismos?|agravos?|embargos|aclaratorios) (?:interpost\w+ |opost\w+ )?(?:d[oa]s?|pel[oa]s?) (?!lei|codigo|art)([a-z]+(?: [a-z]+)?)|\b(primeir|segund|terceir)[oa] (?:recurso|apelo|apelacao|reclamo)|\b(?:recurso|apelo|reclamo) (\d|adesivo|principal|defensivo|ministerial)")
# "recursos conhecidos e provido tão somente aquele do Ministério Público"
_SO_UM = re.compile(r"\b(?:recursos|apelos|apelacoes|reclamos)\b[^.;]{0,45}\b(?:des|im)?provido (?:parcialmente |em parte )?(?:d[oa]|somente|tao|apenas|aquele|o)\b")


def _sortes_diferentes(frases):
    """Verdadeiro se partes ou recursos diferentes tiveram resultados diferentes."""
    sorte = {}
    for f in frases:
        if _SO_UM.search(f):
            return True
        for ped in re.split(r"(?:,| e) (?=(?:recurso|apelo|reclamo|insurgencia|apelacao|o d[oa]) )", f):
            m, ev = _SUJEITO.search(ped), set(_eventos(ped)) - {"outro"}
            if m and len(ev) == 1:
                sorte.setdefault(next(x for x in m.groups() if x), ev.pop())
    return len(sorte) > 1 and len(set(sorte.values())) > 1


def _juntar_eventos(ev, texto):
    s = set(ev)
    if not s:
        return None
    if s == {"outro"}:
        return "outro"
    s.discard("outro")
    if s == {"nega", "naoconh"}:
        return "negou"
    if s == {"aceita", "parte"}:
        return "em_parte"
    if len(s) > 1:
        return "outro"  # recursos diferentes com resultados diferentes
    r = {"nega": "negou", "naoconh": "nao_conheceu", "parte": "em_parte", "aceita": "aceitou"}[s.pop()]
    if r in ("aceitou", "em_parte") and re.search(r"embargos|aclaratorios|declaratorios", texto) and (regras._SEM_EFEITO.search(texto) or (r == "em_parte" and re.search(r"suplementa|complementa|suprir|sanar|esclarec|integra(?:r|cao)", texto))):
        return "outro"  # embargos só para esclarecer: o resultado não mudou
    return r


def _frases(t):
    return [f.strip(" .;-–:*\"'") for f in _FRASE.split(t) if f and len(f.strip(" .;-–:*\"'")) > 5]


_COMECA_RECURSO = re.compile(r"(?:\d+\.?\s*)?(?:primeir[oa] |segund[oa] |demais )?" + _RECURSO + r"\b")


def _no_fim(texto, janela, sozinho=False, direto=False):
    """Últimas frases que dizem a sorte do recurso; frases vizinhas somam."""
    achou, vazias = [], 0
    for i, f in enumerate(reversed(_frases(texto)[-janela:])):
        if direto and (len(f) > 220 or not _COMECA_RECURSO.match(f)):
            if achou or i > 1:
                break
            continue
        ev = [] if _OUTRA_DECISAO.search(f) and not re.match(r"(?:" + _RECURSO + r")\b[^,]{0,60}(?:provid|acolhid|rejeitad|conhecid|denegad|concedid)", f) else _eventos(f)
        serve = ev and not _SO_PONTO.search(f) and (_TEM_RECURSO.search(f) or (sozinho and len(f) < 60))
        if serve:
            achou.append((ev, f))
            vazias = 0
        elif achou:
            break
        else:
            vazias += 1
    if not achou:
        return None
    # "ordem concedida na origem. recurso desprovido": vale a sorte do recurso
    recursais = [x for x in achou if _RECURSAL.search(x[1])]
    achou = recursais or achou
    if _sortes_diferentes([f for _, f in achou]):
        return "outro"
    return _juntar_eventos([e for ev, _ in achou for e in ev], " ".join(f for _, f in achou))


def partes(ementa):
    """(título, dispositivo, corpo) sem acento, sem a lista de citações do fim."""
    b = _arrumar(sem_acento(juntar(ementa)).lower())
    d = None
    for d in _DISPOSITIVO.finditer(b):
        pass  # vale o último
    ini = d.end() if d else 0
    c = _CAUDA.search(b, max(ini, 200))
    b = b[:c.start()] if c else b
    caso = _CASO.search(b)
    disp = ""
    if d:
        t = _TESE.search(b, ini)
        disp = b[ini:t.start() if t else len(b)]
        if len(disp) < 15 and t:  # "Dispositivo e tese de julgamento: 5. Recurso desprovido. Tese:"
            disp = b[ini:ini + 400]
    return (b[:caso.start()] if caso else ""), disp[:900], b


def resultado(ementa):
    titulo, disp, corpo = partes(ementa)
    r = None
    if re.match(r".{0,260}\bconflito (?:negativo |positivo )?de (?:competencia|jurisdicao)", corpo) and any("conflito" in f for f in _frases(corpo)[-4:] + _frases(titulo)[-4:] + _frases(disp)[:4]):
        return "outro"
    if disp:
        ev, fr = [], []
        for f in _frases(disp)[:6]:
            e = [] if _OUTRA_DECISAO.search(f) and not re.match(r"(?:\d+\.?\s*)?(?:" + _RECURSO + r")\b", f) else _eventos(f)
            if e and (_TEM_RECURSO.search(f) or len(f) < 60):
                ev += e
                fr.append(f)
        r = "outro" if _sortes_diferentes(fr) else _juntar_eventos(ev, " ".join(fr))
    if not r and titulo:
        r = _no_fim(titulo, 4, sozinho=True)
    antigo = "" if titulo or disp else _titulo_antigo(ementa)
    if not r:  # última frase dizendo o resultado: "3. Recurso desprovido."
        r = _no_fim(corpo, 6, direto=True)
    if not r and antigo and len(corpo) - len(antigo) > 80:  # o resultado fecha o cabeçalho; depois vem a explicação
        r = _no_fim(antigo, 4, sozinho=True)
    r = r or _no_fim(corpo, 5)
    if r:
        return r
    fs = _frases(corpo)
    if fs and _SECO.fullmatch(fs[-1]):
        return _juntar_eventos(_eventos(fs[-1]), corpo[-600:]) or "nao_identificado"
    if _RETRATACAO.search(titulo) or _RETRATACAO.search(disp) or _RETRATACAO.search(" ".join(fs[-4:])):
        return "outro"
    if re.match(r"\W*juizo de (?:retratacao|adequacao)", corpo) and fs and re.search(r"(?:acordao|decisao|julgado|decisum) mantid", fs[-1]):
        return "outro"
    # resultado seguido de várias frases sobre honorários: só aceita a forma direta
    embargos = _EMBARGOS.match(corpo)
    for onde in (fs[-16:], _frases(antigo)[-8:]):
        diretas = [f for f in onde if _DIRETA.fullmatch(f) or _NOMINAL.fullmatch(f) or (embargos and _SECO.fullmatch(f))]
        r = _juntar_eventos([e for f in diretas for e in _eventos(f)], " ".join(diretas))
        if r:
            return r
    # embargos com "omissão - inocorrência - rediscussão" e nenhuma palavra de acolhimento
    vicio = r"(?:omissao|omissoes|contradicao|contradicoes|obscuridade|erro material|vicios?)"
    if (re.match(r"\W*(?:processual civil|embargos de declaracao)\W", corpo) and re.search(r"os embargos de declaracao|^\W*embargos de declaracao", corpo)
            and re.search(vicio + r"[^.]{0,60}\b(?:inocorren|inexisten|ausen)|\b(?:inexistencia|ausencia|inocorrencia) d[aeo] (?:qualquer )?" + vicio, corpo[:400])
            and re.search(r"rediscuss|rediscutir", corpo[:700]) and not re.search(r"efeitos? (?:infringente|modificativo)|\bacolhidos\b|acolhimento parcial|parcial acolhimento", corpo)):
        return "negou"
    # juizados: a turma adota a sentença como acórdão
    if re.search(r"sentenca (?:de origem |recorrida )?(?:mantida|confirmada) (?:por seus|pelos) (?:proprios )?(?:termos|fundamentos)|(?:mant\w+|confirm\w+) (?:a |da )?sentenca[^.;]{0,30} pelos (?:seus )?proprios fundamentos", corpo[-600:]) and re.search(r"9\.?099", corpo):
        return "negou"
    # agravo interno em que só se diz que a decisão agravada fica como está
    if _AGRAVO_INTERNO.match(corpo) and fs and re.fullmatch(r"(?:manutencao da )?decisao(?: (?:agravada|monocratica|unipessoal|recorrida))?(?: mantida| que se mantem)?", fs[-1]) and re.search("mant|manut", fs[-1]):
        return "negou"
    return "nao_identificado"


# ----------------------------------------------------------------- matéria
_BANCO = re.compile(r"cartao de credito|emprestimos? (?:pessoa|consignad)\w*|consignad[oa]|reserva de margem|\brmc\b|\brcc\b|margem consignavel|telefonia|internet|energia eletrica|operadora|seguro prestamista|instituicao de ensino|servicos educacionais"
                    r"|revis(?:ao|ional)[^.]{0,60}(?:bancari|financiament|emprestimo|contrat)|(?:inexistencia|inexigibilidade|nulidade)[^.]{0,30}(?:debito|divida|relacao juridica|contrat|emprestimo)|inscricao indevida|cadastro restritivo|orgaos? de protecao ao credito|taxa media de mercado|golpe do")
_ACIDENTE = re.compile(r"acidente d[oe] trabalho|acidentari|auxilio-acidente|capacidade (?:laborativa|laboral|para o trabalho)|acidente de trajeto|doenca ocupacional")
_PUBLICO = re.compile(r"erro medico|acao indenizatoria|indenizacao por danos|auxilio-alimentacao|sindicato|servidor|concurso publico|(?:contra|em face d[oe]|responsabilidade (?:civil |objetiva )?d[oe]) (?:o |a )?(?:estado|municipio|ente publico|poder publico|autarquia)|detento|estabelecimento prisional|energia eletrica|servico publico|concessionaria|obra publica|politica publica"
                      r"|precatori|fazenda publica|municip|acao civil publica|direito constitucional|direito urbanistic|poder publico|celesc|casan|detran|transito")
_CREDITO = re.compile(r"titulo extrajudicial|monitoria|bancari|\bbanco\b|instituicao financeira|casa bancaria|revisional|direito autoral|imissao na posse|direitos? autora")

_INFANCIA = re.compile(r"\bacao de (?:modificacao de |alteracao de |regulamentacao de )?guarda\b|guarda provisoria|medidas? de protecao|destituicao do poder|dever(?:es)? familiar|art(?:igo|s?\.)? ?249 do (?:eca|estatuto da crianca)|direito de convivencia|infancia e (?:da )?juventude|conselho tutelar|acolhimento institucional")


def materia(ementa, orgao, classe, competencia):
    """Completa as regras gerais com o vocabulário dos tribunais estaduais."""
    ementa = re.sub(r"(?i)cl[áa]usulas? pena(?:l|is)", "cláusula de multa", ementa)
    m = regras.materia(ementa, orgao, classe, "", competencia)
    if competencia and len(competencia) == 1:
        # órgão criminal que recebeu processo cível (mutirões): a classe do processo decide
        if re.match(r"(?i)apela[çc][ãa]o$|agravo de instrumento", classe) and re.match(r"(?:\W|ementa)*direito (?!penal|processual penal|constitucional)", sem_acento(juntar(ementa)).lower()):
            return regras.materia(ementa, "", classe, "")
        return m
    t = sem_acento(juntar(ementa)).lower()[:700]
    # embargos e recursos sobre o próprio processo continuam em "Processo civil"
    if m in ("Não identificada", "Civil") and re.match(r"\W*agravos? (?:interno|de instrumento|regimental)", t) and re.search(r"gratuidade (?:judiciaria|da justica|de justica)|justica gratuita|hipossuficiencia|dialeticidade|(?:nao admitiu|negou conhecimento|nao conheceu)[^.]{0,30}(?:recurso|agravo|apel)|decisao monocratica|falta de cabimento", t[:260]):
        return "Processo civil"
    processual = m == "Processo civil" and (t[:140].find("processual civil") >= 0 or re.match(r"(?:recursos? de )?embargos de declaracao", t))
    publico = competencia and "Administrativo" in competencia
    if publico:
        if m in ("Processo civil", "Não identificada") and not processual:
            return "Previdenciário" if _ACIDENTE.search(t) else "Administrativo" if _PUBLICO.search(t) else m
        return m
    if m == "Previdenciário" and competencia and re.search(r"consignad|cartao de credito|\brmc\b|inexistencia de (?:debito|relacao|contrat)", t[:300]):
        return "Consumidor"  # desconto de banco no benefício não é matéria previdenciária
    if m in ("Civil", "Processo civil", "Não identificada", "Empresarial") and not processual:
        if (_BANCO.search(t) or re.search(r"superendividamento|repactuacao de dividas", t)) and not (m == "Empresarial" and re.search(r"falenc|recuperacao judicial|societ|duplicata", t)):
            return "Consumidor"
        if m == "Não identificada" and _INFANCIA.search(t):
            return "Família e sucessões"
        if m == "Não identificada" and _CREDITO.search(t):
            return "Civil"
    return m


# ----------------------------------------------------------- nomes de partes
# Papéis comuns nas ementas estaduais que as regras gerais não têm.
_PAPEL_TJ = (r"(?:[Dd]emandantes?|[Dd]emandad[oa]s?|[Ee]sp[óo]lio d[eo]|ESP[ÓO]LIO D[EO]|[Oo]fendid[oa]s?|[Ii]nventariantes?|[Ii]nventariad[oa]|[Hh]erdeir[oa]s?|[Hh]erdeiros d[eo]|[Ss]ucessores d[eo]"
             r"|[Aa]dquirentes?|[Vv]endedor(?:a|es)?|[Cc]omprador(?:a|es)?|[Pp]roprietári[oa]s?|[Ll]ocatári[oa]s?|[Ll]ocador(?:a|es)?|[Pp]osseir[oa]s?|[Mm]otorista|[Cc]ondutor(?:a)?|[Ff]iador(?:a|es)?"
             r"|[Ss]índic[oa]|[Ff]ilh[oa]s?|[Mm]ãe|[Pp]ai|[Ee]spos[oa]|[Cc]ompanheir[oa]|[Dd]etent[oa]|[Aa]penad[oa]|[Rr]eeducand[oa]|[Cc]onhecid[oa] (?:como|por)|[Aa]lcunha|[Ii]nteressad[oa]s?|[Ii]mpugnantes?|[Pp]acientes?"
             r"|(?:[Aa]pela[çc][ãa]o|[Rr]ecurso|[Aa]gravo|[Ee]mbargos|[Aa][çc][ãa]o)(?: \w+){0,2} por|[Aa]juizad[oa] por|[Pp]ropost[oa] por|[Mm]ovid[oa] por|[Ii]nterpost[oa]s? por|[Oo]post[oa]s? por|em face de|contra|[Bb]enefici[áa]ri[oa]s?)")
_CITA_TJ = re.compile(r"\b(" + _PAPEL_TJ + r")(,?\s+)(" + regras._NOME + r")")
_LUGAR = regras._LUGAR


_M = r"[A-ZÀ-Ü][A-Za-zÀ-ÿ'.]*"
_NOME_LIVRE = _M + r"(?:\s+(?:d[aeo]s?|e|D[AEO]S?|E)\s+" + _M + r"|\s+" + _M + r"){0,6}"
_MESES = r"(?:janeiro|fevereiro|março|(?<=de )marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)"
# as cidades de Santa Catarina (lista do IBGE): várias têm nome de gente, como Governador Celso Ramos. As maiores primeiro
_CIDADES = "|".join(re.escape(c) for c in sorted((Path(__file__).parent / "cidades_sc.txt").read_text("utf-8").split("\n"), key=len, reverse=True) if c)
# trechos que ficam como estão: julgadores, autores de livros, lugares em citações, cidades e meses
_MANTER = re.compile("|".join((
    r"(?i:\brel(?:ator)?(?:\(a\)|[aª])?(?![A-Za-zÀ-ÿ])\.?ª?(?:\s*\(a\))?\s*:?\s*(?:p/\s*(?:o\s*)?ac[óo]rd[ãa]o\s*:?\s*)?(?:o |a )?(?:(?:designad[oa](?:\s*\([ao]\))?|des(?:embargador)?(?:\(a\)|[aª])?\.?ª?(?:\(a\))?|min(?:istr[oa])?(?:\(a\)|[aª])?\.?ª?(?:\(a\))?|ju[ií]za?|substitut[oa]|convocad[oa]|de direito|de segundo grau|de 2[ºo] grau|em)\s*:?\s*)*)" + _NOME_LIVRE,
    r"(?i:\b(?:desembargador(?:a|es)?(?:\(a\))?|des(?:a|ª)?\.(?:\(a\))?|min(?:a|ª)?\.(?:\(a\))?|ministr[oa]|ju[ií]za?(?: de direito)?(?: (?:substitut[oa]|convocad[oa]))?)\s+)" + _NOME_LIVRE,
    r"(?i:\b(?:leciona|ensina|elucida|assevera|preleciona|esclarece|li[çc](?:ão|ões) d[eo]|magist[ée]rio d[eo]|escólio d[eo]|doutrina(?:dor)?(?: d[eo])?|professor(?:a|es)?|obra d[eo])\s+)" + _NOME_LIVRE + r"(?:(?:,| e) " + _NOME_LIVRE + r"){0,3}",
    r"\b(?!(?:ST[JF]|T[JR][A-Z]{1,3}|CNJ),)[A-ZÀ-Ü]{3,}(?: [A-ZÀ-Ü]{3,})?, (?!(?:Min|Des|Rel|Ministr\w+)\b)(?:[A-ZÀ-Ü][a-zà-ü]+(?: d[aeo]s?)? ?){1,5}\.(?= [\"“A-ZÀ-Ü])",
    r"(?i:\bmunic[íi]pio de (?:" + _CIDADES + r")(?![\wÀ-ÿ]))",
    r"(?<=[\"”'] )\(" + _NOME_LIVRE + r"(?:(?:,| e) " + _NOME_LIVRE + r"){0,3}",
    r"\bn\.?[ºo°]? ?[\d./\-]{7,}(?:/[A-Z]{2})?, d[aeo] [^,;()]{3,40}(?=,)",
    r"\b(?:(?!(?:E|(?:CO)?R[ÉE]US?|R[ÉE]S?|AUTOR\w*|EXECUTAD\w*|APELAD\w*|APELANTES?|AGRAVAD\w*|AGRAVANTES?|REQUERID\w*)\s)[A-ZÀ-Ü][\wÀ-ÿ&.\-]*\s+(?:d[aeo]s?\s+|D[AEO]S?\s+)?){1,6}(?:S\.?\s?/?\s?A\b\.?|LTDA\b\.?|Ltda\b\.?|EIRELI\b|Eireli\b|S\.?C\.?C\b)",  # empresas
    r"(?i:\b" + _MESES + r"(?:(?:,| e|/| a) ?" + _MESES + r")*\b)")))
# "RECURSO INTERPOSTO PELA CASA BANCÁRIA": em maiúsculas, só é nome se tiver um prenome ou duas palavras que não são comuns
_MES_MAIUSC = {"ABRIL", "MARCO", "MARCOS"}
_PELA_MAIUSC = re.compile(r"\b(?:INTERPOST|OPOST|IMPETRAD|AJUIZAD|PROPOST)\w+ (?:POR|PEL[OA]) (" + regras._NOME + r")")
# "INTERPOSTO PELO RECLAMANTE FULANO DE TAL": o papel vem antes do nome
_PAPEL_ANTES = re.compile(r"(?:(?:PARTE|PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|RECLAMANTES?|RECLAMAD[OA]S?|EXEQUENTES?|EXECUTAD[OA]S?|AUTOR(?:A|ES|AS)?|R[ÉE]US?|R[ÉE]S?|S[ÓO]CI[OA]S?|INTERESSAD[OA]S?"
                          r"|EMBARGANTES?|EMBARGAD[OA]S?|AGRAVANTES?|AGRAVAD[OA]S?|RECORRENTES?|RECORRID[OA]S?|APELANTES?|APELAD[OA]S?|LITISCONSORTES?|IMPETRANTES?|SUSCITANTES?|DEMANDANTES?|DEMANDAD[OA]S?|SEGURAD[OA]S?|ESP[ÓO]LIO)(?: D[EOA])?,? )+")
_SOBRA_MAIUSC = re.compile(r"\b((?:DE|DA|DO|POR|E|A|AO) )([A-ZÀ-Ü]{3,}) \[nome omitido\]")
_SO_PRENOME = re.compile(r"\b((?:ACUSAD|DENUNCIAD|CONDENAD|SENTENCIAD|APENAD)[OA]S? |(?:COR)?R[ÉE]US? |(?:APELANTE|AGRAVANTE|EMBARGANTE|RECORRENTE|PACIENTE|V[ÍI]TIMA|TESTEMUNHA)S? |\[nome omitido\](?:,| E) )([A-ZÀ-Ü]{3,})(?=[ .,;)]|$)")
_SOBRA_NAO = re.compile(r"PARTE|RECLAMO|APELO|DEMANDA\w*|ACIONA\w*|INTERES\w*|SUPLIC\w*|INSURG\w*|CASAL|IRM\w*|FILH\w*|V[ÍI]TIMA\w*|TESTEMUNHA\w*|SEGURAD\w*")


def esconder(texto):
    """Nomes de partes: regras gerais e, depois, os papéis próprios das ementas estaduais."""
    guarda = []

    def tirar(m):
        guarda.append(m.group(0))
        return f"\ue000{len(guarda) - 1}\ue001"

    def pela(m):
        resto = _PAPEL_ANTES.sub("", m.group(1), count=1) if _PAPEL_ANTES.match(m.group(1)) else ""
        if resto and sem_acento(resto.split()[0]).lower().strip(".,") in regras._PRENOMES:
            return m.group(0)  # é gente: as regras de nome cuidam do resto
        so = regras.so_o_nome(m.group(1))
        tem = any(sem_acento(p).lower() in regras._PRENOMES for p in so.split()) or " " in so and not so.endswith(" S.") and not regras._NAO_NOME.search(so) and not _LUGAR.search(so)
        return m.group(0) if not m.group(1).isupper() or tem else tirar(m)

    t = regras.esconder_pessoas(_PELA_MAIUSC.sub(pela, _MANTER.sub(tirar, texto)))

    def troca(m):
        nome = m.group(3)
        so = regras.so_o_nome(nome)
        nome, resto = so, nome[len(so):]
        if not nome or regras._NAO_NOME.search(nome) or _LUGAR.search(nome) or len(nome.replace(" ", "")) < 8 or " " not in nome.strip():
            return m.group(0)
        if nome.isupper() and not m.group(1).isupper():
            return m.group(0)
        if sem_acento(nome).lower() in regras._JULGADORES:
            return m.group(0)
        depois = t[m.end():m.end() + 14]
        if re.match(r"\s*(?:&|LTDA|Ltda|S\.?/?A\b|EIRELI|Eireli|ME\b|EPP\b)", depois):
            return m.group(0)
        achados.add(nome)
        return m.group(1) + m.group(2) + "[nome omitido]" + resto
    achados = set()
    t = _CITA_TJ.sub(troca, t)
    for nome in achados:  # a mesma pessoa citada de novo, sem o papel ao lado
        t = t.replace(nome, "[nome omitido]")
    for _ in range(3):
        t = _SO_PRENOME.sub(lambda m: m.group(1) + "[nome omitido]" if sem_acento(m.group(2)).lower() in regras._PRENOMES and m.group(2) not in _MES_MAIUSC else m.group(0), t)
    t = _SOBRA_MAIUSC.sub(lambda m: m.group(0) if regras._NAO_NOME.search(m.group(2)) or _SOBRA_NAO.fullmatch(m.group(2)) else m.group(1) + "[nome omitido]", t)
    t = re.sub(r"\[nome omitido\](?: (?:d[aeo]s? )?\[nome omitido\])+", "[nome omitido]", t)
    while "\ue000" in t:  # um trecho guardado pode conter outro
        t = re.sub("\ue000(\\d+)\ue001", lambda m: guarda[int(m[1])], t)
    return regras.devolver(t)
