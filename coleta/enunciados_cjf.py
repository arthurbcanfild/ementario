"""Lê os enunciados das Jornadas do Conselho da Justiça Federal, para o quadro "Outras orientações" dos temas.

Enunciado não é decisão de tribunal: é a posição aprovada por juristas numa jornada de estudos. O CJF autoriza: "É autorizada a
reprodução parcial ou total desde que indicada a fonte" (PDFs das Jornadas de Direito Civil e de Processo Civil).
A base oficial tem uma página por enunciado, com número de cadastro em sequência. Um pedido por vez, com pausa; retoma de onde parou.

Uso: python3 coleta/enunciados_cjf.py [coleta/enunciados_cjf.json]
"""
import html
import json
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

BASE = "https://www.cjf.jus.br/enunciados/enunciado/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
PAUSA = 0.8
VAZIOS = 300  # tantos cadastros seguidos sem enunciado: acabou a lista (há buracos no meio)
_ANTIGA = re.compile(r'(?s)<p id="enunciado-p-descricaoRevogada">(.*?)</p>')


def limpo(t):
    t = re.sub(r"(?i)<br\s*/?>|</p>|</li>", " ", t)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()


def ler(pagina):
    """{jornada, numero, texto, leis} ou None, se o cadastro está vazio. `antiga` é a redação que deixou de valer: nunca mostrar como atual."""
    corpo = pagina.partition('<div class="container-fluid">')[2]
    campo = {}
    for parte in re.split(r"<h4>", corpo)[1:]:
        nome, _, resto = parte.partition("</h4>")
        campo[html.unescape(nome).strip()] = limpo(_ANTIGA.sub("", re.split(r"<footer|<hr", resto)[0]))
    antiga = limpo(m[1]) if (m := _ANTIGA.search(corpo)) else ""
    if not campo.get("Número") or not (campo.get("Enunciado") or antiga):
        return None
    return {**({"antiga": antiga} if antiga else {}), "jornada": campo.get("Jornada", ""), "numero": campo["Número"], "texto": campo["Enunciado"], "leis": campo.get("Referência Legislativa", "")}


def pedir(n):
    for vez in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE + str(n), headers={"User-Agent": AGENTE}), timeout=40) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return ""
            if e.code in (401, 403, 429):
                raise SystemExit(f"O site recusou ({e.code}). Parei.")
        except OSError:
            pass
        time.sleep(5 * (vez + 1))
    raise SystemExit(f"Sem resposta no cadastro {n}. Rode de novo para continuar.")


def main(arq):
    itens = {int(k): v for k, v in json.loads(arq.read_text("utf-8"))["itens"].items()} if arq.exists() else {}
    n, vazios = max(itens, default=0) + 1, 0
    guardar = lambda: arq.write_text(json.dumps({"fonte": BASE, "atualizado": time.strftime("%Y-%m-%d"), "itens": itens}, ensure_ascii=False, indent=0) + "\n", "utf-8")
    while vazios < VAZIOS:
        x = ler(pedir(n))
        vazios = 0 if x else vazios + 1
        if x:
            itens[n] = x
        if n % 50 == 0:
            guardar(); print(n, len(itens), flush=True)
        n += 1
        time.sleep(PAUSA)
    guardar()
    print(f"{len(itens)} enunciados, até o cadastro {max(itens)}")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "coleta/enunciados_cjf.json"))
