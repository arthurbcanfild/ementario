"""Baixa os temas repetitivos (dados abertos do STJ) e as súmulas (PDF oficial).

Uso: python3 coleta/precedentes_stj.py [saida]   (padrão dados/precedentes/STJ.json)
Precisa do pdftotext (pacote poppler-utils).
"""
import csv, datetime, io, json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.request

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


def ler_temas(texto):
    """CSV dos dados abertos -> só temas repetitivos e IACs, sem os cancelados."""
    saida = []
    for r in csv.DictReader(io.StringIO(texto)):
        if r["tipoPrecedente"] not in ("Tema", "IAC") or r["situacao"].startswith("Cancelad"):
            continue
        n = int(r["numeroPrecedente"])
        saida.append({
            "tipo": r["tipoPrecedente"], "numero": n, "situacao": r["situacao"],
            "questao": juntar(r["questaoSubmetidaAJulgamento"]), "tese": juntar(r["teseFirmada"]),
            "afetado": r["dataPrimeiraAfetacao"][:10], "julgado": r["dataJulgamento"][:10], "assuntos": juntar(r["Assuntos"]),
            "link": TEMA.format(n) if r["tipoPrecedente"] == "Tema" else "https://processo.stj.jus.br/repetitivos/temas_repetitivos/"})
    return sorted(saida, key=lambda t: (t["tipo"], t["numero"]))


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
