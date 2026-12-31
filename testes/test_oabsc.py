"""OAB/SC: o que entra no site e o que é descartado. Nomes e iniciais são inventados."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "coleta"))
import base
import oabsc
import reprocessar

ANO = int(base.corte()[:4]) + 2


def decisao(ementa="PROCESSO ÉTICO-DISCIPLINAR. ABANDONO DE CAUSA. INFRAÇÃO CONFIGURADA", julgou="julgar procedente a representação", rel="Relatora: Pessoa Julgadora de Tal", fim=None, **k):
    fim = f"Joinville, 25 de setembro de {ANO}. Outra Pessoa, Presidente. Pessoa Julgadora de Tal, Relatora." if fim is None else fim
    t = (f"Processo de Representação nº 12/{ANO} - Joinville. Repte: X. Y. Z. Repdo: W. K. {rel}. Acórdão nº 034/{ANO}. Ementa: “{ementa}”. Vistos, relatados e discutidos os presentes autos, "
         f"ACORDAM os Integrantes da 2ª Turma do Tribunal de Ética e Disciplina, por unanimidade, {julgou}, nos termos do voto da Relatora. {fim}")
    return {"id": 77, "processNumber": f"Processo de Representação nº 12/{ANO}", "acordaoNumber": "034", "year": ANO, "information": t, **k}


class Oab(unittest.TestCase):
    def test_registro(self):
        r, motivo = oabsc.converter(decisao())
        self.assertIsNone(motivo)
        self.assertEqual((r["uid"], r["processo"], r["orgao"], r["relator"], r["julgado"], r["resultado"], r["materia"]),
                         ("OABSC-77", f"Representação 12/{ANO}", "2ª Turma", "Pessoa Julgadora de Tal", f"{ANO}-09-25", "aceitou", "Ética da advocacia"))
        self.assertEqual(r["decisao"], "Por unanimidade, julgar procedente a representação.")
        self.assertIn(f"search=34%2F{ANO}", r["link"])
        for x in ("X. Y.", "W. K.", "Joinville"):  # iniciais e cidade não entram em campo nenhum
            self.assertNotIn(x, json.dumps(r, ensure_ascii=False))

    def test_relatoria(self):
        for rel in ("Relator do voto divergente: Pessoa Julgadora de Tal", "Relatora do pedido de vista: Pessoa Julgadora de Tal", "Relator do voto-vista: Pessoa Julgadora de Tal", "(Relatora: Dra. Pessoa Julgadora de Tal"):
            self.assertEqual(oabsc.converter(decisao(rel=rel))[0]["relator"], "Pessoa Julgadora de Tal", rel)

    def test_iniciais_na_ementa(self):
        for e in ("ADVOCACIA. SUSPENSÃO EM RELAÇÃO AO REPRESENTADO W. K. S., CONFORME O ART. 37 DO EAOAB", "PROCESSO DISCIPLINAR. Repte: P. S Repdo: W. K. ART. 34 DO EAOAB. INFRAÇÃO CONFIGURADA"):
            r = oabsc.converter(decisao(e))[0]["ementa"]
            self.assertNotRegex(r, r"W\. ?K|P\. ?S")
            self.assertIn("DO EAOAB", r)

    def test_sigla_com_pontos(self):
        self.assertIn("CONSELHO DA OAB “EX OFFICIO”", oabsc.converter(decisao("REPRESENTANTE CONSELHO DA O.A.B. “EX OFFICIO”. ABANDONO DE CAUSA"))[0]["ementa"])

    def test_resultado(self):
        so = "julgar a representação"
        for e, d, esperado in (
                ("ABANDONO DE CAUSA", "julgar improcedente a representação", "negou"),
                ("LOCUPLETAMENTO. PROCEDÊNCIA PARCIAL. SUSPENSÃO DE 30 DIAS", "julgar procedente a representação", "em_parte"),
                ("Ocorrência de prescrição da pretensão punitiva", "julgar prescrita a representação", "outro"),
                ("CONSULTA SOBRE CASO CONCRETO, FORA DA COMPETÊNCIA", "não conhecer o pedido de consulta", "nao_conheceu"),
                ("PEDIDO DE REVISÃO SEM PRESSUPOSTO", "não admitir o pedido de revisão", "nao_conheceu"),
                ("EMBARGOS SEM OMISSÃO", "rejeitar os embargos de declaração", "negou"),
                ("RETENÇÃO DE VALORES. REPRESENTAÇÃO PROCEDENTE. SUSPENSÃO", so, "aceitou"),
                ("PRELIMINAR DE NULIDADE IMPROCEDENTE. No mérito, representação procedente", so, "aceitou"),
                ("RETENÇÃO DE VALORES. PENALIDADE DE SUSPENSÃO POR 30 DIAS", so, "aceitou"),
                ("CLIENTE QUE COMUNICA A DESISTÊNCIA DA AÇÃO. Aplicação de pena de censura", so, "aceitou"),
                ("ILEGITIMIDADE ATIVA DE TERCEIRO. INFRAÇÃO NÃO CONFIGURADA", so, "outro")):
            self.assertEqual(oabsc.converter(decisao(e + ". Texto que completa a ementa deste teste", d))[0]["resultado"], esperado, e)

    def test_fica_de_fora(self):
        self.assertEqual(oabsc.converter(decisao(information=""))[1], "sem ementa")
        self.assertEqual(oabsc.converter(decisao(fim=""))[1], "sem data de julgamento")
        self.assertEqual(oabsc.converter(decisao(fim=f"Lages, 5 de maio de {ANO + 3}."))[1], "data que não combina com o ano do acórdão")
        self.assertEqual(oabsc.converter(decisao(fim=f"Lages, 5 de maio de {ANO - 4}.", year=ANO - 4))[1], "fora dos cinco anos")

    def test_reprocessar_nao_muda(self):
        r = oabsc.converter(decisao("SUSPENSÃO EM RELAÇÃO AO REPRESENTADO W. K. S., CONFORME O ART. 37 DO EAOAB"))[0]
        campos = [r[c] for c in ("ementa", "decisao", "materia", "resultado")]
        self.assertEqual(list(reprocessar.refazer("OABSC", r["classe"], r["orgao"], *campos, r["processo"])), campos)

    def test_pagina(self):
        """O texto vem separado, com o tamanho em bytes, e o acento conta dois."""
        t = "Decisão com acentuação"
        cru = '["$",{"digests":[{"id":1,"information":"$1a"},{"id":2,"information":"curto"}]}]\n1a:T%x,%s1b:T3,fim' % (len(t.encode()), t)
        pagina = f"<script>self.__next_f.push([1,{json.dumps(cru, ensure_ascii=False)}])</script>"
        self.assertEqual([x["information"] for x in oabsc.itens(pagina)], [t, "curto"])
        self.assertRaises(ValueError, oabsc.itens, "<html>em manutenção</html>")

    def test_numero_do_processo_na_justica(self):
        e = oabsc.esconder("ABANDONO DOS AUTOS N. 5000000-11.2021.8.24.0005. REPRESENTAÇÃO 12/2024 PROCEDENTE.")
        self.assertIn("AUTOS N. [número omitido]", e)
        self.assertIn("12/2024", e)


if __name__ == "__main__":
    unittest.main()
