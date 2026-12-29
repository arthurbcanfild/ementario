"""Coleta as sentenças de primeiro grau do TJSC para a página "Como decide cada vara".

Guarda de cada uma só vara, assunto, classe, dia, resultado e o número do documento no site (para o link oficial).
Não guarda nome, número do processo, juiz nem o texto. O tribunal publica desde 24/11/2026, sem os processos em sigilo.

O assunto não vem escrito na sentença: lê-se um assunto por vez, pelo filtro do próprio site, dividindo por semana e por
vara até caber em uma página. Usa o leitor e as travas de trf4.py: se o site recusa ou pede verificação, para tudo.

Uso: python3 coleta/varas.py --inicio 2026-11-24 --fim 2026-12-28 [--filas 3] [--horas 2] [--base arquivo] [--texto]
--texto guarda também a sentença, para conferir a leitura e achar os argumentos. Ela tem nomes: só em pasta temporária fora do
repositório, para apagar no fim.
"""
import argparse
import hashlib
import re
import sqlite3
import sys
import threading
import time
import zlib
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import date, timedelta

import coletor
import trf4
from tjsc import Parar

trf4.FONTES["TJSC1"] = ("https://eprocwebcon.tjsc.jus.br/consulta1g/", None, "6", "11")
ASSUNTO = "ckbFiltroassunto_principal[]"
# O assunto já vai no pedido. Dividir por ele outra vez somaria outros assuntos (o site junta os marcados): sem ele, o que passa de 100 vem por páginas
DIVISOES = tuple(d for d in trf4.DIVISOES if d != ASSUNTO)

_INICIO_FINAL = re.compile(
    r"(?i)(?:ante|diante|em face|face|à vista|em vista) (?:a?o|do)s? (?:quanto |todo |acima )?(?:exposto|expendido|fundamentos?)"
    r"|(?:pelo|isso|isto|posto|assim) (?:exposto|posto|isso|sendo),|d[ií]spositivo|(?:III|3)\s*[-–.)]+\s*(?:dispositivo|decis)")
_VERBO = re.compile(r"(?i)\b(julgo|homologo|declaro|condeno|absolvo|extingo|extint[oa]|indefiro|pronuncio|impronuncio|rejeito|acolho|"
                    r"defiro|concedo|denego|resolvo o mérito|determino)\b")


def final(texto):
    """O trecho em que o juiz decide."""
    for m in reversed([m.start() for m in _INICIO_FINAL.finditer(texto) if m.start() > len(texto) * .15]):
        if _VERBO.search(texto[m:m + 900]):
            return texto[m:m + 1600]
    v = [m.start() for m in re.finditer(r"(?i)\b(?:julgo|homologo|absolvo|condeno|extingo|declaro extint[oa])\b", texto)]
    v = [i for i in v if i > v[-1] - 1200][:1] if v else v  # começo do último grupo: antes dele pode haver decisão citada
    return texto[v[0]:v[0] + 1600] if v else texto[-1200:]


_RECONVENCAO = re.compile(r"(?i)(?:e,? )?(?:de outro lado,? |por sua vez,? |ainda,? |outrossim,? |(?:quanto|em rela[çc][ãa]o) [àa] |na |no tocante [àa] |JULG(?:O|ANDO) (?:IM)?PROCEDENTES? "
                          r"(?:o|os|a) (?:pedidos? )?(?:formulados? )?(?:n?a |da )?)?(?:reconven[çc][ãa]o|pedidos? reconvenciona(?:l|is)|pedidos? contrapostos?)")


def _pedido(f):
    """Procedência do pedido de quem entrou com a ação. O pedido do réu (reconvenção) não conta."""
    corte = _RECONVENCAO.search(f)
    if corte and re.search(r"(?i)procedente", f[:corte.start()]):
        f = f[:corte.start()]
    if re.search(r"(?i)parcial\w*,? (?:im)?proced|procedentes?,? (?:apenas |somente )?em parte|em parte,? (?:o|os) pedido|acolho (?:em parte|parcialmente)|procedência parcial|parcial procedência", f):
        return "procedente em parte"
    nao, sim = re.search(r"(?i)\bimprocedentes?\b", f), re.search(r"(?i)\bprocedentes?\b", f)
    if not nao and not sim:  # embargos do devedor só decidem o pedido quando a sentença não diz se ele procede
        nao = re.search(r"(?i)\b(?:rejeito|rejeitar) (?:o|os|a|as) (?:pedido|pretens|embargo)", f)
        sim = re.search(r"(?i)\bacolho (?:o|os|a) (?:pedido|pretens|embargo)", f)
    if nao and not sim and re.search(r"(?i)improcedentes? (?:os|quanto aos|em rela[çc][ãa]o aos) demais pedidos", f) and re.search(r"(?i)\b(?:condeno|condenar|declaro|declarar|determino|determinar|confirmo|acolho)\b", f[:nao.start()]):
        return "procedente em parte"
    return "procedente em parte" if nao and sim else "improcedente" if nao else "procedente" if sim else ""


def _resto(f, classe):
    """Sentenças que não dizem "procedente": mandado de segurança, monitória sem defesa, condenação direta, partilha."""
    def tem(r):
        return re.search("(?i)" + r, f)
    if tem(r"extint[ao]s?\b[^.;]{0,40}\b(?:punibilidade|pena)\b"):
        return "punibilidade extinta"
    if tem(r"onde se lê|(?:sentença|decisão) embargada|(?:demais|os) termos d[ao] (?:sentença|julgado|decisão)|rejeitados os embargos|(?:rejeito|acolho) o recurso|\b1\.02[23]\b"):
        return "embargos de declaração"
    if tem(r"\bdeneg(?:o|ar|ada)\b[^.;]{0,60}\bsegurança|segurança denegada"):
        return "improcedente"
    if tem(r"\bconced(?:o|er|ida)\b[^.;]{0,60}\bsegurança"):
        return "procedente em parte" if tem(r"\bconced(?:o|er)\b[^.;]{0,30}(?:em parte|parcial)|segurança[^.;]{0,30}(?:em parte|parcialmente)") else "procedente"
    if tem(r"\bacolher (?:em parte|parcialmente)"):
        return "procedente em parte"
    if re.search("(?i)^embargos", classe) and (m := tem(r"\b(rejeito|acolho) (?:liminarmente )?os (?:presentes )?embargos")):
        return "improcedente" if m[1].lower() == "rejeito" else "procedente"
    if re.search(r"(?i)^(?:cumprimento|execu[çc][ãa]o|liquida)", classe):
        return "execução encerrada" if tem(r"\b(?:julgo|declaro) extint|\bextingo\b") else "não identificado"
    if tem(r"\bacolher o pedido|(?:declaro|reconheço|constituo|constituiu|fica|converto)\b[^;]{0,200}título executivo|consolid\w+[^.;]{0,120}\b(?:propriedade|posse)\b"
           r"|\bconden(?:o|ar)\b(?:(?!custas|despesas|honorários|multa|parte autora|autor\b|autora\b)[^.;]){0,90}(?:pagamento|pagar)\b(?:(?!custas|despesas|honorários|multa)[^.;]){0,40}R\$"):
        return "procedente"
    if tem(r"julgo por sentença[^;]{0,200}partilha"):
        return "homologação"
    return "não identificado"


def resultado(f, criminal=False, classe=""):
    """Resultado da sentença, lido no trecho final."""
    def tem(r):
        return re.search("(?i)" + r, f)
    if tem(r"extin\w+ a (?:sua )?punibilidade|extinção da punibilidade|(?:extinta|cumprida) a pena") and not tem(r"\bconden\w+ (?:o|a|os|as|à) (?!pagamento|custas)"):
        return "punibilidade extinta"
    if criminal:
        condena, absolve = tem(r"\bconden(?:ar|o|ando)\b(?! (?:a parte|o quere|a quere))"), tem(r"\babsolv(?:er|o|endo)\b")
        if tem(r"\brejei\w+ (?:a|liminarmente a) (?:queixa|denúncia)|art(?:igo|\.) 395"):
            return "queixa ou denúncia rejeitada"
        if tem(r"\bpronunci(?:ar|o)\b"):
            return "pronunciou"
        if condena:
            return "condenou em parte" if absolve or tem(r"procedentes? em parte|parcialmente procedente") else "condenou"
        if absolve:
            return "absolveu"
        if tem(r"arquivamento d[oe]s? (?:presente |feito|autos|inquérito|termo|procedimento)|determino o arquivamento|homologo (?:o|a promoção de) arquivamento"):
            return "arquivado"
    declara = r"embargos (?:de declaração|declaratórios|aclaratórios)|aclaratórios"
    if tem(declara) and not tem(r"(?:im)?procedente") or tem(r"\b(?:acolho|rejeito|conheço|nego|dou|não conheço)\b[^.;]{0,60}(?:" + declara + ")"):
        return "embargos de declaração"
    if tem(r"homolog\w+[^.]{0,120}(?:acordo|transaç|avença|composição|autocomposição|conciliação)|487, (?:inciso )?III, [\"“”']?b"):
        return "acordo"
    executa = r"\b92[45]\b|\b526, ?§ ?3|prescrição intercorrente|extint[ao] (?:a |o )?(?:presente )?(?:execução|cumprimento)|satisfação da obrigação|\bquitação" \
              r"|satisfeita a obrigação|(?:pelo|por|do) (?:integral )?(?:pagamento|cumprimento)(?: integral)?(?: da obrigação|\.|,)"
    p = _pedido(f)
    if p and not tem("procedente"):  # "rejeito o pedido" de outra coisa, num processo extinto ou em embargos de declaração
        if tem(r"\b485\b|sem (?:resolução|julgamento|análise) d[eo] mérito") and not tem(r"487, (?:inciso |inc\. )?I\b"):
            return "extinto sem julgar"
        if tem(r"\b(?:omissão|contradição|obscuridade)\b|dispositivo da sentença|sentença embarg|reabr\w+ o prazo recursal|1\.02[23]") \
                or not re.search("(?i)^embargos|monit[óo]ria", classe) and tem(r"\b(?:rejeito|acolho) (?:em parte |parcialmente )?os (?:presentes )?embargos"):
            return "embargos de declaração"
        if p == "improcedente" and tem(r"\b92[45]\b"):
            p = ""
    if p:
        return p
    if tem(executa):
        return "execução encerrada"
    if tem(r"487, (?:inciso |inc\. )?II\b|(?:reconhe\w+|pronunci\w+|declar\w+) (?:a|da) (?:prescrição|decadência)|reconhecimento da (?:prescrição|decadência)"):
        return "prescrição ou decadência"
    if tem(r"\b485\b|indefiro a (?:petição )?inicial|sem (?:resolução|julgamento|análise) d[eo] mérito|desist|53, ?§ ?4|\b51,|cancelamento da distribuição|art(?:igo|\.) 290"):
        return "extinto sem julgar"
    if tem("homolog"):
        return "homologação"
    return _resto(f, classe)


# Pela classe, não pela vara: há juizado cível e criminal ao mesmo tempo
CRIME = re.compile(r"(?i)criminal|\bpenal|\bj[úu]ri\b|antit[óo]xicos|\bcrimes?\b|circunstanciado|inqu[ée]rito policial|acusado|apreendid[ao]s|reabilita|liberdade provis")


def ler(texto, classe):
    """O resultado da sentença inteira. Se o juiz só confirma a decisão do juiz leigo, vale a decisão do juiz leigo, que vem antes."""
    f, criminal = final(texto), bool(CRIME.search(classe))
    r = resultado(f, criminal, classe)
    if r in ("homologação", "não identificado") and re.search(r"(?i)ju[ií]z[ao]?\s+leig|40 da Lei n?[.º° ]*9\.099", f):
        antes = texto[:texto.lower().rfind("homolog")]
        m = [m.start() for m in _INICIO_FINAL.finditer(antes)]
        f = antes[m[-1]:m[-1] + 2600] if m and re.search(r"(?i)procedente|procedência", antes[m[-1]:]) else final(antes)
        f = re.sub(r"(?i)(?<!parcial )\b(im)?procedência\b", lambda x: (x[1] or "") + "procedente", f)  # "proponho a improcedência"
        r = resultado(f, criminal, classe) if len(antes) > 300 else "não identificado"
        return "não identificado" if r == "homologação" else r
    return r


def ler_bloco(bloco):
    """Os campos do cartão de uma sentença no site."""
    campos = {trf4._limpo(k).replace(" content_copy", ""): trf4._limpo(v)
              for k, v in re.findall(r'(?s)<div class="resLabel">(.*?)</div>\s*<div class="resValue[^>]*>(.*?)</div>', bloco)}
    ident = re.search(r'id="chkDocumento_(\d+)"', bloco)
    texto = re.search(r'(?s)id="campo-completo-\d+-DECIS[^"]*"[^>]*>(.*?)</div>', bloco)
    classe = re.search(r"<span>\s*([A-Z\w]+ - [^<]+?)\s*</span>", bloco)
    return {"id": ident and ident[1], "vara": campos.get("ÓRGÃO JULGADOR", ""), "dia": campos.get("DATA DO JULGAMENTO", ""),
            "processo": campos.get("PROCESSO", ""), "classe": trf4._limpo(classe[1]).split(" - ", 1)[1] if classe else "",
            "texto": trf4._limpo(texto[1]) if texto else campos.get("DECISÃO", "")}


def converter(bloco, assunto, com_texto=False):
    """O que se guarda de uma sentença. A impressão (irreversível) só serve para achar a mesma sentença publicada duas vezes."""
    b = ler_bloco(bloco)
    if not (b["id"] and b["vara"] and b["dia"] and b["texto"]):
        return None
    impressao = hashlib.sha256((b["processo"] + b["texto"]).encode()).hexdigest()[:16]
    return (b["id"], b["vara"], assunto, b["classe"], "-".join(reversed(b["dia"][:10].split("/"))),
            ler(b["texto"], b["classe"]), impressao, zlib.compress(b["texto"].encode(), 9) if com_texto else None)


def abrir(arquivo):
    con = sqlite3.connect(arquivo, timeout=120)
    con.execute("PRAGMA journal_mode=WAL")  # quem lê a base não trava a coleta
    con.executescript("""CREATE TABLE IF NOT EXISTS sentencas(id TEXT PRIMARY KEY, vara TEXT, assunto TEXT, classe TEXT, dia TEXT,
                           resultado TEXT, impressao TEXT, texto BLOB);
                         CREATE TABLE IF NOT EXISTS lidos(ini TEXT, fim TEXT, assunto TEXT, total INT, vieram INT, PRIMARY KEY(ini, fim, assunto));""")
    return con


def semanas(ini, fim):
    while ini <= fim:
        ate = min(ini + timedelta(6 - ini.weekday()), fim)
        yield ini, ate
        ini = ate + timedelta(1)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--inicio", type=date.fromisoformat, required=True)
    a.add_argument("--fim", type=date.fromisoformat, required=True)
    a.add_argument("--base", default="dados/bases/VARAS.sqlite")
    a.add_argument("--filas", type=int, default=3)
    a.add_argument("--horas", type=float, default=2)
    a.add_argument("--texto", action="store_true")
    a = a.parse_args()
    trf4.configurar("TJSC1")
    trf4.DIVISOES = DIVISOES
    con, limite, local = abrir(a.base), time.time() + a.horas * 3600, threading.local()

    def ler(ini, fim, assunto):
        if not hasattr(local, "acesso"):
            local.acesso = trf4.novo_acesso()
        total, itens = trf4.ler_tudo(local.acesso, ini, fim, ((ASSUNTO, assunto),))
        if len(itens) > total:  # veio o que não foi pedido: não dá para saber o assunto de cada uma
            print(f"{ini} {assunto}: vieram {len(itens)} de {total}; não entra", flush=True)
            return total, []
        return total, [converter(b, assunto, a.texto) for b in itens.values()]

    acesso = trf4.novo_acesso()
    tarefas = []
    total, _, pagina = trf4.ler(acesso, a.inicio, a.fim)
    grandes = {v for v, n in trf4.opcoes(pagina, ASSUNTO) if n > trf4.POR_PAGINA}
    tarefas += [(a.inicio, a.fim, v) for v, _ in trf4.opcoes(pagina, ASSUNTO) if v not in grandes]
    for ini, fim in semanas(a.inicio, a.fim):
        _, _, pagina = trf4.ler(acesso, ini, fim)
        tarefas += [(ini, fim, v) for v, _ in trf4.opcoes(pagina, ASSUNTO) if v in grandes]
    feitos = set(con.execute("SELECT ini, fim, assunto FROM lidos"))
    tarefas = [t for t in tarefas if (str(t[0]), str(t[1]), t[2]) not in feitos]
    print(f"{total} sentenças no site; {len(tarefas)} leituras por fazer", flush=True)
    aviso, lendo, prontas = None, {}, 0
    with ThreadPoolExecutor(a.filas) as grupo:
        while tarefas or lendo:
            while tarefas and not aviso and time.time() < limite and len(lendo) < max(1, a.filas - len(coletor._falhas)):
                t = tarefas.pop(0)
                lendo[grupo.submit(ler, *t)] = t
            if not lendo:
                break
            for f in wait(lendo, return_when=FIRST_COMPLETED).done:
                t = lendo.pop(f)
                try:
                    n, linhas = f.result()
                except Parar as e:
                    aviso = aviso or str(e)
                    coletor._parou.set()
                    continue
                boas = [x for x in linhas if x]
                con.executemany("INSERT OR REPLACE INTO sentencas VALUES(?,?,?,?,?,?,?,?)", boas)
                if len(boas) >= n * .99:  # incompleta: a próxima execução tenta de novo
                    con.execute("INSERT OR REPLACE INTO lidos VALUES(?,?,?,?,?)", (str(t[0]), str(t[1]), t[2], n, len(boas)))
                con.commit()
                prontas += 1
                if prontas % 25 == 0:
                    print(prontas, "leituras,", con.execute("SELECT count(*) FROM sentencas").fetchone()[0], "sentenças,", len(tarefas), "por ler", flush=True)
    n = con.execute("SELECT count(*) FROM sentencas").fetchone()[0]
    print(f"{n} sentenças na base, {len(tarefas)} leituras por fazer." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 0


if __name__ == "__main__":
    sys.exit(main())
