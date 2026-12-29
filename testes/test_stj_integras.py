"""Coletor das íntegras do STJ. Todos os textos e nomes são inventados."""
import json
import os
import sys
import tempfile
import unittest
import urllib.error
import zipfile
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import base
import stj_integras as S

LINK = "https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro=202400000019&dt_publicacao=10/10/2024"
EMENTA = ("AGRAVO INTERNO NOS EMBARGOS DE DECLARAÇÃO NO AGRAVO EM RECURSO ESPECIAL. CONTRATO DE TESTE. ACÓRDÃO RECORRIDO. SÚMULA 7 DO STJ.",
          "1. Texto inventado para o teste do coletor.", "2. Agravo interno não provido.")
ACORDAO = ("Vistos e relatados estes autos, acordam os Ministros da {} do Superior Tribunal de Justiça, em sessão virtual de 01/10/2024 a 07/10/2024, "
           "por unanimidade, negar provimento ao recurso, nos termos do voto do Sr. Ministro Relator.")
RELATORIO = "Trata-se de agravo interposto por FULANO INVENTADO DE TAL contra decisão."


def texto(quebra, ordem, turma="TERCEIRA TURMA"):
    t = {"A": ["ACÓRDÃO", ACORDAO.format(turma)], "E": ["EMENTA", *EMENTA], "R": ["RELATÓRIO", RELATORIO], "V": ["VOTO", "É como voto."]}
    return quebra.join(x for p in ordem for x in t[p])


def dados(**mais):
    return dict({"SeqDocumento": 275000001, "dataPublicacao": "2024-10-10", "tipoDocumento": "ACÓRDÃO", "numeroRegistro": "202400000019", "processo": "AREsp   1234567 ",
                 "NM_MINISTRO": "MINISTRO INVENTADO", "recurso": "AgInt ", "teor": "Negando"}, **mais)


class Leitura(unittest.TestCase):
    def test_todos_os_formatos_dao_o_mesmo_acordao(self):
        # <br> (2024 e 2025), \r (2022 e 2023) e linha comum com cabeçalho (2026); a ordem das partes também muda
        for t in (texto("<br>", "AERV"), texto("\r", "AREV"), texto("\r", "EARV"), "AGRAVANTE : FULANO INVENTADO DE TAL\n\n" + texto("\n\n", "EA")):
            r, motivo = S.converter(dados(), t)
            self.assertIsNone(motivo)
            self.assertEqual((r["uid"], r["processo"], r["orgao"], r["julgado"], r["publicado"], r["resultado"]),
                             ("STJ-275000001", "AgInt nos EDcl no AREsp 1234567", "Terceira Turma", "2024-10-07", "2024-10-10", "negou"))
            self.assertEqual(r["link"], LINK)
            self.assertTrue(r["ementa"].startswith("AGRAVO INTERNO NOS") and r["ementa"].endswith("Agravo interno não provido."), r["ementa"])
            self.assertEqual(r["decisao"], "por unanimidade, negar provimento ao recurso")
            self.assertNotIn("FULANO", json.dumps(r, ensure_ascii=False))

    def test_sem_o_fim_da_ementa_nao_entra(self):
        self.assertEqual(S.converter(dados(), texto("\n", "AE")), (None, "sem ementa"))
        self.assertEqual(S.converter(dados(), "ACÓRDÃO\nTexto sem ementa"), (None, "sem ementa"))

    def test_sem_data_de_julgamento_fica_vazio(self):
        t = texto("\r", "AREV").replace(", em sessão virtual de 01/10/2024 a 07/10/2024", "")
        self.assertEqual(S.converter(dados(), t)[0]["julgado"], "")
        self.assertEqual(S.julgamento("Brasília, 08 de outubro de 2024.", "2024-10-10"), "2024-10-08")
        self.assertEqual(S.julgamento("Brasília, 08 de outubro de 2025.", "2024-10-10"), "", "data depois da publicação é erro do texto")

    def test_turma_pelo_relator_quando_o_texto_nao_diz(self):
        t = texto("\r", "AREV").replace("da TERCEIRA TURMA do Superior Tribunal de Justiça", "da Turma")
        self.assertEqual(S.converter(dados(), t, lambda r, p: "Quarta Turma")[0]["orgao"], "Quarta Turma")
        self.assertEqual(S.converter(dados(), t)[0]["orgao"], "Superior Tribunal de Justiça")

    def test_datas_da_fonte(self):
        self.assertEqual(S.dia_da_fonte(1651460400000), "2022-05-02")
        self.assertEqual(S.dia_da_fonte("2024-10-10"), "2024-10-10")

    def test_classe(self):
        for (p, r, e), certo in {("REsp 1", None, "RECURSO ESPECIAL."): "REsp", ("HC 1", "AGRAVO REGIMENTAL", "AGRAVO REGIMENTAL NO HABEAS CORPUS."): "AgRg no HC",
                                 ("AREsp 1", "EDcl  ", "EMBARGOS DE DECLARAÇÃO NO AGRAVO INTERNO NO AGRAVO EM RECURSO ESPECIAL."): "EDcl no AgInt no AREsp",
                                 ("Rcl 1", "AgInt", "RECLAMAÇÃO."): "AgInt na Rcl",
                                 # o título fala de outro processo: vale o que a lista do tribunal diz
                                 ("REsp 1", "AgInt", "AGRAVO INTERNO NOS EMBARGOS DE DECLARAÇÃO NO HABEAS CORPUS."): "AgInt no REsp"}.items():
            self.assertEqual(S.classe(p, r, e), certo)


class Coleta(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.TemporaryDirectory()
        self.addCleanup(self.pasta.cleanup)
        self.con = base.abrir(os.path.join(self.pasta.name, "STJ-integras-2024.sqlite"))
        self.addCleanup(self.con.close)
        self.con.execute("CREATE TABLE fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")

    def espelhos(self, *ementas):
        arq = os.path.join(self.pasta.name, "STJ.sqlite")
        c = base.abrir(arq)
        for i, e in enumerate(ementas):
            base.gravar(c, dict.fromkeys(base.CAMPOS, "") | dict(uid=f"STJ-00000000{i}", chave=str(i), tribunal="STJ", orgao="Quinta Turma", relator="Ministro Inventado",
                                                                julgado="2024-10-07", publicado="2024-10-10", ementa=e, link=LINK))
        c.commit()
        c.close()
        return S.Espelhos(arq, 2024)

    def test_nao_repete_o_que_veio_pelos_espelhos(self):
        itens = [(dados(), texto("<br>", "AERV"))]
        self.assertEqual(S.gravar_dia(self.con, "20241010", "v", itens, self.espelhos(" ".join(EMENTA))), 0)
        # mesmo processo e mesmo dia, mas outro recurso: entra
        self.assertEqual(S.gravar_dia(self.con, "20241010", "v", itens, self.espelhos("OUTRO RECURSO DO MESMO PROCESSO, COM OUTRO ASSUNTO E OUTRO FIM. Recurso provido, por fim.")), 1)

    def test_sai_quando_o_espelho_chega_depois(self):
        S.gravar_dia(self.con, "20241010", "v", [(dados(), texto("<br>", "AERV"))], self.espelhos())
        self.assertEqual(S.tirar_repetidos(self.con, self.espelhos(" ".join(EMENTA))), 1)
        self.assertEqual(self.con.execute("SELECT count(*) FROM acordaos").fetchone()[0], 0)

    def test_dia_incompleto_volta_para_a_fila_so_quando_o_tribunal_troca_o_arquivo(self):
        achados = S.dias([{"name": "metadados20241010", "format": "JSON", "url": "a", "last_modified": "1", "created": "1"},
                          {"name": "20241010.zip", "format": "ZIP", "url": "b", "last_modified": "1", "created": "1"},
                          {"name": "metadados202403.json", "format": "JSON", "url": "c", "created": "1"}, {"name": "Metadados 202403", "format": "CSV", "url": "d", "created": "1"},
                          {"name": "20230101.zip", "format": "ZIP", "url": "e", "created": "1"}], 2024)
        self.assertEqual(sorted(achados), ["202403", "20241010"])
        fila = S.por_ler(achados, self.con)
        self.assertEqual([d for d, _ in fila], ["20241010", "202403"], "do mais novo ao mais antigo")
        S.gravar_dia(self.con, *fila[0], [(dados(), None)], self.espelhos())
        S.gravar_dia(self.con, *fila[1], [(dados(SeqDocumento=2), texto("<br>", "AERV"))], self.espelhos())
        self.assertEqual(S.por_ler(achados, self.con), [])
        achados["20241010"]["textos"] = ("b", "2")
        achados["202403"]["lista"] = ("c", "2")
        self.assertEqual([d for d, _ in S.por_ler(achados, self.con)], ["20241010"], "o dia completo não é baixado de novo")

    def test_le_o_dia_sem_decisao_de_um_ministro_so(self):
        lista, zipado = (os.path.join(self.pasta.name, n) for n in ("l", "z"))
        with open(lista, "w") as f:
            json.dump([dados(), dados(), dados(SeqDocumento=5, tipoDocumento="DECISÃO"), dados(SeqDocumento=6)], f)
        with zipfile.ZipFile(zipado, "w") as z:
            z.writestr("275000001.txt", "texto")
            z.writestr("5.txt", "decisão")
        with mock.patch.object(S, "baixar", lambda url, destino: url):
            self.assertEqual([(x["SeqDocumento"], t) for x, t in S.ler_dia(self.pasta.name, {"lista": (lista, ""), "textos": (zipado, "")})], [(275000001, "texto"), (6, None)])

    def test_recusa_do_portal_para_a_coleta(self):
        esperas = []

        def recusa(url, timeout):
            raise urllib.error.HTTPError(url, 403, "Forbidden", {}, None)
        with self.assertRaises(S.Parar):
            S.baixar("https://exemplo/x.zip", os.path.join(self.pasta.name, "x"), recusa, esperas.append)
        self.assertEqual(esperas, [30, 90, 240])


if __name__ == "__main__":
    unittest.main()
