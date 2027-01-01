"""Diário de Justiça Eletrônico Nacional: separar o acórdão do TRT12 e esconder as partes. Nomes inventados."""
import datetime
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "coleta"))
import base
import djen

ANO = datetime.date.today().year - 1
N = "\u00a0 \u00a0 "


def acordao(ementa="HORAS EXTRAS. CONTROLE DE JORNADA. É do empregador o ônus de provar a jornada quando tem mais de vinte empregados.", decidiu="NEGAR-LHE PROVIMENTO", relator="DESEMBARGADORA DO TRABALHO JULGADORA DE TÁL",
            aviso="JULGADORA DE TAL ROT", depois="VISTOS, relatados e discutidos estes autos de RECURSO ORDINÁRIO, provenientes da 1ª Vara do Trabalho de Lages, SC.", **k):
    t = (f"<p>PODER JUDICIÁRIO JUSTIÇA DO TRABALHO TRIBUNAL REGIONAL DO TRABALHO DA 12ª REGIÃO 3ª TURMA Relatora: {aviso} 0000001-02.{ANO}.5.12.0007 RECORRENTE: MARCELO SOUZA PEREIRA RECORRIDO: LOJA DE TESTE LTDA "
         f"PODER JUDICIÁRIO  JUSTIÇA DO TRABALHO  PROCESSO nº 0000001-02.{ANO}.5.12.0007 (ROT)  RECORRENTE: MARCELO SOUZA PEREIRA  RECORRIDO: LOJA DE TESTE LTDA  RELATORA: {relator} {N}{ementa}{N}{depois} VOTO Conheço. "
         f"ACORDAM os membros da 3ª Turma do Tribunal Regional do Trabalho da 12ª Região, por unanimidade, CONHECER DO RECURSO. No mérito, por igual votação, {decidiu}. Custas inalteradas. Intimem-se. "
         f"Participaram do julgamento realizado na sessão do dia 5 de março de {ANO}, sob a Presidência de Outra Pessoa. FLORIANOPOLIS/SC, 10 de março de {ANO}. SERVIDORA QUALQUER</p>")
    return {"id": 55, "nomeOrgao": "3ª Turma", "numero_processo": f"0000001022{ANO}", "numeroprocessocommascara": f"0000001-02.{ANO}.5.12.0007", "link": "https://pje.trt12.jus.br/x", "nomeClasse": "RECURSO ORDINáRIO TRABALHISTA",
            "data_disponibilizacao": f"{ANO}-03-11", "destinatarios": [{"nome": "MARCELO SOUZA PEREIRA"}], "destinatarioadvogados": [], "motivo_cancelamento": None, "tipoDocumento": "Acórdão", "texto": t, **k}


class Trt12(unittest.TestCase):
    def test_registro(self):
        r, motivo = djen.converter("TRT12", acordao())
        self.assertIsNone(motivo)
        self.assertEqual((r["uid"], r["processo"], r["relator"], r["julgado"], r["publicado"], r["materia"], r["resultado"]),
                         ("TRT12-55", f"Recurso Ordinário Trabalhista 0000001-02.{ANO}.5.12.0007", "Julgadora de Tál", f"{ANO}-03-05", f"{ANO}-03-11", "Trabalho", "negou"))
        self.assertTrue(r["ementa"].startswith("HORAS EXTRAS.") and r["ementa"].endswith("vinte empregados."), r["ementa"])
        self.assertEqual(r["decisao"], "Por unanimidade, CONHECER DO RECURSO. No mérito, por igual votação, NEGAR-LHE PROVIMENTO.")

    def test_fim_da_ementa(self):
        for depois in ("R E L A T Ó R I O Consta dos autos.", "RELATÓRIOO autor recorre.", "EMBARGOS DE DECLARAÇÃO, sendo embargante a ré.", "Trata-se de recurso da ré.", "VISTO, relatado e discutido este processo."):
            r = djen.converter("TRT12", acordao(depois=depois))[0]
            self.assertTrue(r and r["ementa"].endswith("vinte empregados."), (depois, r and r["ementa"]))

    def test_relatoria(self):
        for aviso in ("JULGADORA DE TAL", "JULGADORA DE TAL AIAP", "JULGADORA DE TAL TutCautAnt"):  # sem a sigla da classe, o último sobrenome não pode sumir
            self.assertEqual(djen.converter("TRT12", acordao(aviso=aviso))[0]["relator"], "Julgadora de Tál", aviso)
        r = djen.converter("TRT12", acordao(relator="VENCIDO DE TAL  REDATORA DESIGNADA: JUÍZA DO TRABALHO CONVOCADA JULGADORA DE TAL"))[0]
        self.assertEqual((r["relator"], r["ementa"][:12]), ("Julgadora de Tal", "HORAS EXTRAS"))

    def test_nome_da_parte_some(self):
        r = djen.converter("TRT12", acordao("VÍNCULO DE EMPREGO. Não ficou provado que Marcelo Souza Pereira trabalhava com subordinação na loja.", "NEGAR PROVIMENTO AO RECURSO DE MARCELO SOUZA PEREIRA"))[0]
        self.assertNotIn("pereira", json.dumps([r["ementa"], r["decisao"]], ensure_ascii=False).lower())

    def test_resultado(self):
        for d, esperado in (("DAR-LHE PROVIMENTO para condenar a ré ao pagamento de horas extras", "aceitou"), ("DAR-LHE PROVIMENTO PARCIAL para excluir a multa", "em_parte"), ("REJEITÁ-LOS", "negou")):
            self.assertEqual(djen.converter("TRT12", acordao(decidiu=d))[0]["resultado"], esperado, d)

    def test_fica_de_fora(self):
        self.assertIn("dispensada", djen.converter("TRT12", acordao("Ementa dispensada, nos termos do art. 895, § 1º, IV, da CLT."))[1])
        self.assertIn("despacho", djen.converter("TRT12", acordao(texto="Tomar ciência da intimação."))[1])
        self.assertIn("sigilo", djen.converter("TRT12", acordao(destinatarios=[{"nome": "M. S. P."}]))[1])
        self.assertIn("cancelada", djen.converter("TRT12", acordao(motivo_cancelamento="erro"))[1])

    def test_uma_vez_por_acordao(self):
        a, b = acordao(), acordao(id=56, destinatarios=[{"nome": "LOJA DE TESTE LTDA"}])
        b["texto"] = b["texto"].replace("SERVIDORA QUALQUER", "OUTRA SERVIDORA")
        d = djen.separar_dia([a, b, {"tipoDocumento": "Notificação", "texto": "x", "numero_processo": "1"}])
        self.assertEqual((len(d), [x["nome"] for x in d[0]["destinatarios"]]), (1, ["MARCELO SOUZA PEREIRA", "LOJA DE TESTE LTDA"]))

    def test_empresa_em_recuperacao(self):
        r = djen.converter("TRT12", acordao("EMPRESA EM RECUPERAÇÃO JUDICIAL. GARANTIA DO JUÍZO. A garantia integral é exigida da empresa em recuperação judicial.",
                                            destinatarios=[{"nome": "LOJA DE TESTE S.A. - EM RECUPERACAO JUDICIAL"}, {"nome": "MARCELO SOUZA PEREIRA"}]))[0]
        self.assertNotIn("omitido", r["ementa"])

    def test_ano_errado_na_sessao(self):
        x = acordao(); x["texto"] = x["texto"].replace(f"5 de março de {ANO}", f"5 de março de {ANO - 1}")
        r = djen.converter("TRT12", x)[0]
        self.assertEqual((r["julgado"], r["publicado"]), ("", f"{ANO}-03-11"))

    def test_ressalva_no_meio(self):
        r = djen.converter("TRT12", acordao(decidiu="NEGAR-LHE PROVIMENTO. O Desembargador do Trabalho Fulano de Tal acompanha com ressalvas"))[0]
        self.assertTrue(r["decisao"].endswith("NEGAR-LHE PROVIMENTO."), r["decisao"])

    def test_turma_do_acordao(self):
        self.assertEqual(djen.converter("TRT12", acordao(nomeOrgao="OJ de Análise de Recurso"))[0]["orgao"], "3ª Turma")

    def test_preliminar_nao_muda_o_resultado(self):
        for d, esperado in (("REJEITAR a preliminar de nulidade e NEGAR-LHE PROVIMENTO", "negou"),
                            ("ACOLHER a preliminar de não conhecimento do tópico 3 e DAR-LHE PROVIMENTO PARCIAL para excluir a multa", "em_parte"),
                            ("CONCEDER a justiça gratuita à ré e DAR-LHE PROVIMENTO para afastar a sucessão", "aceitou"),
                            ("NEGAR PROVIMENTO AO RECURSO DA RÉ. Sem divergência, DAR PROVIMENTO PARCIAL AO RECURSO DO AUTOR", "outro"),
                            ("ACOLHÊ-LOS PARCIALMENTE para prestar esclarecimentos", "outro"),
                            ("ACOLHÊ-LOS para suprir a omissão, sem, contudo, conferir efeito modificativo ao julgado", "outro"),
                            ("ACOLHÊ-LOS para, sanando a omissão, conferir efeito modificativo ao julgado e excluir a multa", "aceitou")):
            self.assertEqual(djen.converter("TRT12", acordao(decidiu=d))[0]["resultado"], esperado, d)

    def test_resultado_depois_das_custas_ou_longe(self):
        r = djen.converter("TRT12", acordao(decidiu="rejeitar o pedido de isenção do pagamento de custas; sem divergência, NEGAR-LHE PROVIMENTO"))[0]
        self.assertEqual((r["resultado"], r["decisao"].endswith("NEGAR-LHE PROVIMENTO.")), ("negou", True))
        r = djen.converter("TRT12", acordao(decidiu="DAR PROVIMENTO PARCIAL AO RECURSO DA RÉ para " + "excluir parcela da condenação; " * 30 + "NEGAR PROVIMENTO AO RECURSO DO AUTOR"))[0]
        self.assertEqual(r["resultado"], "outro")
        self.assertIn("NEGAR PROVIMENTO AO RECURSO DO AUTOR", r["decisao"])
        self.assertLess(len(djen.converter("TRT12", acordao(decidiu="DAR-LHE PROVIMENTO para " + "incluir parcela na condenação; " * 60))[0]["decisao"]), 650)

    def test_multa_em_segundo_acordam(self):
        x = acordao(); x["texto"] = x["texto"].replace("Custas inalteradas.", "ACORDAM, ainda, por maioria, CONDENAR a agravante em multa.")
        self.assertEqual(djen.converter("TRT12", x)[0]["resultado"], "negou")

    def test_quem_julgou_continua(self):
        d = "por maioria, vencido o Desembargador do Trabalho Norberto Exemplo de Moura Filardi, NEGAR-LHE PROVIMENTO AO RECURSO DE MARCELO SOUZA PEREIRA"
        r = djen.converter("TRT12", acordao(decidiu=d))[0]["decisao"]
        self.assertIn("Norberto Exemplo de Moura Filardi", r)
        self.assertNotIn("MARCELO", r)
        r = djen.converter("TRT12", acordao(decidiu="vencido o Exmo. Juiz do Trabalho-Convocado Anselmo Exemplo Dalponte, NEGAR-LHE PROVIMENTO"))[0]["decisao"]
        self.assertIn("Anselmo Exemplo Dalponte", r)

    def test_rejeitar_nao_some_com_o_nome(self):
        r = djen.converter("TRT12", acordao(decidiu="CONHECER DOS EMBARGOS DE DECLARAÇÃO OPOSTOS PELA RECLAMADA e REJEITÁ-LOS"))[0]
        self.assertTrue(r["decisao"].endswith("OPOSTOS PELA RECLAMADA e REJEITÁ-LOS."), r["decisao"])

    def test_seguranca_e_nulidade(self):
        for d, esperado in (("NÃO CONCEDER a segurança pleiteada", "negou"), ("CONCEDER PARCIALMENTE a segurança", "em_parte"), ("CONCEDER A SEGURANÇA para liberar os valores", "aceitou"),
                            ("declarar, de ofício, a nulidade do processo desde a sentença", "outro"), ("ACOLHER a preliminar de nulidade processual por cerceamento de defesa e determinar o retorno dos autos", "aceitou")):
            self.assertEqual(djen.converter("TRT12", acordao(decidiu=d))[0]["resultado"], esperado, d)

    def test_nome_da_parte_pela_metade_ou_com_cpf(self):
        partes = [{"nome": "BERENICE PRADO CARDOZO LUZ"}, {"nome": "RENATA KLAUS 01234567890"}, {"nome": "12.345.678 HELGA BERG SOUTO"}, {"nome": "CARLOS ALBERTO DE TESTE"}]
        r = djen.converter("TRT12", acordao(destinatarios=partes, decidiu="incluir a sócia BERENICE PRADO CARDOSO, a empresa RENATA KLAUS 01234567890 e a ré (HELGA BERG SOUTO) e NEGAR-LHE PROVIMENTO, na linha do Ministro Carlos Alberto Reis de Paula"))[0]["decisao"]
        for x in ("BERENICE", "CARDOSO", "KLAUS", "01234567890", "HELGA", "SOUTO"):
            self.assertNotIn(x, r)

    def test_sem_ementa_e_aviso_do_diario(self):
        self.assertIn("dispensada", djen.converter("TRT12", acordao("Sem ementa (Processo sumaríssimo de alçada)."))[1])
        x = acordao(); x["texto"] = x["texto"].replace("Custas inalteradas. Intimem-se. Participaram", "FLORIANOPOLIS/SC, 10 de março de 2026. Intimado(s) / Citado(s) - LOJA Conteúdo meramente informativo. Participaram")
        self.assertTrue(djen.converter("TRT12", x)[0]["decisao"].endswith("NEGAR-LHE PROVIMENTO."))

    def test_numero_sem_pontos(self):
        r = djen.converter("TRT12", acordao(numeroprocessocommascara=None, numero_processo=f"000000102{ANO}5120007"))[0]
        self.assertEqual(r["processo"], f"Recurso Ordinário Trabalhista 0000001-02.{ANO}.5.12.0007")
        self.assertIn("sem número", djen.converter("TRT12", acordao(numeroprocessocommascara=None, numero_processo=""))[1])

    def test_reprocessar_nao_muda(self):
        import reprocessar
        r = djen.converter("TRT12", acordao())[0]
        campos = [r[c] for c in ("ementa", "decisao", "materia", "resultado")]
        self.assertEqual(list(reprocessar.refazer("TRT12", r["classe"], r["orgao"], *campos, r["processo"])), campos)

    def test_relator_com_e_sem_acento(self):
        con = base.abrir(":memory:")
        for i, nome in enumerate(("Helio de Tal", "Hélio de Tal", "Outra Pessoa")):
            r = djen.converter("TRT12", acordao(id=i))[0] | {"relator": nome, "chave": str(i)}
            base.gravar(con, r)
        djen.acertar_relatores(con)
        self.assertEqual(sorted(x[0] for x in con.execute("SELECT relator FROM acordaos")), ["Hélio de Tal", "Hélio de Tal", "Outra Pessoa"])


class NomeDepoisDoPapel(unittest.TestCase):
    """Nomes inventados. O que sobrava na decisão do TRT-12 depois de "sócio", "funcionária", "executado" ou "espólio de"."""
    def d(self, t):
        return djen._esconder_por_papel(t, "[parte]")

    def test_pessoa_sai(self):
        for antes, depois in (
            ("salário da funcionária Joana ao período", "salário da funcionária [parte] ao período"),
            ("excluir o executado Zuleidino do polo", "excluir o executado [parte] do polo"),
            ("os sócios ZULEIDINO PRATES DE LIMA e [parte] do polo", "os sócios [parte] e [parte] do polo"),
            ("os sócios ZULEIDINO PRATELLI E PAVTESTE HOLDING S.A. do polo", "os sócios [parte] E PAVTESTE HOLDING S.A. do polo"),
            ("AGRAVO (Espólios de Zuleidino Prates Pratelli e de [parte]).", "AGRAVO (Espólios de [parte] e de [parte])."),
            ("E DE [parte]´AVIS PRATELLI. Por", "E DE [parte]. Por"),
        ):
            self.assertEqual(self.d(antes), depois)

    def test_a_regra_vale_no_caminho_de_verdade(self):
        """A regra já existiu sem ninguém chamar: aqui se confere pela função que a coleta e o reprocessamento usam."""
        e, d, _, _ = djen.refazer("EXECUÇÃO. Ocultação de bens do executado Zuleidino, comprovada.", "Por unanimidade, NEGAR PROVIMENTO ao recurso para limitar o salário-substituição da funcionária Joana ao período.")
        self.assertIn("executado [nome omitido]", e)
        self.assertIn("funcionária [parte] ao", d)

    def test_orgao_empresa_e_palavra_comum_ficam(self):
        for t in ("recurso do réu, Município de Navegantes", "recurso da executada Fundação de Previdência", "AGRAVO DA PRIMEIRA EXECUTADA. No mérito",
                  "inclusão do sócio Sr. [parte] no polo", "(SÓCIO DA EMPRESA) e acrescer", "réu Banco do Brasil", "O trabalhador Bombeiro Civil tem jornada"):
            self.assertEqual(self.d(t), t)


if __name__ == "__main__":
    unittest.main()
