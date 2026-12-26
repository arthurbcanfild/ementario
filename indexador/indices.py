"""Índices da calculadora, da API aberta do Banco Central. Uma consulta por série; não passa por site de tribunal.
Se o Banco Central não responder ou devolver algo estranho, fica o arquivo que já existe."""
import json, sys, urllib.request
from datetime import date
from pathlib import Path

ARQUIVO = Path(__file__).resolve().parent.parent / "site" / "indices.json"
SERIES = {"INPC": 188, "IPCA": 433, "IPCAE": 10764, "IGPM": 189, "SELIC": 4390, "LEGAL": 29543}
INICIO = {"LEGAL": "2024-08"}


def arrumar(sigla, linhas, casas=6):
    """[{data: 01/07/1995, valor: 2.46}] -> {de: 1995-07, taxas: [2.46]}. Recusa buraco no meio, mês repetido e taxa absurda."""
    meses = [(x["data"][6:] + "-" + x["data"][3:5], round(float(x["valor"]), casas)) for x in linhas]
    de = INICIO.get(sigla, "1995-07")
    meses = [m for m in meses if m[0] >= de]
    if not meses or meses[0][0] != de:
        raise ValueError(f"{sigla}: não começa em {de}")
    for i, (m, v) in enumerate(meses):
        n = int(de[:4]) * 12 + int(de[5:]) - 1 + i
        if m != f"{n // 12}-{n % 12 + 1:02d}":
            raise ValueError(f"{sigla}: falta ou sobra mês perto de {m}")
        if not -5 < v < 15:
            raise ValueError(f"{sigla}: taxa estranha em {m}: {v}")
    return {"de": de, "taxas": [v for _, v in meses]}


def baixar(codigo, hoje):
    url = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados?formato=json&dataInicial=01/07/1995&dataFinal={hoje:%d/%m/%Y}"
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


def main():
    hoje, antes = date.today(), json.loads(ARQUIVO.read_text()) if ARQUIVO.exists() else {}
    novo = {"atualizado": hoje.isoformat()}
    for sigla, codigo in SERIES.items():
        try:
            novo[sigla] = arrumar(sigla, baixar(codigo, hoje))
            if len(novo[sigla]["taxas"]) < len(antes.get(sigla, {}).get("taxas", [])):
                raise ValueError(f"{sigla}: veio menor que o guardado")
        except Exception as e:  # rede, formato ou valor estranho: vale o que já estava guardado
            print(f"{sigla}: {e}; fica o arquivo anterior")
            if not antes:
                return 1
            novo[sigla], novo["atualizado"] = antes[sigla], antes["atualizado"]
    ARQUIVO.write_text(json.dumps(novo, separators=(",", ":")) + "\n")
    print("índices até", {s: len(novo[s]["taxas"]) for s in SERIES})
    return 0


if __name__ == "__main__":
    sys.exit(main())
