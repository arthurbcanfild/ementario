"""Índices da calculadora, da API aberta do Banco Central. Uma consulta por série; não passa por site de tribunal.
Se o Banco Central não responder ou devolver algo estranho, fica o arquivo que já existe."""
import json, sys, urllib.request
from datetime import date
from pathlib import Path

ARQUIVO = Path(__file__).resolve().parent.parent / "site" / "indices.json"
SERIES = {"INPC": 188, "IPCA": 433, "IPCAE": 10764, "IGPM": 189, "SELIC": 4390, "LEGAL": 29543, "SALARIO": 1619}
INICIO = {"LEGAL": "2024-08", "SALARIO": "2000-01"}  # salário mínimo: em reais, não em %


def arrumar(sigla, linhas, casas=6, de=None, teto=15):
    """[{data: 01/07/1995, valor: 2.46}] -> {de: 1995-07, taxas: [2.46]}. Recusa buraco no meio, mês repetido e taxa absurda."""
    meses = [(x["data"][6:] + "-" + x["data"][3:5], round(float(x["valor"]), casas)) for x in linhas]
    de = de or INICIO.get(sigla, "1995-07")
    meses = [m for m in meses if m[0] >= de]
    if not meses or meses[0][0] != de:
        raise ValueError(f"{sigla}: não começa em {de}")
    for i, (m, v) in enumerate(meses):
        n = int(de[:4]) * 12 + int(de[5:]) - 1 + i
        if m != f"{n // 12}-{n % 12 + 1:02d}":
            raise ValueError(f"{sigla}: falta ou sobra mês perto de {m}")
        if not -5 < v < teto:
            raise ValueError(f"{sigla}: taxa estranha em {m}: {v}")
    return {"de": de, "taxas": [v for _, v in meses]}


def baixar(codigo, hoje, desde="01/07/1995"):
    url = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{codigo}/dados?formato=json&dataInicial={desde}&dataFinal={hoje:%d/%m/%Y}"
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


# Taxa média mensal de juros por tipo de crédito, para comparar com o contrato (site/juros.html): série do Banco Central e primeiro mês usado
TAXAS = Path(__file__).resolve().parent.parent / "site" / "taxas.json"
CREDITO = {n: "2011-03" for n in (25464, 25465, 25466, 25467, 25468, 25472, 25477, 25478, 25497, 25498, 25438, 25439, 25441, 25442, 25445, 25446, 25447)} | {25463: "1995-07", 25471: "2000-06", 29976: "2025-11", 29977: "2025-11"}


def atualizar(arquivo, series, trazer):
    hoje, antes = date.today(), json.loads(arquivo.read_text()) if arquivo.exists() else {}
    novo = {"atualizado": hoje.isoformat()}
    for sigla, codigo in series.items():
        try:
            novo[sigla] = trazer(sigla, codigo, hoje)
            if len(novo[sigla]["taxas"]) < len(antes.get(sigla, {}).get("taxas", [])):
                raise ValueError(f"{sigla}: veio menor que o guardado")
        except Exception as e:  # rede, formato ou valor estranho: vale o que já estava guardado
            print(f"{sigla}: {e}; fica o arquivo anterior")
            if not antes:
                return 1
            novo[sigla], novo["atualizado"] = antes[sigla], antes["atualizado"]
    arquivo.write_text(json.dumps(novo, separators=(",", ":")) + "\n")
    print(arquivo.name, "até", {s: len(novo[s]["taxas"]) for s in series})
    return 0


def main():
    a = atualizar(ARQUIVO, SERIES, lambda sigla, codigo, hoje: arrumar(sigla, baixar(codigo, hoje), teto=1e5 if sigla == "SALARIO" else 15))
    b = atualizar(TAXAS, {str(n): de for n, de in CREDITO.items()}, lambda n, de, hoje: arrumar(n, baixar(n, hoje, f"01/{de[5:]}/{de[:4]}"), 4, de, 40))
    return a or b


if __name__ == "__main__":
    sys.exit(main())
