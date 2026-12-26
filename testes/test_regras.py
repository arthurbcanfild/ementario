import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import io

import regras as R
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

    def test_mantem(self):
        for t in ("(REsp 1/SP, Rel. Ministro PAULO DE TARSO SANSEVERINO, TERCEIRA TURMA)",
                  "Lei Maria da Penha no Município de Antônio Carlos",
                  "de relatoria do Ministro João Otávio de Noronha", "Marco Aurélio Bellizze votou",
                  "MARCO TEMPORAL DA PRESCRIÇÃO", "interposto pelo Estado de Santa Catarina",
                  "ajuizada por Construtora Tenda S.A."):
            self.assertEqual(R.esconder_pessoas(t), t)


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

    def test_agravo_aceito_para_negar_o_principal(self):
        d = "acordam, por unanimidade, dar provimento ao recurso, nos termos do voto."
        self.assertEqual(R.resultado(d, "X. 5. Agravo interno provido para reconsiderar a decisão e conhecer do agravo para não conhecer do recurso especial."), "outro")
        self.assertEqual(R.resultado(d, "X. 5. Recurso especial provido."), "aceitou")

    def test_decisao_sem_advogado(self):
        d = R.limpar_decisao("Vistos, acordam os Ministros, por unanimidade, negar provimento ao recurso, nos termos do voto. "
                             "Sustentou oralmente o Dr. Pedro Silva, pela parte AGRAVANTE: MARIA SILVA")
        self.assertEqual(d, "por unanimidade, negar provimento ao recurso")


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


if __name__ == "__main__":
    unittest.main()
