"""Monta coleta/orientacoes.json: o que não é decisão de tribunal nem enunciado do CJF, só com o que os temas usam.

Uso: python3 coleta/orientacoes.py          baixa as fontes e guarda os itens citados em "orientacoes", em temas/temas.json

Fontes: enunciados das Jornadas de Direito da Saúde (CNJ), do Fórum Nacional do Superendividamento (página do CNJ) e súmulas do Procon-SP.
São quatro páginas públicas, uma de cada vez. Quando sair uma lista nova, troque o endereço em FONTES e rode de novo.
"""
import datetime, html, json, pathlib, re, subprocess, time, urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
FONTES = {
    "cnj-saude": {"nome": "Enunciado {} das Jornadas de Direito da Saúde do CNJ", "de": "Conselho Nacional de Justiça (saúde)",
                  "link": "https://www.cnj.jus.br/wp-content/uploads/2026/07/enunciados-sobre-direito-da-saude-viii-jornada-junho-2026-atualizado.pdf"},
    "fonasuper": {"nome": "Enunciado {} do Fórum Nacional do Superendividamento", "de": "Fórum Nacional do Superendividamento",
                  "link": "https://www.cnj.jus.br/programas-e-acoes/conciliacao-e-mediacao/superendividamento-enunciados-fonasuper/"},
    "procon-sp": {"nome": "Súmula {} do Procon-SP", "de": "Procon-SP", "link": "https://www.procon.sp.gov.br/sumula-vinculante-no-3/"},
}
limpo = lambda s: re.sub(r"\s+", " ", s).strip()


def baixar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; ementario)"}), timeout=60) as r:
        return r.read()


def texto_da_pagina(s):
    s = re.sub(r"(?s)<(script|style)\b.*?</\1>", " ", s)
    return html.unescape(re.sub(r"<[^>]*>", " ", re.sub(r"<(?:br|/p|/li|/h\d|/div)[^>]*>", "\n", s)))


def saude(texto):
    """Cada enunciado, sem a nota de quando foi aprovado ou mudado; o revogado sai marcado."""
    p, itens = re.split(r"(?m)^\s*ENUNCIAN?DO N[ºo°.]*\s*(\d+)\s*", texto), {}
    for n, x in zip(p[1::2], p[2::2]):
        x = limpo(re.sub(r"-\s*\n\s*", "-", x)); x = re.split(r"\s(?:ENUNCIADOS SOBRE|DIREITO DA SAÚDE)\b", x)[0]
        quando = re.search(r"\((?:Reda[çc][ãa]o|Aprovad)[^()]*?(\d{1,2})[/.](\d{1,2})[/.](\d{4})\)\.?\s*$", x)
        itens[n] = {"texto": "" if re.search(r"(?i)\brevogad[oa]\b", x) else limpo(re.sub(r"\((?:Reda[çc][ãa]o|Aprovad)[^()]*\)\.?\s*$", "", x)).rstrip(".") + ".", **({"de": f"{quando[3]}-{int(quando[2]):02}-{int(quando[1]):02}"} if quando else {})}
    return itens


def superendividamento(texto):
    l, itens = [limpo(x) for x in texto.split("\n") if limpo(x)], {}
    for x in l:
        m = re.match(r"Enunciado (\d+)\s*[—–-]\s*(.+)$", x)
        if m: n = m[1]; itens[n] = {"texto": ""}
        elif x.startswith("Notícias relacionadas"): break
        elif itens: itens[n]["texto"] = limpo(itens[n]["texto"] + " " + x)
    return itens


def procon(texto):
    m = re.search(r"SÚMULA VINCULANTE PROCON/SP Nº 0?(\d+)\s*–.*?CASO\s+CONCRETO\.(.*?)São Paulo,", texto, re.S)
    return {m[1]: {"texto": limpo(m[2])}}


def main():
    usados = {}
    for t in json.loads((RAIZ / "temas/temas.json").read_text("utf-8")):
        for f, l in t.get("orientacoes", {}).items(): usados.setdefault(f, set()).update(map(str, l))
    saida = {}
    for f, d in FONTES.items():
        b = baixar(d["link"]); time.sleep(2)
        if f == "cnj-saude": itens = saude(subprocess.run(["pdftotext", "-raw", "-", "-"], input=b, capture_output=True, check=True).stdout.decode())
        else: itens = (superendividamento if f == "fonasuper" else procon)(texto_da_pagina(b.decode("utf-8")))
        saida[f] = {**d, "atualizado": datetime.date.today().isoformat(), "itens": {n: itens[n] for n in sorted(usados.get(f, ()), key=int)}}
        print(f"{f}: {len(itens)} na lista, {len(saida[f]['itens'])} usados")
    (RAIZ / "coleta/orientacoes.json").write_text(json.dumps(saida, ensure_ascii=False, indent=1) + "\n", "utf-8")


if __name__ == "__main__":
    main()
