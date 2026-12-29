"""Completa o STJ com as íntegras publicadas no Diário da Justiça (dados abertos, CC-BY).

Os espelhos (baixar_stj.py) trazem só uma seleção até maio de 2026. Este conjunto tem, por dia de publicação,
uma lista com os dados e um zip com o texto de cada acórdão. Daqui saem a ementa e o dispositivo; relatório,
voto, partes e advogados não são lidos nem guardados. Decisão de um ministro só fica de fora.

O que já veio pelos espelhos não entra de novo (mesmo registro, mesmo dia de publicação e ementa parecida), e sai
daqui quando o espelho aparece depois. Uma base por ano de publicação: STJ-integras-2024.

Em alguns dias de 2026 o zip do tribunal veio quase vazio: o dia fica anotado como incompleto e é lido de novo
quando o tribunal trocar o arquivo.

Uso: python3 coleta/stj_integras.py --ano 2024 [--horas 5] [--dia 20241010] [--espelhos dados/bases/STJ.sqlite]
"""
import argparse
import collections
import json
import os
import re
import sqlite3
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from datetime import date, datetime, timedelta, timezone

import base
import regras
from importar_stj import COMPETENCIA, nome_proprio
from tjsc import Parar

CONJUNTO = "https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=integras-de-decisoes-terminativas-e-acordaos-do-diario-da-justica"
PAUSA = 1  # segundos entre os pedidos; uma conexão só (com seis, o portal passou a recusar)
LEITOR = 1  # aumentar quando mudar o que se lê do arquivo: todos os dias são lidos de novo
BRASILIA = timezone(timedelta(hours=-3))

# ------------------------------------------------------------------ texto → campos
_TITULO = re.compile(r"^[ \t]*(E ?MENTA|ACÓRDÃO|RELATÓRIO|VOTO(?:-VISTA)?|CERTIDÃO DE JULGAMENTO)[ \t]*:?[ \t]*$", re.M)
_TITULO_GRUDADO = re.compile(r"\b(NOS?|NAS?|EM|DE)(AGRAVO|RECURSO|EMBARGOS|HABEAS|DECLARAÇÃO|MANDADO|CONFLITO)\b")
_VIRTUAL = re.compile(r"(?i)sess[ãa]o\s+virtual\s+de\s+\d\d/\d\d/\d{4}\s+a\s+(\d\d)/(\d\d)/(\d{4})")
_MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()
_BRASILIA = re.compile(r"(?i)bras[íi]lia\W+(?:DF\W+)?(\d{1,2})[º°o]?\s+de\s+(" + "|".join(_MESES) + r")\s+de\s+(\d{4})")
_ORGAO = re.compile(r"(?i)\bMinistros\s+(?:integrantes\s+)?d[ao]\s+(?:egr[ée]gia\s+|colenda\s+)?"
                    r"((?:primeira|segunda|terceira|quarta|quinta|sexta)\s+(?:turma|se[çc][ãa]o)|corte\s+especial)")


def partes(texto):
    """(acórdão, ementa): só estes dois trechos do texto; relatório, voto e o cabeçalho com as partes não saem daqui.

    A ordem muda com o ano (a ementa vem antes do acórdão, depois dele ou depois do relatório), e a quebra de linha também: <br>, \\n ou só \\r.
    """
    t = re.sub(r"<br\s*/?>|\r\n?", "\n", texto)
    achados, titulos = {}, list(_TITULO.finditer(t))
    for m, depois in zip(titulos, titulos[1:] + [None]):
        nome, trecho = m[1].replace(" ", ""), t[m.end():depois.start() if depois else len(t)]
        if nome in ("ACÓRDÃO", "EMENTA") and nome not in achados and trecho.strip():
            # ementa que vai até o fim do arquivo: sem o fim marcado, o relatório, que traz nomes, poderia vir junto
            achados[nome] = trecho if depois or nome == "ACÓRDÃO" else None
    ementa = achados.get("EMENTA")
    return (achados.get("ACÓRDÃO") or "")[:6000], ementa and _TITULO_GRUDADO.sub(r"\1 \2", ementa)


def julgamento(acordao, publicado):
    """Fim da sessão virtual ou a data do acórdão. Sessão presencial sem data no texto: vazio, nunca um palpite."""
    m = _VIRTUAL.search(acordao)
    d = f"{m[3]}-{m[2]}-{m[1]}" if m else ""
    if not d and (m := _BRASILIA.search(acordao)):
        d = f"{m[3]}-{_MESES.index(m[2].lower()) + 1:02d}-{int(m[1]):02d}"
    return d if d and d <= publicado and d[:4] >= "1990" else ""


# ------------------------------------------------------------------ classe
_RECURSOS = {"AGRAVO INTERNO": "AgInt", "AGRAVO REGIMENTAL": "AgRg", "EMBARGOS DE DECLARAÇÃO": "EDcl", "PEDIDO DE RECONSIDERAÇÃO": "RCD",
             "RECURSO EXTRAORDINÁRIO": "RE", "EMBARGOS DE DIVERGÊNCIA": "EDv", "PETIÇÃO": "PET", "QUESTÃO DE ORDEM": "QO",
             "PEDIDO DE EXTENSÃO": "PExt", "PROPOSTA DE AFETAÇÃO": "ProAfR", "TUTELA PROVISÓRIA": "TutPrv", "PEDIDO DE DISTINÇÃO": "PDist"}
_NOMES = {"RECURSO ESPECIAL": "REsp", "AGRAVO EM RECURSO ESPECIAL": "AREsp", "HABEAS CORPUS": "HC", "RECURSO EM HABEAS CORPUS": "RHC",
          "RECURSO ORDINÁRIO EM HABEAS CORPUS": "RHC", "RECURSO EM MANDADO DE SEGURANÇA": "RMS", "RECURSO ORDINÁRIO EM MANDADO DE SEGURANÇA": "RMS",
          "MANDADO DE SEGURANÇA": "MS", "CONFLITO DE COMPETÊNCIA": "CC", "CONFLITO NEGATIVO DE COMPETÊNCIA": "CC", "RECLAMAÇÃO": "Rcl", "AÇÃO RESCISÓRIA": "AR",
          "EMBARGOS DE DIVERGÊNCIA EM RECURSO ESPECIAL": "EREsp", "EMBARGOS DE DIVERGÊNCIA EM AGRAVO EM RECURSO ESPECIAL": "EAREsp",
          "EMBARGOS DE DIVERGÊNCIA NO RECURSO ESPECIAL": "EREsp", "EMBARGOS DE DIVERGÊNCIA NO AGRAVO EM RECURSO ESPECIAL": "EAREsp"}
_PREP = {"EDcl": "nos", "EAREsp": "nos", "EREsp": "nos", "EDv": "nos", "EmbExeMS": "nos", "EmbAc": "nos", "ET": "nos", "EAg": "nos", "EAR": "nos",
         **dict.fromkeys(("Rcl", "PET", "AR", "Pet", "ExeMS", "TutCautAnt", "APn", "SLS", "TutPrv", "RvCr", "TutAntAnt", "HDE", "ImpExe", "SS", "CR", "ExSusp",
                          "CauInomCrim", "DESIS", "ReCoAp", "ProAfR", "AlienBac", "ExeAR", "MC", "ExImp", "QC", "QO", "SEC", "Sd", "IF"), "na")}
_CADEIA = re.compile("(" + "|".join(sorted({**_RECURSOS, **_NOMES}, key=len, reverse=True)) + r")\b(\s+N[OA]S?\s+(?=" + "|".join(sorted({x.split()[0] for x in {**_RECURSOS, **_NOMES}})) + "))?")


def cadeia(ementa):
    """ "AGRAVO INTERNO NOS EMBARGOS DE DECLARAÇÃO NO AGRAVO EM RECURSO ESPECIAL" → [AgInt, EDcl, AREsp] """
    t = regras.juntar(ementa[:700]).upper()
    melhor = []
    for m in re.finditer(r"AGRAVO (?:INTERNO|REGIMENTAL)|EMBARGOS DE DECLARAÇÃO", t):
        fila, p = [], m.start()
        while x := _CADEIA.match(t, p):
            fila.append(_RECURSOS.get(x[1]) or _NOMES[x[1]])
            p = x.end()
            if not x[2]:
                break
        if len(fila) > len(melhor):
            melhor = fila
    return melhor


def classe(processo, recurso, ementa):
    """Sigla do recurso julgado: a lista do tribunal diz só o último ("AgInt" em "AREsp"); os do meio saem do título da ementa."""
    c, r = processo.split()[0], regras.juntar(recurso or "")
    r = _RECURSOS.get(r.upper(), r if re.fullmatch(r"[A-Z][A-Za-z]{1,9}", r) else "")
    if not r:
        return c
    fila = cadeia(ementa)
    if not (len(fila) > 2 and fila[0] == r and fila[-1] == c and all(x in ("AgInt", "AgRg", "EDcl", "RCD") for x in fila[:-1])):
        fila = [r, c]
    s = fila[0]
    for x in fila[1:]:
        s += f" {_PREP.get(x, 'no')} {x}"
    return s


# ------------------------------------------------------------------ registro
_TEOR = {"negando": "negou", "concedendo": "aceitou", "concedendo em parte": "em_parte", "concedendo parcialmente": "em_parte",
         "não conhecendo": "nao_conheceu", "prejudicado": "outro"}


def campo(x, *nomes):
    return next((x[n] for n in nomes if x.get(n) is not None), None)


def dia_da_fonte(v):
    """2024-10-10 ou milissegundos desde 1970, no horário de Brasília."""
    return datetime.fromtimestamp(v / 1000, BRASILIA).date().isoformat() if isinstance(v, (int, float)) else (v or "")[:10]


def e_acordao(x):
    return (x.get("tipoDocumento") or "").upper().startswith("AC")


def converter(x, texto, turma_de=lambda relator, publicado: None):
    """(registro, motivo). `turma_de`: a turma do relator, para o acórdão que diz só "os Ministros da Turma"."""
    numero, registro, publicado = str(campo(x, "SeqDocumento", "seqDocumento")), re.sub(r"\D", "", x.get("numeroRegistro") or ""), dia_da_fonte(x.get("dataPublicacao"))
    proc = regras.juntar(x.get("processo") or "").split()
    if len(proc) < 2 or not registro or not publicado:
        return None, "sem número ou data"
    acordao, bruta = partes(texto)
    ementa = regras.juntar(bruta or "")
    if len(ementa) < 30:
        return None, "sem ementa"
    relator = nome_proprio(campo(x, "NM_MINISTRO", "ministro") or "")
    m = _ORGAO.search(regras.juntar(acordao))
    orgao = nome_proprio(m[1]) if m else turma_de(relator, publicado) or "Superior Tribunal de Justiça"
    sigla = classe(" ".join(proc), x.get("recurso"), ementa)
    processo, julgado = f"{sigla} {proc[1]}", julgamento(acordao, publicado)
    regras.registrar_julgadores([relator])
    dispositivo = regras.juntar(acordao) if re.search(r"(?i)\bacordam\b", acordao) else None
    resultado = regras.resultado(dispositivo, ementa)
    if resultado == "nao_identificado":
        resultado = _TEOR.get(regras.juntar(x.get("teor") or "").lower(), resultado)
    a, me, d = publicado.split("-")
    return dict(uid="STJ-" + numero, chave=base.chave("STJ", processo, julgado or publicado, ementa), tribunal="STJ", processo=processo, classe=sigla, orgao=orgao,
                relator=relator, julgado=julgado, publicado=publicado, ementa=regras.esconder_pessoas(regras.sem_rotulo(ementa)),
                decisao=regras.limpar_decisao(dispositivo, ementa) if dispositivo else None,
                materia=regras.materia(ementa, orgao.upper(), sigla, "", COMPETENCIA.get(orgao.upper())), resultado=resultado,
                link=f"https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro={registro}&dt_publicacao={d}/{me}/{a}",
                fonte="STJ dados abertos, íntegras " + publicado.replace("-", "")), None


# ------------------------------------------------------------------ o que já veio pelos espelhos
def _letras(s):
    return "".join(c for c in regras.sem_acento(s).lower() if c.isalnum())


def parecidas(a, b):
    """A mesma ementa, ainda que uma traga um pedaço a mais ou um nome escondido de outro jeito."""
    a, b = _letras(a), _letras(b)
    return a == b or a[:60] == b[:60] or a[-70:] == b[-70:]


def _chave(link, publicado):
    m = re.search(r"num_registro=(\d+)", link or "")
    return (m[1], publicado) if m and publicado else None


class Espelhos:
    """Acórdãos do STJ que a base principal já tem, e a turma de cada relator."""

    def __init__(self, arquivo, ano):
        self.por, turmas = collections.defaultdict(list), collections.defaultdict(collections.Counter)
        con = sqlite3.connect(f"file:{arquivo}?mode=ro", uri=True)
        for link, publicado, ementa in con.execute("SELECT link, publicado, ementa FROM acordaos WHERE publicado BETWEEN ? AND ?", (f"{ano}-01-01", f"{ano}-12-31")):
            if k := _chave(link, publicado):
                self.por[k].append(ementa)
        for relator, orgao, mes, n in con.execute("SELECT relator, orgao, substr(julgado,1,7), count(*) FROM acordaos WHERE orgao LIKE '%Turma' GROUP BY 1,2,3"):
            turmas[relator, mes][orgao] += n
            turmas[relator, mes[:4]][orgao] += n
        regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
        con.close()
        self.turmas = turmas

    def turma(self, relator, publicado):
        for quando in (publicado[:7], publicado[:4]):
            if c := self.turmas.get((relator, quando)):
                return c.most_common(1)[0][0]
        return None

    def tem(self, link, publicado, ementa):
        return any(parecidas(ementa, e) for e in self.por.get(_chave(link, publicado), ()))


# ------------------------------------------------------------------ portal
def baixar(url, destino, abrir=urllib.request.urlopen, dormir=time.sleep):
    """Guarda o arquivo em disco. Recusa ou queda: espera cada vez mais e, se continuar, para a coleta."""
    for espera in (30, 90, 240, None):
        try:
            with abrir(url, timeout=120) as r, open(destino, "wb") as f:
                while pedaco := r.read(1 << 20):
                    f.write(pedaco)
            dormir(PAUSA)
            return destino
        except OSError as e:
            if isinstance(e, urllib.error.HTTPError) and e.code == 404:
                return None
            if espera is None:
                raise Parar(f"{url.rsplit('/', 1)[-1]}: {e}")
            dormir(espera)


def dias(recursos, ano):
    """{"20241010": {"lista": (url, versão), "textos": (url, versão)}}. Com o mesmo dia repetido no portal, vale o mais novo."""
    r = {}
    for x in sorted(recursos, key=lambda x: x.get("created") or ""):
        m = re.fullmatch(r"(metadados)?(\d{6}(?:\d\d)?)(?:\.json|\.zip)?", x.get("name") or "")
        if m and m[2].startswith(str(ano)) and (x.get("format") or "").upper() != "CSV":
            r.setdefault(m[2], {})["lista" if m[1] else "textos"] = (x["url"], x.get("last_modified") or "")
    return r


def ler_dia(pasta, arqs):
    """[(dados, texto ou None)] dos acórdãos do dia, cada um uma vez."""
    lista = baixar(arqs["lista"][0], os.path.join(pasta, "lista.json")) if "lista" in arqs else None
    if not lista:
        return None
    with open(lista, encoding="utf-8") as f:
        acordaos = {str(campo(x, "SeqDocumento", "seqDocumento")): x for x in json.load(f) if e_acordao(x)}
    if not acordaos:
        return []
    zipado = baixar(arqs["textos"][0], os.path.join(pasta, "textos.zip")) if "textos" in arqs else None
    textos = {}
    if zipado and zipfile.is_zipfile(zipado):
        with zipfile.ZipFile(zipado) as z:
            for n in z.namelist():
                i = os.path.basename(n).removesuffix(".txt")
                if i in acordaos:
                    b = z.read(n)
                    try:
                        textos[i] = b.decode("utf-8")
                    except UnicodeDecodeError:
                        textos[i] = b.decode("cp1252", "replace")
    return [(x, textos.get(i)) for i, x in acordaos.items()]


def gravar_dia(con, dia, versao, itens, espelhos):
    motivos, gravados = collections.Counter(), 0
    for x, texto in itens:
        if texto is None:
            motivos["sem texto no arquivo do tribunal"] += 1
            continue
        reg, motivo = converter(x, texto, espelhos.turma)
        if not reg:
            motivos[motivo] += 1
        elif espelhos.tem(reg["link"], reg["publicado"], reg["ementa"]):
            motivos["já veio pelos espelhos"] += 1
        elif base.gravar(con, reg):
            gravados += 1
        else:
            motivos["repetido"] += 1
    con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", ("integras/" + dia, versao, len(itens)))
    con.execute("DELETE FROM fora WHERE chave=?", ("integras/" + dia,))
    con.executemany("INSERT INTO fora VALUES(?,?,?)", [("integras/" + dia, m, n) for m, n in motivos.items()])
    con.commit()
    print(dia, len(itens), gravados, dict(motivos), flush=True)
    return gravados


def tirar_repetidos(con, espelhos):
    """O espelho de um acórdão que já estava aqui chegou depois: fica só o de lá."""
    fora = [(u,) for u, l, p, e in con.execute("SELECT uid, link, publicado, ementa FROM acordaos") if espelhos.tem(l, p, e)]
    con.executemany("DELETE FROM acordaos WHERE uid=?", fora)
    con.commit()
    return len(fora)


def por_ler(achados, con):
    """Do dia mais novo ao mais antigo: os nunca lidos e os que vieram incompletos e o tribunal já trocou."""
    feitos = dict(con.execute("SELECT chave, versao FROM arquivos"))
    faltosos = {r[0] for r in con.execute("SELECT chave FROM fora WHERE motivo LIKE 'sem texto%'")}
    fila = []
    for dia in sorted(achados, key=lambda d: d.ljust(8, "9"), reverse=True):
        a, k = achados[dia], "integras/" + dia
        versao = f"{a.get('lista', ('', ''))[1]}|{a.get('textos', ('', ''))[1]}#{LEITOR}"
        if k not in feitos or not feitos[k].endswith(f"#{LEITOR}") or (k in faltosos and feitos[k] != versao):
            fila.append((dia, versao))
    return fila


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--ano", type=int, required=True)
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--dia", help="lê só este dia (AAAAMMDD)")
    a.add_argument("--base")
    a.add_argument("--espelhos", default="dados/bases/STJ.sqlite")
    a = a.parse_args()
    inicio, corte = time.time(), base.corte()
    con = base.abrir(a.base or f"dados/bases/STJ-integras-{a.ano}.sqlite")
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    espelhos = Espelhos(a.espelhos, a.ano)
    aviso = None
    with tempfile.TemporaryDirectory() as pasta:
        try:
            with open(baixar(CONJUNTO, os.path.join(pasta, "conjunto.json")), encoding="utf-8") as f:
                achados = dias(json.load(f)["result"]["resources"], a.ano)
            fila = [(d, v) for d, v in por_ler(achados, con) if not a.dia or d == a.dia]
            while fila and time.time() - inicio < a.horas * 3600:
                dia, versao = fila[0]
                itens = ler_dia(pasta, achados[dia])
                if itens is not None:
                    gravar_dia(con, dia, versao, itens, espelhos)
                fila.pop(0)
        except Parar as e:
            aviso, fila = str(e), [None]
    print(f"{tirar_repetidos(con, espelhos)} saíram porque o espelho chegou")
    con.execute("DELETE FROM acordaos WHERE coalesce(nullif(julgado,''),publicado) < ?", (corte,))
    con.commit()
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    print(f"STJ-integras-{a.ano}: {n} acórdãos na base, {len(fila)} dias por ler." + (f" PAROU: {aviso}" if aviso else ""))
    for m, q in con.execute("SELECT motivo, sum(n) FROM fora GROUP BY 1 ORDER BY 2 DESC"):
        print(f"  {m}: {q}")
    return 3 if aviso else 0 if fila else 4


if __name__ == "__main__":
    sys.exit(main())
