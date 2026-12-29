import { test } from "node:test";
import assert from "node:assert/strict";
import { diplomaExato } from "../site/sugestoes.js";
import { incisoDaConsulta, normalizarParagrafo, montarIdLegislacao, formatarLegislacao } from "../site/nucleo/legislacao.js";

test("reconhece nomes, siglas e números exatos sem confundir códigos históricos", () => {
  for (const [entrada, codigo] of Object.entries({ CP: "CP", CPP: "CPP", CPC: "CPC", "CC/1916": "CC1916", "CPC/1973": "CPC1973", "Maria da Penha": "L11340", "8.078/90": "CDC" })) {
    assert.equal(diplomaExato(entrada)?.codigo, codigo);
  }
  for (const entrada of ["", "código", "maria", "lei"]) assert.equal(diplomaExato(entrada), null);
  const ambiguos = [{ codigo: "X", sigla: "X", nome: "Lei X", aliases: ["compartilhada"] }, { codigo: "Y", sigla: "Y", nome: "Lei Y", aliases: ["compartilhada"] }];
  assert.equal(diplomaExato("compartilhada", ambiguos), null);
});
test("parágrafo e inciso de consulta têm representação canônica e prévia legível", () => {
  for (const p of ["4", "4º", "§4"]) for (const i of ["II", "2"]) {
    const id = montarIdLegislacao({ diploma: "CP", artigo: "155", paragrafo: normalizarParagrafo(p), inciso: incisoDaConsulta(i) });
    assert.equal(formatarLegislacao(id), "Art. 155, § 4º, II, do Código Penal");
  }
});
