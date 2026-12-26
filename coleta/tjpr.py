"""Coleta os acórdãos do TJPR na pesquisa pública, com retomada.

São cerca de 1,5 milhão em cinco anos, com as turmas recursais. O site marca quais correm em segredo de
justiça (quase um quarto) e publica só a ementa deles: entram sem número e sem link.
A pesquisa junta aos acórdãos as sentenças da Corte Interamericana, que ficam de fora mas contam no total.

Até dez semanas ao mesmo tempo, somando os anos, cada uma com um pedido por vez e pausa. Cada página é conferida
(posição, datas e total), e cada semana, com o total que o site informa.

Uso: python3 coleta/tjpr.py --ano 2026 [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import gzip
import html
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta

import base
import coletor
import regras
import regras_tj
import tjsc
from tjsc import Parar
from trf4 import _FORA_CRIMINAL

SITE = "https://portal.tjpr.jus.br/jurisprudencia/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
FILAS = int(os.environ.get("FILAS", 10))  # em 26/12/2026 o site respondeu em 2,5 s tanto com 5 quanto com 10 pedidos ao mesmo tempo
PAUSA = 0.5
POR_PAGINA = 50      # máximo aceito pelo site
_TOTAL = re.compile(r"(\d[\d.]*) registro\(s\) encontrado\(s\), exibindo de (\d[\d.]*)")
# Os acórdãos do tribunal não trazem a classe em separado: vale a primeira que a ementa diz.
_CLASSES = [(re.compile(p, re.I), c) for p, c in (
    (r"embargos? de declara[çc][ãa]o", "Embargos de Declaração"), (r"agravo (?:interno|regimental)", "Agravo Interno"), (r"habeas corpus", "Habeas Corpus"),
    (r"recurso (?:de )?(?:apela[çc][ãa]o )?em sentido estrito", "Recurso em Sentido Estrito"), (r"agravo (?:de|em|na) execu[çc][ãa]o(?: penal| criminal)?", "Agravo de Execução Penal"),
    (r"agravos? de instrumento", "Agravo de Instrumento"), (r"recursos? inominados?", "Recurso Inominado"), (r"conflito (?:negativo |positivo )?de (?:compet[êe]ncia|jurisdi[çc][ãa]o)", "Conflito de Competência"),
    (r"a[çc][ãa]o rescis[óo]ria", "Ação Rescisória"), (r"revis[ãa]o criminal", "Revisão Criminal"), (r"apela[çc](?:[ãa]o|[õo]es)(?: c[íi]ve(?:l|is))? e (?:reexame|remessa) necess[áa]ri[oa]", "Apelação / Remessa Necessária"),
    (r"apela[çc](?:[ãa]o|[õo]es) (?:crim\w+|penal)", "Apelação Criminal"), (r"apela[çc](?:[ãa]o|[õo]es)", "Apelação"), (r"(?:reexame|remessa) necess[áa]ri[oa]", "Remessa Necessária"),
    (r"a[çc][ãa]o direta de inconstitucionalidade", "Ação Direta de Inconstitucionalidade"), (r"reclama[çc][ãa]o", "Reclamação"), (r"mandado de seguran[çc]a", "Mandado de Segurança"))]


def pedir(ini, fim, pagina):
    dados = urllib.parse.urlencode({
        "criterioPesquisa": "", "dataJulgamentoInicio": f"{ini:%d/%m/%Y}", "dataJulgamentoFim": f"{fim:%d/%m/%Y}", "ambito": "-1", "idsTipoDecisaoSelecionados": "1",
        "idLocalPesquisa": "1", "segredoJustica": "pesquisar com", "mostrarCompleto": "true", "iniciar": "Pesquisar",
        "pageSize": POR_PAGINA, "pageNumber": pagina, "sortColumn": "id", "sortOrder": "desc"}).encode()
    ped = urllib.request.Request(SITE + "publico/pesquisa.do?actionType=pesquisar", dados, {"User-Agent": AGENTE, "Accept-Encoding": "gzip"})
    for espera in (15, 60, 240, None):
        try:
            with urllib.request.urlopen(ped, timeout=120) as r:
                t = r.read()
                return (gzip.decompress(t) if r.headers.get("Content-Encoding") == "gzip" else t).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError, EOFError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        coletor.esperar(espera, erro)


def enxugar(b):
    """Guarda da íntegra só o começo, que tem a classe, e o fim, que tem o voto: com dez semanas na memória, faz diferença."""
    if "Sentença da Corte IDH" in b[:20000]:
        return "Sentença da Corte IDH"
    m = re.search(r"Íntegra[^<]*</b>", b)
    return b if not m or len(b) - m.end() < 40000 else b[:m.end() + 8000] + " " + b[-30000:]


def blocos(pagina):
    """{identificador: trecho da página}. O da Corte Interamericana tem número curto."""
    r = {}
    for b in re.split(r"DOCUMENTO \d+</b>", pagina)[1:]:
        i = re.search(r'name="idsSelecionadosImp\w*" value="(\d+)"|id="ementa(\d+)"', b)
        if i:
            r[i[1] or i[2]] = enxugar(b)
    return r


def conferir(t, ini, fim, pagina):
    """(total, blocos) da página pedida; None se veio outra coisa: de vez em quando o site troca a resposta."""
    n = _TOTAL.search(t)
    if not n:
        return (0, {}) if pagina == 1 and re.search(r"(?i)nenhum registro (?:foi )?encontrado|n[ãa]o foram encontrad", t) else None
    total, bs = int(n[1].replace(".", "")), blocos(t)
    datas = [d for b in bs.values() if (d := _data(_campo(b, "Data do Julgamento")))]
    certa = int(n[2].replace(".", "")) == (pagina - 1) * POR_PAGINA + 1 and all(str(ini) <= d <= str(fim) for d in datas)
    return (total, bs) if certa and len(bs) == min(POR_PAGINA, total - (pagina - 1) * POR_PAGINA) else None


def ler(ini, fim, itens):
    total, pagina, outro, vazias = None, 1, None, 0
    while total is None or (pagina - 1) * POR_PAGINA < total:
        for tentativa in range(5):
            r = conferir(pedir(ini, fim, pagina), ini, fim, pagina)
            time.sleep(PAUSA)
            # busca que falha volta com 0 ou 1 resultado, como se a semana fosse vazia: só vale se repetir
            if r and total is None and r[0] < 5 and vazias < 2:
                vazias += 1
                time.sleep(3)
                continue
            # o total só muda no meio da leitura se o site o repetir: entrou acórdão novo na semana
            if r and (total in (None, r[0]) or outro == r[0]):
                break
            outro = r[0] if r else None
            print(f"{ini}, página {pagina}: veio outra resposta, pedindo de novo", flush=True)
            time.sleep(5 * tentativa)
        else:
            raise Parar(f"resposta fora do formato em {ini}, página {pagina}")
        total = r[0]
        itens.update(r[1])
        pagina += 1
    return total


def ler_semana(ini, fim):
    """Se a ordem mudar entre uma página e outra e faltar algum, lê de novo dia por dia."""
    itens = {}
    total = ler(ini, fim, itens)
    dia = ini
    while len(itens) < total and dia <= fim:
        ler(dia, dia, itens)
        dia += timedelta(1)
    return total, list(itens.values())


def _limpo(s):
    return regras.juntar(html.unescape(re.sub(r"(?s)<style.*?</style>|<[^>]+>", " ", s)))


def _campo(bloco, nome):
    m = re.search(nome + r":</b>(.*?)</td>", bloco, re.S)
    return _limpo(re.sub(r"(?s)<i>.*?</i>", "", m[1])) if m else ""


def _data(s):
    """"Fri Nov 06 00:00:00 BRT 2026" -> "2026-11-06"."""
    m = re.search(r"([A-Z][a-z]{2}) (\d{2}) [\d:]{8} \S+ (\d{4})", s)
    return f"{datetime.strptime(' '.join(m.groups()), '%b %d %Y'):%Y-%m-%d}" if m else None


def arrumar(ementa):
    """Tira o estilo colado no começo e devolve o espaço que o site perde entre um item e outro ("EM EXAME1. Apelação")."""
    t = re.sub(r"^(?:[\w ,.#@*:>-]{1,80}\{[^{}]*\}\s*)+", "", ementa)
    t = re.sub(r"(?<=[A-Za-zÀ-ÿ;:)])(?=\d{1,2}\. ?[A-ZÀ-Ý])", " ", t)
    return re.sub(r"(?<=[a-zà-ÿA-ZÀ-Ý)\d]{2}[.;:])(?=(?:I{1,3}|IV|VI{0,3}|\d{1,2})\. ?[A-ZÀ-Ý]|[A-ZÀ-Ý][A-Za-zÀ-ÿ]{2,})", " ", t)


def decidir(integra):
    """O dispositivo do voto, curto; vazio se não achar."""
    m = re.search(r"julgar pel[oa]\(a\) (.{3,120}?),? (?:nos exatos|nos termos)", integra)
    if m:
        return m[1].strip()
    achados = list(re.finditer(r"(?i)\b(?:o )?(?:meu )?voto(?: [ée])? (?:no sentido d[eao]|por|pel[oa]|em)\b", integra))
    if not achados:
        return ""
    t = integra[achados[-1].start():][:700]
    f = re.match(r".{25,}?(?<!\bart)(?<!\barts)(?<!\bn)(?<!\bmov)(?<!\bfl)(?<!\bfls)(?<!\bDes)\.(?=\s|[A-ZÀ-Ý]|$)", t)
    return (f[0] if f else t.rsplit(" ", 1)[0])[:500]


def _das_turmas(decisao):
    """As turmas recursais usam a tabela do CNJ: "Com Resolução do Mérito - Não-Provimento"."""
    d = regras.sem_acento(decisao).lower()
    return ("nao_conheceu" if "nao-conhecimento" in d or "nao conhecimento" in d else "negou" if re.search(r"nao[- ]+(?:provimento|acolhimento|concessao)|denegacao|improcedencia", d)
            else "em_parte" if re.search(r"em parte|parcial", d) else "aceitou" if re.search(r"provimento|acolhimento|concessao|procedencia", d) else "outro")


def classificar(ementa, decisao, orgao, classe):
    crime = re.search(r"(?i)criminal|penal|habeas corpus|sentido estrito", f"{orgao} {classe}")
    r = "nao_identificado" if not decisao else _das_turmas(decisao) if "Mérito - " in decisao else regras.resultado(decisao)
    return (regras_tj.materia(ementa, orgao, classe, ("Criminal",) if crime else _FORA_CRIMINAL),
            r if r != "nao_identificado" else regras_tj.resultado(ementa))


def da_classe(ementa, integra):
    m = re.search(r"Classe Processual: (.{3,60}?) Assunto Principal", integra[:900]) or re.search(r"Autos n\.?[º°]\.? ?[\d.\-/]+ (?!Recurso:)([^\d]{3,70}?) (?:n[°ºo]\.? ?)?\d{7}-\d\d", integra[:900])
    if m:
        return m[1].strip()
    achados = [(m.start(), i, c) for i, (p, c) in enumerate(_CLASSES) if (m := p.search(ementa[:400]))]
    return min(achados)[2] if achados else ""


def converter(bloco):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ident = re.search(r'id="ementa(\d+)">(.*?)</div>', bloco, re.S)
    numero = re.search(r"\d{7}-\d{2}\.\d{4}\.8\.16\.\d{4}", _campo(bloco, "Processo"))
    if "Sentença da Corte IDH" in bloco[:20000] and not numero:
        return None, "Corte Interamericana"
    ementa, julgado = arrumar(_limpo(ident[2])) if ident else "", _data(_campo(bloco, "Data do Julgamento"))
    if numero and not ident and not re.match(r"(?i)n[ãa]o\b", _campo(bloco, "Segredo de Justiça")):
        return None, "em segredo, sem ementa publicada"
    if "Corte Interamericana" in ementa[:200] and not numero:
        return None, "Corte Interamericana"
    if not ident or not numero or not julgado or len(ementa) < 30:
        return None, "sem dados"
    m = re.search(r"Íntegra[^<]*</b>(.*)", bloco, re.S)
    integra = _limpo(m[1]) if m else ""
    classe, orgao = da_classe(ementa, integra), _campo(bloco, "[ÓO]rg[ãa]o Julgador")
    relator = tjsc.nome_relator(re.sub(r"(?i)^(?:(?:ju[ií]za?|desembargadora?|substitut[oa]|de|direito|em|segundo|grau) )+", "", _campo(bloco, r"Relator\(a\)")).upper())
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero[0]}".strip()
    decisao = regras.esconder_na_decisao(decidir(integra), ementa) or None
    materia, resultado = classificar(ementa, decisao, orgao, classe)
    reg = dict(uid=f"TJPR-{ident[1]}", chave=base.chave("TJPR", processo, julgado, ementa), tribunal="TJPR", processo=processo,
               classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=_data(_campo(bloco, "Data da Publicação")),
               ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=decisao, materia=materia, resultado=resultado,
               link=f"{SITE}j/{ident[1]}/Ac%C3%B3rd%C3%A3o-{numero[0]}", fonte="TJPR pesquisa pública")
    # sem a marca, na dúvida, vale como segredo
    return reg if re.match(r"(?i)n[ãa]o\b", _campo(bloco, "Segredo de Justiça")) else regras.sob_segredo(reg, SITE), None


if __name__ == "__main__":
    sys.exit(coletor.rodar("TJPR", ler_semana, converter, por_ano=True, filas=FILAS))
