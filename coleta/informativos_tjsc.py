"""Decisões novas do TJSC pelos Informativos da Jurisprudência Catarinense.

O portal antigo parou em 08/10/2025 e o novo tem captcha. Todo mês, porém, o próprio
tribunal publica um PDF aberto com decisões escolhidas, com a ementa inteira. É uma
seleção pequena, não a produção toda do tribunal.

Uso: python3 coleta/informativos_tjsc.py dados/bases/TJSC.sqlite
"""
import collections
import html
import re
import subprocess
import sys
import time
import urllib.request

import base
import regras
import regras_tj
import tjsc

LISTA = "https://www.tjsc.jus.br/web/jurisprudencia/informativos-lista"
PRIMEIRO = 155        # a edição de setembro de 2025 ainda traz decisões de antes da parada do portal
PAUSA = 1.0
ESQUEMA = "i1"        # mudou a leitura do PDF: lê de novo todas as edições

NUM = r"\d{7}- ?\d\d\. ?\d{4}\. ?8\. ?24\. ?\d{4}"
DATA = r"(\d\d)/(\d\d)/(\d{4})"
# até a edição 166: "Processo: 5000000-00.2026.8.24.0000 (Acórdão). Relator: Des. X. Origem: ... Classe: Apelação."
_FIM_A = (r"Processo: ?(?P<na>" + NUM + r") ?\((?P<tipo>[^)]{4,40})\)[. ]*(?:Relatora?|Ju[ií]za?)[^:]{0,25}: ?(?:Relatora? p[^:]{0,25}: ?)?(?P<ra>.{3,90}?)[.,]? ?Origem: ?.{2,120}?\. ?"
          r"[ÓO]rg[ãa]o Julgador: ?(?P<oa>.{3,110}?)\.? ?Data d[eo] Julgamento: ?(?P<da>\d\d/\d\d/\d{4})[^.]{0,90}\. ?C? ?Classe: ?(?P<ca>[^.]{2,90}?)"
          r"(?:\.|(?= \d{1,3}\. )|(?= (?:C[âa]maras?|Grupo|Primeiro|Segundo|Turmas?|Senten[çc]as|Decis[õo]es) ))")
# da 167 em diante: "(TJSC, ApCiv 5000000-00.2026.8.24.0000, 4ª Câmara de Direito Civil, Relator Des. X, julgado em 01/02/2026)"
_FIM_B = (r"\(TJSC, ?(?P<cb>[^(),]{2,60}?) (?P<nb>" + NUM + r"), ?(?P<ob>[^(),]{3,110}), ?Relatora?(?: (?:para|p/) ?(?:o )?Ac[óo]rd[ãa]o)? ?"
          r"(?P<rb>[^(),]{3,90}), ?(?:julgad[oa] em|(?P<de>D\. ?E\.)) ?(?P<db>\d\d/\d\d/\d{4})\)")
FIM = re.compile(_FIM_A + "|" + _FIM_B)
PROXIMA = re.compile(r"[\s.)]*([^.]{0,160}?)\b(\d{1,3})\. ?(?=[A-ZÀ-Ü\"“'‘(\[])")

SIGLAS = {
    "ApCiv": "Apelação", "AC": "Apelação", "Apelação Cível": "Apelação", "ApCrim": "Apelação Criminal", "ACR": "Apelação Criminal",
    "AI": "Agravo de Instrumento", "AgExPe": "Agravo de Execução Penal", "Agravo em Execução Penal": "Agravo de Execução Penal",
    "Agravo em Execução": "Agravo de Execução Penal", "RevCrim": "Revisão Criminal", "AR": "Ação Rescisória", "HCCrim": "Habeas Corpus Criminal",
    "HCCiv": "Habeas Corpus Cível", "Habeas Corpus": "Habeas Corpus Criminal", "RSE": "Recurso em Sentido Estrito",
    "ApelRemNec": "Apelação / Remessa Necessária", "RemNecCiv": "Remessa Necessária Cível", "MSCiv": "Mandado de Segurança Cível",
    "MSCrim": "Mandado de Segurança Criminal", "CCCiv": "Conflito de Competência Cível", "Conflito de Competência": "Conflito de Competência Cível",
    "EIfNU": "Embargos Infringentes e de Nulidade", "ADI": "Direta de Inconstitucionalidade", "Ação Direta de Inconstitucionalidade": "Direta de Inconstitucionalidade",
    "IRDR": "Incidente de Resolução de Demandas Repetitivas", "IRDR - Incidente de Resolução de Demandas Repetitivas": "Incidente de Resolução de Demandas Repetitivas",
    "IAC": "Incidente de Assunção de Competência", "IAC - Incidente de Assunção de Competência": "Incidente de Assunção de Competência"}
ORDINAIS = "Primeira Segunda Terceira Quarta Quinta Sexta Sétima Oitava Nona Décima".split()
# Assuntos que correm em segredo por lei (CPC, art. 189, II; ECA; CP, art. 234-B). O PDF não diz se há segredo; na dúvida, fica de fora.
SEGREDO = re.compile(
    r"(?i)segredo de justi[çc]a|\balimentos\b|alimentante|alimentando|\bguarda\b(?! (?:municipal|civil|de ve[íi]culo|d[eo]s? bens|de arma|e dep[óo]sito))|div[óo]rcio|uni[ãa]o est[áa]vel|separa[çc][ãa]o judicial"
    r"|paternidade|maternidade socio|filia[çc][ãa]o socio|poder familiar|ado[çc][ãa]o (?:de |da |do )?(?:crian|menor|adolesc)|conviv[êe]ncia (?:familiar|materna|paterna|av[óo])|\binterdi[çc][ãa]o (?:d[aeo] pessoa|civil)|\bcuratela"
    r"|ato infracional|medida s[óo]cio-?educativa|acolhimento institucional|estupro|vulner[áa]vel \(|importuna[çc][ãa]o sexual|crimes? sexua|ass[ée]dio sexual|dignidade sexual|explora[çc][ãa]o sexual|pornogr")


def baixar(url):
    for espera in (5, 20, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": tjsc.AGENTE}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429) or espera is None:
                raise
        except OSError:
            if espera is None:
                raise
        time.sleep(espera)


def edicoes(ler=baixar):
    """{número: endereço do PDF}, da lista oficial, até chegar à edição PRIMEIRO."""
    achadas, url, pagina = {}, LISTA, 1
    while url and pagina <= 20:
        s = ler(url).decode("utf-8", "replace")
        links = [(html.unescape(h), regras.juntar(html.unescape(re.sub(r"<[^>]+>", " ", t)))) for h, t in re.findall(r'(?s)<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', s)]
        novas = {int(m[1]): h.split("?")[0] for h, t in links if "/documents/" in h and (m := re.search(r"(?i)informativo da jurisprud.ncia n\. ?(\d+)", t))}
        for n, h in novas.items():
            achadas.setdefault(n, h)
        pagina += 1
        url = next((h for h, t in links if re.fullmatch(rf"(?:P[áa]gina ?)?{pagina}", t) and "_cur=" in h), None)
        if not novas or min(novas) <= PRIMEIRO:
            break
        time.sleep(PAUSA)
    return {n: h for n, h in achadas.items() if n >= PRIMEIRO}


_PRONOME = re.compile(r"(?:se|lo|la|los|las|lhe|lhes|me|nos|a|o|as|os|á|ão)\b")


# palavra composta que quebrou no hífen: o hífen fica
_COMPOSTA = re.compile(r"(?i)(?:^|[\s(\"“])(?:pr[ée]|p[óo]s|ex|vice|n[ãa]o|auto|s[óo]cio|bem|mal|m[áa]|decreto|sal[áa]rio|seguro|aux[íi]lio|vale|licen[çc]a|guarda|m[ãa]o|meia|cheque|carta"
                       r"|causa|contra|anti|inter|infra|extra|super|sub|rec[ée]m|al[ée]m|sem|m[ée]dico|t[ée]cnico|jur[íi]dico|pol[íi]tico|econ[ôo]mico|f[áa]tico|hora|ponto|abaixo|boa|conta|obra|valor|quebra|estado|ju[íi]z|mat[ée]ria|segunda|ter[çc]a|quarta|quinta|sexta)- $")


def corrido(paginas):
    """Junta as linhas do PDF. Devolve o texto e onde começa cada página."""
    partes, tam, inicios = [""], 0, []
    for p in paginas:
        inicios.append(tam)
        for linha in p.split("\n"):
            linha = re.sub(r"\s+", " ", linha).strip()
            if not linha or linha == "Início" or linha.isdigit():
                continue
            antes = partes[-1]
            if (re.search(r"[a-zà-ÿ]- $", antes) and re.match(r"[a-zà-ÿ]", linha) or re.search(r"[A-ZÀ-Ü]{2}- $", antes) and re.match(r"[A-ZÀ-Ü]{2}", linha)) \
                    and not _PRONOME.match(linha.lower()) and not _COMPOSTA.search(antes[-30:]):
                partes[-1] = antes[:-2]     # "adquiren-" + "tes"
            elif re.search(r"\S- $", antes):
                partes[-1] = antes[:-1]     # número de processo ou "aplica-" + "se"
            tam += len(partes[-1]) - len(antes) + len(linha) + 1
            partes.append(linha + " ")
    return "".join(partes), inicios


def separar(paginas):
    """Devolve ([(ordem, página, ementa, fim da ementa)], quantas decisões o informativo anuncia, trechos que não deu para separar)."""
    t, inicios = corrido(paginas)
    marcas = [m.end() for m in re.finditer(r"II ?[–-] ?DECIS[ÕO]ES", t)]
    if not marcas:
        return [], 0, 0
    # as sumas do começo são numeradas 1, 2, 3...: dizem quantas decisões o informativo traz
    anunciadas, pos = 0, t.find("SUMAS")
    while m := re.compile(rf"\b{anunciadas + 1}\. ?(?=[A-ZÀ-Ü\"“])").search(t, pos, marcas[-1]):
        anunciadas, pos = anunciadas + 1, m.end()
    achadas, perdidas, n = [], 0, 1
    m1 = re.compile(r"[^.]{0,160}?\b1\. ?").match(t, marcas[-1])
    ini = m1.end() if m1 else marcas[-1]
    for m in FIM.finditer(t, ini):
        if m.start() < ini:
            continue
        prox = PROXIMA.match(t, m.end())
        ultima = not re.search(r"\S.{400}", t[m.end():])
        if not ultima and not (prox and n < int(prox[2]) <= n + 5):
            continue  # acórdão citado dentro de outra ementa
        seguinte = n + 1 if ultima else int(prox[2])
        if seguinte == n + 1:
            pagina = sum(i <= ini for i in inicios)
            achadas.append((n, pagina, t[ini:m.start()].strip(), m))
        else:
            perdidas += seguinte - n
        n, ini = seguinte, m.end() if ultima else prox.end()
    return achadas, anunciadas, perdidas


def orgao_por_extenso(s):
    s = re.sub(r"\b(10|[1-9]) ?[ªa]\b", lambda m: ORDINAIS[int(m[1]) - 1], regras.juntar(s))
    return re.sub(r"C[âa]mara de Direito Criminal", "Câmara Criminal", s)


def converter(numero, url, item, relatores):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ordem, pagina, ementa, m = item
    g = m.groupdict()
    if g["tipo"] and not re.match(r"(?i)ac[óo]rd[ãa]o", g["tipo"]):
        return None, "não é acórdão"
    orgao, sigla = orgao_por_extenso(g["oa"] or g["ob"]), regras.juntar(g["ca"] or g["cb"])
    if not re.search(r"(?i)c[âa]mara|[óo]rg[ãa]o especial|grupo de|se[çc][ãa]o criminal", orgao) or re.search(r"(?i)turma|vice-presid", orgao):
        return None, "fora das câmaras"
    if g["de"]:
        return None, "sem a data do julgamento"  # traz só a data do Diário Eletrônico
    ementa = regras.sem_rotulo(re.sub(r"^EMENTA ?[:.–-] ?", "", ementa))
    if len(ementa) < 60:
        return None, "sem dados"
    if SEGREDO.search(ementa):
        return None, "segredo"
    processo = re.sub(r"\s", "", g["na"] or g["nb"])
    dia, mes, ano = re.fullmatch(DATA, g["da"] or g["db"]).groups()
    relator = re.sub(r"^(?:Relatora? )?(?:Des(?:embargador)?a?\b\.?|Ju[ií]za?\b(?: de Direito(?: de (?:Segundo|2º) Grau)?)?|Dra?\.)\s*", "", regras.juntar(g["ra"] or g["rb"]))
    relator = relatores.get(regras.sem_acento(relator).lower(), tjsc.nome_relator(relator))
    regras.registrar_julgadores([relator])
    classe = SIGLAS.get(sigla) or tjsc._titulo(sigla)
    julgado, nome = f"{ano}-{mes}-{dia}", f"{classe} {processo}"
    return dict(uid="TJSC-inf" + re.sub(r"\D", "", processo) + ano + mes + dia, chave=base.chave("TJSC", nome, julgado, ementa), tribunal="TJSC",
                processo=nome, classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=None,
                ementa=regras_tj.esconder(ementa), decisao=None, materia=regras_tj.materia(ementa, orgao, classe, tjsc.competencia(orgao)),
                resultado=regras_tj.resultado(ementa), link=f"{url}#page={pagina}", fonte=f"Informativo da Jurisprudência Catarinense n. {numero}"), None


def ler_pdf(dados):
    r = subprocess.run(["pdftotext", "-layout", "-", "-"], input=dados, capture_output=True, check=True)
    return r.stdout.decode("utf-8", "replace").rstrip("\f").split("\f")


def main(arquivo):
    con = base.abrir(arquivo)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    relatores = {regras.sem_acento(r).lower(): r for (r,) in con.execute("SELECT DISTINCT relator FROM acordaos")}
    regras.registrar_julgadores(relatores.values())
    lista = edicoes()
    if not lista:
        raise SystemExit("a lista de informativos do TJSC veio vazia; a página pode ter mudado")
    for numero, url in sorted(lista.items()):
        chave, versao = f"informativo-{numero}", base.versao(f"{ESQUEMA}t{regras_tj.VERSAO}:{url}")
        if con.execute("SELECT 1 FROM arquivos WHERE chave=? AND versao=?", (chave, versao)).fetchone():
            continue
        itens, anunciadas, perdidas = separar(ler_pdf(baixar(url)))
        # se a separação falhar, é melhor não gravar nada do que gravar ementa trocada
        if not itens or len(itens) < 0.8 * anunciadas:
            print(f"::warning::Informativo {numero}: separei {len(itens)} de {anunciadas} decisões; não gravei nada.")
            continue
        novas, motivos = 0, collections.Counter({"não separadas": perdidas} if perdidas else {})
        for item in itens:
            reg, motivo = converter(numero, url, item, relatores)
            if reg and con.execute("SELECT 1 FROM acordaos WHERE tribunal='TJSC' AND julgado=? AND processo LIKE ? AND uid<>?",
                                   (reg["julgado"], "% " + reg["processo"].split()[-1], reg["uid"])).fetchone():
                reg, motivo = None, "já estava na base"
            if reg and base.gravar(con, reg):
                novas += 1
            else:
                motivos[motivo or "repetida ou removida"] += 1
        con.execute("DELETE FROM fora WHERE chave=?", (chave,))
        con.executemany("INSERT INTO fora VALUES(?,?,?)", [(chave, k, n) for k, n in motivos.items()])
        con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", (chave, versao, len(itens)))
        con.commit()
        print(f"informativo {numero}: {len(itens)} de {anunciadas} decisões lidas, {novas} gravadas; fora: {dict(motivos)}")
        time.sleep(PAUSA)
    n, ate = con.execute("SELECT count(*), max(julgado) FROM acordaos WHERE fonte LIKE 'Informativo%'").fetchone()
    print(f"{n} acórdãos dos informativos na base, até {ate}")


if __name__ == "__main__":
    main(sys.argv[1])
