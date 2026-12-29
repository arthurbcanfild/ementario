import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import varas  # noqa: E402


class Resultado(unittest.TestCase):
    """Textos inventados, no formato usado nas sentenças."""

    def confere(self, casos, criminal=False):
        for texto, esperado in casos:
            self.assertEqual(varas.resultado(varas.final("Relatório do caso. " * 20 + texto), criminal), esperado, texto)

    def test_civel(self):
        self.confere([
            ("Ante o exposto, JULGO PROCEDENTES os pedidos, na forma do art. 487, I, do CPC, para condenar a ré a pagar.", "procedente"),
            ("Ante o exposto, JULGO PARCIALMENTE PROCEDENTES os pedidos.", "procedente em parte"),
            ("Ante o exposto, julgo procedente o pedido de restituição e improcedente o de dano moral.", "procedente em parte"),
            ("Ante o exposto, JULGO IMPROCEDENTE o pedido. Condeno a parte autora nas custas.", "improcedente"),
            ("Ante o exposto, REJEITO a pretensão formulada, nos termos do art. 487, I, do CPC.", "improcedente"),
            ("Ante o exposto, julgo extinto o processo, na forma do art. 487, II, do CPC, pela prescrição.", "prescrição ou decadência"),
            ("Ante o exposto, homologo o acordo e julgo extinto o feito, art. 487, III, b, do CPC.", "acordo"),
            ("Ante o exposto, homologo a desistência e julgo extinto o processo, art. 485, VIII, do CPC.", "extinto sem julgar"),
            ("Ante o exposto, determino o cancelamento da distribuição, na forma do art. 290 do CPC.", "extinto sem julgar"),
            ("Ante o exposto, extingo o feito por pagamento. Custas pela executada.", "execução encerrada"),
            ("Ante o exposto, REJEITO os embargos de declaração.", "embargos de declaração"),
        ])

    def test_pedido_do_reu_nao_conta(self):
        self.confere([
            ("Ante o exposto, julgo procedentes os pedidos da inicial. De outro lado, JULGO IMPROCEDENTE a reconvenção.", "procedente"),
            ("Ante o exposto, julgo improcedente o pedido inicial e julgo procedente o pedido contraposto.", "improcedente"),
        ])

    def test_criminal(self):
        self.confere([
            ("Ante o exposto, julgo procedente a denúncia para CONDENAR o acusado à pena de 5 anos.", "condenou"),
            ("Ante o exposto, julgo parcialmente procedente a denúncia para condenar o réu pelo furto e absolver da ameaça.", "condenou em parte"),
            ("Ante o exposto, julgo improcedente a denúncia para ABSOLVER o acusado.", "absolveu"),
            ("Ante o exposto, declaro extinta a punibilidade pela prescrição.", "punibilidade extinta"),
            ("Ante o exposto, rejeito a queixa-crime, art. 395, III, do CPP. Condeno a querelante nas custas.", "queixa ou denúncia rejeitada"),
            ("Ante o exposto, determino o arquivamento do termo circunstanciado.", "arquivado"),
            ("Ante o exposto, PRONUNCIO o acusado.", "pronunciou"),
        ], True)


if __name__ == "__main__":
    unittest.main()
