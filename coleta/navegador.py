"""Uma aba de navegador aberta pelo trawl, para sites que recusam pedidos sem navegador.

O trawl (https://github.com/germondai/trawl) roda ao lado, na mesma máquina.
"""
import json
import os
import time
import urllib.error
import urllib.request

from tjsc import Parar

TRAWL = os.environ.get("TRAWL", "http://127.0.0.1:8191")
_direto = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # o trawl é local


def _trawl(caminho, dados=None, metodo=None, limite=150):
    ped = urllib.request.Request(TRAWL + caminho, None if dados is None else json.dumps(dados).encode(), {"Content-Type": "application/json"}, method=metodo)
    with _direto.open(ped, timeout=limite) as r:
        return json.load(r)


class Aba:
    def __init__(self, nome, pagina):
        self.nome, self.pagina, self.aberta = nome, pagina, False

    def abrir(self):
        try:
            _trawl(f"/sessions/{self.nome}", metodo="DELETE")
        except urllib.error.HTTPError:
            pass  # não havia sessão anterior
        _trawl("/sessions", {"id": self.nome, "keepPage": True})
        r = _trawl(f"/sessions/{self.nome}/scrape", {"url": self.pagina, "maxTimeout": 90000})
        if r.get("statusCode") != 200:
            raise OSError(f"a página da pesquisa respondeu {r.get('statusCode')}")
        self.aberta = True

    def js(self, codigo):
        return _trawl(f"/sessions/{self.nome}/eval", {"expression": codigo, "maxTimeout": 60000}).get("value")

    def pedir(self, endereco, corpo, tipo):
        """POST feito de dentro da página. A resposta é lida de uma variável: há sites que trocam o Promise."""
        opcoes = json.dumps({"method": "POST", "headers": {"Content-Type": tipo}, "body": corpo})
        self.js("window.__r=null;void fetch(" + json.dumps(endereco) + "," + opcoes + ").then(async r=>{const b=new Uint8Array(await r.arrayBuffer());"
                "const c=/charset=([\\w-]+)/i.exec(r.headers.get('content-type')||'');window.__r={s:r.status,t:new TextDecoder(c?c[1]:'utf-8').decode(b)}}"
                ").catch(e=>{window.__r={s:0,t:''+e}});0")
        for _ in range(180):
            if self.js("window.__r!==null"):
                v = self.js("JSON.stringify(window.__r)")
                v = json.loads(v)
                return v["s"], v["t"]
            time.sleep(0.4)
        return 0, "sem resposta em tempo"

    def texto(self, endereco, corpo, tipo="application/x-www-form-urlencoded"):
        erro = ""
        for espera in (15, 60, 240, None):
            try:
                if not self.aberta:
                    self.abrir()
                situacao, t = self.pedir(endereco, corpo, tipo)
                if situacao == 200:
                    return t
                erro = f"{situacao}: {t[:200]}"
            except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
                erro = str(e)
            self.aberta = False  # abre uma aba nova na próxima tentativa
            if espera is None:
                raise Parar(f"sem resposta após 4 tentativas: {erro}")
            time.sleep(espera)

    def json(self, endereco, corpo):
        return json.loads(self.texto(endereco, json.dumps(corpo), "application/json"))
