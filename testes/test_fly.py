"""Montagem do Fly: os outros estados ficam no repositório de dados, para a imagem não estourar. Dados inventados."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "deploy", "fly"))
import baixar  # noqa: E402

LONGE = "https://arthurbcanfild.github.io/jurisprudencia-dados-8/"


class SoNoGithub(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.TemporaryDirectory()
        self.pedidos = []

        def obter(url, destino, tamanho=None, relativo=None):
            self.pedidos.append(url)
            destino.parent.mkdir(parents=True, exist_ok=True)
            destino.write_text("{}")
            return {"n": 3, "versao": "a"}

        self.trocas = [mock.patch.object(baixar, "SAIDA", Path(self.pasta.name)), mock.patch.object(baixar, "obter", obter),
                       mock.patch.object(baixar, "SO_NO_GITHUB", {"TST-2022"})]
        for t in self.trocas:
            t.start()

    def tearDown(self):
        for t in self.trocas:
            t.stop()
        self.pasta.cleanup()

    def test_confere_a_versao_e_nao_baixa_o_resto(self):
        p = {"id": "TJBA-2022", "n": 3, "versao": "a", "onde": LONGE}
        baixar.parte(p)
        self.assertEqual(p["onde"], LONGE)
        self.assertEqual(self.pedidos, [LONGE + "TJBA-2022/indice.json"])
        self.assertFalse((Path(self.pasta.name) / "TJBA-2022").exists())

    def test_so_os_outros_estados_e_os_da_lista_ficam_fora(self):
        fora = [n for n in ("TJBA-2022", "TJPR-2026", "TJRR", "TJMS", "TJCE", "TJMT", "TJDFT-2024ahoje", "TST-2022", "TJSC", "TJSC-novo", "TRSC", "STJ",
                            "STJ-integras-2025", "TST-2026", "TRF4-2024", "TRESC", "TSE") if baixar.fica_no_github(n)]
        self.assertEqual(fora, ["TJBA-2022", "TJPR-2026", "TJRR", "TJMS", "TJCE", "TJMT", "TJDFT-2024ahoje", "TST-2022"])

    def test_versao_diferente_ainda_reprova(self):
        with self.assertRaises(ValueError):
            baixar.parte({"id": "TJBA-2022", "n": 3, "versao": "outra", "onde": LONGE})

    def test_compactacao_pula_o_que_ficou_longe(self):
        import subprocess
        raiz = Path(self.pasta.name)
        (raiz / "cobertura.json").write_text(json.dumps({"tribunais": [{"sigla": "TJBA", "partes": [{"id": "TJBA-2022", "versao": "a", "onde": LONGE}]}]}))
        subprocess.run([sys.executable, "deploy/fly/compactar.py"], check=True, env={**os.environ, "SAIDA_DADOS": str(raiz)})
        p = json.loads((raiz / "cobertura.json").read_text())["tribunais"][0]["partes"][0]
        self.assertEqual(p, {"id": "TJBA-2022", "versao": "a", "onde": LONGE})


if __name__ == "__main__":
    unittest.main()
