"""Importador da Justiça Eleitoral, com pessoas, números e decisões inventados."""
import csv
import pathlib
import sqlite3
import sys
import tempfile
import time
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

    def test_ementa_longa_em_maiusculas_nao_trava(self):
        ini = time.time()
        e.esconder("RECURSO DO PARTIDO DA LISTA DE EXEMPLOS DO ESTADO " * 200, {"JOAO ZUZUARTE"}, e.regras_tj.esconder)
        self.assertIn("PARTIDO LIBERAL (PL)", e.esconder("CONTAS DO PARTIDO LIBERAL (PL) NACIONAL", set(), e.regras_tj.esconder))
        self.assertLess(time.time() - ini, 2)

    def test_parte_de_outro_processo_tambem_sai(self):
        todas = e.por_inicio({"JOANA ZUZUARTE PEREIRA", "MARIO QUINDIM LOPES", "MINISTRA FULANA DE TAL"})
        t = "A candidata Joana Zuzuarte Pereira não obteve voto. TRE/PR, Rel. Des. Mário Quindim Lopes, j. 10.2.2024. A Ministra Fulana de Tal votou."
        g = e.de_outros(t, todas)
        self.assertEqual(g, {"joana zuzuarte pereira", "mario quindim lopes"})
        r = e.apagar(t, g)
        self.assertNotIn("Zuzuarte", r)
        self.assertIn("Rel. Des. Mário Quindim Lopes", r)
        self.assertIn("Ministra Fulana de Tal", r)

    def test_nome_na_capa_que_ficou_no_texto(self):
        f = lambda t: e.esconder(t, set(), lambda x: x)
        self.assertEqual(f("Recorrente: Lara Zuzuarte Vieira da Silva Advogados: Fulano"), "Recorrente: [nome omitido] Advogados: Fulano")
        for t in ("Recorrente: Ministério Público Eleitoral", "Agravada: Coligação Unidos Por Todos", "Interessado: Diretório Estadual do Partido"):
            self.assertEqual(f(t), t)

    def test_sigla_do_tse_tem_uma_grafia_so(self):
        for x in ("AgR no(a) AREspE", "AgR-ARESPE", "AgR-AREspE"):
            self.assertEqual(e.classe({"siglaClasse": "", "siglaTipoProcesso": x}, "TSE"), "AgR-AREspE")
        self.assertEqual(e.classe({"siglaClasse": "RO-El", "siglaTipoProcesso": ""}, "TSE"), "RO-El")
        self.assertEqual(e.classe({"siglaClasse": "", "siglaTipoProcesso": "REF-TutCauAnt"}, "TSE"), "Ref-TutCautAnt")

    def test_cidade_e_partido_ficam(self):
        t = "Recurso interposto pelo Partido Liberal contra o prefeito de Rosário do Catete/SE, Rosário Zuzuarte."
        s = e.esconder(t, {"ROSARIO ZUZUARTE"}, lambda x: x, cidades={"rosario do catete"}, palavras={"rosario", "do", "catete"})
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


    def test_palavra_que_o_portal_cortou(self):
        self.assertEqual(e.com_miolo("LEI COMPLR N. 64/1990 – COMPLÇÃO DE ATA – SUPLR – FALA COMPLDA"),
                         "LEI COMPLEMENTAR N. 64/1990 – COMPLEMENTAÇÃO DE ATA – SUPLEMENTAR – FALA COMPLEMENTADA")
        self.assertEqual(e.com_miolo("PLDO 2027, ADIMPLIDA, IMPLÍCITO, DER/PB"), "PLDO 2027, ADIMPLIDA, IMPLÍCITO, DER/PB")
        self.assertIn("LEI COMPLEMENTAR", e.refazer("ELEIÇÕES 2024. REGISTRO. LEI COMPLR N. 64/1990. DESPROVIMENTO.", "")[0])

    def test_nome_de_quem_nao_e_parte(self):
        f = lambda t, **k: e.soltos(t, **k)
        self.assertEqual(f("a campanha de Zenóbia Zuzuarte Lima. Depois, Zenóbia Zuzuarte pediu votos"), "a campanha de [nome omitido]. Depois, [nome omitido] pediu votos")
        self.assertEqual(f("deferir o registro de candidatura de Zebedeu Paes Zuzuarte ao cargo de vereador"), "deferir o registro de candidatura de [nome omitido] ao cargo de vereador")
        self.assertEqual(f("nota da empresa Joana Zuzuarte ME, no valor"), "nota da empresa [nome omitido] ME, no valor")
        # ficam: cidade, julgador, empresa, órgão e lei
        for fica in ("a candidata Maria da Penha é nome de lei", "gastos com Silva Lima Comunicação Ltda", "servidor da Justiça Eleitoral", "voto do Ministro Zeferino Zuzuarte Lima", "prefeito de Rosário do Catete/SE", "candidato por Rosário Lima"):
            self.assertEqual(f(fica, cidades={"rosario lima"}), fica)


if __name__ == "__main__":
    unittest.main()
