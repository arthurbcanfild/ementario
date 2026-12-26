"""Junta as súmulas e orientações jurisprudenciais (pesquisa pública do TST) e os temas repetitivos do TST (banco do CNJ).

O site do TST não responde às máquinas do GitHub. Por isso as súmulas e orientações, que quase não mudam, ficam guardadas
em coleta/sumulas_tst.json, e só os temas repetitivos são baixados a cada semana.

Em 2025 o TST cancelou dezenas de súmulas, ou só alguns itens delas, por causa da reforma trabalhista. O texto riscado
no site não entra aqui: fica só a nota dizendo que o item foi cancelado.
Uso: python3 coleta/precedentes_tst.py             grava dados/precedentes/TST.json
     python3 coleta/precedentes_tst.py --sumulas   de vez em quando, de um computador que abra o site do TST: refaz a lista guardada
"""
import datetime, html, json, os, re, sys, time, urllib.parse, urllib.request

import precedentes_stf as cnj

API = "https://jurisprudencia-backend.tst.jus.br/rest/pesquisa-textual/1/1000"
SITE = "https://jurisprudencia.tst.jus.br/?tipoJuris={}&orgao=TST&pesquisar=1&e={}"
SUMULAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sumulas_tst.json")
SECAO = {"SDI1": "OJ1", "SDI2": "OJ2", "SDC": "OJC", "PLENO": "OJP"}   # OJT, já separadas pelo site, são as transitórias da SDI-1
MINIMO = {"SUM": 440, "OJ": 680, "IRR": 300}


def pedir(tipo):
    vazio = dict.fromkeys(("ou", "e", "termoExato", "naoContem", "ementa", "dispositivo", "publicacaoInicial", "publicacaoFinal", "julgamentoInicial", "julgamentoFinal"), "")
    listas = {k: [] for k in ("orgaosJudicantes", "ministros", "convocados", "classesProcessuais", "codigosClassesPrecedentes", "indicadores", "assuntos")}
    corpo = {**vazio, **listas, "numeracaoUnica": {"numero": "", "digito": "", "ano": "", "orgao": "5", "tribunal": "", "vara": ""}, "tipos": [tipo], "orgao": "TST"}
    ped = urllib.request.Request(API, json.dumps(corpo).encode(), {"Content-Type": "application/json", "User-Agent": cnj.AGENTE})
    for i in range(4):
        try:
            with urllib.request.urlopen(ped, timeout=90) as r:
                return [x["registro"] for x in json.load(r)["registros"]]
        except OSError:
            if i == 3:
                raise
            time.sleep(10 * 2 ** i)


def texto(r, campo):
    """O que vale hoje: sem o trecho riscado (item cancelado) e sem as marcas da página."""
    t = r.get(campo + "Highlight") or html.escape(r.get(campo) or "")
    t = re.sub(r"(?s)<(s|strike|del)\b[^>]*>.*?</\1>", " ", t)
    t = cnj.juntar(html.unescape(re.sub(r"(?s)<head>.*?</head>", " ", t))).replace("¿", '"').replace("\x96", "–")
    return re.sub(r"[,.\s]*\bRes\. \d+/\d{4},? DEJT[^)]*\)", ")", t)   # onde a mudança foi publicada não ajuda quem lê


def ficha(r):
    tipo, titulo = r["tipo"]["codigoTipoJurisprudencia"], texto(r, "titulo")
    if tipo == "OJ":
        tipo = SECAO[(r.get("orgaoJudicante") or {}).get("sigla", "").strip()]
    # "Cancelada por perda de eficácia a partir de 11.11.2017, pela Lei 13.467/2017. Res. 225/2025, DEJT..." -> até a lei
    nota = re.split(r"[\s.\-–]*\b(?:Res\.|DEJT|DJ)", texto(r, "observacao"))[0].strip(" ,.-–()")
    nota = nota[:1].upper() + nota[1:]
    cancelada = r["situacao"]["descricao"] == "CANCELADA"
    return {"tipo": tipo, "numero": int(r["numero"]), "titulo": titulo, "questao": "", "tese": texto(r, "tese"), "cancelada": cancelada,
            "situacao": (nota or "Cancelada") if cancelada else nota if re.search(r"(?i)cancelad", nota) else "",
            "link": SITE.format("SUM" if tipo == "SUM" else "OJ", urllib.parse.quote(" ".join(re.findall(r"[^\W\d_]{2,}", titulo)[:12])))}


# O TST ainda não anotou na súmula: o STF derrubou o item I ao julgar a ADC 80 (dito no TST-fc4dc21b432970e9e220e7c07c513eca)
AVISO = {("SUM", 463): "O STF declarou o item I inconstitucional na ADC 80, para processos abertos a partir de 16/9/2026"}
# O CNJ publicou a pergunta no lugar da tese; esta é a que o próprio TST copia nos acórdãos (como no TST-94998e3d614ad235567cc9f462f62137)
TESE_CERTA = {88: "A conduta do empregador, ao impedir o retorno do empregado ao trabalho e inviabilizar o percebimento da sua remuneração após a alta previdenciária, mostra-se ilícita e configura dano moral in re ipsa, sendo devida a indenização respectiva."}


def repetitivo(r):
    tese, questao = (cnj.juntar(html.unescape(html.unescape(r.get(k) or ""))) for k in ("tese", "questao"))
    # a do Tema 3 não coube no campo do CNJ: vem só um aviso com um link
    if tese.lower() == "não informado" or "limite de caracteres" in tese:
        tese = ""
    if tese.startswith("Definir se "):
        tese = TESE_CERTA.get(int(r["nr"]), "")
    return {"tipo": "IRR", "numero": int(r["nr"]), "titulo": "", "questao": questao, "tese": tese, "cancelada": False,
            "situacao": cnj.juntar(r.get("situacao")), "link": next((p["link"] for p in r.get("processosParadigma") or [] if p.get("link")), "https://www.tst.jus.br/nugep-sp/recursos-repetitivos/temas")}


def bastante(tipo, n):
    if n < MINIMO[tipo]:
        raise SystemExit(f"{tipo}: vieram só {n}; mantive a lista anterior")
    print(f"{tipo}: {n}")


def baixar_sumulas():
    todos = {}
    for tipo in ("SUM", "OJ"):
        l = pedir(tipo)
        bastante(tipo, len({r["id"] for r in l}))
        todos.update({(x["tipo"], x["numero"]): x for x in map(ficha, l)})
        time.sleep(1.5)
    linhas = ",\n".join(json.dumps(todos[k], ensure_ascii=False) for k in sorted(todos))
    with open(SUMULAS, "w", encoding="utf-8") as f:
        f.write(f'{{"atualizado": "{datetime.date.today().isoformat()}", "itens": [\n{linhas}\n]}}\n')


def main(saida="dados/precedentes/TST.json"):
    with open(SUMULAS, encoding="utf-8") as f:
        guardadas = json.load(f)
    for x in guardadas["itens"]:
        x["situacao"] = x["situacao"] or AVISO.get((x["tipo"], x["numero"]), "")
    temas, pagina, total = {}, 1, None
    while total is None or (pagina - 1) * 100 < total:
        d = cnj.pedir(orgaos=["TST"], tipos=["IRR"], pagina=pagina)
        total = d["total"]
        temas.update({int(r["nr"]): repetitivo(r) for r in d["resultados"]})
        pagina += 1
        time.sleep(1.5)
    bastante("IRR", len(temas))
    os.makedirs(os.path.dirname(saida) or ".", exist_ok=True)
    with open(saida, "w", encoding="utf-8") as f:
        json.dump({"atualizado": datetime.date.today().isoformat(), "sumulas": guardadas["atualizado"], "itens": guardadas["itens"] + [temas[n] for n in sorted(temas)]}, f, ensure_ascii=False)


if __name__ == "__main__":
    if sys.argv[1:] == ["--sumulas"]:
        baixar_sumulas()
    main()
