import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { abrir, filtrar, resumo, agrupar, porcentos, MINIMO } from "../site/nucleo/varas.js";
const R = ["procedente", "procedente em parte", "improcedente", "condenou", "condenou em parte", "absolveu", "acordo"];
const b = abrir({ resultados: R, assuntos: ["A", "B"], varas: [["1ª Vara", "Lages"], ["2ª Vara", "Lages"], ["Vara Estadual", ""]], conta: [[0, 0, 0, 0, 12], [0, 0, 0, 2, 4], [0, 0, 0, 6, 5], [0, 1, 1, 0, 30], [1, 0, 0, 2, 9], [2, 1, 0, 3, 20]] });
test("cobrança e acordo não entram na proporção da vara", () => { const r = resumo(filtrar(b, { vara: 0 })); assert.deepEqual(r.civel, { n: 16, partes: [12, 0, 4] }); assert.equal(r.total, 51); assert.deepEqual(r.outras, [["cobrança", 30], ["acordo", 5]]); });
test("vara com poucas sentenças não aparece na lista, e a ordem é pela quantidade", () => { const g = agrupar(filtrar(b), "vara", "civel"); assert.deepEqual(g.mostra.map((x) => x.id), [0]); assert.equal(g.poucas, 1); assert.equal(MINIMO, 10); });
test("filtros por comarca, inclusive as varas do estado todo", () => { assert.equal(resumo(filtrar(b, { comarca: "Lages" })).total, 60); assert.equal(resumo(filtrar(b, { comarca: "" })).crime.n, 20); });
test("as porcentagens somam 100", () => { for (const p of [[1, 1, 1], [2, 0, 1], [7, 11, 13]]) assert.equal(porcentos(p).reduce((a, c) => a + c), 100); assert.deepEqual(porcentos([0, 0, 0]), [0, 0, 0]); });
test("a página avisa os limites e não fala de juiz por juiz", () => { const s = fs.readFileSync("site/varas.js", "utf8"); assert.match(s, /por vara, não por juiz/); assert.match(s, /não prevê o seu caso/); });
