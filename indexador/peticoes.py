"""Monta site/peticoes/indice.json e fontes.json (o texto oficial de cada artigo e súmula que as petições citam).
Uso: python3 indexador/peticoes.py PASTA_DAS_LEIS   (HTML das leis baixado do site da Câmara, um arquivo por sigla: CDC.html, CC.html…)
As súmulas e temas vêm de dados/precedentes. Nada é digitado: o que não for achado aqui, para com erro."""
import glob, html, json, os, re, sys, zlib

LEIS = {
    "CDC": ("Código de Defesa do Consumidor (Lei 8.078/1990)", "do CDC", "https://www2.camara.leg.br/legin/fed/lei/1990/lei-8078-11-setembro-1990-365086-normaatualizada-pl.html"),
    "CC": ("Código Civil (Lei 10.406/2002)", "do Código Civil", "https://www2.camara.leg.br/legin/fed/lei/2002/lei-10406-10-janeiro-2002-432893-normaatualizada-pl.html"),
    "CPC": ("Código de Processo Civil (Lei 13.105/2015)", "do CPC", "https://www2.camara.leg.br/legin/fed/lei/2015/lei-13105-16-marco-2015-780273-normaatualizada-pl.html"),
    "JEC": ("Lei dos Juizados Especiais (Lei 9.099/1995)", "da Lei 9.099/1995", "https://www2.camara.leg.br/legin/fed/lei/1995/lei-9099-26-setembro-1995-348608-normaatualizada-pl.html"),
    "LOC": ("Lei do Inquilinato (Lei 8.245/1991)", "da Lei 8.245/1991", "https://www2.camara.leg.br/legin/fed/lei/1991/lei-8245-18-outubro-1991-322506-normaatualizada-pl.html"),
    "PLANO": ("Lei dos Planos de Saúde (Lei 9.656/1998)", "da Lei 9.656/1998", "https://www2.camara.leg.br/legin/fed/lei/1998/lei-9656-3-junho-1998-353439-normaatualizada-pl.html"),
    "CBA": ("Código Brasileiro de Aeronáutica (Lei 7.565/1986)", "do Código Brasileiro de Aeronáutica", "https://www2.camara.leg.br/legin/fed/lei/1980-1987/lei-7565-19-dezembro-1986-368177-normaatualizada-pl.html"),
    "CTB": ("Código de Trânsito Brasileiro (Lei 9.503/1997)", "do CTB", "https://www2.camara.leg.br/legin/fed/lei/1997/lei-9503-23-setembro-1997-372348-normaatualizada-pl.html"),
    "LGPD": ("Lei Geral de Proteção de Dados (Lei 13.709/2018)", "da Lei 13.709/2018", "https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html"),
    "ECA": ("Estatuto da Criança e do Adolescente (Lei 8.069/1990)", "do Estatuto da Criança e do Adolescente", "https://www2.camara.leg.br/legin/fed/lei/1990/lei-8069-13-julho-1990-372211-normaatualizada-pl.html"),
    "ALIM": ("Lei de Alimentos (Lei 5.478/1968)", "da Lei 5.478/1968", "https://www2.camara.leg.br/legin/fed/lei/1960-1969/lei-5478-25-julho-1968-358589-normaatualizada-pl.html"),
}
_texto = {}


def texto(pasta, sigla):
    if sigla not in _texto:
        b = open(f"{pasta}/{sigla}.html", "rb").read()
        try: s = b.decode("utf8")
        except UnicodeDecodeError: s = b.decode("latin1")
        s = html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(style|script).*?</\1>", " ", s, flags=re.S)))
        _texto[sigla] = re.sub(r"\s+", " ", s.replace("\u00ad", ""))
    return _texto[sigla]


def artigo(pasta, sigla, num, partes):
    """"CDC 6 VIII", "CC 206 §3 V", "CDC 42 pu": o caput e só as partes pedidas."""
    t = texto(pasta, sigla)
    n, letra = re.match(r"(\d+)(-[A-Z])?", num).groups()
    n = f"{int(n):,}".replace(",", ".")
    achados = [m.start() for m in re.finditer(rf"\bArt\. {re.escape(n)}{letra or ''}(?:º|°|o)?[.\s]", t)]
    assert achados, f"{sigla} {num}: artigo não encontrado"
    corpo = t[achados[0]:]  # o primeiro: os outros são de leis alteradas no fim do texto
    fim = re.search(r"\sArt\. \d[\d.]*(?:-[A-Z])?(?:º|°)?[.\s]|\s(?:CAPÍTULO|TÍTULO|LIVRO|SEÇÃO) [IVXLC]+\b|(?<=[.;)])\s(?:Seção|Subseção) [IVXLC]+\b", corpo[8:])
    corpo = corpo[: fim.start() + 8 if fim else 6000]
    corpo = re.sub(r"\((?:\s*(?:[\"“]?\s*(?:Caput|Artigo|Parágrafo|Inciso|Alínea)[^()]*|Vide[^()]*|Expressão[^()]*|VETADO))\)", "", corpo, flags=re.I)
    corpo = re.sub(r"\s+([,.;:])", r"\1", re.sub(r"\s+", " ", corpo)).strip()
    corpo = re.sub(r"\s(?:[IVXLC]+|[a-z])\s?[-–)]\s*;", "", corpo)  # inciso vetado, que ficou vazio
    marcas = [(m.start(), re.sub(r"[\s.º°–-]", "", m[1]).replace("Parágrafoúnico", "pu")) for m in re.finditer(r"(?<=\s)(§ ?\d+(?:º|°|o)?(?:-[A-Z])?|Parágrafo único|[IVXLC]+ ?(?=[-–] ))", corpo) if re.search(r"(?:[.;:)”]|[;,] (?:e|ou))\s*$", corpo[: m.start()])]
    ini = [i for i, _ in marcas] + [len(corpo)]
    blocos = [(marca.replace("o", "") if marca.startswith("§") else marca, corpo[ini[k]:ini[k + 1]].strip()) for k, (_, marca) in enumerate(marcas)]
    caput = corpo[: ini[0]].strip()
    if not partes:
        return corpo if len(corpo) < 900 else caput
    saida, pai = [caput], None
    for p in partes:
        alvo = p.replace("º", "")
        i0 = 0
        if alvo.startswith("§") or alvo == "pu": pai = alvo
        elif pai: i0 = [m for m, _ in blocos].index(pai) + 1
        achou = next((b for m, b in blocos[i0:] if m == alvo), None)
        assert achou, f"{sigla} {num} {p}: parte não encontrada em {[m for m, _ in blocos]}"
        saida.append(achou)
    return " (...) ".join(saida)


def precedente(chave):
    """"STJ S130" (súmula), "STJ T210" (repetitivo), "STF RG1046" (repercussão geral), "STF SV7" (súmula vinculante)."""
    corte, ref = chave.split(" ")
    tipo, numero = re.match(r"([A-Z]+)(\d+)", ref).groups()
    L = json.load(open(f"dados/precedentes/{corte}.json"))
    lista = L["sumulas"] if tipo == "S" else L.get("temas") or L["itens"]
    x = next((x for x in lista if str(x["numero"]) == numero and (tipo == "S" or x["tipo"] == {"T": "Tema"}.get(tipo, tipo))), None)
    assert x, f"{chave}: não está na lista oficial"
    assert not x.get("cancelada"), f"{chave}: cancelada"
    tese = (x.get("tese") or x.get("texto") or "").strip()
    assert tese, f"{chave}: sem tese publicada"
    assert not re.search(r"cancelad|afetad|em julgamento", x.get("situacao") or "", re.I), f"{chave}: {x['situacao']}"
    mil = f"{int(numero):,}".replace(",", ".")
    nome = {"S": f"Súmula {numero} do {corte}", "SV": f"Súmula Vinculante {numero} do STF"}.get(tipo, f"Tema {mil} do {corte}")
    return {"nome": nome, "texto": tese, "link": x.get("link", "")}


def comuns():
    """As leis que toda petição pode citar estão declaradas em site/nucleo/peticao.js."""
    js = open("site/nucleo/peticao.js").read()
    return json.loads(re.search(r"FONTES_COMUNS = (\[[^\]]+\])", js)[1])


def main(pasta):
    chaves, indice = set(comuns()), []
    for f in sorted(glob.glob("site/peticoes/*.json")):
        d = json.load(open(f))
        if "slug" not in d: continue
        indice.append({k: d[k] for k in ("slug", "titulo", "area", "frase")} | {"autor": d["autor"]["quem"], "reu": d["reu"]["quem"]} | ({"tema": d["tema"]} if "tema" in d else {}))
        for lado in ("autor", "reu"):
            for a in d[lado]["argumentos"]: chaves |= set(a["fontes"])
    saida, erros = {}, []
    for c in sorted(chaves):
        sigla, *resto = c.split(" ")
        try:
            if sigla not in LEIS:
                saida[c] = precedente(c); continue
            nome, de, link = LEIS[sigla]
            partes = ["parágrafo único" if p == "pu" else re.sub(r"^§(\d)$", r"§ \1º", p) if len(p) == 2 else p.replace("§", "§ ") for p in resto[1:]]
            n = f"{int(resto[0]):,}".replace(",", ".") if resto[0].isdigit() else resto[0]
            saida[c] = {"nome": f"Art. {n}{'º' if resto[0].isdigit() and int(resto[0]) < 10 else ''}{''.join(', ' + p for p in partes)} {de}", "lei": nome, "texto": artigo(pasta, sigla, resto[0], resto[1:]), "link": link}
        except AssertionError as e: erros.append(str(e))
    if erros: sys.exit("\n".join(erros))
    indice.sort(key=lambda x: (x["area"], x["titulo"]))
    json.dump(saida, open("site/peticoes/fontes.json", "w"), ensure_ascii=False, indent=1)
    json.dump(indice, open("site/peticoes/indice.json", "w"), ensure_ascii=False, indent=1)
    print(len(indice), "modelos,", len(saida), "leis e súmulas")


def ler_tema(pasta, slug):
    """A página pronta de um tema, compactada (.bin) ou em .json."""
    if os.path.exists(f"{pasta}/{slug}.bin"):
        return json.loads(zlib.decompress(open(f"{pasta}/{slug}.bin", "rb").read(), -15))
    return json.load(open(f"{pasta}/{slug}.json", encoding="utf-8"))


def conferir_trechos(pasta):
    """Cada trecho citado precisa estar, letra por letra, na ementa publicada em entendimentos/<slug>.json."""
    junto, ruins, total = (lambda t: re.sub(r"\s+", " ", t).strip()), 0, 0
    for f in sorted(glob.glob("site/peticoes/*.json")):
        nome = f.rsplit("/", 1)[-1]
        if nome in ("indice.json", "fontes.json"): continue
        m = json.load(open(f, encoding="utf-8")); ementas = {d["uid"]: junto(d["ementa"]) for d in ler_tema(pasta, m.get("tema", m["slug"]))["docs"]}
        for lado in ("autor", "reu"):
            for a in m[lado]["argumentos"]:
                for uid, t in a["trechos"].items():
                    total += 1
                    if any(junto(x) not in ementas.get(uid, "") for x in t.split("[...]")): ruins += 1; print(f"{m['slug']}, {lado}, {a['id']}: trecho de {uid} não está na ementa")
    print(f"{total} trechos conferidos, {ruins} fora da ementa"); return ruins


if __name__ == "__main__":
    if sys.argv[1] == "--trechos": sys.exit(1 if conferir_trechos(sys.argv[2]) else 0)
    if len(sys.argv) == 2: main(sys.argv[1])
    for c in sys.argv[2:]:  # python3 indexador/peticoes.py PASTA "CDC 14 §3 II" "STJ S130": só mostra o texto oficial
        try: print(c, "|", artigo(sys.argv[1], *c.split(" ")[:2], c.split(" ")[2:]) if c.split(" ")[0] in LEIS else precedente(c)["texto"])
        except AssertionError as e: print("ERRO", e)
