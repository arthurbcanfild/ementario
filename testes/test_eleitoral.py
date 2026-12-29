"""Importador da Justiça Eleitoral, com pessoas, números e decisões inventados."""
import csv
import pathlib
import sqlite3
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "coleta"))
import base
import eleitoral as e

COLUNAS = ["siglaTribunalJE", "siglaClasse", "descricaoClasse", "siglaTipoProcesso", "nomeTipoProcesso", "numeroProcesso", "numeroUnico", "dataDecisao", "descricaoTipoDecisao",
           "relatores", "partes", "nomeMunicipio", "textoEmenta", "textoDecisao", "publicacoes"]


def linha(**k):
    return dict({c: "" for c in COLUNAS}, siglaTribunalJE="TRE-SC", siglaClasse="REl", descricaoClasse="RECURSO ELEITORAL", numeroProcesso="060000112", numeroUnico="06000011220246240099",
                dataDecisao="10/12/2026", descricaoTipoDecisao="Acórdão", relatores="Relator(a) Des. PESSOA JULGADORA DE TAL", nomeMunicipio="ROSÁRIO DO CATETE") | k


class Texto(unittest.TestCase):
    def test_hifen_e_itens_colados(self):
        self.assertEqual(e.arrumar("vice¿prefeito, Res.–TSE. NEGOU–SE PROVIMENTO.1. O recurso.2. Nada."), "vice-prefeito, Res.-TSE. NEGOU-SE PROVIMENTO. 1. O recurso. 2. Nada.")

    def test_numero_nao_se_parte(self):
        self.assertEqual(e.arrumar("nº 0600001-12.2024.6.24.0099, R$ 1.500,00, Lei nº 9.504/1997"), "nº 0600001-12.2024.6.24.0099, R$ 1.500,00, Lei nº 9.504/1997")

    def test_capa_do_acordao(self):
        t = ("TRIBUNAL SUPERIOR ELEITORAL ACÓRDÃO AGRAVO REGIMENTAL Nº 0600001-12.2024.6.13.0099 – CIDADE – ESTADO Relator: Ministro Fulano Agravante: Beltrano Advogados: Cicrano – OAB/MG 1234 e outros "
             "ELEIÇÕES 2024. AGRAVO INTERNO. PROPAGANDA.")
        self.assertEqual(e.sem_cabecalho(t), "ELEIÇÕES 2024. AGRAVO INTERNO. PROPAGANDA.")
        self.assertEqual(e.sem_cabecalho("ELEIÇÕES 2024. AGRAVO INTERNO."), "ELEIÇÕES 2024. AGRAVO INTERNO.")

    def test_classe(self):
        self.assertEqual(e.classe(linha(siglaTipoProcesso="ED no(a) REl"), "TRESC"), "Embargos de Declaração no Recurso Eleitoral")
        self.assertEqual(e.classe(linha(siglaClasse="REC", descricaoClasse="Descrição inexistente"), "TRESC"), "Recurso Eleitoral")
        self.assertEqual(e.classe(linha(siglaClasse="SuspOP", descricaoClasse="SUSPENSãO DE ÓRGãO PARTIDáRIO"), "TRESC"), "Suspensão de Órgão Partidário")
        self.assertEqual(e.classe(linha(siglaClasse="REspEl", siglaTipoProcesso="AgR-REspEl"), "TSE"), "AgR-REspEl")

    def test_relator_designado(self):
        self.assertEqual(e.relator("Relator(a) Min. Um de Tal, Relator Designado(a) Min. Outro de Tal"), "Outro de Tal")
        self.assertEqual(e.nomes_unicos(["OTAVIO DE TAL", "Otávio De Tal"]), {"OTAVIO DE TAL": "Otávio de Tal", "Otávio De Tal": "Otávio de Tal"})


class Nomes(unittest.TestCase):
    def test_quem_e_pessoa(self):
        p = e.pessoas("ELEICAO 2024 JOAO ZUZUARTE PEREIRA VEREADOR, PARTIDO DOS EXEMPLOS (PE) - ESTADUAL, PROCURADOR REGIONAL ELEITORAL - SC, MARIA QUIXABA registrada civilmente como MARIA QUIXABA LIMA, EMPRESA EXEMPLO LTDA., DESENVOLVIMENTO COM RESPEITO")
        self.assertEqual(p, {"JOAO ZUZUARTE PEREIRA", "MARIA QUIXABA", "MARIA QUIXABA LIMA"} & p | {"JOAO ZUZUARTE PEREIRA", "MARIA QUIXABA"})

    def test_nome_encurtado(self):
        self.assertEqual(e.apagar("Contas de João Zuzuarte, aprovadas. ZUZUARTE recorreu com 'João Pereira'.", {"JOAO ZUZUARTE PEREIRA"}), "Contas de [nome omitido], aprovadas. [nome omitido] recorreu com '[nome omitido]'.")

    def test_julgador_com_sobrenome_da_parte_fica(self):
        t = "Rel. Min. Tarcísio Vieira de Zuzuarte Neto, DJe de 1º.2.2026"
        self.assertEqual(e.apagar(t, {"JOAO ZUZUARTE NETO"}), t)

    def test_cidade_e_partido_ficam(self):
        t = "Recurso interposto pelo Partido Liberal contra o prefeito de Rosário do Catete/SE, Rosário Zuzuarte."
        s = e.esconder(t, {"ROSARIO ZUZUARTE"}, {"rosario do catete"}, set(), lambda x: x)
        self.assertEqual(s, "Recurso interposto pelo Partido Liberal contra o prefeito de Rosário do Catete/SE, [nome omitido].")


class Resultado(unittest.TestCase):
    def r(self, d):
        return e.resultado(e.limpar_decisao(d), "")

    def test_recursos(self):
        self.assertEqual(self.r("ACORDAM os Juízes do Tribunal, à unanimidade, em conhecer do recurso e a ele dar parcial provimento, nos termos do voto do Relator."), "em_parte")
        self.assertEqual(self.r("O Tribunal, por unanimidade, negou provimento ao agravo interno, nos termos do voto do relator. Acompanharam o Relator os Ministros Um e Outro."), "negou")
        self.assertEqual(self.r("O Tribunal, por unanimidade, deu provimento ao agravo para negar provimento ao recurso especial, nos termos do voto do Relator."), "negou")

    def test_contas(self):
        self.assertEqual(self.r("ACORDAM os Juízes do Tribunal, à unanimidade, em julgar desaprovadas as contas de campanha, nos termos do voto."), "negou")
        self.assertEqual(self.r("O Tribunal, por unanimidade, aprovou, com ressalvas, as contas do partido, nos termos do voto do relator."), "em_parte")
        self.assertEqual(self.r("ACORDAM os Juízes do Tribunal, à unanimidade, em julgar aprovadas as contas de campanha do candidato."), "aceitou")
        self.assertEqual(self.r("ACORDAM os Juízes do Tribunal, à unanimidade, em conhecer do recurso e a ele dar provimento para aprovar, com ressalvas, as contas."), "aceitou")

    def test_referendo_e_lista(self):
        self.assertEqual(self.r("O Tribunal, por unanimidade, referendou a liminar deferida parcialmente, nos termos do voto do Relator."), "em_parte")
        self.assertEqual(self.r("O Tribunal, por unanimidade, determinou o encaminhamento da lista tríplice ao Poder Executivo."), "outro")

    def test_presenca_e_advogado_saem(self):
        self.assertEqual(e.limpar_decisao("(Julgamento conjunto: X) O Tribunal, por unanimidade, negou provimento ao agravo, nos termos do voto do Relator. Falou o Dr. Fulano. Composição: Ministros A e B."),
                         "O Tribunal, por unanimidade, negou provimento ao agravo")


class Arquivo(unittest.TestCase):
    def importar(self, linhas):
        with tempfile.TemporaryDirectory() as p:
            with open(f"{p}/a.csv", "w", encoding="utf-8-sig", newline="") as h:
                w = csv.DictWriter(h, COLUNAS)
                w.writeheader()
                w.writerows(linhas)
            e.main(f"{p}/b.sqlite", p)
            con = sqlite3.connect(f"{p}/b.sqlite")
            con.row_factory = sqlite3.Row
            return [dict(r) for r in con.execute("SELECT * FROM acordaos ORDER BY ementa")]

    def test_do_csv_a_base(self):
        em = "ELEIÇÕES 2024. RECURSO ELEITORAL. PROPAGANDA IRREGULAR. Recurso interposto por João Zuzuarte Pereira, candidato a vereador. DESPROVIMENTO."
        a = linha(partes="ELEICAO 2024 JOAO ZUZUARTE PEREIRA VEREADOR", textoEmenta=em, textoDecisao="ACORDAM os Juízes, à unanimidade, em conhecer do recurso de João Zuzuarte Pereira e negar-lhe provimento, nos termos do voto.")
        # o mesmo processo pode ter duas decisões no mesmo dia; a linha repetida entra uma vez só, e sem ementa fica de fora
        rs = self.importar([a, a, dict(a, textoEmenta=em.replace("PROPAGANDA", "SEGUNDA PROPAGANDA")), dict(a, textoEmenta="")])
        self.assertEqual(len(rs), 2)
        r = rs[0]
        self.assertEqual((r["tribunal"], r["processo"], r["materia"], r["resultado"], r["julgado"], r["relator"]),
                         ("TRESC", "Recurso Eleitoral 0600001-12.2024.6.24.0099", "Eleitoral", "negou", "2026-12-10", "Pessoa Julgadora de Tal"))
        self.assertNotIn("Zuzuarte", str(rs))
        self.assertEqual(r["link"], "https://jurisprudencia.tre-sc.jus.br/#/jurisprudencia/pesquisa?numero=06000011220246240099&params=s")
        self.assertEqual(len({x["uid"] for x in rs}), 2)

    def test_sigiloso_entra_sem_numero(self):
        r = self.importar([linha(partes="SIGILOSO", textoEmenta="ELEIÇÕES 2024. RECURSO ELEITORAL nº 0600001-12.2024.6.24.0099. DESPROVIMENTO DO RECURSO.", textoDecisao="")])[0]
        self.assertTrue(r["processo"].endswith("em segredo de justiça"))
        self.assertNotIn("0600001", str(r))


if __name__ == "__main__":
    unittest.main()
