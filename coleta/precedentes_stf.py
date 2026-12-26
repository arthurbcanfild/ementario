"""Baixa as teses do STF no Banco Nacional de Precedentes do CNJ (consulta pública).

O site do STF recusa o nosso coletor; o banco do CNJ reúne os mesmos textos.
Uso: python3 coleta/precedentes_stf.py [saida]   (padrão dados/precedentes/STF.json)
"""
import datetime, json, os, re, sys, time, urllib.request

API = "https://pangeabnp.pdpj.jus.br/api/v1/precedentes"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
TIPOS = {"RG": "https://portal.stf.jus.br/jurisprudenciaRepercussao/tema.asp?num={0}",
         "SV": "https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula={0}",
         "ADI": "https://portal.stf.jus.br/processos/listarProcessos.asp?classe=ADI&numeroProcesso={0}"}
AVULSOS = [("ADI", 7265)]  # controle concentrado citado nos temas (rol da ANS)


def pedir(**filtro):
    f = dict(buscaGeral="", todasPalavras="", quaisquerPalavras="", semPalavras="", trechoExato="", atualizacaoDesde="", atualizacaoAte="",
             cancelados=False, ordenacao="Text", nr="", orgaos=["STF"], tipos=[], pagina=1, tamanhoPagina=100)
    corpo = json.dumps({"filtro": {**f, **filtro}}).encode()
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(API, corpo, {"Content-Type": "application/json", "User-Agent": AGENTE}), timeout=60) as r:
                return json.load(r)
        except OSError:
            if i == 3:
                raise
            time.sleep(10 * 2 ** i)


def juntar(s):
    return " ".join(re.sub(r"<[^>]+>", " ", s or "").split())


def ficha(r):
    link = TIPOS[r["tipo"]].format(r["nr"])
    questao, tese = juntar(r.get("questao")), juntar(r.get("tese"))
    if r["tipo"] == "SV":  # o texto da súmula vem no campo da questão
        questao, tese = "", questao
    return {"tipo": r["tipo"], "numero": int(r["nr"]), "questao": questao, "tese": "" if tese.lower() == "não informado" else tese, "situacao": juntar(r.get("situacao")),
            "processo": next((p["link"] for p in r.get("processosParadigma") or [] if p.get("link")), ""), "atualizado": r.get("ultimaAtualizacao"), "link": link}


def main(saida="dados/precedentes/STF.json"):
    todos = {}
    for tipo in ("RG", "SV"):
        pagina, total = 1, None
        while total is None or (pagina - 1) * 100 < total:
            d = pedir(tipos=[tipo], pagina=pagina)
            total = d["total"]
            todos.update({(r["tipo"], r["nr"]): ficha(r) for r in d["resultados"]})
            pagina += 1
            time.sleep(1.5)
        lidos = sum(1 for t, _ in todos if t == tipo)
        if lidos < total * 0.98:
            raise SystemExit(f"{tipo}: vieram {lidos} de {total}; mantive a lista anterior")
        print(tipo, lidos, "de", total)
    for tipo, n in AVULSOS:
        for r in pedir(tipos=[tipo], nr=str(n))["resultados"]:
            if int(r["nr"]) == n:
                todos[(tipo, n)] = ficha(r)
        time.sleep(1.5)
    os.makedirs(os.path.dirname(saida) or ".", exist_ok=True)
    with open(saida, "w") as f:
        json.dump({"atualizado": datetime.date.today().isoformat(), "itens": [todos[k] for k in sorted(todos)]}, f, ensure_ascii=False)


if __name__ == "__main__":
    main(*sys.argv[1:2])
