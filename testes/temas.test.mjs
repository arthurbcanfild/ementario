import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { quemCriminal, quemCivel } from "../indexador/quem.mjs";
import { mudancas, retrato, escolherLeitura } from "../indexador/temas.mjs";

const temas = JSON.parse(fs.readFileSync("temas/temas.json"));

test("quem recorreu no criminal: só com sinal claro", () => {
  assert.equal(quemCriminal("HC", "HABEAS CORPUS. FURTO."), "defesa");
  assert.equal(quemCriminal("REsp", "RECURSO ESPECIAL. FURTO. Recurso especial interposto pelo Ministério Público contra acórdão que absolveu."), "mp");
  assert.equal(quemCriminal("REsp", "RECURSO ESPECIAL. FURTO. RECURSO NÃO PROVIDO."), null);
});
test("quem recorreu fora do criminal usa os nomes do tema", () => {
  const { partes } = temas.find((t) => t.slug === "aposentadoria-rural");
  assert.equal(quemCivel("REsp", "PREVIDENCIÁRIO. RECURSO ESPECIAL DO INSS NÃO PROVIDO.", partes), "reu");
  assert.equal(quemCivel("REsp", "PREVIDENCIÁRIO. RECURSO ESPECIAL NÃO PROVIDO.", partes), null);
});
test("temas: endereço único, regras válidas e até 30 recortes", () => {
  assert.equal(new Set(temas.map((t) => t.slug)).size, temas.length);
  for (const t of temas) {
    assert.match(t.slug, /^[a-z0-9-]+$/); assert.ok(t.recortes.length <= 30 && t.lados.favor && t.lados.contra && t.pergunta.endsWith("?"));
    for (const r of [t.noTitulo, t.noTexto, t.foraDoTitulo, t.vigiar, ...t.recortes.map((x) => x.regra)]) if (r) { new RegExp(r); assert.doesNotMatch(r.replace(/\\[A-Z]/g, ""), /[À-ÿ]/, `${t.slug}: regra com acento nunca casa`); }
  }
});
test("tema só pede para refazer com súmula, repetitivo ou mudança clara", () => {
  const tema = { sumulas: [], temas: [], vigiar: "furto" }, prec = { sumulas: [{ numero: 1, texto: "Furto simples", cancelada: false }], temas: [] };
  const d = (n, julgado, resultado) => Array.from({ length: n }, () => ({ julgado, resultado })), antigos = [...d(90, "2024-01-01", "negou"), ...d(10, "2024-01-01", "aceitou")], antes = retrato(antigos, tema, prec);
  assert.deepEqual(mudancas(antes, antigos, tema, prec), []);
  assert.deepEqual(mudancas(antes, [...antigos, ...d(20, "2025-01-01", "aceitou")], tema, prec), [], "20 novos é pouco");
  assert.equal(mudancas(antes, [...antigos, ...d(60, "2025-01-01", "aceitou")], tema, prec).length, 1);
  assert.equal(mudancas(antes, antigos, tema, { ...prec, sumulas: [...prec.sumulas, { numero: 2, texto: "Furto noturno", cancelada: false }] }).length, 1);
});
test("leitura mistura relevantes, aceitos e recentes, sem repetir", () => {
  const docs = Array.from({ length: 200 }, (_, i) => ({ uid: "u" + i, julgado: `20${20 + (i % 5)}-01-01`, resultado: i > 150 ? "aceitou" : "negou" })), l = escolherLeitura(docs, 50);
  assert.equal(new Set(l.map((x) => x.uid)).size, 50); assert.ok(l.filter((x) => x.resultado === "aceitou").length >= 5);
});
