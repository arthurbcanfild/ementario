"""STM: a planilha exportada no navegador pela pesquisa do tribunal vira a base, sem o nome das partes.

O site do STM não responde às máquinas da coleta. A planilha original cita nomes: fica fora do repositório, e só a base tratada sai daqui.
Não há campo de resultado nem lista de partes: os dois saem do texto da ementa.

Uso: python3 coleta/militar.py destino.sqlite pasta-com-os-csv
"""
import collections
import functools
import multiprocessing
import re
import sys

import base
import eleitoral
import regras
import regras_tj

VERSAO = 2  # aumentar quando as regras deste arquivo mudarem
PAGINA = "https://jurisprudencia.stm.jus.br/"
# perda de posto e patente: o tribunal julga a conduta do oficial, não o crime
_ADMINISTRATIVO = re.compile(r"(?i)conselho de justifica|declara[çc][ãa]o de indignidade")


def nome(n):
    """"MARCO ANTÔNIO DE FARIAS" vira "Marco Antônio de Farias". "GAB MIN" é o gabinete, não faz parte do nome."""
    n = re.sub(r"(?i)^gab\.? min\.? ", "", n.strip())
    return " ".join(p.lower() if p.lower() in ("de", "da", "do", "das", "dos", "e", "em") else p.capitalize() for p in n.split())


def materia(classe):
    return "Administrativo" if _ADMINISTRATIVO.search(classe or "") else "Criminal"


_FIM_DO_VOTO = re.compile(r"dispositivos? relevantes? citad|jurisprudencia relevante citad|legislacao relevante citad")
# fórmulas do STM que não aparecem nos outros tribunais, procuradas no fim da ementa
_PROPRIAS = [(r, re.compile(p)) for r, p in (
    ("negou", r"\bindefer(?:imento|id[oa])\b[^.;]{0,20}(?:pedido|desaforamento)|(?:pedido|desaforamento|peticao)[^.;]{0,30}(?:indeferid[oa]|rejeitad[oa]|improcedente)|ordem negada|agravo interno rejeitado"),
    ("aceitou", r"(?:pedido|desaforamento|peticao)[^.;]{0,30}\b(?:deferid[oa]|acolhid[oa]|procedente)|\bdeferimento do (?:pedido|desaforamento)"),
    ("nao_conheceu", r"(?:habeas corpus|recurso|agravo)[^.;]{0,20}\bse nega seguimento"),
    ("outro", r"\b(?:declara|declarada|reconhec|decretad|impoe)[^.;]{0,120}\b(?:extincao da punibilidade|prescricao)|extincao da punibilidade[^.;]{0,60}\bdeclarada"))]
# perda de posto: acolher é o tribunal considerar o oficial indigno ou não justificado; em parte, quando ele é só reformado
_POSTO = [(r, re.compile(p)) for r, p in (
    ("nao_conheceu", r"(?:representacao|conselho)[^.;]{0,40}nao conhecid"),
    ("em_parte", r"parcialmente (?:procedente|acolhid)|procedencia parcial|determina[^.;]{0,30}\breforma\b"),
    ("negou", r"improceden|\bindefer|representacao[^.;]{0,90}\brejeitad|\bnao (?:indigno|culpado)|(?<!nao )\bjustificado (?:o oficial|das|nos|por)|consider\w+[^.;]{0,30} justificado(?! de)"),
    ("aceitou", r"\bproceden|\bdefer|acolh|nao justificad|\bindign[oa]\b|incompative"))]
_NAO_CONHECIMENTO = re.compile(r"preliminar[^.;]{0,60}\bnao conhecimento[^.;]{0,60}\bacolh")
_JULGOU = re.compile(r"\b(?:des|im|nao )?provi(?:d[oa]|mento)|\bdenega|\bconcedid|\brejeitad[oa]s?\b[^.]*\bembargos|embargos[^.;]{0,40}(?:rejeitad|acolhid)|\bnegad[oa] provimento|merito")


# No STM a ementa quase sempre fecha com a sorte de cada recurso: "Negado provimento ao apelo defensivo. Apelo ministerial provido. Unânime."
_R = r"(?:recursos?(?: (?:de apelacao|em sentido estrito|inominado|de oficio|especial|extraordinario))?|apelos?|apelac(?:ao|oes)|agravos?(?: (?:internos?|regimenta(?:l|is)))?|embargos(?: (?:de declaracao|infringentes(?: e de nulidade)?|de nulidade))?|aclaratorios|declaratorios|correic(?:ao|oes)(?: parcia(?:l|is))?(?: militar)?|ordem(?: de habeas corpus)?|habeas corpus|writ|pleitos?|provimento|desaforamento|remessa)"
_VOTOS = re.compile(r"\(?\b(?:decisao |votacao )?(?:(?:por|a) )?(?:unanimidade|unanim\w*|maioria)(?: de votos)?\)?|\bdecisao (?:unanime|majoritaria)")
_SORTE = [(r, re.compile(p)) for r, p in (
    ("nao_conheceu", r"\bnao (?:se )?conhec|\bnao conhecimento|\bnega(?:do)? seguimento"),
    ("em_parte", r"\b(?:provi|acolh|conced|defer)\w*,? (?:parcial|em parte)|\bparcial(?:mente)?,? (?:provi|acolh|conced|defer|e integral provi)"),
    ("negou", r"\bdesprov|\bimprov|\bnao (?:provi|acolh|conced|defer)|\bneg(?:a|ado|ar|ou|ada)\b(?:-se|-lhe)?|\brejei|\bdenega|\bindefer|\bprovimento negado|\bdesacolh"),
    ("aceitou", r"\bprovi(?:do|da|dos|das|mento)\b|\bacolh(?:id|iment)|\bconce(?:did|ssao)|\bdefer(?:id|iment)"))]
_NAO_FECHA = re.compile(r"\bpreliminar|\bquestao de ordem|\bprejudicial|\bpedidos?\b|\btese|\bacordao que|\bdecisao que|\bquando\b|\bobsta|\bpode\b|\bmonocratica\b|\bcautelar|\bliminar"
                        r"|\binviave|\bimpossive|\bimpossibilita|\bimpede|\bpermita|\bexige|\bretrata\b|\bsignificaria|\bensejar?\b|\bilegalidade|\bde oficio (?:exige|pel)|\bproposto de oficio|\bcorpus de oficio")
_NUMERO = re.compile(r"^(?:[ivx]{1,5}|\d{1,2})\s*[.\-–)]*\s+(?=\w)")


def _fecho(t):
    """O resultado escrito nas últimas frases, ou None quando elas não o dizem com clareza."""
    achou, vistas, pulou = [], 0, False
    for f in reversed([x.strip(" .;-–:") for x in re.split(r"[.;](?:\s|$)", t)]):
        f = re.sub(r"\bcorreic(ao|oes) parcia(?:l|is)(?: militar)?", r"correic\1", _NUMERO.sub("", re.sub(r"\s+", " ", _VOTOS.sub("", f)))).strip(" ,.;-–:")
        f = re.sub(r"(?<=provido o recurso ministerial) para .*|(?<=provido o recurso defensivo) para .*", "", f)
        if len(f) < 5:
            continue
        if achou and not pulou and len(f) < 110 and re.match(r"imposicao|(?:sentenca|condenac|absolvic|pena)\w* ", f):
            pulou = True  # "Imposição de pena acessória." entre a sorte de um recurso e a do outro
            continue
        if len(f) > 170 or _NAO_FECHA.search(f) or not re.search(r"\b" + _R + r"\b", f):
            break
        # "negado provimento ao apelo da defesa e provido o do Ministério Público": cada pedaço tem a sua sorte
        f = re.sub(r"\bconhecid[oa]s?(?: (?:em parte|parcialmente))?(?:,? (?:e|mas),?)?|\b(?:parcialmente|em parte) conhecid[oa]s?(?:,? (?:e|mas),?)?|\bna parte conhecida,?|\bno merito,?|\bpara .*$|\bsem efeitos? .*$|\bcom efeitos? .*$", " ", f)
        sortes = [s for s in (next((r for r, p in _SORTE if p.search(x)), None) for x in re.split(r"(?:,| e) (?=(?:nao |parcial(?:mente)? |integral )?(?:provi|desprovi|negado|negar|rejei|acolh|defer|indefer|recurso|apelo)|(?:o |ao )?(?:recurso|apelo|ministerial|defensivo))", f)) if s]
        if not sortes:
            break
        achou += sortes
        vistas += 1
        if vistas == 4:
            break
    return None if not achou else achou[0] if len(set(achou)) == 1 else "outro"


def resultado(ementa, classe=""):
    t = regras.sem_acento(ementa).lower()
    corte = _FIM_DO_VOTO.search(t)
    t = t[:corte.start()] if corte else t
    if _ADMINISTRATIVO.search(classe):
        # o fim da ementa manda; o título só vale quando o fim não diz. Preliminar rejeitada não é o resultado
        limpo = re.sub(r"(?:primeira |segunda |terceira |quarta )?(?:preliminar|questao de ordem)[^.]*\.(?: (?:rejeicao|rejeitada|indeferid\w+|unanime|decisao [^.]*)\.)*", " ", t)
        return next((r for onde in (limpo[-450:], limpo[-1200:], limpo[:900]) for r, regra in _POSTO if regra.search(onde)), "outro")
    if fecho := _fecho(t):
        return fecho
    if _NAO_CONHECIMENTO.search(t[-500:]) and not _JULGOU.search(t[-500:]):
        return "nao_conheceu"
    r = regras_tj.resultado(ementa)
    if r != "nao_identificado":
        return r
    return next((nome for nome, regra in _PROPRIAS if regra.search(t[-900:])), r)


# unidade militar com nome de pessoa, a planta e o imperador não são parte de processo
_N = r"[A-ZÀ-Ý][\wÀ-ÿ.]*(?: (?:(?:d[aeo]s?|D[AEO]S?|e|E) )?[A-ZÀ-Ý][\wÀ-ÿ.]*){0,5}"
_FICA = re.compile(r"\b(?:Centro de Instru[çc][ãa]o|CENTRO DE INSTRU[ÇC][ÃA]O|Base A[ée]rea|BASE A[ÉE]REA|Hospital (?:Naval|Militar|Central|Geral|de Guarni[çc][ãa]o|de Aeron[áa]utica|da For[çc]a A[ée]rea)|Arsenal|ARSENAL|Parque de Material|PARQUE DE MATERIAL"
                   r"|Instituto|INSTITUTO|BATALH[ÃA]O|Batalh[ãa]o|Forte|FORTE|Navio|NAVIO|Fragata|Corveta|Escola|ESCOLA|Col[ée]gio|COL[ÉE]GIO)(?: (?:de|do|da|DE|DO|DA))? " + _N
                   + r"|(?i:cannabis sativa) \w+|\b(?:Dom|D\.|DOM) (?:Pedro|PEDRO) I{1,2}\b")


def esconder(ementa):
    guarda = []

    def guardar(m):
        guarda.append(m[0])
        return f"\ue020{len(guarda) - 1}\ue021"

    e = regras.esconder_no_criminal(regras_tj.esconder(_FICA.sub(guardar, ementa)))
    return re.sub("\ue020(\\d+)\ue021", lambda m: guarda[int(m[1])], e)


def refazer(ementa, classe):
    e = esconder(ementa)
    return e, None, materia(classe), resultado(e, classe)


def converter(r, relatores={}):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ementa, d = eleitoral.arrumar(r["Ementa"]), r["Data de Julgamento"]
    if len(ementa) < 30:
        return None, "sem ementa"
    if not re.fullmatch(r"\d\d/\d\d/20\d\d", d) or not re.fullmatch(r"[0-9a-f]{32}", r["Código"]):
        return None, "fora do formato"
    dia = lambda x: f"{x[6:]}-{x[3:5]}-{x[:2]}" if re.fullmatch(r"\d\d/\d\d/20\d\d", x or "") else None
    if dia(d) < base.corte():
        return None, "fora dos cinco anos"
    quem = nome(r["Relator(a) do Acórdão"] or r["Relator(a)"])
    c = nome(r["Classe"]).replace("P/ ", "para ").replace("/incom", "/Incom")
    processo = f"{c} {r['Processo']}"
    e = esconder(regras.sem_rotulo(regras.sem_rotulo(ementa)))
    return dict(uid=f"STM-{r['Código'][:16]}", chave=base.chave("STM", processo, dia(d), ementa), tribunal="STM", processo=processo, classe=c, orgao="Plenário",
                relator=relatores.get(quem, quem), julgado=dia(d), publicado=dia(r["Data de Publicação"]), ementa=e, decisao=None,
                materia=materia(c), resultado=resultado(e, c), link=r["Link do inteiro teor"], fonte="Pesquisa de jurisprudência do STM"), None


def main(destino, pasta):
    linhas = list(eleitoral.ler(pasta))
    relatores = eleitoral.nomes_unicos([nome(r["Relator(a) do Acórdão"] or r["Relator(a)"]) for r in linhas])
    regras.registrar_julgadores({r[k] for r in linhas for k in ("Relator(a)", "Relator(a) do Acórdão", "Revisor(a)") if r[k]})
    um = functools.partial(converter, relatores=relatores)
    con, conta = base.abrir(destino), collections.Counter()
    with multiprocessing.get_context("fork").Pool() as fila:
        for reg, motivo in fila.imap(um, linhas, 50):
            conta[motivo or ("gravado" if base.gravar(con, reg) else "repetido")] += 1
    con.commit()
    print(dict(conta))


if __name__ == "__main__":
    main(*sys.argv[1:])
