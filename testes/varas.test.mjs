import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { abrir, filtrar, resumo, agrupar, argumentos, separar, porcentos, procurar, esclarecer, leiPorExtenso, assuntosCom, MINIMO } from "../site/nucleo/varas.js";
const R = ["procedente", "procedente em parte", "improcedente", "condenou", "condenou em parte", "absolveu", "acordo"];
const b = abrir({ resultados: R, assuntos: ["A", "B"], varas: [["1ª Vara", "Lages"], ["2ª Vara", "Lages"], ["Vara Estadual", ""]], conta: [[0, 0, 0, 0, 12], [0, 0, 0, 2, 4], [0, 0, 0, 6, 5], [0, 1, 1, 0, 30], [1, 0, 0, 2, 9], [2, 1, 0, 3, 20]] });
test("cobrança e acordo não entram na proporção da vara", () => { const r = resumo(filtrar(b, { vara: 0 })); assert.deepEqual(r.civel, { n: 16, partes: [12, 0, 4] }); assert.equal(r.total, 51); assert.deepEqual(r.outras, [["cobrança", 30], ["acordo", 5]]); });
test("vara com poucas sentenças não aparece na lista, e a ordem é pela quantidade", () => { const g = agrupar(filtrar(b), "vara", "civel"); assert.deepEqual(g.mostra.map((x) => x.id), [0]); assert.equal(g.poucas, 1); assert.equal(MINIMO, 10); });
test("filtros por comarca, inclusive as varas do estado todo", () => { assert.equal(resumo(filtrar(b, { comarca: "Lages" })).total, 60); assert.equal(resumo(filtrar(b, { comarca: "" })).crime.n, 20); });
test("as porcentagens somam 100", () => { for (const p of [[1, 1, 1], [2, 0, 1], [7, 11, 13]]) assert.equal(porcentos(p).reduce((a, c) => a + c), 100); assert.deepEqual(porcentos([0, 0, 0]), [0, 0, 0]);
  for (let t = 0; t < 12; t++) for (let q = 0; q < 12; q++) for (let n = 0; n < 12; n++) if (t + q + n) { const p = porcentos([t, q, n]), v = [t, q, n].map((x) => (100 * x) / (t + q + n)); assert.ok(p.every((x, i) => x >= 0 && Math.abs(x - v[i]) <= 1)); assert.equal(p[0] + p[1], Math.round(v[0] + v[1]), "a soma do aceito é a porcentagem das listas"); } });
test("a página avisa os limites e não fala de juiz por juiz", () => { const s = fs.readFileSync("site/varas.js", "utf8"); assert.match(s, /por vara, não por juiz/); assert.match(s, /não prevê o seu caso/); });
test("argumentos: contagem do estado e da vara escolhida, só com 10 sentenças ou mais", () => {
  const l = [["X", 0, [[0, 2, 2, 16], [1, 0, 0, 5]]], ["Y", 0, [[1, 9, 9, 2]]], ["Z", 1, [[0, 5, 5, 5]]]];
  assert.deepEqual(argumentos(l, false).map((x) => [x.nome, x.n]), [["X", 25], ["Y", 20]]); assert.deepEqual(argumentos(l, false, new Set([0])).map((x) => [x.nome, ...x.partes]), [["X", 2, 2, 16]]); assert.deepEqual(argumentos(l, false, new Set([1])).map((x) => x.nome), ["Y"], "5 sentenças é pouco"); assert.equal(argumentos(l, true).length, 1);
});
test("mais aceito e mais negado trazem só o que fica longe da média", () => {
  const x = (nome, sim, n) => ({ nome, n, aceito: sim / n }), g = separar([x("sobe", 272, 313), x("igual", 210, 300), x("poucas", 13, 16), x("desce", 20, 80)], 0.68);
  assert.deepEqual(g.mais.map((y) => y.nome), ["sobe"]); assert.deepEqual(g.menos.map((y) => y.nome), ["desce"]); assert.equal(g.todos.length, 4);
});
const { argumentos: lerArg, fundamentacao } = await import("../indexador/argumentos.mjs");
test("lê o argumento na fundamentação, não no relatório, e deixa fora juros, custas e honorários", () => {
  const t = "A ré alegou culpa exclusiva do consumidor. É o relatório. Decido. Houve falha na prestação do serviço (art. 14 do CDC e Súmula 479 do STJ). Juros pelo art. 406 do Código Civil, Súmula 54 do STJ, custas pelo art. 85, § 2º, do CPC. Houve falha.";
  assert.doesNotMatch(fundamentacao(t), /culpa exclusiva/); assert.deepEqual([...lerArg(t)].sort(), ["Art. 14 do CDC", "fala em falha na prestação do serviço", "Súmula 479 do STJ"].sort());
});
test("cada argumento completa a frase 'Quando o juiz ...' e diz só o que o programa vê", async () => {
  const { TESES } = await import("../indexador/argumentos.mjs"), le = (t) => [...lerArg(`É o relatório. Decido. ${t}`)]; for (const [n] of TESES) assert.match(n, /^(?:fala em|cita|discute|compara) /, n);
  assert.deepEqual(le("A declaração goza de presunção relativa de veracidade."), []); assert.deepEqual(le("Encargos ilegais, à revelia da legislação consumerista."), []); assert.deepEqual(le("A ré não apresentou contestação. Decreto a sua revelia."), ["fala em réu que não se defendeu (revelia)"]);
  assert.deepEqual(le("O réu não comprovou que já possuía relacionamento com o autor."), ["fala em falta de prova do réu"]); assert.deepEqual(le("A parte autora não comprovou a contratação."), ["fala em falta de prova de quem pediu"]); assert.deepEqual(le("A autora não comprovou a insuficiência de recursos."), []);
  assert.deepEqual(le("juros moratórios e caracterização da mora em caso de inadimplemento contratual: as instituições financeiras"), []); assert.deepEqual(le("Não procede a exceção do contrato não cumprido."), ["fala em contrato que um dos lados não cumpriu"]);
});
test("consequência, artigo que só diz que é consumo e lei municipal não viram argumento; cada significado é curto", async () => {
  const t = "É o relatório. Decido. Arts. 2º e 3º do CDC. Precatório do art. 100, § 1º, da CF. Aplica-se o art. 42, parágrafo único, do CDC. Isento de custas (art. 129 da Lei 8.213/1991). Art. 15 da Lei Complementar 55.";
  assert.deepEqual([...lerArg(t)], ["Art. 42, parágrafo único do CDC"]);
  const { SIGNIFICADO } = await import("../indexador/significados.mjs"); for (const [k, v] of Object.entries(SIGNIFICADO)) { assert.match(k, /^(Art\. |Súmula |Tema )/); assert.ok(v.length < 80, k); }
});
test("digitar acha por qualquer pedaço do nome, sem acento, por abreviação e por apelido", () => {
  const varas = [["1ª Vara Cível", "Lages"], ["1ª Vara Criminal", "Lages"], ["Vara da Fazenda Pública, Exec. Fiscais e Reg. Públicos", "Lages"], ["Vara da Família", "Laguna"]].map(([nome, detalhe]) => ({ nome, detalhe })), v = (t) => procurar(t, varas).map((x) => x.nome);
  assert.deepEqual(v("1a civel lages"), ["1ª Vara Cível"]); assert.deepEqual(v("execução fiscal"), ["Vara da Fazenda Pública, Exec. Fiscais e Reg. Públicos"]); assert.deepEqual(v("familia"), ["Vara da Família"]); assert.equal(v("lages").length, 3); assert.deepEqual(v("xyz"), []); assert.equal(v("").length, 4);
  const b2 = abrir({ resultados: R, varas: [["V", "Lages"]], assuntos: ["Dano Moral por Protesto", "Indenização por Dano Moral", "Inclusão Indevida em Cadastro de Inadimplentes", "Atraso de vôo", "Leve (Criminal)"], conta: [[0, 0, 0, 0, 3], [0, 1, 0, 0, 90], [0, 2, 0, 0, 40], [0, 3, 0, 2, 20], [0, 4, 0, 3, 12]] });
  const a = (t) => procurar(t, assuntosCom(b2, b2.linhas)).map((x) => x.nome);
  assert.equal(a("dano moral")[0], "Indenização por Dano Moral", "o que tem poucas sentenças vem depois"); assert.deepEqual(a("nome sujo"), ["Inclusão Indevida em Cadastro de Inadimplentes"]); assert.deepEqual(a("avião"), ["Atraso de vôo"]); assert.deepEqual(a("lesão corporal"), ["Leve (Criminal)"]);
  assert.equal(assuntosCom(b2, [...b2.linhas, { ...b2.linhas[0], resultado: "acordo", n: 5 }]).find((x) => x.nome === "Dano Moral por Protesto").total, 8, "a lista mostra todas as sentenças, como a página que ela abre"); assert.equal(esclarecer("Furto"), ""); assert.equal(leiPorExtenso("Art. 22 da Lei 12.965"), "Marco Civil da Internet"); assert.equal(leiPorExtenso("Art. 86 da Lei 8.213/1991"), "Benefícios do INSS"); assert.equal(leiPorExtenso("Art. 14 do CDC"), "");
});
test("os três campos são de digitar, com nome e lista ligada a cada um", () => {
  const h = fs.readFileSync("site/varas.html", "utf8"); for (const n of ["Comarca", "Vara", "Assunto"]) { assert.match(h, new RegExp(`<label for="${n.toLowerCase()}">${n}</label>`)); assert.match(h, new RegExp(`id="${n.toLowerCase()}" type="text" role="combobox"[^>]*aria-controls="lista${n}"`)); assert.match(h, new RegExp(`id="lista${n}" role="listbox"`)); } assert.doesNotMatch(h, /<select/);
});
test("cada barra tem uma cor só, a porcentagem e a conta por escrito", () => {
  const j = fs.readFileSync("site/varas.js", "utf8"); assert.match(j, /sim: "Pedido aceito", nao: "Pedido negado"/); assert.match(j, /Quando o juiz \$\{/); assert.match(j, /Ele pode ter concordado ou não com cada um/); assert.doesNotMatch(j, /Mais aceitos/); assert.doesNotMatch(j, /marca-estado|legenda-vara/);
});
