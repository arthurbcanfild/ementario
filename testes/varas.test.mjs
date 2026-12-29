import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { abrir, filtrar, resumo, agrupar, argumentos, porcentos, MINIMO } from "../site/nucleo/varas.js";
const R = ["procedente", "procedente em parte", "improcedente", "condenou", "condenou em parte", "absolveu", "acordo"];
const b = abrir({ resultados: R, assuntos: ["A", "B"], varas: [["1ª Vara", "Lages"], ["2ª Vara", "Lages"], ["Vara Estadual", ""]], conta: [[0, 0, 0, 0, 12], [0, 0, 0, 2, 4], [0, 0, 0, 6, 5], [0, 1, 1, 0, 30], [1, 0, 0, 2, 9], [2, 1, 0, 3, 20]] });
test("cobrança e acordo não entram na proporção da vara", () => { const r = resumo(filtrar(b, { vara: 0 })); assert.deepEqual(r.civel, { n: 16, partes: [12, 0, 4] }); assert.equal(r.total, 51); assert.deepEqual(r.outras, [["cobrança", 30], ["acordo", 5]]); });
test("vara com poucas sentenças não aparece na lista, e a ordem é pela quantidade", () => { const g = agrupar(filtrar(b), "vara", "civel"); assert.deepEqual(g.mostra.map((x) => x.id), [0]); assert.equal(g.poucas, 1); assert.equal(MINIMO, 10); });
test("filtros por comarca, inclusive as varas do estado todo", () => { assert.equal(resumo(filtrar(b, { comarca: "Lages" })).total, 60); assert.equal(resumo(filtrar(b, { comarca: "" })).crime.n, 20); });
test("as porcentagens somam 100", () => { for (const p of [[1, 1, 1], [2, 0, 1], [7, 11, 13]]) assert.equal(porcentos(p).reduce((a, c) => a + c), 100); assert.deepEqual(porcentos([0, 0, 0]), [0, 0, 0]); });
test("a página avisa os limites e não fala de juiz por juiz", () => { const s = fs.readFileSync("site/varas.js", "utf8"); assert.match(s, /por vara, não por juiz/); assert.match(s, /não prevê o seu caso/); });
test("argumentos: ordem pelos mais aceitos e números da vara escolhida", () => {
  const l = [["X", 0, [[0, 2, 2, 16], [1, 0, 0, 5]]], ["Y", 0, [[0, 9, 9, 2]]], ["Z", 1, [[0, 5, 5, 5]]]], a = argumentos(l, false, "aceitos", new Set([0]));
  assert.deepEqual(a.map((x) => x.nome), ["Y", "X"]); assert.deepEqual(a[1].aqui, [2, 2, 16]); assert.equal(a[1].n, 25); assert.equal(argumentos(l, false, "negados")[0].nome, "X"); assert.equal(argumentos(l, true).length, 1);
});
const { argumentos: lerArg, fundamentacao } = await import("../indexador/argumentos.mjs");
test("lê o argumento na fundamentação, não no relatório, e deixa fora juros, custas e honorários", () => {
  const t = "A ré alegou culpa exclusiva do consumidor. É o relatório. Decido. Houve falha na prestação do serviço (art. 14 do CDC e Súmula 479 do STJ). Juros pelo art. 406 do Código Civil, Súmula 54 do STJ, custas pelo art. 85, § 2º, do CPC. Houve falha.";
  assert.doesNotMatch(fundamentacao(t), /culpa exclusiva/); assert.deepEqual([...lerArg(t)].sort(), ["Art. 14 do CDC", "Falha na prestação do serviço", "Súmula 479 do STJ"]);
});
test("consequência, artigo que só diz que é consumo e lei municipal não viram argumento; cada significado é curto", async () => {
  const t = "É o relatório. Decido. Arts. 2º e 3º do CDC. Precatório do art. 100, § 1º, da CF. Aplica-se o art. 42, parágrafo único, do CDC. Isento de custas (art. 129 da Lei 8.213/1991). Art. 15 da Lei Complementar 55.";
  assert.deepEqual([...lerArg(t)], ["Art. 42, parágrafo único do CDC"]);
  const { SIGNIFICADO } = await import("../indexador/significados.mjs"); for (const [k, v] of Object.entries(SIGNIFICADO)) { assert.match(k, /^(Art\. |Súmula |Tema )/); assert.ok(v.length < 80, k); }
});
