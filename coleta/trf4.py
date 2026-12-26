"""Coleta os acórdãos do TRF4 na pesquisa pública, com retomada.

Lê a 4ª Região inteira. São cerca de 160 mil acórdãos por ano; por isso, uma base por ano (TRF4-2026).

O site responde ora de uma cópia do banco, ora de outra, e cada uma põe os acórdãos do mesmo
dia em ordem diferente: passar de página repete uns e pula outros. Por isso o pedido é dividido
pelos filtros do próprio site (órgão, relator, classe, assunto) até caber em uma página só.

Lê até cinco semanas ao mesmo tempo, cada uma com um pedido por vez e pausa. A cada falha do site, uma a menos;
se recusa ou pede verificação, para tudo.
O laço por semana está em coleta/coletor.py; trf2.py, trf6.py e tjsc_novo.py usam este leitor.

Uso: python3 coleta/trf4.py --ano 2026 [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import html
import http.cookiejar
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

import base
import coletor
import regras
import regras_tj
import tjsc
from tjsc import Parar

# Tribunais que usam a mesma pesquisa (eproc): endereço, órgãos que só julgam crimes e, se não for o padrão, a origem e o tipo de documento no formulário
FONTES = {
    "TRF4": ("https://jurisprudencia.trf4.jus.br/eproc2trf4/", r"(?:7|8)ª Turma|4ª Se[çc][ãa]o"),
    "TRF2": ("https://eproc.trf2.jus.br/eproc/", None),
    "TRF6": ("https://eproc2g.trf6.jus.br/eproc/", r".*CRIMINAL"),
    "TJSC": ("https://eprocwebcon.tjsc.jus.br/consulta2g/", None),
    "TRSC": ("https://eprocwebcon.tjsc.jus.br/consulta2g/", None, "3", "7"),  # turmas recursais dos juizados de Santa Catarina, só acórdãos
}
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
PAUSA = 1            # segundos entre uma resposta e o próximo pedido
POR_PAGINA = 100     # máximo oferecido pelo site
_FORA_CRIMINAL = ("Tributário", "Administrativo", "Previdenciário", "Ambiental", "Consumidor", "Civil", "Empresarial",
                  "Processo civil", "Trabalho", "Família e sucessões")


def configurar(sigla):
    """Escolhe o tribunal que as funções deste arquivo vão ler."""
    global SIGLA, URL, ORIGEM, TIPO
    SIGLA, endereco, (ORIGEM, TIPO) = sigla, FONTES[sigla][0], FONTES[sigla][2:] or ("1", "1")
    URL = endereco + "externo_controlador.php?acao=jurisprudencia@jurisprudencia/"


configurar("TRF4")


def novo_acesso():
    a = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    a.addheaders = [("User-Agent", AGENTE)]
    return a


def pedir(acesso, ini, fim, filtros=(), pagina=1):
    i, f = ini.strftime("%d/%m/%Y"), fim.strftime("%d/%m/%Y")
    corpo = urllib.parse.urlencode([
        ("txtPesquisa", ""), ("rdoCampo", "E"), ("selOrigem[]", ORIGEM), ("selTipoDocumento[]", TIPO),
        ("dtDecisaoInicio", i), ("dtDecisaoFim", f), ("hdnDecisaoInicio", i), ("hdnDecisaoFim", f),
        ("selTamanhoPagina", POR_PAGINA), ("hdnPaginaAtual", pagina), *filtros], encoding="cp1252", errors="replace").encode()
    acao = "listar_resultados" if pagina == 1 else "ajax_paginar_resultado"
    for espera in (15, 60, 240, None):
        try:
            with acesso.open(URL + acao, corpo, timeout=120) as r:
                t = r.read().decode("cp1252", "replace")
            if re.search(r"(?i)captcha|turnstile|verifica..o de seguran", re.sub(r'(?s)<div class="card.*', "", t)):
                raise Parar("o site pediu verificação de segurança")
            return t
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def _limpo(s):
    return regras.juntar(html.unescape(re.sub(r"<[^>]+>", " ", s)))


def _campo(bloco, nome):
    m = re.search(r'<div class="resLabel">\s*' + nome + r'\b.*?</div>\s*<div class="resValue[^>]*>(.*?)</div>', bloco, re.S)
    return _limpo(m[1]) if m else ""


def _inteiro(bloco, nome):
    """O campo comprido, sem o corte que o site faz na tela."""
    m = re.search(r'id="campo-completo-\d+-' + nome + r'"[^>]*>(.*?)</div>', bloco, re.S)
    return _limpo(m[1]) if m else ""


def _data(s):
    m = re.fullmatch(r"(\d\d)/(\d\d)/(\d{4})", s)
    return f"{m[3]}-{m[2]}-{m[1]}" if m else None


def competencia(orgao, classe, sigla="TRF4", ementa=""):
    """No TRF4, 4ª Seção, 7ª e 8ª Turmas julgam crimes. Onde a turma julga de tudo, a classe decide.
    Nas turmas recursais, a classe ou o começo da ementa dizem de que juizado o processo veio."""
    if sigla == "TJSC":
        return tjsc.competencia(orgao)
    crime = FONTES[sigla][1]
    if crime and re.match(crime, orgao) or re.search(r"(?i)criminal|penal|habeas corpus|em sentido estrito", classe):
        return ("Criminal",)
    if sigla == "TRSC":
        de = f"{classe} {ementa[:160]}"
        return tjsc.PUBLICO if re.search(r"(?i)fazenda|mandado de seguran[çc]a|medicamento|detran", de) else tjsc.COMERCIAL if re.search(r"(?i)juizado especial c[íi]vel", de) else _FORA_CRIMINAL
    return _FORA_CRIMINAL


_PROVIMENTO = re.compile(r"\b(?:provimento|prover|desprover|desprovid\w*|provid[oa]s?)\b")
_CITA_OUTRA = re.compile(r"\bque,? (?:[a-z]+,? ){0,3}?(?:negou|negara|deu|dera|dava|negava|conheceu|julgou|julgara|rejeitou|acolheu|concedeu|denegou|deferiu|indeferiu|extinguiu|proveu|reconheceu|determinou)\b[^,;.]*")
_DO_PEDIDO = re.compile(r"\b(?:im)?procede\w*|\b(?:conced|deneg|indefer|defer|acolh|rejeit|homolog|extin|mant|receb|suspen|declar|ratific|desist)\w*|\bnao (?:conced|acolh)\w*")
_REMESSA_FORA = re.compile(r"\bnao conhecer d[ao] (?:remessa|reexame|duplo grau)[^,;.]*?(?=[,;.]| e |$)")


def resultado(decisao):
    """O resultado do recurso. "Negar provimento à apelação, mantendo a sentença que julgou procedente o pedido" negou:
    o que vem depois fala da sentença ou do pedido, não do recurso."""
    d = re.sub(r"\bnego\b", "negar", regras.dispositivo(decisao)[1])
    d = re.sub(r"\b(?:dou|conceder|da|, )(?= ?(?:-lhes? )?(?:parcial |integral )?provimento)|\bdou(?=-lhe)", lambda m: ", dar " if m[0] == ", " else "dar", d.replace("pacial prov", "parcial prov"))
    if not _PROVIMENTO.search(_CITA_OUTRA.sub("", d)):
        return regras.resultado(decisao)
    so = _DO_PEDIDO.sub(" ", _REMESSA_FORA.sub("", _CITA_OUTRA.sub("", d)))
    r = regras._combinar(so) or regras.resultado(decisao)
    if r in ("aceitou", "em_parte") and regras._SEM_EFEITO.search(d) and re.search(r"provimento (?:aos|a seus) embargos (?:de declaracao|declaratorios)", d) and not re.search(r"apelac|agravo", d):
        return "outro"  # embargos só para esclarecer: o resultado não mudou
    return r


def classificar(ementa, decisao, orgao, classe, sigla="TRF4"):
    """(matéria, resultado). Aqui a pesquisa traz a decisão em separado, mais segura que a ementa."""
    r = resultado(decisao) if decisao else "nao_identificado"
    return (regras_tj.materia(ementa, orgao, classe, competencia(orgao, classe, sigla, ementa)),
            r if r != "nao_identificado" else regras_tj.resultado(ementa))


def converter(bloco):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ident = re.search(r'id="resultado(\d+)"', bloco)
    numero = re.search(r"\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}", _campo(bloco, "PROCESSO"))
    ementa, decisao = _inteiro(bloco, "EMENTA"), _inteiro(bloco, "DECIS[ÃA]O")
    julgado = _data(_campo(bloco, "DATA DO JULGAMENTO"))
    if not ident or not numero or not julgado or len(ementa) < 30:
        return None, "sem dados"
    m = re.search(r'numero-processo">.*?<span>(.*?)</span>', bloco, re.S)
    classe = re.sub(r"^\S+ - ", "", _limpo(m[1])) if m else ""
    classe = re.sub(r"\s*\((?:Se[çc][ãa]o|Turma|Corte Especial|Presid[êe]ncia|Vice-Presid[êe]ncia|Grupo[^)]*|[ÓO]rg[ãa]o Especial|C[âa]mara[^)]*)\)$", "", classe)
    orgao = _campo(bloco, "ÓRGÃO JULGADOR")
    relator = tjsc.nome_relator(_campo(bloco, "RELATORA? PARA AC[ÓO]RD[ÃA]O") or _campo(bloco, r"RELATORA?(?! PARA)"))
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero[0]}".strip()
    decisao = regras.esconder_na_decisao(resumir(decisao), ementa) if decisao else None
    materia, resultado = classificar(ementa, decisao, orgao, classe, SIGLA)
    return dict(uid=f"{SIGLA}-{ident[1]}", chave=base.chave(SIGLA, processo, julgado, ementa), tribunal=SIGLA, processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=_data(_campo(bloco, "DATA DA PUBLICAÇÃO")),
                ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=decisao, materia=materia, resultado=resultado,
                link=f"{URL}download_inteiro_teor&id_jurisprudencia={ident[1]}", fonte=f"{SIGLA} pesquisa pública"), None


def resumir(decisao):
    """Tira a fórmula que se repete em todos: "Vistos e relatados estes autos (...)"."""
    m = re.search(r"\bdecidiu,?\s*(.*?)(?:,? nos termos do (?:relat[óo]rio|voto)|$)", decisao)
    return (m[1][:1].upper() + m[1][1:]).strip(" .") + "." if m and m[1] else decisao


def _blocos(t):
    return {re.search(r'id="resultado(\d+)"', b)[1]: b for b in re.split(r'(?=<div class="card[^"]*resultadoItem" id="resultado\d+")', t)[1:]}


def ler(acesso, ini, fim, filtros=()):
    """Devolve (total, {id: bloco} com até 100, página)."""
    t = pedir(acesso, ini, fim, filtros)
    time.sleep(PAUSA)
    m = re.search(r'id="hdnTotalResultado"[^>]*value="(\d+)"', t)
    if m:
        return int(m[1]), _blocos(t), t
    if re.search(r"(?i)nenhum (?:resultado|documento|registro)|n[ãa]o (?:foram|foi) encontrad|\b0 documentos? encontrado", t):
        return 0, {}, t
    raise Parar(f"resposta fora do formato em {ini}")


DIVISOES = ("ckbFiltrodes_orgao[]", "ckbFiltrorelator[]", "ckbFiltroclasse_processo_facet[]", "ckbFiltroassunto_principal[]")


def opcoes(t, campo):
    """As opções de um filtro e quantos acórdãos o site diz haver em cada uma."""
    achadas = re.findall(r'name="' + re.escape(campo) + r'"[^>]*value="([^"]*)"[^>]*>\s*<label[^>]*>(.*?)</label>', t, re.S)
    return [(html.unescape(v), int(n[1].replace(".", "")) if (n := re.search(r"\(([\d.]+)\)\s*$", _limpo(r))) else POR_PAGINA + 1) for v, r in achadas]


def agrupar(ops, cabe=POR_PAGINA):
    """Junta opções enquanto a soma cabe em uma página. As grandes ficam sozinhas."""
    grupos = []
    for v, n in sorted(ops, key=lambda o: -o[1]):
        g = next((g for g in grupos if g[1] + n <= cabe), None)
        if g:
            g[0].append(v)
            g[1] += n
        else:
            grupos.append([[v], n])
    return grupos


def ler_tudo(acesso, ini, fim, filtros=(), nivel=0):
    """Tudo do intervalo, dividindo pelos filtros até cada pedido caber em uma página."""
    total, itens, t = ler(acesso, ini, fim, filtros)
    while len(itens) < total and nivel < len(DIVISOES):
        campo = DIVISOES[nivel]
        nivel += 1
        ops = opcoes(t, campo)
        if len(ops) < 2:
            continue
        for valores, n in agrupar(ops):
            f = (*filtros, *((campo, v) for v in valores))
            itens.update(ler(acesso, ini, fim, f)[1] if n <= POR_PAGINA else ler_tudo(acesso, ini, fim, f, nivel)[1])
            if len(itens) >= total:
                break
        if campo != DIVISOES[-1]:
            return total, itens  # cada acórdão tem um só órgão, relator e classe: já passou por todos
    # sobra (sem assunto, ou assunto com mais de 100): passa as páginas até completar
    for _ in range(6):
        for p in range(1, -(-total // POR_PAGINA) + 1):
            if len(itens) >= total:
                return total, itens
            itens.update(_blocos(pedir(acesso, ini, fim, filtros, p)))
            time.sleep(PAUSA)
    return total, itens


def ler_semana(acesso, ini, fim):
    """Devolve (total que o site diz ter, acórdãos lidos)."""
    total, itens = ler_tudo(acesso, ini, fim)
    if total and not itens:
        raise Parar(f"{ini}: nenhum acórdão lido de {total}")
    return total, list(itens.values())


def main(sigla="TRF4", **opcoes):
    configurar(sigla)
    fila = threading.local()      # cada fila tem a própria sessão no site

    def semana(ini, fim):
        if not hasattr(fila, "acesso"):
            fila.acesso = novo_acesso()
        return ler_semana(fila.acesso, ini, fim)

    opcoes.setdefault("filas", coletor.FILAS)
    return coletor.rodar(opcoes.pop("arquivo", sigla), semana, converter, **opcoes)


if __name__ == "__main__":
    sys.exit(main(marca="trf4-todos", por_ano=True))
