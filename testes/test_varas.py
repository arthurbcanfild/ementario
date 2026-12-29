import importlib.util
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import trf4  # noqa: E402
import varas  # noqa: E402

_spec = importlib.util.spec_from_file_location("montar_varas", os.path.join(os.path.dirname(__file__), "..", "indexador", "varas.py"))
montar_varas = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(montar_varas)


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
            ("Ante o exposto, ACOLHO os embargos monitórios e JULGO IMPROCEDENTE o pedido monitório.", "improcedente"),
            ("Ante o exposto, ACOLHO EM PARTE os embargos de declaração para suprir a omissão quanto ao dano moral, que julgo improcedente.", "embargos de declaração"),
            ("A Turma julgou improcedente o pedido em caso igual. " + "Fundamento. " * 200 + "Julgo procedente o pedido.", "procedente"),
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


class Leitura(unittest.TestCase):
    def test_nao_divide_pelo_assunto_que_ja_foi_pedido(self):
        """Mais de 100 na mesma vara, juiz e classe: passa as páginas, sem marcar outros assuntos."""
        pedidos, antes = [], (trf4.ler, trf4.pedir, trf4._blocos, trf4.opcoes, trf4.DIVISOES, trf4.PAUSA)
        blocos = {str(i): "b" for i in range(150)}
        try:
            trf4.DIVISOES, trf4.PAUSA = varas.DIVISOES, 0
            trf4.opcoes = lambda t, campo: [("um", 150)] if campo != varas.ASSUNTO else [("A", 150), ("B", 900)]
            trf4.ler = lambda ac, i, f, filtros=(): (pedidos.append(filtros), (150, dict(list(blocos.items())[:100]), ""))[1]
            trf4.pedir = lambda ac, i, f, filtros=(), pagina=1: (pedidos.append(filtros), pagina)[1]
            trf4._blocos = lambda p: dict(list(blocos.items())[(p - 1) * 100:p * 100])
            total, itens = trf4.ler_tudo(None, None, None, ((varas.ASSUNTO, "A"),))
        finally:
            trf4.ler, trf4.pedir, trf4._blocos, trf4.opcoes, trf4.DIVISOES, trf4.PAUSA = antes
        self.assertEqual((total, len(itens)), (150, 150))
        self.assertNotIn((varas.ASSUNTO, "B"), [f for p in pedidos for f in p])


class Montagem(unittest.TestCase):
    def test_lugar(self):
        self.assertEqual(montar_varas.lugar("1ª Vara Cível da Comarca de Lages"), ("1ª Vara Cível", "Lages"))
        self.assertEqual(montar_varas.lugar("Vara Estadual de Direito Bancário"), ("Vara Estadual de Direito Bancário", ""))

    def test_conta_uma_vez_e_nao_guarda_texto(self):
        v, c = "1ª Vara Cível da Comarca de Lages", "Procedimento Comum Cível"
        linhas = [("1", v, "Dano (Direito Civil)", c, "2026-12-01", "procedente", "impressao1"),
                  ("2", v, "Dano", c, "2026-12-01", "procedente", "impressao1"),  # a mesma sentença, publicada duas vezes
                  ("3", v, "Dano", c, "2026-12-02", "improcedente", "bb"),
                  ("4", v, "Dano", c, "2026-12-03", "embargos de declaração", "cc"),
                  ("5", v, "Dano", "CUMPRIMENTO DE SENTENÇA", "2026-12-04", "procedente", "dd")]
        indice, links = montar_varas.montar(linhas)
        self.assertEqual(indice["assuntos"], ["Dano"])
        self.assertEqual(indice["conta"], [[0, 0, 0, 0, 1], [0, 0, 0, 2, 1], [0, 0, 1, 0, 1]])
        self.assertEqual((indice["de"], indice["ate"]), ("2026-12-01", "2026-12-04"))
        self.assertEqual([x[0] for x in links[0]], ["5", "3", "1"])
        self.assertNotIn("impressao1", json.dumps([indice, links]))


if __name__ == "__main__":
    unittest.main()
