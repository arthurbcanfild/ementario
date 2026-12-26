"""Baixa os temas repetitivos (dados abertos do STJ) e as súmulas (PDF oficial).

Uso: python3 coleta/precedentes_stj.py [saida]   (padrão dados/precedentes/STJ.json)
Precisa do pdftotext (pacote poppler-utils).
"""
import csv, datetime, io, json, os, re, subprocess, sys, tempfile, time, unicodedata, urllib.error, urllib.request

AGENTE = "ementario-coletor/0.1 (pesquisa publica de jurisprudencia)"
PACOTE = "https://dadosabertos.web.stj.jus.br/api/3/action/package_show?id=precedentes-qualificados"
SUMULAS = "https://scon.stj.jus.br/docs_internet/jurisprudencia/tematica/download/SU/Verbetes/VerbetesSTJ_asc.pdf"
TEMA = ("https://processo.stj.jus.br/repetitivos/temas_repetitivos/pesquisa.jsp?novaConsulta=true"
        "&tipo_pesquisa=T&cod_tema_inicial={0}&cod_tema_final={0}")
SUMULA = "https://scon.stj.jus.br/SCON/sumstj/toc.jsp?livre='{0}'.num.&O=JT"


def baixar(url):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENTE}), timeout=90) as r:
                return r.read()
        except OSError as e:
            if i == 3 or isinstance(e, urllib.error.HTTPError) and e.code in (401, 403, 429):  # recusou: não insiste
                raise
            time.sleep(5 * 2 ** i)


def juntar(s):
    return " ".join((s or "").split())


# Quem fica parado enquanto o STJ não decide: "todos" os processos do país, os que já estão na "segunda" instância,
# só os que chegaram ao "recurso" especial, ou "nenhum". Vazio: o texto oficial não é claro, e a página mostra só ele.
def suspende(t):
    t = "".join(c for c in unicodedata.normalize("NFD", juntar(t).lower()) if not unicodedata.combining(c))
    if not t or re.match(r"apos |em despacho|a (?:primeira|segunda|terceira) secao|a corte especial", t) or "juizados especiais da fazenda" in t:
        return ""
    if re.match(r"nao |ha determinacao de nao|determinou-se a comunicacao .{0,120}nao apliquem|considera-se necessaria a manutencao do tramite normal", t):
        return "nenhum"
    # "todos os processos nos quais tenha havido a interposição de recurso especial" são só os que já recorreram
    if re.search(r"(?:n[oa]s? qua(?:l|is)|em que) (?:tenha|haja)[^.]{0,30}(?:interposicao|inteposicao)|processos com recurso especial", t) and "tambem daqueles" not in t:
        return "recurso"
    if re.search(r"todos (?:os )?processos|processos pendentes|processos e recursos|dos processos, individuais", t) and not re.search(r"(?:apenas|somente) (?:dos|os) recursos", t):
        return "segunda" if re.search(r"em curso ja na segunda|perante o tribunal de origem", t) else "todos"
    return "recurso" if re.search(r"recursos? (?:ordinarios, )?especia", t) else ""


def ler_temas(texto):
    """CSV dos dados abertos -> só temas repetitivos e IACs, sem os cancelados.
    Desde o fim de 2026 os temas julgados pelo filtro da relevância seguem a mesma numeração, mas vêm sem o tipo preenchido."""
    saida = {}
    for r in csv.DictReader(io.StringIO(texto)):
        tipo = r["tipoPrecedente"].strip() or "Tema"
        if tipo not in ("Tema", "IAC") or r["situacao"].startswith("Cancelad") or not r["numeroPrecedente"].strip().isdigit():
            continue
        n, pendente = int(r["numeroPrecedente"]), not juntar(r["teseFirmada"])
        saida[(tipo, n)] = ({
            "tipo": tipo, "numero": n, "situacao": r["situacao"],
            "questao": juntar(r["questaoSubmetidaAJulgamento"]), "tese": juntar(r["teseFirmada"]),
            "afetado": r["dataPrimeiraAfetacao"][:10], "julgado": r["dataJulgamento"][:10], "assuntos": juntar(r["Assuntos"]),
            "link": TEMA.format(n) if tipo == "Tema" else "https://processo.stj.jus.br/repetitivos/temas_repetitivos/",
            **({} if r["tipoPrecedente"].strip() else {"relevancia": True}),
            **({"orgao": r.get("orgaoJulgador", ""), "suspende": suspende(r.get("informacoesComplementares")), "ordem": juntar(r.get("informacoesComplementares"))} if pendente else {})})
    return [saida[k] for k in sorted(saida)]


def ler_sumulas(texto):
    """Texto do PDF (pdftotext -layout) -> {numero, texto, julgado, cancelada}."""
    texto = re.sub(r"(?m)^\s*scon\.stj\.jus\.br/SCON/sumstj/\s+\d+\s*$", "", texto.replace("\f", "\n"))
    partes = re.split(r"(?m)^\W*SÚMULA (\d+)\b.*VEJA MAIS\s*$", texto)
    saida = []
    for n, corpo in zip(partes[1::2], partes[2::2]):
        corpo = juntar(corpo)
        m = re.search(r"\(\s*(?:S[ÚU]MULA\s+\d+\s*,\s*)?[^()]*?(?:SEÇÃO|SECAO|CORTE ESPECIAL)[^()]*?julgad[oa] em\s+(\d{1,2})/(\d{1,2})/(\d{4})", corpo)
        saida.append({"numero": int(n), "texto": corpo[:m.start()].strip() if m else corpo,
                      "julgado": f"{m[3]}-{int(m[2]):02}-{int(m[1]):02}" if m else "",
                      "cancelada": bool(re.search(r"(?i)\bcancelad[ao]|\bcancelou", corpo)), "link": SUMULA.format(n)})
    return saida


def main():
    destino = sys.argv[1] if len(sys.argv) > 1 else "dados/precedentes/STJ.json"
    recursos = json.loads(baixar(PACOTE))["result"]["resources"]
    url = next(r["url"] for r in recursos if r["name"].lower() == "temas.csv")
    temas = ler_temas(baixar(url).decode("utf-8-sig"))
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(baixar(SUMULAS)); f.flush()
        sumulas = ler_sumulas(subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True, check=True).stdout)
    if len(temas) < 1000 or len(sumulas) < 600:
        sys.exit(f"lista incompleta: {len(temas)} temas e {len(sumulas)} súmulas; não gravei")
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    with open(destino + ".tmp", "w", encoding="utf-8") as f:
        json.dump({"atualizado": datetime.date.today().isoformat(), "temas": temas, "sumulas": sumulas}, f, ensure_ascii=False)
    os.replace(destino + ".tmp", destino)
    print(f"{len(temas)} temas (até {max(t['numero'] for t in temas if t['tipo'] == 'Tema')}) e {len(sumulas)} súmulas (até {max(s['numero'] for s in sumulas)})")


if __name__ == "__main__":
    main()
