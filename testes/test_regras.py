import contextlib
import io
import os
import re
import sys
import threading
import time
import unittest
from datetime import date
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import contextlib
import io
import tempfile
from unittest import mock

import base
import informativos_tjsc as I
import regras as R
import regras_tj as J
import reprocessar
import reler_tjsc
import regras
import regras_tj
import tjba
import tjms_repojus
import tjmt_repojus
import tjrr
import tjto
import tjpr
import tjsc
import base
import coletor
import repetidos_tjsc
import trf4
import stf
import superiores
import tjdft
import tst
from leitor_json import objetos

R.registrar_julgadores(["Marco Aurélio Bellizze"])


class Nomes(unittest.TestCase):
    def esconde(self, texto, *nomes):
        t = R.esconder_pessoas(texto)
        for n in nomes:
            self.assertNotIn(n, t)
        return t

    def test_partes(self):
        self.esconde("Recurso especial de LEANDRO provido. Recurso de IGOR não conhecido", "LEANDRO", "IGOR")
        self.esconde("interposto por EDEGAR LUÍS CASPERS STRAGLIOTTO e, por fim", "EDEGAR", "CASPERS", "STRAGL")
        self.esconde("vítimas Ana Souza, Gabriele Serafim Antonin, Carla Fernanda Wolf e outros", "Ana", "Gabriele", "Carla", "Wolf")
        self.esconde("pedido de extensão de Franco João Pedro da Silva", "Franco", "Silva")
        self.esconde("CPF 123.456.789-09 e fulano@exemplo.com, tel. (48) 99999-1234", "123.456", "fulano@", "99999")

    def test_papel_antes_do_nome_em_maiusculas(self):
        for t in ("RECURSO DE REVISTA INTERPOSTO PELO RECLAMANTE ROBERTO JUNIOR FICTONI DA SILVA. HORAS EXTRAS.", "AGRAVO INTERPOSTO PELA PARTE EXECUTADA MARTA MARIA FICTONI. EXECUÇÃO.",
                  "RECURSO INTERPOSTO PELO ESPÓLIO DE JOÃO PEREIRA FICTONI. VÍNCULO."):
            self.assertNotIn("FICTONI", J.esconder(t))
        for t in ("RECURSO INTERPOSTO PELO RECLAMADO MUNICÍPIO DE SÃO JOAQUIM DA BARRA. TERCEIRIZAÇÃO.", "RECURSO INTERPOSTO PELA RECLAMADA. HORAS EXTRAS.", "RECURSO INTERPOSTO PELA RECLAMADA FUNDAÇÃO OSWALDO CRUZ. HORAS EXTRAS."):
            self.assertEqual(J.esconder(t), t)

    def test_sobrenome_pessoa(self):
        for t in ("Agravo interposto por Marcelo Pessoa Fictoni contra decisão.", "Denúncia oferecida contra Maria Pessoa de Fictoni em relação aos crimes."):
            self.assertNotIn("Fictoni", R.esconder_pessoas(t))
        for t in ("Comarca de João Pessoa, na Paraíba.", "Pedro, Pessoa Jurídica de direito privado.", "Rel. Des. Ricardo Pessoa de Mello Teste, j. 1.1.2020.", "RELATOR (A): RICARDO PESSOA DE MELLO TESTE; ÓRGÃO", "SANTA CATARINA EM FACE DE DUAS PESSOAS"):
            self.assertEqual(R.esconder_pessoas(t), t)

    def test_prenome_solto(self):
        for t, nomes in (("PEDIDO DE CONDENAÇÃO DA RÉ DANIELA QUE NÃO PARTICIPOU DO ATO", ["DANIELA"]),
                         ("CONDENAÇÃO DE LUCAS POR TRÁFICO DE DROGAS QUE SE IMPÕE. DROGAS QUE BRUNO GUARDAVA.", ["LUCAS", "BRUNO"]),
                         ("RECURSO DOS RÉUS DOGLAS E LUAN. DEPOIMENTO PRESTADO POR BÁRBARA COMO TESTEMUNHA", ["DOGLAS", "LUAN", "BÁRBARA"]),
                         ("JUÍZO DE ADMISSIBILIDADE. NÃO CONHECIMENTO EM RELAÇÃO À RÉ LETÍCIA. INCONFORMISMO", ["LETÍCIA"]),
                         ("acerca da participação de Thiago na ação criminosa", ["Thiago"])):
            e = J.esconder(t)
            for n in nomes:
                self.assertNotIn(n, e)
            self.assertIn(t.split()[-1], e)

    def test_solto_mantem(self):
        for t in ("AÇÃO AJUIZADA PELO MUNICÍPIO DE LAURO MULLER EM FACE DE PROPRIETÁRIO", "AUSÊNCIA DE MARCOS DIVISÓRIOS ENTRE OS IMÓVEIS",
                  "ATÉ 30 DE MARÇO DE 2021", "HOSPITAL DE CARIDADE. CIDADE DE DIONÍSIO CERQUEIRA", "(REL. ANTONIO AUGUSTO BAGGIO E UBALDO, SEGUNDA CÂMARA)",
                  "RECURSO DE WILLIAN TERRAPLANAGEM LTDA CONTRA A SENTENÇA", "GILMAR MENDES E ALEXANDRE DE MORAES"):
            self.assertEqual(J.esconder(t), t)

    def test_prenome_raro_sozinho(self):
        for t, some in (("DAR PROVIMENTO AO RECURSO DE DORGEVAL E NEGAR AO DO MP", "DORGEVAL"), ("Provido o recurso de Dorgeval e parcialmente providos os demais", "Dorgeval"),
                        ("RECURSO DO RÉU GLEUDES PROVIDO", "GLEUDES"), ("contra sentença que condenou Pedro pelos crimes", "Pedro"), ("drogas do corréu Vigan, pois", "Vigan"),
                        ("NEGAR PROVIMENTO AO RECURSO DO MATHEUS", "MATHEUS"), ("O APELO DE EUGINO. UNÂNIME", "EUGINO"), ("interpostas por [nome omitido] Diniz contra", "Diniz")):
            s = R.esconder_pessoas(t)
            self.assertNotIn(some, s); self.assertIn("[nome omitido]", s)

    def test_sobrenome_que_ficou_para_tras(self):
        self.assertEqual(regras.esconder_pessoas("A testemunha MARCELO DIAS FERREIRA JUNIOR, policial"), "A testemunha [nome omitido], policial")
        self.assertEqual(regras.esconder_pessoas("a [nome omitido] costa receber na data"), "a [nome omitido] costa receber na data")
        for fica in ("Min.(a) Diva Malerbi (Desembargadora Convocada TRF 3ª Região), Segunda Turma", "a 40 minutos (trator John Deere 6145) no período"):
            self.assertEqual(regras.esconder_pessoas(fica), fica)

    def test_dativo_punibilidade_lista_oab_e_placa(self):
        for antes, depois in [
            ("honorários do defensor dativo Ito de Sá (OAB/SC n. 21.520) em R$ 409,11", "honorários do defensor dativo [nome omitido] (OAB/SC n. [número omitido]) em R$ 409,11"),
            ("EXTINTA A PUNIBILIDADE DE ZOE DOMINGUES DE FREITAS E CASTRO, COM FUNDAMENTO", "EXTINTA A PUNIBILIDADE DE [nome omitido], COM FUNDAMENTO"),
            ("de cada um (Luana, Joelsinor e Fernando Silveira).", "de cada um ([nome omitido], [nome omitido] e [nome omitido])."),
            ("da primeira recorrente (Mariana), apesar", "da primeira recorrente ([nome omitido]), apesar"),
            ("o veículo Gol, placas ABC1D23, foi", "o veículo Gol, placas [dado omitido], foi"),
            ("lançamentos na conta corrente nº 01.234.567-8, agência nº 0123", "lançamentos na conta corrente nº [dado omitido], agência nº 0123"),
            ("CONTRATO DE CONTA-CORRENTE N. 1.234-5 NÃO APRESENTADO", "CONTRATO DE CONTA-CORRENTE N. [dado omitido] NÃO APRESENTADO"),
            ("prestação de contas n. 0000123-45.2010.8.24.0021", "prestação de contas n. 0000123-45.2010.8.24.0021"),
        ]:
            self.assertEqual(regras.esconder_pessoas(antes), depois)
        for fica in ["EXTINÇÃO DA PUNIBILIDADE DE OFÍCIO. EXTINTA A PUNIBILIDADE DO CRIME DE FURTO QUALIFICADO.", "Estatuto da OAB 8.906/94", "a OAB/SC atuou", "em Florianópolis e Joinville", "o réu (Santa)", "Rel. Des. Fed. Baltazar de Figueiredo Bezerra Filho, D.E. 17.10.2016, julgou",
                     "apelação interposta por Cervejaria HNK BR Ltda. contra", "Apelação interposta por Centro Oncológico AZ do Triângulo"]:
            self.assertEqual(regras.esconder_pessoas(fica), fica)

    def test_julgadora_autor_e_empresa_ficam(self):
        for t in ("REsp 1.234/SP, Rel. Minª Maria Thereza de Assis Moura, Primeira Seção", "relatora Min.ª Maria Isabel Gallotti, Quarta Turma", "Rel.ª Des.ª Ângela de Lourdes Rodrigues, Oitava Turma", "Rel. Des. Aiston Henrique de Souza, Quarta Turma",
                  "Na lição de Sérgio Cavalieri Filho, o dano", "Como ensina José de Aguiar Dias, quem", "(NEVES, Daniel Amorim Assumpção. Manual de direito", "interposto por GOL Linhas Aéreas S/A contra", "interposta por MARINA MORENA COMÉRCIO LTDA",
                  "Mina. MARIA ISABEL GALLOTTI, DJe", "Rel. WILDE MARIA SILVA JUSTINIANO RIBEIRO, 1ª Turma", "Relator Designado: FERNANDO ANTONIO TAVERNARD LIMA, TURMA", "Rel. Des. J.J. Costa Carvalho, 2ª Turma", "Magazine Luiza S/A, recorrida",
                  "Rel. Des. Fed. Nelton Agnaldo Moraes dos Santos, 3ª Turma", "Juíza Federal Conv. Lilian Oliveira da Costa Tourinho, j. 3", "RECURSO DE REVISTA INTERPOSTO PELA GENERAL MOTORS. CORREÇÃO", "AGRAVO DE INSTRUMENTO INTERPOSTO PELO SINTTEL RIO. DISPENSA",
                  "Relator (a): Ademir Modesto de Souza; Órgão Julgador", "CENTRO ESTADUAL DE EDUCACAO TECNOLOGICA PAULA SOUZA. ACÓRDÃO"):
            self.assertEqual(R.esconder_pessoas(t), t)
        for t in ("O réu João Carlos da Silva foi", "Relatora do caso, a vítima Maria Isabel Souza disse", "A TESTEMUNHA SILVA, JOÃO CARLOS PEREIRA. NEGOU"):
            self.assertIn("[nome omitido]", R.esconder_pessoas(t))

    def test_prenome_raro_mantem(self):
        for t in ("Apelação interposta por Samarco Mineração S.A. contra sentença", "RECURSO DE PERSICO PIZZAMIGLIO S.A.", "RECURSO DA RÉ QUALILOG E DA LITISDENUNCIADA", "a ré Tiger não integra a rede de corretoras",
                  "SUBSTITUIÇÃO DA PENA POR RESTRITIVA DE DIREITOS", "PENA DE RECLUSÃO", "SOB PENA DE CONDESCENDER COM A POSTERGAÇÃO", "O ACUSADO GOLPEOU A VÍTIMA COM FACADAS", "DETERMINANDO QUE A RÉ INSTALASSE RELÓGIO",
                  "AGRAVO DE INTRUMENTO", "EMBARGOS DE DECLA RAÇÃO", "RECURSO DE QUALICORP NÃO PROVIDO", "Turma de Recursos de Criciúma, rel.", "apelação interposta por SERPRAM - SERVIÇO DE PRESTAÇÃO DE ASSISTÊNCIA"):
            self.assertEqual(R.esconder_pessoas(t), t)

    def test_mantem(self):
        for t in ("(REsp 1/SP, Rel. Ministro PAULO DE TARSO SANSEVERINO, TERCEIRA TURMA)",
                  "Lei Maria da Penha no Município de Antônio Carlos",
                  "de relatoria do Ministro João Otávio de Noronha", "Marco Aurélio Bellizze votou",
                  "MARCO TEMPORAL DA PRESCRIÇÃO", "interposto pelo Estado de Santa Catarina",
                  "ajuizada por Construtora Tenda S.A."):
            self.assertEqual(R.esconder_pessoas(t), t)


class NomesEmMaiusculas(unittest.TestCase):
    """O nome some; a frase em volta fica inteira. Nomes inventados."""

    def test_para_no_fim_do_nome(self):
        for antes, depois in (
            ("RÉU MAICON E APLICAÇÃO DA BENESSE NA FRAÇÃO", "RÉU [nome omitido] E APLICAÇÃO DA BENESSE NA FRAÇÃO"),
            ("O RÉU JEAN CARLOS, PROVENIENTE DE VIA SECUNDÁRIA. DOCUMENTO", "O RÉU [nome omitido], PROVENIENTE DE VIA SECUNDÁRIA. DOCUMENTO"),
            ("AUTOR RYAN QUE SOFREU FRATURA DA MANDÍBULA E PRECISOU", "AUTOR [nome omitido] QUE SOFREU FRATURA DA MANDÍBULA E PRECISOU"),
            ("APELAÇÃO INTERPOSTA POR ERNESTINA GEREMIAS COSTA CONTRA SENTENÇA", "APELAÇÃO INTERPOSTA POR [nome omitido] CONTRA SENTENÇA"),
            ("RÉUS ANTÔNIO E MÁRIO. TESES COMUNS", "RÉUS [nome omitido]. TESES COMUNS"),
            ("INTERPOSTO POR CARBONO QUÍMICA LTDA. EM RECUPERAÇÃO", "INTERPOSTO POR CARBONO QUÍMICA LTDA. EM RECUPERAÇÃO"),
            ("OBSERVÂNCIA AO MARCO MODULATÓRIO ESTABELECIDO", "OBSERVÂNCIA AO MARCO MODULATÓRIO ESTABELECIDO"),
        ):
            self.assertEqual(J.esconder(antes), depois)

    def test_crianca(self):
        self.assertNotIn("SOFIA", J.esconder("GUARDA PROVISÓRIA DA INFANTE SOFIA MENDES. PEDIDO"))
        self.assertNotIn("Wanderson", J.esconder("o adolescente Wanderson, incumbidos da entrega"))


class Informativo(unittest.TestCase):
    """Formato do PDF mensal do TJSC, com decisões inventadas."""
    SUMAS = "I – SUMAS\n1. Cabe a primeira tese do teste.\n2. Não cabe a segunda tese do teste.\nII – DECISÕES\nCâmaras de Direito Civil\n"
    FIM = "(TJSC, ApCiv {}, 4ª Câmara de Direito Civil, Relator Des. Fulano de Teste, julgado em {})\n"

    def paginas(self):
        return [self.SUMAS + "1. DIREITO CIVIL. AÇÃO DE COBRANÇA. PROVA DO PAGAMENTO QUE CABE AO DEVE-\nDOR. SENTENÇA MANTIDA. RECURSO CONHECIDO E DESPROVIDO.\n" + self.FIM.format("5000001-\n11.2026.8.24.0000", "03/11/2026"),
                "2. DIREITO CIVIL. ALIMENTOS. BINÔMIO NECESSIDADE E POSSIBILIDADE. REDUÇÃO NEGADA. " + "TEXTO QUE SÓ AUMENTA A EMENTA. " * 15 + "RECURSO DESPROVIDO.\n" + self.FIM.format("5000002-22.2026.8.24.0000", "04/11/2026")]

    def test_separa_e_converte(self):
        itens, anunciadas, perdidas = I.separar(self.paginas())
        self.assertEqual((len(itens), anunciadas, perdidas, [i[1] for i in itens]), (2, 2, 0, [1, 2]))
        reg, motivo = I.converter(170, "https://exemplo/170.pdf", itens[0], {})
        self.assertIsNone(motivo)
        self.assertEqual((reg["processo"], reg["julgado"], reg["orgao"], reg["relator"], reg["resultado"], reg["link"]),
                         ("Apelação 5000001-11.2026.8.24.0000", "2026-11-03", "Quarta Câmara de Direito Civil", "Fulano de Teste", "negou", "https://exemplo/170.pdf#page=1"))
        self.assertIn("CABE AO DEVEDOR", reg["ementa"])
        familia, motivo = I.converter(170, "u", itens[1], {})  # família entra: o tribunal publica a ementa, sem as partes
        self.assertEqual((motivo, familia["materia"], familia["resultado"]), (None, "Família e sucessões", "negou"))


class SoEmenta(unittest.TestCase):
    """O portal antigo do TJSC publica a ementa de família e de crimes sexuais, mas não abre o inteiro teor."""
    BLOCO = """<strong>Processo:</strong> <a href="#"><u>5000003-33.2024.8.24.0000 (Acórdão)</u></a><br />
      <strong>Relator:</strong> Fulano de Teste<br /><strong>Orgão Julgador:</strong> Quarta Câmara de Direito Civil<br />
      <strong>Julgado em:</strong> Thu Feb 01 00:00:00 GMT-03:00 2024 <a href='#' onclick="abreIntegra('1','%s','acordao_eproc','7');return false;" ></a><br />
      <strong>Classe:</strong> Apelação<br /><textarea>APELAÇÃO CÍVEL. ALIMENTOS AVOENGOS. OBRIGAÇÃO SUBSIDIÁRIA DOS AVÓS. APELO DE JOSÉ DA SILVA TESTE. RECURSO DESPROVIDO. (TJSC, Apelação n. 5000003-33.2024.8.24.0000)</textarea>"""

    def test_entra_sem_nome_e_com_link_da_pesquisa(self):
        reg, motivo = tjsc.converter(self.BLOCO % "123")
        self.assertIsNone(motivo)
        self.assertEqual((reg["uid"], reg["julgado"], reg["materia"], reg["resultado"], reg["link"]), ("TJSC-123", "2024-02-01", "Família e sucessões", "negou", tjsc.URL))
        self.assertIn("[nome omitido]", reg["ementa"])
        self.assertNotIn("SILVA", reg["ementa"])

    def test_dia_que_tinha_pulado_e_lido_de_novo(self):
        with tempfile.TemporaryDirectory() as pasta:
            arq = os.path.join(pasta, "t.sqlite")
            con = base.abrir(arq)
            con.execute("CREATE TABLE fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
            con.executemany("INSERT INTO arquivos(chave,versao,lidos) VALUES(?,'v',1)", [("tjsc/2025-10-08",), ("tjsc/2025-10-07",)])
            con.execute("INSERT INTO fora VALUES('tjsc/2025-10-07','segredo',1)")
            con.commit()
            lidos = []
            def pagina(dia, pagina, parar, trecho=""):
                lidos.append(str(dia))
                return 1, [self.BLOCO.replace("Thu Feb 01", "Tue Oct 07").replace("2024 <a", "2025 <a") % "9"]
            with mock.patch.object(tjsc, "ler_pagina", pagina), mock.patch.object(sys, "argv", ["tjsc.py", "--maximo", "0", "--base", arq]), contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(tjsc.main(), 4)
            self.assertEqual(lidos, ["2025-10-07"])
            con = base.abrir(arq)
            self.assertEqual((con.execute("SELECT uid FROM acordaos").fetchall()[0][0], con.execute("SELECT count(*) FROM fora").fetchone()[0]), ("TJSC-9", 0))


class Releitura(unittest.TestCase):
    def test_trecho_sem_nome_nem_numero(self):
        t = reler_tjsc.trechos("RÉU [nome omitido] que foi visto saindo da casa da vítima. Art. 155 do Código Penal")
        self.assertEqual(t, ["que foi visto saindo da casa da"])


class Estaduais(unittest.TestCase):
    """Formatos reais das ementas do TJSC, com o texto encurtado."""

    def test_resultado(self):
        for esperado, texto in (
            ("negou", "DIREITO CIVIL. APELAÇÃO CÍVEL. USUCAPIÃO. RECURSO DESPROVIDO. I. CASO EM EXAME 1. Apelação contra sentença. IV. DISPOSITIVO E TESE 7. Recurso conhecido e desprovido. Tese de julgamento: 1. A posse. Dispositivos relevantes citados: CC, art. 1.238. Jurisprudência relevante citada: TJSC, Apelação n. 1, rel. X, recurso provido, j. 1.1.2024."),
            ("negou", "DIREITO DO CONSUMIDOR. RECURSO DA PARTE RÉ. DESPROVIMENTO. I. CASO EM EXAME 1. Trata-se de ação. II. QUESTÃO EM DISCUSSÃO 2. A questão."),
            ("em_parte", "APELAÇÃO CÍVEL. AÇÃO REVISIONAL. RECURSO PARCIALMENTE CONHECIDO E, NESSA PORÇÃO, PROVIDO."),
            ("outro", "APELAÇÕES CRIMINAIS. RECURSO DA RÉ DESPROVIDO E APELO DO AUTOR PARCIALMENTE PROVIDO."),
            ("negou", "EMBARGOS DE DECLARAÇÃO EM APELAÇÃO. OMISSÃO. INEXISTÊNCIA. REDISCUSSÃO. ACLARATÓRIOS REJEITADOS."),
            ("outro", "EMBARGOS DE DECLARAÇÃO. I. CASO EM EXAME 1. X. IV. DISPOSITIVO 5. Embargos de declaração acolhidos, sem efeitos infringentes."),
            ("aceitou", "ENERGIA ELÉTRICA. IV. DISPOSITIVO E TESE 7. Recurso conhecido e provido, julgando-se improcedentes os pedidos da ação principal."),
            ("negou", "MANDADO DE SEGURANÇA. ORDEM CONCEDIDA NA ORIGEM. RECURSO CONHECIDO E DESPROVIDO."),
            ("outro", "MEDICAMENTO. TEMA 1234. JUÍZO DE RETRATAÇÃO NEGATIVO. ACÓRDÃO MANTIDO."),
            # o resultado fecha o cabeçalho; o texto corrido fala de outra coisa
            ("negou", "EMBARGOS DE DECLARAÇÃO. AUSÊNCIA DE OMISSÃO. ACLARATÓRIOS REJEITADOS. 1. Os embargos de declaração não se prestam à reforma do ato decisório. 2. A complementação do julgamento, nesse contexto, não autoriza a prorrogação argumentativa sobre questão já decidida."),
            ("negou", "TRIBUTÁRIO - ICMS - DECADÊNCIA - ORDEM CONCEDIDA. 1. O prazo é de cinco anos. 2. A notificação é o marco. 3. Remessa necessária desprovida."),
            # partes diferentes com sortes diferentes
            ("outro", "ACIDENTE DE TRABALHO. RECURSO DO AUTOR PROVIDO PARA FIXAR A NATUREZA ACIDENTÁRIA E RECURSO DO INSS DESPROVIDO. Comprovada a sequela, o segurado faz jus ao benefício previsto na lei."),
            ("outro", "APELAÇÕES CRIMINAIS. TRÁFICO. RECURSOS CONHECIDOS E PROVIDO TÃO SOMENTE AQUELE INTERPOSTO PELO MINISTÉRIO PÚBLICO."),
            ("outro", "APELAÇÕES CÍVEIS. RECURSO DA AUTORA CONHECIDO E PROVIDO. RECLAMO DO INSS CONHECIDO E DESPROVIDO. HONORÁRIOS RECURSAIS FIXADOS."),
            ("outro", "CONFLITO NEGATIVO DE COMPETÊNCIA. VARA ÚNICA. COMPETÊNCIA DO JUÍZO SUSCITADO. CONFLITO NEGATIVO DE COMPETÊNCIA ACOLHIDO."),
            ("nao_identificado", "APELAÇÃO CÍVEL. SENTENÇA QUE JULGOU PROCEDENTE O PEDIDO. HONORÁRIOS MAJORADOS PARA 15%."),
        ):
            self.assertEqual(J.resultado(texto), esperado, texto)

    def test_materia(self):
        civil, publico = ("Consumidor", "Empresarial", "Civil", "Processo civil"), ("Previdenciário", "Tributário", "Administrativo", "Ambiental", "Processo civil")
        self.assertEqual(J.materia("APELAÇÃO CÍVEL. AÇÃO REVISIONAL. CONTRATO DE EMPRÉSTIMO PESSOAL.", "Quarta Câmara de Direito Comercial", "Apelação", civil), "Consumidor")
        self.assertEqual(J.materia("ACIDENTE DO TRABALHO - ALEGADA REDUÇÃO DA CAPACIDADE", "Quinta Câmara de Direito Público", "Apelação", publico), "Previdenciário")
        self.assertEqual(J.materia("EMBARGOS DE DECLARAÇÃO. ART. 1.022 DO CPC. REJEITADOS.", "Quarta Câmara de Direito Comercial", "Apelação", civil), "Processo civil")

    def test_nomes(self):
        self.assertNotIn("Schultz", J.esconder("Apelação interposta pelo espólio de Egon Schultz e outros"))
        self.assertNotIn("Reslan", J.esconder("O demandante, Vyctor Reslan Fabeni, interpôs recurso"))
        self.assertNotIn("Kormann", J.esconder("Reexame de apelação por Orides Kormann. Na hipótese, tem-se que Orides Kormann não recorreu"))
        self.assertNotIn("JACQUELINE", J.esconder("PRETENSA ABSOLVIÇÃO DA APELANTE JACQUELINE. MATERIALIDADE"))
        self.assertNotIn("BRUNO", J.esconder("CONDENAÇÃO MANTIDA. ACUSADOS BRUNO E RODRIGO. DOSIMETRIA. ACUSADO BRUNO. PENA."))
        # julgador, doutrina, cidade, mês e parte que é empresa ficam
        for t in ("Apelação n. 5005667-07.2023.8.24.0041, rel. Volnei Celso Tomazini, Segunda Câmara de Direito Público", "NOS MESES DE MARÇO E ABRIL DE 1990",
                  "RECURSO INTERPOSTO PELA CASA BANCÁRIA. JUROS", "conforme leciona Daniel Amorim Assumpção Neves, deve o recorrente", "INSTAURADO TEMPESTIVAMENTE. MARCOS INTERRUPTIVOS",
                  "débitos com a ré TIM S.A., mas julgou improcedente", "concurso\". (STJ, Min. Hamilton Carvalhido).", 'OPERAÇÃO "ROSA DOS VENTOS".', "contra o Município de Lages", "proprietário no Loteamento Esplanada Verde", "em face de Banco Bradesco S.A."):
            self.assertEqual(J.esconder(t), t)


class Resultado(unittest.TestCase):
    def test_decisoes(self):
        for esperado, texto in (
            ("negou", "por unanimidade, negar provimento ao recurso"),
            ("negou", "por unanimidade, conhecer parcialmente do recurso, mas lhe negar provimento"),
            ("negou", "por unanimidade, negar provimento ao recurso e conceder a ordem, de ofício"),
            ("negou", "por unanimidade, conhecer do agravo para negar provimento ao recurso especial"),
            ("nao_conheceu", "por unanimidade, não conhecer do pedido e conceder \"Habeas Corpus\" de ofício"),
            ("aceitou", "por maioria, dar provimento ao recurso"),
            ("aceitou", "por unanimidade, conhecer do recurso e lhe dar provimento"),
            ("em_parte", "por unanimidade, conhecer do recurso e lhe dar parcial provimento"),
            ("em_parte", "por unanimidade, conhecer parcialmente do recurso e, nessa parte dar-lhe provimento"),
            ("outro", "por unanimidade, acolher os embargos de declaração, sem efeitos modificativos"),
            ("outro", "por unanimidade, negar provimento ao recurso de X e dar provimento ao recurso de Y"),
            ("nao_identificado", "por unanimidade, nos termos do voto"),
        ):
            self.assertEqual(R.resultado("Vistos, acordam os Ministros, " + texto + ", nos termos do voto. "
                                         "Os Srs. Ministros A e B votaram com o Sr. Ministro Relator."), esperado, texto)

    def test_consequencia_nao_muda_o_resultado(self):
        """"Dar provimento para julgar improcedente o pedido" aceitou o recurso; a preliminar rejeitada também não conta."""
        for esperado, texto in (
            ("aceitou", "dar provimento ao recurso do INSS, para julgar improcedente o pedido inicial"),
            ("aceitou", "conhecer do recurso, rejeitar a preliminar e, no mérito, dar-lhe provimento para julgar procedentes os pedidos"),
            ("aceitou", "dar provimento ao recurso para julgar parcialmente procedentes os pedidos iniciais"),
            ("em_parte", "rejeitar a preliminar e dar-lhe parcial provimento, para indeferir a tutela"),
            ("em_parte", "conhecer do recurso e dar-lhe provimento em parte para reformar a sentença e julgar improcedente o pedido de dano moral"),
            ("negou", "negar provimento ao recurso, observada a gratuidade da justiça concedida à autora"),
            # recursos diferentes com sortes diferentes continuam de fora da conta
            ("outro", "negar provimento ao apelo do réu e dar provimento ao recurso da autora"),
            ("outro", "rejeitar os embargos de declaração do banco e dar provimento ao recurso da autora"),
            ("outro", "dar provimento ao agravo interno para, no mérito, denegar a segurança"),
        ):
            self.assertEqual(R.resultado("por unanimidade, " + texto + "."), esperado, texto)

    def test_agravo_aceito_para_negar_o_principal(self):
        d = "acordam, por unanimidade, dar provimento ao recurso, nos termos do voto."
        self.assertEqual(R.resultado(d, "X. 5. Agravo interno provido para reconsiderar a decisão e conhecer do agravo para não conhecer do recurso especial."), "outro")
        self.assertEqual(R.resultado(d, "X. 5. Recurso especial provido."), "aceitou")

    def test_decisao_sem_advogado(self):
        d = R.limpar_decisao("Vistos, acordam os Ministros, por unanimidade, negar provimento ao recurso, nos termos do voto. "
                             "Sustentou oralmente o Dr. Pedro Silva, pela parte AGRAVANTE: MARIA SILVA")
        self.assertEqual(d, "por unanimidade, negar provimento ao recurso")


    def test_escrita_dos_tribunais(self):
        for ementa, r in (
            ("RECURSO INOMINADO. CONSUMIDOR. Sentença mantida pelos próprios fundamentos, conforme o artigo 46 da Lei 9.099/95.Recurso improvido.", "negou"),
            ("RECURSO INOMINADO. DANO MORAL. SENTENÇA DE ORIGEM MANTIDA POR SEUS TERMOS. ART. 46 DA LEI 9.099/95.", "negou"),
            ("EMBARGOS DE DECLARAÇÃO. OMISSÃO. NÃO OCORRÊNCIA. RECURSONÃO CONHECIDO.", "nao_conheceu"),
            ("APELAÇÃO CÍVEL. EMPRÉSTIMO. Não há vício e o pedido de danos morais fica afastado.- Apelo conhecido e não provido.", "negou"),
            ("EMBARGOS DE DECLARAÇÃO. REDISCUSSÃO. EMBARGOS CONHECIDOS E REJEITADOS.", "negou")):
            self.assertEqual(regras_tj.resultado(ementa), r, ementa)

    def test_bahia_decide_no_meio_do_texto(self):
        fim = " Sem custas e honorários. Salvador, data registrada no sistema. Juíza Relatora"
        for meio, r in (
            ("Ante o exposto, decido, monocraticamente, CONHECER e NEGAR PROVIMENTO ao recurso interposto, condenando ao pagamento de custas.", "negou"),
            ("Ante o exposto, decido monocraticamente CONHECER e DAR PARCIAL PROVIMENTO ao recurso interposto, para declarar a inexigibilidade dos débitos.", "em_parte"),
            ("Ante o exposto, decido negar seguimento ao recurso, por ser intempestivo.", "negou"),
            ("Assim, voto no sentido de conhecer e dar provimento ao recurso, para reduzir o valor.", "aceitou")):
            self.assertEqual(tjba.classificar("RECURSO INOMINADO. SERVIÇO ESSENCIAL. " + meio + fim, None, "Primeira Turma Recursal", "Recurso Inominado")[1], r, meio)

    def test_nome_que_nao_e_de_parte(self):
        for t in ("Instituto Nacional de Estudos e Pesquisas Educacionais Anísio Teixeira (INEP) contra a decisão",
                  "(TJPR - 11ª Câmara Cível - Rel.: Des.(a) Lenice Fictícia, 7ª Câmara Cível, j. 29.03.2020)"):
            self.assertEqual(regras_tj.esconder(t), t)
        self.assertEqual(regras.devolver("PESQUISAS EDUCACIONAIS [nome omitido] - INEP"), "PESQUISAS EDUCACIONAIS ANÍSIO TEIXEIRA - INEP")
        self.assertEqual(tjba.pessoas(["Mato Grosso do Sul", "Fulana Fictoni Prado"]), {"Fulana Fictoni Prado"})
        self.assertEqual(tjba.apagar("o Município de Coronel Fictício e o autor Coronel Fictício", ["Coronel Fictício"]), "o Município de Coronel Fictício e o autor [nome omitido]")


class Materia(unittest.TestCase):
    def test_ramos(self):
        for esperado, texto in (
            ("Processo civil", "PROCESSUAL CIVIL. EMBARGOS DE DECLARAÇÃO NO AGRAVO INTERNO. OMISSÃO. 1. Ausentes os vícios do art. 1.022 do CPC."),
            ("Processo civil", "AGRAVO INTERNO. AUSÊNCIA DE IMPUGNAÇÃO ESPECÍFICA. SÚMULA Nº 182/STJ. 1. A decisão deve ser impugnada."),
            ("Civil", "DIREITO CIVIL. AÇÃO DE USUCAPIÃO. 1. Posse mansa."),
            ("Civil", "RESPONSABILIDADE CIVIL. ACIDENTE DE TRÂNSITO. 1. Dever de indenizar."),
            ("Família e sucessões", "CIVIL E PROCESSUAL CIVIL. FAMÍLIA. ALIMENTOS. 1. Pensão."),
            ("Consumidor", "PROCESSUAL CIVIL. PLANO DE SAÚDE. NEGATIVA DE COBERTURA. 1. Rol da ANS."),
            ("Tributário", "PROCESSUAL CIVIL E TRIBUTÁRIO. ICMS. 1. Base de cálculo."),
        ):
            self.assertEqual(R.materia(texto), esperado, texto)


class Leitor(unittest.TestCase):
    def test_chave_sobrando_e_blocos(self):
        b = '[ {"a": "ção }{"},\r\n{"a": 2}\r\n} ]'.encode()
        for bloco in (1, 7, 1000):
            self.assertEqual([o["a"] for o in objetos(io.BytesIO(b), bloco)], ["ção }{", 2])


class Trf4(unittest.TestCase):
    def test_agrupar(self):
        g = trf4.agrupar([("a", 60), ("b", 50), ("c", 40), ("d", 300), ("e", 10)])
        self.assertEqual(sorted(v for vs, _ in g for v in vs), list("abcde"))
        self.assertEqual([v for v, n in g if n > trf4.POR_PAGINA], [["d"]])

    def test_opcoes(self):
        h = '<input type="checkbox" name="ckbFiltrorelator[]" id="r1" value="FULANA &amp; CIA"/> <label for="r1"> FULANA (1.234)</label>'
        self.assertEqual(trf4.opcoes(h, "ckbFiltrorelator[]"), [("FULANA & CIA", 1234)])

    def test_origem_no_formulario(self):
        """TJSC e turmas recursais usam o mesmo site: o que muda é a origem e o tipo de documento do pedido."""
        try:
            for sigla, esperado in (("TRSC", ("3", "7")), ("TJSC", ("1", "1")), ("TRF4", ("1", "1"))):
                trf4.configurar(sigla)
                self.assertEqual((trf4.SIGLA, trf4.ORIGEM, trf4.TIPO), (sigla, *esperado))
        finally:
            trf4.configurar("TRF4")
        self.assertEqual(trf4.competencia("1ª Turma Recursal", "Apelação Criminal", "TRSC"), ("Criminal",))
        for classe, ementa, area in (("PROCEDIMENTO DO JUIZADO ESPECIAL CÍVEL", "RECURSO INOMINADO. AÇÃO INDENIZATÓRIA. FALHA NA PRESTAÇÃO DO SERVIÇO. TELEFONIA MÓVEL.", "Consumidor"),
                                     ("RECURSO CÍVEL", "RECURSO INOMINADO. JUIZADO ESPECIAL DA FAZENDA PÚBLICA. ADICIONAL DE INSALUBRIDADE. SERVIDORA MUNICIPAL.", "Administrativo")):
            self.assertEqual(trf4.classificar(ementa, "Por unanimidade, negar provimento ao recurso.", "1ª Turma Recursal", classe, "TRSC"), (area, "negou"))

    def test_cidade_e_relator_designado_ficam(self):
        """Cidade com nome de gente e relator designado não são partes. O nome ao lado continua escondido."""
        for t in ("SERVIDORA DO MUNICÍPIO DE GOVERNADOR CELSO RAMOS. CARGO DE AUXILIAR", "HOSPITAL MUNICIPAL RUTH CARDOSO",
                  "REL. PAULO MARCOS DE FARIAS E BORBA, REL. DESIGNADO (A) JAQUELINE FATIMA ROVER, J. 06-03-2025"):
            self.assertEqual(regras_tj.esconder(t), t)
        self.assertEqual(regras_tj.esconder("MUNICÍPIO DE LAGES E JOÃO CARLOS PEREIRA. RECURSO"), "MUNICÍPIO DE LAGES E [nome omitido]. RECURSO")
        self.assertEqual(regras_tj.esconder("RECURSO DO MUNICÍPIO DE BLUMENAU CONTRA PEDRO DA SILVA"), "RECURSO DO MUNICÍPIO DE BLUMENAU CONTRA [nome omitido]")

    def test_classificar(self):
        m, r = trf4.classificar("PREVIDENCIÁRIO. APOSENTADORIA ESPECIAL. 1. Ruído.", "Por unanimidade, dar parcial provimento à apelação.", "9ª Turma", "Apelação Cível")
        self.assertEqual((m, r), ("Previdenciário", "em_parte"))


class Superiores(unittest.TestCase):
    PARTES = "PACTE.(S)  : JOÃO DA SILVA TESTE \nADV.(A/S)  : MARIA ADVOGADA (1/SC)\nCOATOR(A/S)(ES) : SUPERIOR TRIBUNAL DE JUSTIÇA"

    def stf(self, **k):
        return stf.converter({"id": "sjur1", "titulo": "HC 1 AgR", "processo_classe_processual_unificada_classe_sigla": "HC", "relator_processo_nome": "EDSON FACHIN (Presidente)",
                              "julgamento_data": "2026-01-02", "orgao_julgador": "Primeira Turma", "ementa_texto": "Ementa: Direito penal. Habeas corpus de João da Silva Teste. Tráfico de drogas.",
                              "acordao_ata": "A Turma, por unanimidade, negou provimento ao agravo regimental, nos termos do voto do Relator. Falou a Dra. Maria Advogada. Primeira Turma, Sessão Virtual.",
                              "partes_lista_texto": self.PARTES, **k})

    def test_stf(self):
        r, _ = self.stf()
        self.assertNotIn("Silva", r["ementa"])
        self.assertNotIn("Advogada", r["decisao"])
        self.assertEqual((r["relator"], r["materia"], r["resultado"], r["orgao"]), ("Edson Fachin", "Criminal", "negou", "Primeira Turma"))

    def test_stf_segunda_leitura(self):
        r = lambda d: superiores.classificar("Agravo regimental.", d, "", "ARE", "STF")[1]
        self.assertEqual(r("A Turma, por unanimidade, negou provimento ao agravo regimental e, com amparo no § 11 do art. 85 do CPC, majorou em 10% a verba honorária."), "negou")
        self.assertNotEqual(r("Após o voto do Ministro Fulano, que negava provimento ao agravo, pediu vista o Ministro Beltrano."), "negou")
        self.assertNotEqual(r("A Turma, por maioria, deu provimento ao agravo para indeferir a ordem de habeas corpus."), "aceitou")

    def test_rotulo_ementa(self):
        self.assertEqual(R.sem_rotulo("Ementa: Direito penal."), "Direito penal.")
        self.assertEqual(R.sem_rotulo("Ementário de decisões."), "Ementário de decisões.")

    def test_stf_sigilo(self):
        r, _ = self.stf(partes_lista_texto="PACTE.(S) : SOB SIGILO")
        self.assertTrue(r["processo"].endswith(" em segredo de justiça") and not re.search(r"\d", r["processo"]))
        self.assertEqual(r["link"], "https://jurisprudencia.stf.jus.br/pages/search")

    def test_stf_partes_publicas(self):
        self.assertEqual(stf.pessoas("AGTE.(S) : ESTADO DE SANTA CATARINA\nAGDO.(A/S) : FULANO DE TAL E OUTRO(A/S)"), {"FULANO DE TAL"})

    def test_tst(self):
        r, _ = tst.converter({"id": "a", "numFormatado": "Ag-ROT - 0000001-02.2025.5.12.0000", "dtaJulgamento": "2026-01-02", "ementa": "RECURSO ORDINÁRIO. AÇÃO RESCISÓRIA. PROVA NOVA.",
                              "nomRelatorSemTratamento": "MORGANA DE ALMEIDA", "orgaoJudicante": {"descricao": "SDI-2"}, "codCPFSignatario": "11122233344",
                              "dispositivo": ", por unanimidade, negar provimento ao agravo. Brasília, 2 de janeiro de 2026. MORGANA DE ALMEIDA Ministra Relatora"})
        self.assertEqual((r["processo"], r["resultado"], r["decisao"]), ("Ag-ROT 0000001-02.2025.5.12.0000", "negou", "por unanimidade, negar provimento ao agravo."))
        self.assertNotIn("11122233344", str(r))
        self.assertIn("&numProc=0000001&digProc=02&anoProc=2025&numTribunal=12&numVara=0000&julgamentoInicial=2026-01-02&", r["link"])

    def test_tst_cabecalho(self):
        for antes in ("A C Ó R D Ã O(6ª Turma)GMACC/kors/hta", "A C Ó R D Ã O7ª TurmaGMAAB/KAB ", "GMLBC/cja/ ", "7ª Turma GMAAB/LP ", "A C Ó R D Ã OSbDI-1GMJRP/rb/JRP "):
            self.assertEqual(tst._CABECALHO.sub("", antes + "AGRAVO INTERNO. HORAS"), "AGRAVO INTERNO. HORAS")
        self.assertEqual(tst._CABECALHO.sub("", "AGRAVO DA 7ª Turma. GRATIFICAÇÃO"), "AGRAVO DA 7ª Turma. GRATIFICAÇÃO")

    def tjdft(self, **k):
        return tjdft.converter({"uuid": "u-1", "identificador": "123", "dataJulgamento": "2026-11-04T03:00:00.000Z", "dataPublicacao": None, "codigoClasseCnj": 198, "segredoJustica": False,
                                "processo": "0700001-02.2025.8.07.0001", "nomeRelator": "ALVARO CIARLINI", "descricaoOrgaoJulgador": "2ª TURMA CÍVEL",
                                "ementa": "APELAÇÃO CÍVEL. CONSUMIDOR. PLANO DE SAÚDE. NEGATIVA DE COBERTURA.", "decisao": "CONHECIDO. PROVIDO. UNÂNIME", **k})

    def tjpr(self, segredo="Não", ementa="EMENTA: APELAÇÃO CÍVEL. PLANO DE SAÚDE. I. CASO EM EXAME1. Negativa de cobertura.", integra="Ante o exposto, voto no sentido de CONHECER e DAR PROVIMENTO ao recurso. É como voto."):
        campos = "".join(f'<tr><td colspan="5"><b>{n}:</b> {v}</td></tr>' for n, v in (("Segredo de Justiça", segredo), ("Relator(a)", "substituto jose de tal e souza</br> <i>Desembargador</i>"),
                         ("Órgão Julgador", "9ª Câmara Cível"), ("Data do Julgamento", "Fri Nov 06 00:00:00 BRT 2026"), ("Fonte/Data da Publicação", "Mon Nov 09 00:00:00 BRT 2026")))
        return (f'DOCUMENTO 1</b><input name="idsSelecionadosImp" value="41001"><td><b>Processo:</b><div>0000001-02.2025.8.16.0001</div> (Acórdão)</td>{campos}'
                f'<div id="ementa41001">{ementa}</div>' + (f"<b>Íntegra do Acórdão</b><div>{integra}</div>" if integra else ""))

    def test_segredo_prenome_solto_e_numero_com_digito_a_mais(self):
        for t in ("(USUÁRIO IDENTIFICADO COMO “LUIS_FICTO12”). FIM", "USUÁRIO “LUIS_FICTO12”). FIM", "o perfil “luisficto” enviou. FIM", "a conta @luisficto no aplicativo. FIM", "o e-mail luisficto@exemplo.com foi. FIM"):
            self.assertNotIn("ficto", regras.esconder_em_segredo(t).lower()); self.assertIn("FIM", regras.esconder_em_segredo(t))
        for t in ("CONHECIDO E DESPROVIDO_________Dispositivos relevantes", "danos1____________ morais"):
            self.assertEqual(regras.esconder_em_segredo(t), t)
        for t, certo in (("em regime fechado. Lucas foi condenado", "em regime fechado. [nome omitido] foi condenado"), ("o recorrente/Fabiano suscita nulidade", "o recorrente/[nome omitido] suscita nulidade"),
                         ("pelo vulgo “Danilo” em seus", "pelo vulgo “[nome omitido]” em seus"), ("medidas dos autos n. 00000001-60.2026.8.07.0019 em vigor", "medidas dos autos n. [número omitido] em vigor"),
                         ("nos autos nº 0006974-30.2023.8.16.00130, pela", "nos autos nº [número omitido], pela"), ("não provido.0035991-16.2023.8.16.0000 (", "não provido.[número omitido] ("),
                         ("AGRAVO Nº 0025579-60.2022 (AGRAVANTE 1", "AGRAVO Nº [número omitido] (AGRAVANTE 1"), ("AUTOS N° 1833-22.2021.8.16, QUE", "AUTOS N° [número omitido], QUE"), ("AGRAVO N. 0002523.37.2018. PLEITO", "AGRAVO N. [número omitido]. PLEITO"), ("INSTRUMENTO (54301-75.2020) QUE", "INSTRUMENTO ([número omitido]) QUE"), ("PIC n. MPPR-0046.23.169368-3 (", "PIC n. MPPR-[número omitido] ("), ("nº MPPR-0088.24.4404-5, inst", "nº MPPR-[número omitido], inst"), ("Ap 0001073- 55.2020.8.16.0205, Rel", "Ap [número omitido], Rel"),
                         ("AUTOS Nº 0017023-29.2018.8.16.018. SUCUMBÊNCIA", "AUTOS Nº [número omitido]. SUCUMBÊNCIA"), ("em 27.09.2022; Lei 11.340/2006, CEP 80000-000", "em 27.09.2022; Lei 11.340/2006, CEP 80000-000"),
                         ("reprovabilidade das condutas de PATRICK, uma vez", "reprovabilidade das condutas de [nome omitido], uma vez"), ("morto por [nome omitido], Fernando, Datinho (vulgo)", "morto por [nome omitido], [nome omitido], Datinho (vulgo)"),
                         ("dias-multa; Ana Paula, pela prática", "dias-multa; [nome omitido], pela prática"), ("3.7 Para Alexandre (apelo 2)", "3.7 Para [nome omitido] (apelo 2)"),
                         ("(FACHIN, Luiz Edson. Questões de direito civil)", None),
                         ("ao quarto da Declarante Durval afirmou", "ao quarto da Declarante [nome omitido] afirmou"), ("até região do matagal. Segundo narrado por JONAS, as ameaças", "até região do matagal. Segundo narrado por [nome omitido], as ameaças"),
                        
                         ("teme que LARISSA esteja sendo citada", "teme que [nome omitido] esteja sendo citada"), ("INDICATIVA DE QUE VANDERLEI FOI AUTOR", "INDICATIVA DE QUE [nome omitido] FOI AUTOR"),
                         ("(TARTUCE, Flávio. Manual de Direito Civil)", None), ("a mudança para João Pessoa/PB foi comunicada", None)):
            self.assertEqual(regras.esconder_em_segredo(t), certo or t)

    def test_papel_com_prenome_fora_da_lista(self):
        for t, fica in (("BOLSA DA VÍTIMA ZULDINA FICTA DE SOUSA, MEDIANTE AMEAÇA. ZULDINA FICTA DE SOUSA CONFIRMOU.", "BOLSA DA VÍTIMA [nome omitido], MEDIANTE AMEAÇA. [nome omitido] CONFIRMOU."),
                        ("A ré ZULDINÉIA PAES DA SILVA DOS SANTOS apelou.", "A ré [nome omitido] apelou."), ("a vítima, Sra. Zuldina Rocha, morreu", "a vítima, Sra. [nome omitido], morreu"),
                        ("CULPA EXCLUSIVA DA VÍTIMA. SENTENÇA MANTIDA", None), ("RÉU PRESO EM FEIRA DE SANTANA. COSTA NEGADA", None), ("AUTORA ZULDINA ROCHA COMÉRCIO LTDA", None)):
            self.assertEqual(regras._esconder_por_sobrenome(t), fica or t)

    def tjba(self, ementa, codigo="abc-1"):
        return tjba.converter({"hash": codigo, "dataPublicacao": "2025-11-12T03:00:00.000Z", "numeroProcesso": "8000001-02.2025.8.05.0001", "relator": {"nome": "MARIA RELATORA FICTA"},
                               "orgaoJulgador": {"nome": "SEGUNDA CAMARA CÍVEL"}, "classe": {"descricao": "Apelação"}, "ementa": ementa})

    def test_nomes_no_criminal_comum(self):
        e = ("APELAÇÃO CRIMINAL. ROUBO. TRIBUNAL DO JÚRI. Sentença da Vara do Júri da Comarca de Lauro de Freitas/BA. Enquanto Wesley vigiava, Danilo, vulgo “Neguinho da 12”, "
             "abordou o ofendido Rafael da Câmara Pacheco na Rua Jorge Andrade. TJBA, HC 8003493-62.2022.8.05.0000, Rel. Des. Mario Alberto Simões, j. 01/02/2022.")
        n = tjba.esconder(e, None, "Criminal")[0]
        for fora in ("Wesley", "Danilo", "Neguinho", "Rafael", "Pacheco"):
            self.assertNotIn(fora, n)
        for fica in ("Vara do Júri da Comarca de Lauro de Freitas/BA", "Rua Jorge Andrade", "8003493-62.2022.8.05.0000", "Mario Alberto Simões"):
            self.assertIn(fica, n)
        self.assertEqual(tjba.esconder(e, None, "Consumidor")[0], e)
        self.assertEqual(regras.esconder_em_segredo("corréu Fulano Sant’Anna (HC 1)"), "corréu [nome omitido] (HC 1)")

    def test_no_criminal_fica_quem_nao_e_do_processo(self):
        for fica in ("TJPR, HC 1, Rel. Substituta Angela Regina Ramina de Lucca, j. 07.05.2025. Roubo.", "Roubo. (TÁVORA, Nestor; ALENCAR, Rosmar Rodrigues. Curso de Direito Processual Penal. 2017).",
                     "Leciona o autor: Renato Brasileiro de Lima. Manual de Processo Penal. Roubo.", "Roubo. Tribunal do Júri de São Sebastião. Apelo.", "VIOLAÇÃO DO PACTO SAN JOSÉ DA COSTA RICA. ROUBO.",
                     "Roubo. Investigado na operação “Dom Pablo” em 2024.", "Roubo de caminhão Mercedes-Benz Actros em rodovia.",
                     "Roubo ocorrido na Vila São José, à noite.", "Precedente: Caso José Roberto Morel versus Corte Especial. Roubo.", "Roubo (STJ - NOGUEIRA, Paulo Lúcio. Contravenções Penais Controvertidas)."):
            self.assertEqual(regras.esconder_no_criminal(fica), fica)
        self.assertEqual(regras.esconder_no_criminal("Roubo. Durante a abordagem, Kelvin confessou o crime."), "Roubo. Durante a abordagem, [nome omitido] confessou o crime.")

    def test_criminal_nos_tribunais_no_ar(self):
        import reprocessar
        e = "APELAÇÃO CRIMINAL. ROUBO. Durante a abordagem, Kelvin confessou o crime. Recurso conhecido e desprovido."
        for t in ("TRF4", "TJPR", "TJDFT", "STF"):
            novo = reprocessar.refazer(t, "Apelação Criminal", "1ª Câmara Criminal", e, None, "Criminal", "negou", "Apelação Criminal 1")
            self.assertNotIn("Kelvin", novo[0], t)
            self.assertEqual(novo[2], "Criminal")
            self.assertEqual(reprocessar.refazer(t, "Apelação Criminal", "1ª Câmara Criminal", novo[0], *novo[1:], "Apelação Criminal 1"), novo)

    def test_criminal_cidade_autor_e_apelido(self):
        for fica in ("ROUBO. (TJSC, Apelação n. 1, de Otacílio Costa, rel. Des. Luiz Neri)", "PERÍCIA DOS APELIDOS DOS INTEGRANTES.", "a sua redução (FERNANDO CAPEZ, 2014)."):
            self.assertEqual(regras.esconder_no_criminal(fica), fica)
        self.assertEqual(regras.esconder_no_criminal('PELA ALCUNHA DE "B".'), 'PELA ALCUNHA DE "[nome omitido]".')

    def test_codigo_do_stj(self):
        self.assertEqual(reprocessar.codigo("EDcl no AREsp 3000001"), reprocessar.codigo("AREsp 3000001"))
        self.assertNotEqual(reprocessar.codigo("AREsp 3000001"), reprocessar.codigo("REsp 3000001"))

    def test_segredo_decretado(self):
        numero = "0000001-02.2025.4.04.7000"
        with tempfile.TemporaryDirectory() as d, mock.patch.object(reprocessar, "DECRETADO", {reprocessar.codigo("Apelação " + numero)}):
            con = base.abrir(os.path.join(d, "x.sqlite"))
            r = dict(uid="TRF4-1", chave="a", tribunal="TRF4", processo="Apelação " + numero, classe="Apelação", orgao="1ª Turma", relator="Maria", julgado="2025-01-01", publicado=None,
                     ementa=f"PENAL. Autos {numero} em exame.", decisao="Decretar o segredo de justiça.", materia="Criminal", resultado="outro", link="https://x/1", fonte="f")
            base.gravar(con, r); base.gravar(con, dict(r, uid="TRF4-2", chave="b", processo="Apelação 0000009-02.2025.4.04.7000", ementa="PENAL. Outro caso."))
            self.assertEqual((reprocessar.marcar_segredo(con), reprocessar.marcar_segredo(con)), (1, 0))
            self.assertFalse(base.gravar(con, r))  # a coleta seguinte não traz de volta a cópia aberta
            linhas = con.execute("SELECT uid, processo, link, ementa FROM acordaos ORDER BY processo").fetchall()
            self.assertEqual((len(linhas), linhas[1][1]), (2, "Apelação em segredo de justiça"))
            base.gravar(con, dict(r, uid="TRF4-3", chave="c", processo="Apelação 0000010-02.2025.4.04.7000", ementa=f"PENAL. Cita {numero} e 0000011-02.2025.4.04.7000, e {numero.replace('.', '').replace('-', '')}."))
            self.assertEqual((reprocessar.tirar_citacoes(con), reprocessar.tirar_citacoes(con)), (1, 0))
            self.assertEqual(con.execute("SELECT ementa FROM acordaos WHERE uid='TRF4-3'").fetchone()[0], "PENAL. Cita [número omitido] e 0000011-02.2025.4.04.7000, e [número omitido].")
            self.assertNotIn(numero, str(linhas)); self.assertNotIn("https://x/1", str(linhas[1])); self.assertEqual(linhas[0][2], "https://x/1")
            con.close()

    def test_tjto(self):
        pagina = """<div class="panel-heading panel_doc"><button data-id="abc1"></button><button onclick="JusTo.jurisprudencia.setcopiarConteudo('0000001-02.2025.8.27.2700')"></button></div>
            <table><tr> <td class="x">Classe</td> <td >%s</td> </tr><tr><td>Competência</td><td>TURMAS DAS CAMARAS CIVEIS</td></tr><tr><td> Relator </td><td>MARIA RELATORA FICTA</td></tr>
            <tr><td>Data Julgamento</td><td>05/06/2025</td></tr></table><div readonly class="content_ementa" id="content_abc1"> EMENTA: DIREITO CIVIL. %s<br /> Recurso não provido.1 <b><br />
            (TJTO , Apelação Cível, 0000001-02.2025.8.27.2700, Rel. MARIA RELATORA FICTA , julgado em 05/06/2025, juntado aos autos em 09/06/2025 18:10:30) </b> </div>"""
        ler = lambda classe, texto: tjto.converter(tjto.partes(pagina % (classe, texto))[0])[0]
        r = ler("Apelação Cível", "COBRANÇA. Contrato bancário.")
        self.assertEqual((r["uid"], r["processo"], r["julgado"], r["publicado"], r["resultado"], r["orgao"]), ("TJTO-abc1", "Apelação Cível 0000001-02.2025.8.27.2700", "2025-06-05", "2025-06-09", "negou", "Turmas das Câmaras Civeis"))
        self.assertTrue(r["ementa"].startswith("DIREITO CIVIL") and "TJTO" not in r["ementa"])
        r = ler("Agravo de Instrumento (PROCESSO ORIGINÁRIO SIGILOSO)", "ALIMENTOS. Processo 0000001-02.2025.8.27.2700.")
        self.assertEqual((r["processo"], r["link"]), ("Agravo de Instrumento em segredo de justiça", tjto.SITE))
        self.assertNotIn("0000001", r["ementa"] + r["uid"])

    def test_tjrr_repetido_na_pagina(self):
        item = lambda n: {"numero": str(n), "julgado": "06/06/2025", "classe": "AC", "ementa": "x"}
        voltas = iter([(3, [item(1), item(1), item(2)]), (3, [item(2), item(3), item(1)])])
        with mock.patch.object(tjrr, "pesquisar", lambda *a: next(voltas)):
            total, itens = tjrr.ler_semana(date(2025, 6, 6), date(2025, 6, 6))
        self.assertEqual((total, sorted(r["numero"] for r in itens)), (3, ["1", "2", "3"]))

    def test_tjrr(self):
        pagina = """<div class="tituloDocumento"></div><div class="docTitulo">PROCESSO </div> <div class="docTexto">AC - Apelação Cível <br /><br />08000015620228230047 <br />%s</div>
            <div class="docTitulo">RELATORA </div><div class="docTexto">MARIA RELATORA FICTA </div><div class="docTitulo">ÓRGÃO JULGADOR: </div><div class="docTexto">Câmara Cível </div>
            <div class="docTitulo">DATA DO JULGAMENTO: </div><div class="docTexto">06/06/2025 </div><div class="docTitulo">DATA DA PUBLICAÇÃO: </div><div class="docTexto">07/06/2025 </div>
            <div class="docTitulo">EMENTA: </div><div class="docTexto" style="x">DIREITO CIVIL. APELAÇÃO CÍVEL. COBRANÇA. RECURSO DESPROVIDO. </div>"""
        ler = lambda marca: tjrr.converter(dict(tjrr.partes(pagina % marca)[0], uid="x1"))[0]
        r = ler("")
        self.assertEqual((r["processo"], r["relator"], r["julgado"], r["publicado"], r["resultado"]), ("Apelação Cível 0800001-56.2022.8.23.0047", "Maria Relatora Ficta", "2025-06-06", "2025-06-07", "negou"))
        r = ler('<span class="segredoJustica">Segredo de justiça</span>')
        self.assertEqual((r["processo"], r["link"]), ("Apelação Cível em segredo de justiça", tjrr.SITE))

    def test_tjms_da_repojus(self):
        texto = """Tribunal de Justiça do Estado de Mato Grosso do Sul
1ª Câmara Criminal
Apelação Criminal - Nº 0800001-02.2024.8.12.0001 - Campo Grande
Relator(a) – Exmo(a). Sr(a). Des. Relator Ficto
Apelante
: Zuleide Fictoni de Prado.
Advogado
: Joana Advogada Ficta (OAB: 1/MS).
Apelado
: Ministério Público Estadual.
Prom. Justiça : Pedro Promotor Ficto.
Vítima : Osvaldo Vitimoni Teste.
%sAPELAÇÃO CRIMINAL – FURTO – RECURSO DE ZULEIDE FICTONI PRADO CONTRA
Tribunal de Justiça do Estado de Mato Grosso do Sul
OSVALDO VITIMONI TESTE – PENA MANTIDA.
A C Ó R D Ã O
Vistos, relatados e discutidos estes autos, ACORDAM, a seguinte decisão: Por
unanimidade, negaram provimento ao recurso, nos termos do voto do Relator.
Campo Grande, 5 de março de 2024
"""
        url = "https://esaj.tjms.jus.br/cjsg/getArquivo.do?cdAcordao=77&cdForo=0"
        linha = lambda t, orgao="1ª Câmara Criminal", dia="2024-03-05": ("x", "0800001-02.2024.8.12.0001", "Apelação Criminal / Furto", "Des. Relator Ficto", orgao, dia, "2024-03-07", t, url)
        for titulo in ("EMENTA – ", ""):  # metade das câmaras não escreve "EMENTA"
            r, _ = tjms_repojus.converter(linha(texto % titulo))
            self.assertTrue(r["ementa"].startswith("APELAÇÃO CRIMINAL – FURTO"), r["ementa"])
            self.assertNotRegex(r["ementa"], "(?i)fictoni|vitimoni|promotor|Tribunal de Justiça")
            self.assertEqual((r["uid"], r["processo"], r["relator"], r["resultado"], r["materia"], r["link"]), ("TJMS-77", "Apelação Criminal 0800001-02.2024.8.12.0001", "Relator Ficto", "negou", "Criminal", url))
        r, _ = tjms_repojus.converter(linha(texto % "", "não tem o dever de se manifestar sobre todos os pontos levantados pela parte", "texto"))  # campos trocados na fonte
        self.assertEqual((r["orgao"], r["julgado"]), ("1ª Câmara Criminal", "2024-03-05"))
        self.assertIsNone(tjms_repojus.converter(linha("sem nada"))[0])

    def test_nome_do_estado_nao_e_gente(self):
        for t in ("O próprio Estado de Mato Grosso do Sul não deu causa ao óbito da menor", "RECURSO DO ESTADO DE MATO GROSSO – CRIANÇA", "A criança mora em Mato Grosso do Sul, no Brasil",
                  "RECURSO DO ESTADO DE MATO GROSSO DO SUL DIALETICIDADE REJEITADA. CRIANÇA. O Estado de Mato Grosso do Sul recorre"):
            self.assertEqual(regras.esconder_em_segredo(t), t)
        for t in ("A criança Zuleide Fictoni Prado mora em Mato Grosso do Sul", "ESTADO DE MATO GROSSO DO SUL E ZULEIDE FICTONI PRADO, MÃE DA CRIANÇA", "O autor Zuleide Mato Grosso, pai da criança"):
            self.assertNotRegex(regras.esconder_em_segredo(t), "(?i)zuleide|fictoni|prado")
        # cidade com nome de gente: fica depois de "Município de", sai quando é a parte
        self.assertEqual(tjms_repojus.apagar("Município de Coronel Fictício Teste e Coronel Fictício Teste", ["Coronel Fictício de Teste"]), "Município de Coronel Fictício Teste e [nome omitido]")

    def test_tjmt_da_repojus(self):
        def converter(ementa, partes="JOSE BRASIL DE SOUSA - CPF: 000.000.000-00 (APELANTE), BANCO EXEMPLO S.A. (APELADO)", decisao="POR UNANIMIDADE, PROVEU PARCIALMENTE O RECURSO"):
            texto = f"Classe:\n\nAPELAÇÃO CÍVEL (198)\nAssunto:\n\n[Contratos]\nParte(s):\n\n[{partes}]\n\nA C Ó R D Ã O\nVistos, a Câmara proferiu a seguinte decisão: {decisao}\n\nE\n\nM\n\nE\n\nN\n\nT\n\nA\n\n{ementa}\n\nR E L A T Ó R I O\nTexto do relatório."
            return tjmt_repojus.converter(("1000000-00.2024.8.11.0000", "acordao", "ANTONIA SIQUEIRA GONCALVES", "Terceira Câmara de Direito Privado", "2024-05-08", None, texto, "https://jurisprudencia.tjmt.jus.br/consulta?documento=1"))[0]
        base_ = "APELAÇÃO CÍVEL – CONTRATO BANCÁRIO – JUROS ABUSIVOS – RECURSO DE JOSÉ BRASIL DE SOUSA PROVIDO EM PARTE. Vara Cível da Comarca de Vera, Estado de Mato Grosso."
        r = converter(base_)
        self.assertEqual((r["uid"], r["resultado"], r["classe"]), ("TJMT-1", "em_parte", "Apelação Cível"))
        self.assertNotRegex(r["ementa"], "(?i)brasil|sousa|relat[óo]rio|^E M")
        self.assertIn("Comarca de Vera, Estado de Mato Grosso", r["ementa"])
        cauda = " É o entendimento consolidado desta Câmara sobre a matéria, sem divergência." * 2
        r = converter(base_ + cauda + " TERCEIRA CÂMARA DE DIREITO PRIVADO AGRAVO DE INSTRUMENTO No 1000000-00.2024.8.11.0000 AGRAVANTE: FULANO DE TAL")
        self.assertTrue(r["ementa"].endswith("divergência."))
        self.assertIsNone(converter("Vide Súmula do Julgamento proferida pela Turma."))
        r = converter(base_, decisao="POR UNANIMIDADE, CONHECEU DO RECURSO E NEGOU-LHE PROVIMENTO. Recurso Inominado n. 1000000-75.2020.8.11.0094 Origem: Juizado de Vera Parte Recorrente(s): FULANO FICTO")
        self.assertEqual((r["decisao"], r["resultado"]), ("POR UNANIMIDADE, CONHECEU DO RECURSO E NEGOU-LHE PROVIMENTO", "negou"))
        self.assertIsNone(converter("RECURSO DE APELAÇÃO. O réu recorre e pede a reforma da sentença. É o relatório. Decido."))

    def test_tjba(self):
        cabeca = "PODER JUDICIÁRIO TRIBUNAL DE JUSTIÇA DO ESTADO DA BAHIA Segunda Câmara Cível Processo: APELAÇÃO CÍVEL n. 8000001-02.2025.8.05.0001 Órgão Julgador: Segunda Câmara Cível APELANTE: %s Advogado(s): JOANA ADVOGADA FICTA APELADO: BANCO FICTO S/A e outros Advogado(s):JOSE OUTRO FICTO ACORDÃO "
        texto = "EMENTA: APELAÇÃO CÍVEL. PLANO DE SAÚDE. NEGATIVA DE COBERTURA. A consumidora Zuleide Fictoni Prado sofreu dano. RECURSO PROVIDO. ACÓRDÃO Vistos, relatados e discutidos, ACORDAM os Desembargadores, à unanimidade, em CONHECER E DAR PROVIMENTO ao recurso de Zuleide Fictoni Prado, nos termos do voto."
        r, _ = self.tjba(cabeca % "ZULEIDE FICTONI PRADO" + texto)
        self.assertTrue(r["ementa"].startswith("APELAÇÃO CÍVEL. PLANO DE SAÚDE"), r["ementa"])
        self.assertNotRegex(str(r), "(?i)fictoni|joana|outro ficto")
        self.assertEqual((r["julgado"], r["publicado"], r["resultado"], r["link"]), ("", "2025-11-12", "aceitou", "https://jurisprudenciaws.tjba.jus.br/inteiroTeor/abc-1"))
        r, _ = self.tjba(cabeca % "M. A. R. D. A. e outros" + texto)  # as iniciais são o sinal de segredo
        self.assertNotRegex(str(r), r"8000001|inteiroTeor|M\. A\.")
        self.assertIn("segredo de justiça", r["processo"])
        self.assertNotIn("segredo", self.tjba(cabeca % "J. C. COMERCIO LTDA" + texto)[0]["processo"])
        self.assertEqual(self.tjba(cabeca % "ZULEIDE FICTONI PRADO" + "Zuleide Fictoni Prado pede.")[1], "sem ementa separada")
        self.assertEqual(self.tjba(cabeca % "X Y" + texto, None)[0]["link"], tjba.PESQUISA)

    def test_tjba_resposta_ruim(self):
        import io
        from datetime import date
        from unittest import mock
        respostas = [io.BytesIO(b'{"errors": [1], "data": null}'), io.BytesIO(b'{"data": {"filter": {"itemCount": 0, "decisoes": []}}}')]
        with mock.patch.object(tjba.urllib.request, "urlopen", side_effect=respostas), mock.patch.object(tjba.coletor, "esperar") as esperou:
            self.assertEqual(tjba.pedir(date(2022, 12, 5), date(2022, 12, 11), 0), {"itemCount": 0, "decisoes": []})
        esperou.assert_called_once()

    def test_tjba_caso_delicado(self):
        """O TJBA não marca o segredo: nos casos delicados vale a regra dura, com número e link mantidos."""
        t = "Estupro de vulnerável. O fato foi contado por ela. Sirlene, à época dos fatos, ajudava na casa."
        self.assertNotIn("Sirlene", tjba.esconder(t, "")[0])
        self.assertIn("Sirlene", tjba.esconder(t.replace("Estupro de vulnerável", "Cobrança"), "")[0])

    def test_tjba_cabecalho_dentro_da_ementa(self):
        """O cabeçalho de um processo, colado na ementa, não mostra o nome das pessoas; empresa, órgão e tese ficam."""
        t = "PROCESSO Nº: 1 RECORRENTE: ZULEIDE FICTONI PRADO RECORRIDA: COELBA COMPANHIA DE ELETRICIDADE RELATORA: JUÍZA MARIA RELATORA EMENTA: CONSUMIDOR. Zuleide Fictoni Prado pagou."
        r = tjba.esconder(t, None, "Consumidor")[0]
        self.assertNotIn("FICTONI", r.upper()); self.assertIn("RECORRIDA: COELBA COMPANHIA DE ELETRICIDADE", r); self.assertIn("MARIA RELATORA", r)
        self.assertNotIn("YADNE", tjba.esconder("APELANTE: YADNE [nome omitido] ADVOGADO: [nome omitido] EMENTA: APELAÇÃO.", None, "Civil")[0])
        for t in ("1º APELANTE: PLEITO DE ABSOLVIÇÃO POR FALTA DE PROVAS – IMPOSSIBILIDADE – PROVA FIRME DA AUTORIA E DA MATERIALIDADE, COM CONFISSÃO E TESTEMUNHAS OUVIDAS EM JUÍZO. 2º APELANTE: REDUÇÃO DA PENA.",
                  "1ª APELANTE: RECONHECIMENTO DA ATENUANTE 2º APELANTE: REDUÇÃO DA PENA.", "RECORRENTE: CLARO S/A RECORRIDO: BANCO X EMENTA: CONSUMIDOR.",
                  "APELANTE: MUNICÍPIO DE BOA VISTA APELADO: BANCO DO BRASIL S.A. EMENTA: APELAÇÃO CÍVEL."):
            self.assertEqual(tjba.esconder(t, None, "Consumidor")[0], t)

    def test_tjba_mais_de_dez_mil(self):
        """Passou do que o site entrega por busca: divide o período e confere a soma."""
        from datetime import date, timedelta
        por_dia = 1500
        def pedir(ini, fim, pagina):
            n = ((fim - ini).days + 1) * por_dia
            return {"itemCount": n, "decisoes": [{"hash": f"{ini}{i}"} for i in range(pagina * 1000, min(n, pagina * 1000 + 1000))]}
        antes, tjba.pedir, tjba.PAUSA = (tjba.pedir, tjba.PAUSA), pedir, 0
        try:
            total, itens = tjba.ler_semana(date(2022, 12, 5), date(2022, 12, 11))
            self.assertEqual((total, len(itens), None in itens), (10500, 10500, False))
            por_dia = 10001
            with self.assertRaises(tjba.Parar):
                tjba.ler_semana(date(2022, 12, 5), date(2022, 12, 5))
        finally:
            tjba.pedir, tjba.PAUSA = antes

    def test_tjba_formula_corte_e_acordo(self):
        f = ("SÚMULA DE JULGAMENTO Vistos, relatados e discutidos os autos acima indicados. Julgamento conforme o art. 46, segunda parte, da Lei nº. 9.099/95, e nos termos do art. 15 do "
             "Decreto Judiciário nº. 209, de 18 de março de 2016, disponibilizado no DJE de 29/03/2016, servindo a presente súmula de julgamento como acórdão.")
        self.assertTrue(tjba.so_formula(f, None))
        self.assertFalse(tjba.so_formula(f, "negar provimento"))
        self.assertFalse(tjba.so_formula(f.replace("Julgamento conforme", "Não merece acolhimento a preliminar de litispendência, pois na outra ação o autor questiona o não pagamento de indenização securitária. Julgamento conforme"), None))
        t = "EMENTA: RECURSO INOMINADO. " + "PLANO DE SAÚDE. " * 12
        self.assertIn("VOTO no sentido de", tjba.separar(t + "Diante do exposto, VOTO no sentido de NEGAR PROVIMENTO.")[1])
        self.assertIn("RELATÓRIO MÉDICO", tjba.separar(t + "INDICAÇÃO MÉDICA, CONFORME RELATÓRIO MÉDICO.")[1])
        self.assertNotIn("Vistos", tjba.separar(t + "Recurso negado. ACÓRDÃO Vistos, relatados")[1])
        self.assertEqual(tjba.classificar(t + "HOMOLOGO POR SENTENÇA O ACORDO CELEBRADO.", None, "Turma Recursal", "Recurso Inominado")[1], "outro")
        for voto, r in (("Diante do exposto, CONHEÇO E NEGO PROVIMENTO AO RECURSO, mantida a sentença.", "negou"), ("Ante o exposto, DOU PARCIAL PROVIMENTO ao recurso.", "em_parte"),
                        ("os membros da turma decidiram, por unanimidade de votos, PELO DESPROVIMENTO DO RECURSO.", "negou"), ("REJEITO OS ACLARATÓRIOS.", "negou")):
            self.assertEqual(tjba.classificar(t + voto + " Salvador, data do sistema. Juíza Relatora [1] DIDIER, Fredie. Curso de direito processual civil.", None, "Turma Recursal", "Recurso Inominado")[1], r)

    def test_tst_embargos_nao_acolhidos_e_improcedencia_como_efeito(self):
        r = lambda d, trib="TST": superiores.classificar("RECURSO DE REVISTA. TERCEIRIZAÇÃO.", d, "1ª Turma", "RR", trib)[1]
        self.assertEqual(r("à unanimidade, conhecer dos embargos de declaração e, no mérito, não os acolher."), "negou")
        self.assertEqual(r("à unanimidade, conhecer dos embargos de declaração e, no mérito, os acolher, com efeito modificativo."), "aceitou")
        self.assertEqual(r("por unanimidade: I - conhecer e dar provimento ao agravo de instrumento para determinar o processamento do recurso de revista; II - conhecer do recurso de revista e, no mérito, "
                           "dar-lhe provimento para julgar improcedente o pedido de responsabilidade subsidiária do ente público."), "aceitou")
        self.assertEqual(r("por unanimidade: a) conhecer do agravo do banco e, no mérito, negar-lhe provimento; b) conhecer do recurso de revista da autora e, no mérito, dar-lhe provimento para condenar a ré."), "outro")
        self.assertEqual(r("por unanimidade, julgar improcedente a ação rescisória."), "negou")

    def test_resultado_na_primeira_pessoa(self):
        for voto, r in (("CONHEÇO E NEGO PROVIMENTO AO RECURSO.", "negou"), ("Conheço do recurso e nego-lhe provimento.", "negou"), ("Conheço e dou provimento ao recurso.", "aceitou"),
                        ("Conheço do recurso e dou-lhe parcial provimento.", "em_parte"), ("Denego a ordem.", "negou")):
            self.assertEqual(regras_tj.resultado("RECURSO INOMINADO. PLANO DE SAÚDE. REAJUSTE. " + voto), r, voto)

    def test_tjba_repetidos(self):
        from datetime import date
        from unittest import mock
        def r(orgao, numero="1", codigo="a"):
            return {"hash": codigo, "numeroProcesso": numero, "ementa": "x", "orgaoJulgador": {"nome": orgao}}
        d = [r("TURMA RECURSAL DE ADMISSIBILIDADE"), r("PRIMEIRA TURMA RECURSAL"), r("PRIMEIRA TURMA RECURSAL", "2"), r("2ª VICE-PRESIDÊNCIA")]
        with mock.patch.object(tjba.time, "sleep"), mock.patch.object(tjba, "pedir", return_value={"itemCount": 4, "decisoes": d}):
            total, itens = tjba.ler_semana(date(2025, 1, 6), date(2025, 1, 12))
        self.assertEqual((total, itens), (4, [d[1], d[2], None, None]))
        self.assertEqual(tjba.converter(None), (None, "repetido no site"))

    def test_tjpr(self):
        b = tjpr.blocos(self.tjpr())
        self.assertEqual(list(b), ["41001"])
        r, _ = tjpr.converter(b["41001"])
        self.assertEqual((r["processo"], r["orgao"], r["relator"], r["julgado"], r["publicado"], r["resultado"], r["decisao"]),
                         ("Apelação 0000001-02.2025.8.16.0001", "9ª Câmara Cível", "Jose de Tal e Souza", "2026-11-06", "2026-11-09", "aceitou", "voto no sentido de CONHECER e DAR PROVIMENTO ao recurso."))
        self.assertEqual(r["ementa"], "APELAÇÃO CÍVEL. PLANO DE SAÚDE. I. CASO EM EXAME 1. Negativa de cobertura.")
        self.assertEqual(r["link"], "https://portal.tjpr.jus.br/jurisprudencia/j/41001/Ac%C3%B3rd%C3%A3o-0000001-02.2025.8.16.0001")
        turma = "Autos nº. 0000001-02.2025.8.16.0001 Recurso Inominado Cível n° 0000001-02.2025.8.16.0001 RecIno. Esta Turma resolve julgar pelo(a) Com Resolução do Mérito - Não-Provimento nos exatos termos do voto"
        r, _ = tjpr.converter(self.tjpr(integra=turma))
        self.assertEqual((r["classe"], r["resultado"]), ("Recurso Inominado Cível", "negou"))
        self.assertEqual(tjpr.converter(self.tjpr(integra="Autos n.º 0000001-02.2025.8.16.0001 Recurso: 0000001-02.2025.8.16.0001 Classe Processual: Agravo de Instrumento Assunto Principal: Seguro"))[0]["classe"], "Agravo de Instrumento")
        self.assertEqual(tjpr.converter(self.tjpr(integra=turma.replace("Não-", "Não- ")))[0]["resultado"], "negou")
        self.assertEqual(tjpr.arrumar("a { color: #464feb;}tr th, tr td { border: 1px;}RECURSO INOMINADO."), "RECURSO INOMINADO.")
        self.assertEqual(tjpr.converter("Caso: X Vs. Brasil (Sentença da Corte IDH)"), (None, "Corte Interamericana"))

    def test_tjpr_pagina_trocada(self):
        """O site às vezes devolve outra página, ou uma busca vazia: pede de novo."""
        from datetime import date
        from unittest import mock
        def pagina(total, inicio, n, dia="Fri Nov 06 00:00:00 BRT 2026"):
            return f"{total} registro(s) encontrado(s), exibindo de {inicio} at&eacute; 9" + "".join(
                f'DOCUMENTO {i}</b><input name="idsSelecionadosImp" value="{inicio + i}"><b>Data do Julgamento:</b> {dia}</td>' for i in range(n))
        ini, fim = date(2026, 11, 2), date(2026, 11, 8)
        certas = [pagina(60, 1, 50), pagina(60, 51, 10)]
        self.assertIsNone(tjpr.conferir(certas[1], ini, fim, 1))
        self.assertIsNone(tjpr.conferir(pagina(60, 1, 50, "Fri Nov 13 00:00:00 BRT 2026"), ini, fim, 1))
        with mock.patch.object(tjpr.time, "sleep"), mock.patch("builtins.print"):
            for respostas in (certas, [pagina(1, 1, 1), *certas], [certas[0], pagina(1, 1, 1), "manutenção", certas[1]]):
                with mock.patch.object(tjpr, "pedir", side_effect=respostas):
                    itens = {}
                    self.assertEqual((tjpr.ler(ini, fim, itens), len(itens)), (60, 60))
            with mock.patch.object(tjpr, "pedir", return_value="manutenção"), self.assertRaises(tjpr.Parar):
                tjpr.ler(ini, fim, {})

    def test_tjpr_segredo(self):
        for marca in ("Sim", ""):  # sem a marca, na dúvida, vale como segredo
            r, _ = tjpr.converter(self.tjpr(marca, "APELAÇÃO CÍVEL. GUARDA. Recurso de Zuleicson Fictoni nos autos 0000001-02.2025.8.16.0001.", ""))
            self.assertEqual((r["processo"], r["link"], r["decisao"]), ("Apelação em segredo de justiça", "https://portal.tjpr.jus.br/jurisprudencia/", None))
            for some in ("0000001", "41001", "Zuleicson"):
                self.assertNotIn(some, str({k: v for k, v in r.items() if k != "chave"}))

    def test_tjdft(self):
        r, _ = self.tjdft()
        self.assertEqual((r["processo"], r["orgao"], r["julgado"], r["resultado"]), ("Apelação Cível 0700001-02.2025.8.07.0001", "2ª Turma Cível", "2026-11-04", "aceitou"))
        self.assertEqual(r["link"], "https://jurisdf.tjdft.jus.br/acordaos/123/inteiro-teor/u-1")
        self.assertEqual(self.tjdft(descricaoOrgaoJulgador="1ª TURMA CRIMINAL", codigoClasseCnj=417)[0]["materia"], "Criminal")

    def test_tjdft_resultado(self):
        for decisao, r in (("CONHECIDO. PARCIALMENTE PROVIDO. UNÂNIME.", "em_parte"), ("RECURSO CONHECIDO E DESPROVIDO. MAIORIA", "negou"), ("NÃO CONHECIDO. UNÂNIME", "nao_conheceu"),
                           ("RECURSO NÃO PROVIDO. UNÂNIME", "negou"), ("ORDEM CONCEDIDA", "aceitou"), ("APELO DO AUTOR PROVIDO. APELO DO RÉU DESPROVIDO", "outro"),
                           ("REJEITAR A PRELIMINAR E, NO MÉRITO, DAR PROVIMENTO. UNÂNIME.", "aceitou"), ("AGRAVO INTERNO PREJUDICADO. UNÂNIME.", "outro"),
                           ("NEGAR PROVIMENTO AO AGRAVO DE INSTRUMENTO, JULGAR PREJUDICADO O AGRAVO INTERNO, UNÂNIME", "negou")):
            self.assertEqual(self.tjdft(decisao=decisao)[0]["resultado"], r, decisao)

    def test_tjdft_segredo(self):
        aberto, _ = self.tjdft()
        for marca in (True, None):  # sem a marca, na dúvida, vale como segredo
            r, _ = self.tjdft(segredoJustica=marca, ementa="APELAÇÃO CÍVEL. CONSUMIDOR. Apelação de J.D.D.J. nos autos 0700001-02.2025.8.07.0001 e 07193921520208070000.", decisao="APELO DE A. B. C. PROVIDO")
            self.assertEqual((r["processo"], r["link"]), ("Apelação Cível em segredo de justiça", "https://jurisdf.tjdft.jus.br/"))
            for some in ("0700001", "0719392", "u-1", "J.D.D.J", "A. B. C"):
                self.assertNotIn(some, str({k: v for k, v in r.items() if k != "chave"}))
        self.assertNotIn("segredo", str(aberto))

    def test_segredo_esconde_na_duvida(self):
        h = R.esconder_em_segredo
        for texto, sobra in (
                ("prisão preventiva de (i) Zuleicson Fictoni da Silva e (ii) Bellarmina Fictoni", "prisão preventiva de (i) [nome omitido] e (ii) [nome omitido]"),
                ("conduta do Governador do Distrito Federal, ZULEICSON FICTONI. 2. Manutenção da prisão.", "conduta do Governador do Distrito Federal, [nome omitido]. 2. Manutenção da prisão."),
                ("a prisão temporária de felipe fictoni vorlando em prisão preventiva", "a prisão temporária de [nome omitido] em prisão preventiva"),
                ("denúncia contra RAMOS [nome omitido], [nome omitido] da Silva e [nome omitido] (Pastor Zuleicson)", "denúncia contra [nome omitido], [nome omitido] e [nome omitido] ([nome omitido])"),
                ("contra [nome omitido] SILVESTRE DE [nome omitido], pela", "contra [nome omitido], pela"),
                ("ABSOLVIÇÃO (ANDERSON, CLEVERSON, [nome omitido] E ROBERTO). PENA DE CLEVERSON (ANGELA).", "ABSOLVIÇÃO ([nome omitido], [nome omitido], [nome omitido] E [nome omitido]). PENA DE [nome omitido] ([nome omitido])."),
                ("participação de ZULEICSON FICTONIem organização criminosa", "participação de [nome omitido] em organização criminosa")):
            self.assertEqual(h(texto), sobra)
            self.assertEqual(h(sobra), sobra)
        fica = "Rel. Min. Teori Zavascki, Segunda Turma. Voto do Ministro Gilmar Mendes. Poder Judiciário do Rio de Janeiro. DISCURSO DE ÓDIO. [nome omitido] (Deputado Federal)"
        self.assertEqual(h(fica), fica)
        self.assertEqual(h("interposto por Klebérson [parte]", "[parte]"), "interposto por [parte]")

    def test_segredo_mantem_o_que_nao_e_nome(self):
        for fica in ("Rel. Des. Fulano, Segunda Turma Cível, julgado em 1º/2/2024.", "Aplica-se a Lei Maria da Penha. MARIA DA PENHA.", "STF, ADI 7265; CPC 1022.", "EAREsp n. 2.099.111/SP", "Juízo da Décima Segunda Vara Cível de Brasília",
                     "Vara de Família e de Órfãos e Sucessões de Águas Claras", "aquisição do Toyota Corolla pelo casal", "Relator Ministro Zuleicson Fictoni."):
            self.assertEqual(R.esconder_em_segredo(fica), fica)

    def test_segredo_nome_incomum_ao_lado_do_papel(self):
        o = "[nome omitido]"
        for texto, sobra in (("CONCESSÃO (RÉU ZULEICSO). IMPOSSIBILIDADE.", f"CONCESSÃO (RÉU {o}). IMPOSSIBILIDADE."), ("EM RELAÇÃO AO RÉU ZULEICSO (APELAÇÃO 1). MÉRITO.", f"EM RELAÇÃO AO RÉU {o} (APELAÇÃO 1). MÉRITO."),
                             ("1.APELANTE ZULEICSO. ABSOLVIÇÃO.", f"1.APELANTE {o}. ABSOLVIÇÃO."), ("a prisão do paciente Zuleicso é justificada", f"a prisão do paciente {o} é justificada")):
            self.assertEqual(R.esconder_em_segredo(texto), sobra)
        for fica in ("apresentada pela executada Hammer Máquinas Ltda", "a agravada Unimed sustenta", "a ré SANEPAR recorre", "DECISÃO AGRAVADA RETOCADA. RECURSO", "(APELANTE REINCIDENTE)", "o recorrente Ministério Público",
                     "do apelante Banco do Brasil", "[número omitido] - Jussara - Rel.: Des. Fulano", "MUNICÍPIO DE MARECHAL CÂNDIDO RONDON"):
            self.assertEqual(R.esconder_em_segredo(fica), fica)

    def test_segredo_numeros_e_placa(self):
        for texto, sobra in (("acesso aos autos da Petição 6.485, de ofício", "acesso aos autos da Petição [número omitido], de ofício"), ("STF, INQ 3.983, Rel.", "STF, INQ [número omitido], Rel."),
                             ("agravo (Petição STF n. 0123119/2023)", "agravo (Petição STF n. [número omitido])"), ("veículo, placa ABC1D23, apreendido", "veículo, placa [dado omitido], apreendido"),
                             ("petição inicial. Art. 5 da Lei 8.038/1990", "petição inicial. Art. 5 da Lei 8.038/1990")):
            self.assertEqual(R.esconder_em_segredo(texto), sobra)
        # prenome sozinho no meio da frase: some; lugar, autor de livro citado e julgador ficam
        for texto, sobra in (("entregou a criança a um homem chamado Renan. O homem fugiu.", "entregou a criança a um homem chamado [nome omitido]. O homem fugiu."),
                             ("A testemunha presencial Karla relatou.", "A testemunha presencial [nome omitido] relatou."), ("A testemunha Raniele informou.", "A testemunha [nome omitido] informou."), ("a vizinha informou que Rúbia era desconhecida", "a vizinha informou que [nome omitido] era desconhecida"), ("praticado contra a vítima Danielly e outros", "praticado contra a vítima [nome omitido] e outros"),
                             ("sua sobrinha-neta, Sabrina, ameaçando-as", "sua sobrinha-neta, [nome omitido], ameaçando-as")):
            self.assertEqual(R.esconder_pessoas(R.esconder_em_segredo(texto)), sobra)
        for fica in ("mora em Salvador/BA e em Salvador há anos", "da eventualidade (Gajardoni, Fernando. Processo", "(FACHIN, Luiz Edson. A filiação", "Cidade de Santa Maria", "Rel. Min. Benjamin, 2ª Turma"):
            self.assertEqual(R.esconder_em_segredo(fica), fica)
            self.assertEqual(R.esconder_em_segredo(sobra), sobra)
        r = R.sob_segredo(dict(uid="STF-1", tribunal="STF", processo="HC 230.123 AgR", classe="HC", ementa="No HC 230123 e no HC 230.123, negou-se. HC 100.200.", decisao=None), "p")
        self.assertEqual(r["ementa"], "No HC [número omitido] e no HC [número omitido], negou-se. HC 100.200.")

    def test_reaplicar_as_regras_no_segredo(self):
        e = "Agravo regimental. Prisão de Zuleicson Fictoni mantida. Agravo desprovido."
        self.assertNotIn("Zuleicson", reprocessar.refazer("STF", "Pet", "", e, None, "", "", "Pet em segredo de justiça")[0])

    def test_segredo_troca_a_copia_com_numero(self):
        con = base.abrir(":memory:")
        aberto, fechado = self.tjdft()[0], self.tjdft(segredoJustica=True)[0]
        self.assertTrue(base.gravar(con, aberto) and base.gravar(con, fechado) and base.gravar(con, fechado))
        self.assertFalse(base.gravar(con, aberto))  # não volta com o número
        self.assertEqual(con.execute("SELECT processo FROM acordaos").fetchall(), [("Apelação Cível em segredo de justiça",)])

    def test_eproc_cada_tribunal(self):
        self.assertEqual(trf4.competencia("1ª Turma - CRIMINAL", "Apelação", "TRF6"), ("Criminal",))
        self.assertNotEqual(trf4.competencia("7ª TURMA ESPECIALIZADA", "Apelação Cível", "TRF2"), ("Criminal",))
        self.assertEqual(trf4.competencia("7ª Turma", "Apelação"), ("Criminal",))


class Coletor(unittest.TestCase):
    def registro(self, uid, julgado="2025-10-20", processo="Apelação 5000001-02.2025.8.24.0001"):
        r = dict.fromkeys(base.CAMPOS, "x")
        return {**r, "uid": uid, "chave": uid, "tribunal": "TJSC", "processo": processo, "julgado": julgado}

    def rodar(self, con, marca, ler, *args):
        with mock.patch.object(base, "abrir", return_value=con), mock.patch.object(sys, "argv", ["x", *args]), contextlib.redirect_stdout(io.StringIO()):
            return coletor.rodar("TST", ler, lambda b: (self.registro(b), None), marca=marca, por_ano=True)

    def test_marca_nova_le_tudo_de_novo(self):
        con, lidas = base.abrir(":memory:"), []
        ano = str(date.today().year - 1)
        def ler(ini, fim):
            lidas.append((ini, fim))
            return 1, [f"TST-{ini}"]
        self.assertEqual(self.rodar(con, "tst", ler, "--ano", ano), 4)
        self.assertEqual((str(min(lidas)[0]), str(max(lidas)[1])), (f"{ano}-01-01", f"{ano}-12-31"))
        primeira = len(lidas)
        self.rodar(con, "tst", ler, "--ano", ano)
        self.assertLess(len(lidas) - primeira, 12)     # só as semanas recentes
        antes = len(lidas)
        self.rodar(con, "tst-todos", ler, "--ano", ano)
        self.assertEqual(len(lidas) - antes, primeira)

    def test_filas_e_uma_a_menos_por_falha(self):
        con, agora, maior, trava = base.abrir(":memory:"), [0], [], threading.Lock()
        def ler(ini, fim):
            with trava:
                agora[0] += 1
                maior.append(agora[0])
                vez = len(maior)
            time.sleep(0.004)
            if vez in (20, 80, 120):
                coletor.esperar(0)      # um pedido falhou
            with trava:
                agora[0] -= 1
            return 0, []
        with mock.patch.object(base, "abrir", return_value=con), mock.patch.object(sys, "argv", ["x"]), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(coletor.rodar("TRF2", ler, None, filas=3), 4)
        self.assertEqual((max(maior), max(maior[30:80]), max(maior[90:])), (3, 2, 1))

    def test_recusa_para_todas_as_filas(self):
        con, lidas = base.abrir(":memory:"), []
        def ler(ini, fim):
            lidas.append(ini)
            if len(lidas) == 5:
                raise coletor.Parar("recusou")
            if len(lidas) > 5:
                coletor.esperar(30)     # estava esperando para tentar de novo: para junto
            return 0, []
        with mock.patch.object(base, "abrir", return_value=con), mock.patch.object(sys, "argv", ["x"]), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(coletor.rodar("TRF2", ler, None, filas=3), 3)
        self.assertLess(len(lidas), 9)

    def test_semana_incompleta_nao_conta(self):
        con = base.abrir(":memory:")
        self.assertEqual(self.rodar(con, "tst", lambda i, f: (100, [f"TST-{i}"]), "--ano", str(date.today().year - 1)), 0)
        self.assertEqual(con.execute("SELECT count(*) FROM arquivos").fetchone()[0], 0)

    def test_repetido_do_informativo(self):
        con = base.abrir(":memory:")
        for u, j in (("TJSC-1", "2025-10-20"), ("TJSC-2", "2025-11-20")):
            base.gravar(con, self.registro(u, j))
        self.assertEqual(repetidos_tjsc.tirar(con, [("Apelação Cível 5000001-02.2025.8.24.0001", "2025-10-20")]), 1)
        self.assertFalse(base.gravar(con, self.registro("TJSC-1")))
        self.assertEqual([r[0] for r in con.execute("SELECT uid FROM acordaos")], ["TJSC-2"])


class Recorte(unittest.TestCase):
    """Um tribunal grande dividido por ano em dois repositórios de dados."""
    def test_cada_ano_fica_em_uma_parte_so(self):
        import recortar
        partes = {}
        for anos, nome in (("2022-2023", "TJXX-2022a2023.sqlite"), ("2024-", "TJXX-2024ahoje.sqlite")):
            with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):
                arq = os.path.join(d, "TJXX.sqlite")
                con = base.abrir(arq)
                for i, (julgado, publicado) in enumerate((("2022-02-01", ""), ("2023-12-31", "2024-01-10"), ("2024-01-01", ""), ("", "2023-05-05"), ("2026-12-01", ""))):
                    con.execute("INSERT INTO acordaos(uid, tribunal, processo, julgado, publicado, ementa, chave, materia, resultado, link, fonte) VALUES(?,?,?,?,?,?,?,?,?,?,?)", (f"u{i}", "TJXX", f"Teste {i}", julgado, publicado, "texto inventado", f"c{i}", "Civil", "negou", "https://exemplo.invalid/", "teste"))
                con.commit()
                con.close()
                novo = recortar.recortar(arq, anos)
                self.assertEqual((os.path.basename(novo), os.path.exists(arq)), (nome, False))
                con = base.abrir(novo)
                partes[anos] = {u for (u,) in con.execute("SELECT uid FROM acordaos")}
                con.close()
        self.assertEqual(partes, {"2022-2023": {"u0", "u1", "u3"}, "2024-": {"u2", "u4"}})
        for ruim in ("2023", "2024-2022", "tudo"):
            with self.assertRaises(SystemExit):
                recortar.recortar("nao-existe.sqlite", ruim)


class Relator(unittest.TestCase):
    def test_maiusculas(self):
        self.assertEqual(tjsc.nome_relator("JORGE LUIZ  DE BORBA"), "Jorge Luiz de Borba")
        self.assertEqual(tjsc.nome_relator("Silvio Franco"), "Silvio Franco")

class NomeSemPapel(unittest.TestCase):
    """Nome completo no meio da frase, sem "réu", "vítima" ou "autor" ao lado. Nomes inventados."""

    def test_esconde_pessoa(self):
        for t in ("pensão por morte instituída por Ozélio Proência da Silva, com efeitos financeiros",
                  "casamento com Astrolábio Pereira, em 1992",
                  "Garantia da integridade dos colaboradores premiados caso Fábio Fuzarcato e Adriano Pofinho sejam colocados em liberdade"):
            r = R.esconder_pessoas(t)
            self.assertIn("[nome omitido]", r)
            for n in ("Proência", "Astrolábio", "Fuzarcato", "Pofinho"):
                self.assertNotIn(n, r)

    def test_mantem_lugar_empresa_julgador_e_autor(self):
        for t in ("localizado no município de Pedro Teixeira/MG, durante o período",
                  "ação ajuizada contra Residencial Vale Verde SPE S.A., com pedido",
                  "embargos opostos por Everaldo Silva Ltda. contra o acórdão",
                  "transferência do município de Engenheiro Navarro para Montes Claros",
                  "nos dizeres de Aury Lopes Jr., a medida alternativa",
                  "situado no Sítio Carvalho, de propriedade do genitor"):
            self.assertEqual(R.esconder_pessoas(t), t)

    def test_guarda_e_medida_de_protecao_sao_familia(self):
        for t in ("AGRAVO DE INSTRUMENTO. AÇÃO DE GUARDA. DECISÃO QUE DETERMINOU A VISITAÇÃO ASSISTIDA.",
                  "APELAÇÃO CÍVEL. AÇÃO DE APLICAÇÃO DE MEDIDAS DE PROTEÇÃO. SENTENÇA DE PROCEDÊNCIA. RECURSO DOS RÉUS."):
            self.assertEqual(J.materia(t, "Primeira Câmara de Direito Civil", "Apelação", tjsc.competencia("Primeira Câmara de Direito Civil")), "Família e sucessões")

    def test_iniciais_de_crianca_e_vitima_saem(self):
        for t, fora in (("ESTUPRO DE VULNERÁVEL. VÍTIMAS P. C. B. E D. C. RECURSO DA DEFESA.", "P. C. B."),
                        ("a criança M. H. F. DE A. mora com a avó", "M. H. F."),
                        ("TRÁFICO. ENVOLVIMENTO DO ADOLESCENTE S.L.M. NO CRIME", "S.L.M."),
                        ("ação de alimentos proposta por P H M em favor de M DE L P", "P H M"),
                        ("ATO INFRACIONAL. APELO DE J. G. DOS S. CONHECIDO", "J. G. DOS S.")):
            r = R.esconder_pessoas(t)
            self.assertIn("[nome omitido]", r); self.assertNotIn(fora, r)
        d = R.esconder_na_decisao("conceder a ordem para que os pacientes, JCSB, LRSB e AASB, fiquem com a avó", "ACOLHIMENTO INSTITUCIONAL")
        self.assertEqual(d, "conceder a ordem para que os pacientes, [parte], fiquem com a avó")

    def test_resultado_do_recurso_nos_trfs(self):
        import trf4
        for d, r in (("Por unanimidade, negar provimento à apelação, mantendo a sentença que julgou procedente o pedido", "negou"),
                     ("Por unanimidade, NEGO PROVIMENTO à apelação. Honorários suspensos pela gratuidade de justiça concedida", "negou"),
                     ("Por unanimidade, dar provimento à apelação do INSS para reformar a sentença e julgar improcedente o pedido", "aceitou"),
                     ("Por unanimidade, não conhecer da remessa necessária e dar parcial provimento à apelação", "em_parte"),
                     ("Por unanimidade, parcial provimento à apelação da defesa", "em_parte"),
                     ("Por unanimidade, conhecer do agravo e dou-lhe provimento", "aceitou"),
                     ("Por unanimidade, dar provimento aos embargos de declaração, sem efeitos infringentes", "outro"),
                     ("Por unanimidade, negar provimento à apelação do INSS e dou provimento à apelação do autor", "outro"),
                     ("Por unanimidade, julgar prejudicado o agravo de instrumento", "outro"),
                     ("Por unanimidade, conceder a ordem de habeas corpus", "aceitou")):
            self.assertEqual(trf4.resultado(d), r, d)

    def test_como_acordao_no_fim_nao_abre_a_decisao(self):
        # "acórdão" depois do resultado: antes, a leitura começava ali e pegava a justiça gratuita deferida
        fim = ", servindo a súmula do julgamento como acórdão (art. 46 da Lei n. 9.099/95). Suspensa a exigibilidade, pois defiro a justiça gratuita."
        for d, r in (("Por unanimidade, conhecer do recurso e negar-lhe provimento, para confirmar a sentença por seus próprios fundamentos" + fim, "negou"),
                     ("Por unanimidade, conhecer do recurso e dar-lhe parcial provimento" + fim, "em_parte"),
                     ("Por unanimidade, negar provimento à apelação do INSS e determinar o cumprimento imediato do acórdão via CEAB.", "negou"),
                     ("ACÓRDÃO Vistos e relatados, a Turma decidiu, por unanimidade, dar provimento ao recurso.", "aceitou")):
            self.assertEqual(trf4.resultado(d), r, d)

    def test_relator_citado_fica(self):
        for t in ("(TRF2, AC 1, Rel. do Acórdão - Marcelo Pereira da Silva, DJe 1/2/2020)", "TRF2, AC 2, Rel. Des, Fed. MARCELO PEREIRA DA SILVA, DJE 3/4/2021"):
            self.assertEqual(R.esconder_pessoas(t), t)

    def test_iniciais_que_ficam(self):
        for t in ("TRÁFICO DE DROGAS. APELO DE J. G. DOS S. CONHECIDO", "ESTUPRO. EMPRESA X S.A. E OUTRO, C.C. ART. 226",
                  "AÇÃO DE ALIMENTOS. JUROS DE 1% A.M. E MULTA", "estupro. (MARQUES, I. L.; ROSSATO, L. A.; GOMES, L. F.)",
                  "ESTUPRO. FACÇÃO C.V. NO LOCAL", "estupro. '§ 4º-A. É absoluta a presunção'", "guarda, art. 1.583, I, A. É caso de", "estupro, REsp n. 1/DF, C.E., DJe 20/5/2022"):
            self.assertEqual(R.esconder_pessoas(t), t)


class IndicesDaCalculadora(unittest.TestCase):
    def test_arrumar(self):
        sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "indexador"))
        from indices import arrumar
        linha = lambda mes, v: {"data": "01/" + mes, "valor": v}
        self.assertEqual(arrumar("LEGAL", [linha("07/2024", "1"), linha("08/2024", "0.5"), linha("09/2024", "0.6")]), {"de": "2024-08", "taxas": [0.5, 0.6]})
        for ruim in ([], [linha("09/2024", "1")], [linha("08/2024", "1"), linha("10/2024", "1")], [linha("08/2024", "1"), linha("08/2024", "1")], [linha("08/2024", "80")]):
            with self.assertRaises(ValueError):
                arrumar("LEGAL", ruim)


class TemasPendentesDoSTJ(unittest.TestCase):
    def test_quem_fica_parado(self):
        from precedentes_stj import suspende
        casos = {
            "Há determinação de suspensão nacional de todos os processos pendentes, individuais ou coletivos. Ressalvando que não se aplica o sobrestamento às transações.": "todos",
            "Há determinação de suspensão do processamento de todos os processos que versem sobre a mesma matéria, nos quais tenha havido a interposição de recurso especial.": "recurso",
            "Há determinação de suspensão dos recursos especiais e agravos em recurso especial em segunda instância e/ou no STJ.": "recurso",
            "Há determinação de suspensão da tramitação de todos os processos pendentes (art. 1.037, II, do CPC) e que estejam em curso já na segunda instância.": "segunda",
            "Não aplicação do disposto na parte final do § 1º do art. 1.036 do CPC (suspensão do trâmite dos processos pendentes).": "nenhum",
            "Há determinação de não suspensão do trâmite dos processos pendentes.": "nenhum",
            "Após a determinação de suspensão do processamento dos recursos especiais, o Ministro Relator proferiu nova decisão.": "", "": "", None: ""}
        for t, v in casos.items():
            self.assertEqual(suspende(t), v, t)

    def test_repojus_cabecalho_repetido(self):
        import repojus
        from tjmt_repojus import colar_letra, depois_do_titulo, sem_cabecalho
        self.assertEqual([colar_letra(x) for x in ("D IREITO CIVIL.", "A GRAVO DE INSTRUMENTO.", "A AÇÃO PENAL.")], ["DIREITO CIVIL.", "AGRAVO DE INSTRUMENTO.", "A AÇÃO PENAL."])
        ementa = "APELAÇÃO CRIMINAL. FURTO QUALIFICADO TENTADO.\nRECURSO DA DEFESA IMPROVIDO.\n1. A materialidade está comprovada pelas provas orais.\n"
        cab = "ESTADO DO ESPÍRITO SANTO\nPODER JUDICIÁRIO - TRIBUNAL DE JUSTIÇA\n2ª Câmara Criminal\nGabinete do Des. Fulano\n\nAPELAÇÃO CRIMINAL (417)\n\nNº\n0000001-13.2013.8.08.0048\n\nAPELANTE: MARIA SIQUEIRA LOPES\n\nAPELADO: MINISTÉRIO PÚBLICO\n\n"
        # Espírito Santo: "EMENTA", o cabeçalho, "ACÓRDÃO" e só então a ementa
        _, achada, _ = repojus.separar("TJES", f"{cab}EMENTA\n\n{cab}ACÓRDÃO\n\n{ementa}\nVitória, 8 de maio de 2024\n\nACÓRDÃO\nDecisão\n: À unanimidade, negar provimento ao recurso.\nÓrgão julgador vencedor\n: X\nRELATÓRIO\nTexto.\nVOTO\nTexto.")
        self.assertTrue(achada.startswith("APELAÇÃO CRIMINAL. FURTO"), achada[:120])
        for antes in (cab, cab + "EMENTA\n", "APELAÇÃO CÍVEL\nPROCESSO Nº 0000001-13.2013.8.14.0301\nADVOGADO: FULANO DE TAL - OAB/PA 1\nRELATORA: DES. BELTRANA\n"):
            self.assertTrue(regras.juntar(sem_cabecalho(antes + ementa)).startswith("APELAÇÃO CRIMINAL. FURTO"))
        # sem cabeçalho no começo, nada muda, mesmo com vara, relator ou outra ementa no meio
        for t in (ementa, "CONFLITO NEGATIVO DE COMPETÊNCIA ENTRE O JUÍZO DA\n4ª VARA DE EXECUÇÃO FISCAL\nE O DA 6ª VARA. PROCEDÊNCIA.\n"):
            self.assertEqual(sem_cabecalho(t), t)
        t = "EMBARGOS DE DECLARAÇÃO. OMISSÃO. INEXISTÊNCIA. O acórdão teve a seguinte redação: EMENTA: AGRAVO DE INSTRUMENTO. " + "Texto do julgado. " * 5
        self.assertEqual(depois_do_titulo(t), t)
        self.assertTrue(repojus.so_cabecalho("APELAÇÃO CÍVEL Nº 0000001-49.2011.8.08.0024 APTE: [nome omitido] RELATOR: DES. FULANO DE TAL"))
        self.assertFalse(repojus.so_cabecalho("APELAÇÃO CÍVEL. PRELIMINAR SUSCITADA PELO APELANTE: REJEITADA. RECURSO DESPROVIDO."))

    def test_repojus_varios_tribunais(self):
        import repojus
        corpo = "APELAÇÃO CÍVEL. PLANO DE SAÚDE. NEGATIVA DE CIRURGIA. RECURSO DE MARIA SIQUEIRA LOPES DESPROVIDO. Comarca de {cidade}, Estado d{estado}."
        citada = "Nesse sentido, a jurisprudência:\n\nEMENTA: APELAÇÃO CÍVEL. OUTRO PROCESSO, QUE NADA TEM COM ESTE. RECURSO PROVIDO.\n(TJXX, Relator Fulano, julgado em 01/01/2020)\n"
        orgao, relator = "1ª Câmara Cível", "CARLOS EXEMPLO DA SILVA"

        def r(sigla, texto, url, julgado="2024-05-08", publicado="2024-05-10", orgao=orgao, relator=relator):
            return repojus.converter(sigla, ("0000001-00.2024.8.00.0001", "APELAÇÃO CÍVEL", relator, orgao, julgado, publicado, texto, url))
        ac = "ACÓRDÃO\nVistos, relatados e discutidos estes autos, acordam os Desembargadores da 1ª Câmara Cível do Tribunal de Justiça do Estado d{estado}, por unanimidade, em conhecer e negar provimento ao recurso, nos termos do voto do Relator.\n"
        partes = "Apelante: MARIA SIQUEIRA LOPES\nApelado: BANCO EXEMPLO S.A.\n"
        voto = "RELATÓRIO\nTexto.\nVOTO\n" + "Texto do voto. " * 200 + citada

        def monta(modelo, cidade, estado):
            return modelo.replace("{E}", corpo).replace("{cidade}", cidade).replace("{estado}", estado)
        casos = {
            "TJCE": (monta(f"Processo: 1 - Apelação\n{partes}\nEMENTA: {{E}}\n\n{ac}\n{voto}", "Sobral", "o Ceará"), "https://x/#id=1_2"),
            "TJPE": (monta(f"{partes}INTEIRO TEOR\nRelator: X\nRelatório:\n{voto}\nEmenta:\n{partes}EMENTA: {{E}}\nACÓRDÃO\nVistos.\nProclamação da decisão:\nÀ unanimidade de votos, negou-se provimento ao recurso\nMagistrados: [A]", "Olinda", "e Pernambuco"), "https://x#chave=9"),
            "TJRO": (monta(f"Polo Ativo:\nMARIA SIQUEIRA LOPES\nPolo Passivo:\nBANCO EXEMPLO S.A.\n{voto}\nÉ como voto.\n\nEMENTA\n\n{{E}}\n\nACÓRDÃO\n\nVistos, acordam os Magistrados da 1ª Câmara Cível do Tribunal de Justiça do Estado de Rondônia, na conformidade da ata de julgamentos e das notas taquigráficas, em,\nRECURSO CONHECIDO E NAO PROVIDO A UNANIMIDADE, NOS TERMOS DO VOTO DO RELATOR.\n\nPorto Velho, 8 de maio de 2024", "Vilhena", "e Rondônia"), "https://x#id_processo_documento=7"),
            "TJRN": (monta(f"Polo ativo\nMARIA SIQUEIRA LOPES\nAdvogado(s)\n:\nX\nPolo passivo\nBANCO EXEMPLO S.A.\nEMENTA\n: {{E}}\n{ac}{voto}", "Mossoró", "o Rio Grande do Norte"), "https://x/#hit=ab-C_1"),
            "TJES": (monta(f"ESTADO DO ESPÍRITO SANTO\n{partes}EMENTA\nESTADO DO ESPÍRITO SANTO\nPODER JUDICIÁRIO\nGabinete\n{partes}RELATOR: X\nEMENTA: {{E}}\n______________\nACÓRDÃO\nDecisão\n: À unanimidade, conhecer e negar provimento ao recurso, nos termos do voto do Relator.\nÓrgão julgador vencedor\n: X\n{voto}", "Serra", "o Espírito Santo"), "https://x/#id=5&core=pje2g"),
            "TJPA": (monta(f"{partes}EMENTA\n{{E}}\n{ac}{voto}", "Marabá", "o Pará"), "https://jurisprudencia.tjpa.jus.br/documento/33"),
            "TJPI": (monta(f"Ementa\nEMENTA: {{E}}\n(TJPI -\nAPELAÇÃO CÍVEL\n1 -\nRelator: X -\n1ª Câmara\n- Data 19/04/2023\n)\nAcórdão\n{partes}EMENTA\n{{E}}\n{ac}{voto}", "Picos", "o Piauí"), "https://jurisprudencia.tjpi.jus.br/jurisprudences/44/public"),
            "TJAC": (monta(f"Apelante\n: Maria Siqueira Lopes.\nApelado\n: Banco Exemplo S.A.\nAssunto\n: Contratos\n________________________\n{{E}}\nPara conferir o original, acesse o site https://x e código Y.\nEste documento é cópia do original.\nfls. 2\nVistos, relatados, ACORDAM os Desembargadores da 1ª Câmara Cível do Tribunal de Justiça do Estado do Acre, à unanimidade, negar provimento ao recurso, nos termos do voto.\n{voto}", "Xapuri", "o Acre"), "https://esaj.tjac.jus.br/cposg5/show.do?processo.codigo=P1&processo.foro=900"),
        }
        self.assertEqual(set(casos) | {"TJMT"}, set(repojus.TRIBUNAIS))
        cidades = dict(TJCE="Sobral, Estado do Ceará", TJPE="Olinda, Estado de Pernambuco", TJRO="Vilhena, Estado de Rondônia", TJRN="Mossoró, Estado do Rio Grande do Norte", TJES="Serra, Estado do Espírito Santo", TJPA="Marabá, Estado do Pará", TJPI="Picos, Estado do Piauí", TJAC="Xapuri, Estado do Acre")
        for sigla, (texto, url) in casos.items():
            with self.subTest(sigla):
                reg, motivo = r(sigla, texto, url)
                self.assertIsNone(motivo)
                self.assertTrue(reg["ementa"].startswith("APELAÇÃO CÍVEL. PLANO DE SAÚDE."), reg["ementa"][:90])
                self.assertIn(f"Comarca de {cidades[sigla]}.", reg["ementa"])  # cidade e Estado não são gente
                self.assertTrue(reg["ementa"].endswith("."), reg["ementa"][-80:])
                self.assertNotIn("SIQUEIRA", reg["ementa"] + (reg["decisao"] or ""))
                self.assertNotIn("OUTRO PROCESSO", reg["ementa"])
                self.assertEqual(reg["resultado"], "negou")
                self.assertRegex(reg["decisao"], "(?i)n[ãe]o provido|negar provimento|negou-se provimento")
                self.assertEqual(repojus.refazer(sigla, reg["ementa"], reg["decisao"], reg["orgao"], reg["classe"]), (reg["ementa"], reg["decisao"], reg["materia"], reg["resultado"]))  # rodar de novo não muda
        self.assertEqual(r("TJPA", *casos["TJPA"])[0]["link"], "https://jurisprudencia.tjpa.jus.br/documento/33")
        self.assertEqual(r("TJAC", *casos["TJAC"])[0]["uid"], "TJAC-P1-2024-05-08")
        sem_data = r("TJPI", *casos["TJPI"], julgado="")[0]
        self.assertEqual((sem_data["julgado"], sem_data["publicado"]), ("", "2024-05-10"))  # o site diz "publicado em"
        # só a ementa de outro processo, transcrita no voto: melhor ficar de fora
        self.assertIsNone(r("TJCE", f"{partes}ACÓRDÃO: Vistos.\n{voto}", "https://x/#id=1_3")[0])
        self.assertIsNone(r("TJES", f"{partes}EMENTA\nVOTO SERVINDO COMO EMENTA.\n{ac}{voto}", "https://x/#id=6", orgao="Turma Recursal - 1ª Turma")[0])
        self.assertEqual([repojus.resultado_da_ata(x) for x in ("PRELIMINARES REJEITADAS. NO MÉRITO, RECURSO PROVIDO", "RECURSO CONHECIDO E PARCIALMENTE PROVIDO", "RECURSO DO AUTOR PROVIDO E DO RÉU NÃO PROVIDO")], ["aceitou", "em_parte", "nao_identificado"])

    def test_tema_da_relevancia_vem_sem_tipo(self):
        from precedentes_stj import ler_temas
        campos = ["tipoPrecedente", "numeroPrecedente", "situacao", "questaoSubmetidaAJulgamento", "teseFirmada", "dataPrimeiraAfetacao", "dataJulgamento", "Assuntos", "orgaoJulgador", "informacoesComplementares"]
        linhas = [["", "1475", "Relevância reconhecida", "Questão nova", "", "2026-10-15", "", "", "S1", ""]] * 2 + [["Controvérsia", "7", "Pendente", "x", "", "", "", "", "S1", ""], ["Tema", "5", "Trânsito em Julgado", "y", "Tese", "", "2012-01-01", "", "S2", "Ordem antiga"]]
        l = ler_temas(";".join(campos).replace(";", ",") + "\n" + "\n".join(",".join(x) for x in linhas))
        self.assertEqual([(t["numero"], t["tipo"]) for t in l], [(5, "Tema"), (1475, "Tema")])  # repetido entra uma vez; controvérsia, não
        self.assertTrue(l[1]["relevancia"])
        self.assertNotIn("ordem", l[0])


if __name__ == "__main__":
    unittest.main()
