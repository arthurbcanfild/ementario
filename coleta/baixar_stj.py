"""Baixa os espelhos de acórdãos do STJ (dados abertos, CC-BY).

Retomável: cada arquivo pronto fica registrado em manifesto.json com a data de
modificação informada pelo portal; só baixa de novo o que mudou.
Se a base for informada, arquivos já importados não são baixados de novo.
Uso: python3 coleta/baixar_stj.py [pasta_destino] [base]
"""
import json
import os
import sqlite3
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import base

API = "https://dadosabertos.web.stj.jus.br/api/3/action/"
PAUSA = 0.5  # segundos entre downloads, por conexão
CONEXOES = 4  # downloads simultâneos (não sobrecarregar o portal)


def abrir(url, tentativas=4):
    for i in range(tentativas):
        try:
            return urllib.request.urlopen(url, timeout=120)
        except OSError:
            if i == tentativas - 1:
                raise
            time.sleep(2 ** (i + 1))


def api(caminho):
    with abrir(API + caminho) as r:
        return json.load(r)["result"]


def baixar(url, destino, tentativas=4):
    """Grava em blocos num .parte e só renomeia quando termina inteiro."""
    parte = destino + ".parte"
    for i in range(tentativas):
        try:
            with abrir(url) as r, open(parte, "wb") as f:
                esperado = r.headers.get("Content-Length")
                while bloco := r.read(1 << 20):
                    f.write(bloco)
            if esperado and os.path.getsize(parte) != int(esperado):
                raise OSError("download incompleto")
            os.replace(parte, destino)
            return os.path.getsize(destino)
        except OSError:
            if i == tentativas - 1:
                raise
            time.sleep(2 ** (i + 1))


def main(pasta, arquivo_base=None):
    os.makedirs(pasta, exist_ok=True)
    caminho_manifesto = os.path.join(pasta, "manifesto.json")
    manifesto = {}
    if os.path.exists(caminho_manifesto):
        with open(caminho_manifesto) as f:
            manifesto = json.load(f)
    importados = {}
    if arquivo_base and os.path.exists(arquivo_base):
        con = sqlite3.connect(arquivo_base)
        importados = dict(con.execute("SELECT chave, versao FROM arquivos"))
        con.close()
    falhas = novos = 0
    fila = []
    grupo = api("group_show?id=jurisprudencia&include_datasets=true")
    for conjunto in sorted(p["name"] for p in grupo["packages"]):
        orgao = conjunto.removeprefix("espelhos-de-acordaos-")
        os.makedirs(os.path.join(pasta, orgao), exist_ok=True)
        for r in api("package_show?id=" + conjunto)["resources"]:
            url = r.get("url") or ""
            nome = os.path.basename(url)
            if not nome.endswith((".json", ".zip")):
                continue
            chave = f"{orgao}/{nome}"
            versao = r.get("last_modified") or r.get("created")
            destino = os.path.join(pasta, orgao, nome)
            if manifesto.get(chave, {}).get("versao") == versao and os.path.exists(destino):
                continue
            if importados.get("stj/" + chave) == base.versao(versao):
                continue
            fila.append((chave, versao, url, destino))
    print(len(fila), "arquivos a baixar", flush=True)

    def tarefa(item):
        tamanho = baixar(item[2], item[3])
        time.sleep(PAUSA)
        return tamanho

    with ThreadPoolExecutor(CONEXOES) as executor:
        futuros = {executor.submit(tarefa, item): item for item in fila}
        # só esta linha de execução grava o manifesto
        for futuro in as_completed(futuros):
            chave, versao, url, _ = futuros[futuro]
            try:
                tamanho = futuro.result()
            except OSError as e:
                falhas += 1
                print("FALHA", chave, e, flush=True)
                continue
            novos += 1
            manifesto[chave] = {"versao": versao, "bytes": tamanho, "url": url}
            with open(caminho_manifesto + ".tmp", "w") as f:
                json.dump(manifesto, f, indent=1)
            os.replace(caminho_manifesto + ".tmp", caminho_manifesto)
            print("ok", chave, tamanho, flush=True)
    total = sum(m["bytes"] for m in manifesto.values())
    print(f"{novos} novos, {falhas} falhas, {len(manifesto)} arquivos, {total/1e6:.0f} MB")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main(*(sys.argv[1:] or ["dados/stj"])))
