"""Importador do STM, com pessoas, números e decisões inventados."""
import csv
import pathlib
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "coleta"))
import militar as m
import reprocessar


def linha(**k):
    return {"Código": "a" * 32, "Processo": "7000001-02.2024.7.10.0010", "Classe": "APELAÇÃO CRIMINAL", "Relator(a)": "JULGADORA DE TAL SOBRENOME", "Relator(a) do Acórdão": "", "Revisor(a)": "",
            "Data de Julgamento": "01/10/2025", "Data de Publicação": "03/10/2025", "Ementa": "EMENTA: APELAÇÃO. DESERÇÃO. Apelação interposta pela defesa. 3. Recurso desprovido. Decisão unânime.",
            "Link do inteiro teor": "https://eproc2g.stm.jus.br/x?uuid=1"} | k


class Militar(unittest.TestCase):
    def test_registro(self):
        r, motivo = m.converter(linha())
        self.assertIsNone(motivo)
        self.assertEqual((r["uid"], r["processo"], r["relator"], r["julgado"], r["publicado"]), ("STM-" + "a" * 16, "Apelação Criminal 7000001-02.2024.7.10.0010", "Julgadora de Tal Sobrenome", "2025-10-01", "2025-10-03"))
        self.assertEqual((r["materia"], r["resultado"], r["ementa"][:9]), ("Criminal", "negou", "APELAÇÃO."))
        self.assertEqual(m.converter(linha(Classe="RECURSO EM SENTIDO ESTRITO"))[0]["classe"], "Recurso em Sentido Estrito")
        self.assertEqual(m.converter(linha(**{"Relator(a) do Acórdão": "GAB MIN OUTRO JULGADOR"}))[0]["relator"], "Outro Julgador")
        self.assertEqual(m.converter(linha(**{"Data de Julgamento": "01/02/2010"}))[1], "fora dos cinco anos")

    def test_nome_sai_e_posto_fica(self):
        e = m.converter(linha(Ementa="APELAÇÃO. Apelação interposta pela defesa do ex-Soldado João Pereira da Silva contra a sentença. Recurso provido."))[0]["ementa"]
        self.assertNotIn("Pereira", e)
        self.assertIn("ex-Soldado [nome omitido]", e)

    def test_resultado(self):
        posto = "Representação p/ Declaração de Indignidade"
        for ementa, classe, r in (
            ("REVISÃO CRIMINAL. PROVA NOVA. Não há prova nova. Preliminar de não conhecimento acolhida. Decisão unânime.", "Revisão Criminal", "nao_conheceu"),
            ("HABEAS CORPUS. Preliminar de não conhecimento rejeitada. No mérito, ordem denegada. Decisão unânime.", "Habeas Corpus Criminal", "negou"),
            ("DESAFORAMENTO. ART. 109 DO CPPM. Pedido de desaforamento deferido. Decisão unânime.", "Desaforamento de Julgamento", "aceitou"),
            ("REPRESENTAÇÃO. PRELIMINAR REJEITADA. Representação conhecida e acolhida, com a perda do posto e da patente. Decisão unânime.", posto, "aceitou"),
            ("REPRESENTAÇÃO. OFICIAL REFORMADO. Representação indeferida. Decisão por maioria.", posto, "negou"),
            ("CONSELHO DE JUSTIFICAÇÃO. Julgado procedente para considerar o oficial não justificado, determinando, contudo, a sua reforma.", "Conselho de Justificação", "em_parte"),
            ("CONSELHO DE JUSTIFICAÇÃO. Julgado improcedente, para considerar o oficial justificado das condutas do libelo.", "Conselho de Justificação", "negou")):
            self.assertEqual(m.resultado(ementa, classe), r, ementa)

    def test_resultado_no_fim_da_ementa(self):
        for ementa, r in (
            ("APELAÇÃO. DEFESA E MINISTÉRIO PÚBLICO MILITAR. Tese afastada. Negado provimento aos apelos defensivo e ministerial. Decisão unânime.", "negou"),
            ("APELAÇÃO. DESERÇÃO. Desprovido o recurso da defesa. Provido o apelo ministerial. Decisão por maioria.", "outro"),
            ("APELAÇÃO. FURTO. A atenuante não autoriza o provimento do pedido. Apelo parcialmente provido. Unanimidade.", "em_parte"),
            ("CORREIÇÃO PARCIAL. ERRO DE PROCEDIMENTO. Correição parcial deferida. Decisão unânime.", "aceitou"),
            ("EMBARGOS DE DECLARAÇÃO. OMISSÃO. Embargos de declaração conhecidos e rejeitados. Unânime.", "negou"),
            ("AGRAVO INTERNO. PRAZO. Agravo interno não conhecido. Decisão unânime.", "nao_conheceu")):
            self.assertEqual(m.resultado(ementa, "Apelação Criminal"), r, ementa)

    def test_base_pronta_nao_muda_ao_reprocessar(self):
        with tempfile.TemporaryDirectory() as d:
            with open(f"{d}/stm.csv", "w", encoding="utf-8", newline="") as f:
                w = csv.DictWriter(f, list(linha()))
                w.writeheader()
                w.writerows([linha(), linha(Código="b" * 32, Processo="7000002-02.2024.7.10.0010", Classe="CONSELHO DE JUSTIFICAÇÃO", Ementa="CONSELHO DE JUSTIFICAÇÃO. Julgado procedente, com a perda do posto do oficial indigno.")])
            m.main(f"{d}/b.sqlite", d)
            le = lambda: sqlite3.connect(f"{d}/b.sqlite").execute("SELECT uid, ementa, materia, resultado FROM acordaos ORDER BY uid").fetchall()
            antes = le()
            reprocessar.main(f"{d}/b.sqlite")
            self.assertEqual(le(), antes)
            self.assertEqual([x[2:] for x in antes], [("Criminal", "negou"), ("Administrativo", "aceitou")])


if __name__ == "__main__":
    unittest.main()
