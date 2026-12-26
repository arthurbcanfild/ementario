import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { quemCriminal, quemCivel } from "../indexador/quem.mjs";
import { mudancas, retrato, escolherLeitura, doTema, contarParte, juntarPartes, partesDeFora, regraDoTema } from "../indexador/temas.mjs";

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
test("tribunais do tema: STJ e TJSC se nada for dito, e TRF vale por todos os TRFs", () => {
  const todos = ["STF", "STJ", "TJSC", "TRF2", "TRF4", "TRF6", "TST"];
  assert.deepEqual(doTema({}, todos), ["STJ", "TJSC"]); assert.deepEqual(doTema({ tribunais: ["STJ", "TRF"] }, todos), ["STJ", "TRF2", "TRF4", "TRF6"]);
});
test("partes do tema: juntar dá as mesmas contas de fazer tudo no mesmo lugar", () => {
  const tema = { recortes: [{ nome: "a", regra: "a" }] }, quem = ["autor", "reu", null], res = ["negou", "aceitou", "em_parte"];
  const docs = ["STJ", "TRF2", "TRF6"].flatMap((t, k) => Array.from({ length: 60 + 20 * k }, (_, i) => ({ uid: `${t}-${i}`, tribunal: t, orgao: "o" + (i % 3), julgado: `202${2 + (i % 4)}-01-0${1 + (i % 9)}`, resultado: res[i % 3], quem: quem[(i + k) % 3], mascara: i % 2, ementa: "x" })));
  const n = { notas: { "TRF6-50": { quem: "reu", lado: "favor", nota: "n", trecho: "t" } } }, copia = () => docs.map((d) => ({ ...d })), de = (t) => copia().filter((d) => d.tribunal === t);
  const junto = juntarPartes([contarParte(copia(), tema, n)]), partes = juntarPartes([contarParte(de("STJ"), tema, n), contarParte([], tema, n), ...["TRF2", "TRF6"].map((t) => JSON.parse(JSON.stringify(contarParte(de(t), tema, n, { recentes: 6, porRecorte: 2 }))))]);
  const linhas = (J) => J.cubo.map(([t, o, a, x, q, m, c]) => [J.dim.tribunal[t], J.dim.orgao[o], J.dim.ano[a], J.dim.resultado[x], J.dim.quem[q], m, c].join("|")).sort();
  assert.deepEqual(linhas(partes), linhas(junto)); assert.deepEqual([partes.total, partes.de, partes.ate, partes.placar, partes.contas], [junto.total, junto.de, junto.ate, junto.placar, junto.contas]);
  assert.equal(partes.docs.find((d) => d.uid === "TRF6-50").nota.lado, "favor"); assert.deepEqual(partes.docs.slice(0, 3).map((d) => d.tribunal), ["STJ", "TRF2", "TRF6"]);
});
test("partes do tema: sem a parte, ou com a regra antiga, o tribunal fica de fora e o site segue", async () => {
  const tema = { slug: "x", tribunais: ["STJ", "TRF"], recortes: [] }, cob = { tribunais: [{ sigla: "STJ", partes: [{}] }, { sigla: "TRF2", partes: [{ onde: "a/" }] }, { sigla: "TRF4", partes: [{ onde: "b/" }, { onde: "c/" }] }] }, pedidos = [];
  const boa = { regra: regraDoTema(tema), total: 1 }, resposta = { "a/entendimentos/x.json": boa, "b/entendimentos/x.json": { ...boa, regra: "velha" } };
  const { partes, faltou } = await partesDeFora(cob, tema, async (u) => (pedidos.push(u), { ok: u in resposta, json: async () => resposta[u] }));
  assert.deepEqual(partes, [boa]); assert.deepEqual(faltou, ["TRF4"]); assert.equal(pedidos.length, 3);
});
