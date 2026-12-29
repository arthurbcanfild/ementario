import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { abrir, filtrar, resumo, agrupar, argumentos, porcentos, procurar, esclarecer, assuntosCom, fraseDoTema, temasDoAssunto, MINIMO } from "../site/nucleo/varas.js";
const R = ["procedente", "procedente em parte", "improcedente", "condenou", "condenou em parte", "absolveu", "acordo"];
const b = abrir({ resultados: R, assuntos: ["A", "B"], varas: [["1ª Vara", "Lages"], ["2ª Vara", "Lages"], ["Vara Estadual", ""]], conta: [[0, 0, 0, 0, 12], [0, 0, 0, 2, 4], [0, 0, 0, 6, 5], [0, 1, 1, 0, 30], [1, 0, 0, 2, 9], [2, 1, 0, 3, 20]] });
test("cobrança e acordo não entram na proporção da vara", () => { const r = resumo(filtrar(b, { vara: 0 })); assert.deepEqual(r.civel, { n: 16, partes: [12, 0, 4] }); assert.equal(r.total, 51); assert.deepEqual(r.outras, [["cobrança", 30], ["acordo", 5]]); });
test("vara com poucas sentenças não aparece na lista, e a ordem é pela quantidade", () => { const g = agrupar(filtrar(b), "vara", "civel"); assert.deepEqual(g.mostra.map((x) => x.id), [0]); assert.equal(g.poucas, 1); assert.equal(MINIMO, 10); });
test("filtros por comarca, inclusive as varas do estado todo", () => { assert.equal(resumo(filtrar(b, { comarca: "Lages" })).total, 60); assert.equal(resumo(filtrar(b, { comarca: "" })).crime.n, 20); });
test("as porcentagens somam 100", () => { for (const p of [[1, 1, 1], [2, 0, 1], [7, 11, 13]]) assert.equal(porcentos(p).reduce((a, c) => a + c), 100); assert.deepEqual(porcentos([0, 0, 0]), [0, 0, 0]);
  for (let t = 0; t < 12; t++) for (let q = 0; q < 12; q++) for (let n = 0; n < 12; n++) if (t + q + n) { const p = porcentos([t, q, n]), v = [t, q, n].map((x) => (100 * x) / (t + q + n)); assert.ok(p.every((x, i) => x >= 0 && Math.abs(x - v[i]) <= 1)); assert.equal(p[0] + p[1], Math.round(v[0] + v[1]), "a soma do aceito é a porcentagem das listas"); } });
test("a página avisa os limites e não fala de juiz por juiz", () => { const s = fs.readFileSync("site/varas.js", "utf8"); assert.match(s, /por vara, não por juiz/); assert.match(s, /não prevê o seu caso/); });
test("argumentos: do mais acolhido para o menos, no lugar e no assunto escolhidos, só com 10 sentenças ou mais", () => {
  const d = { nomes: [["X", "quem"], ["Y", "defesa"], ["Z", "quem"]], conta: [[0, 0, 0, 2, 18], [0, 0, 1, 5, 0], [0, 1, 2, 1, 1], [1, 0, 0, 9, 1], [1, 0, 1, 4, 4], [1, 0, 2, 1, 0], [2, 0, 0, 30, 0]] }, le = (f) => argumentos(d, b, f).map((x) => [x.nome, x.sim, x.n, x.pct]);
  assert.deepEqual(le({ vara: 0 }), [["Z", 30, 30, 100], ["Y", 9, 10, 90], ["X", 2, 20, 10]]); assert.deepEqual(le({ comarca: "Lages", assunto: 0 }), [["Z", 30, 30, 100], ["Y", 13, 18, 72], ["X", 7, 25, 28]]);
  assert.deepEqual(le({}), [["Y", 14, 19, 74], ["X", 8, 27, 30]], "no estado, texto de uma vara só não vira linha"); assert.deepEqual(le({ vara: 1 }), [], "8 sentenças é pouco"); assert.deepEqual(argumentos(d, b, { vara: 1 }, 3).map((x) => [x.nome, x.sim, x.n]), [["X", 5, 5], ["Y", 4, 8]], "com poucas, a página mostra só a conta"); assert.equal(argumentos(d, b, { vara: 0 })[1].lado, "defesa");
});
const { acolhidos, decisao, fundamentacao, ARGUMENTOS } = await import("../indexador/acolhidos.mjs");
const leu = (t, crime = false) => Object.fromEntries([...acolhidos(`É o relatório. Decido. ${t}`, crime)].map(([k, v]) => [k, v.map((x) => x[0]).join()]));
const FALHA = "Houve falha na prestação do serviço", CULPA = "Culpa só da vítima ou de terceiro", ABORRECE = "Foi só um aborrecimento, sem dano moral", DOBRO = "Devolver em dobro o que foi cobrado", PRESC = "O prazo para cobrar passou (prescrição)", ILEG = "O réu não é o responsável (ilegitimidade passiva)";
test("lê o que o juiz decidiu sobre o argumento, na fundamentação e não no relatório", () => {
  assert.doesNotMatch(fundamentacao("A ré alegou culpa exclusiva do consumidor. É o relatório. Decido. Houve falha."), /culpa exclusiva/);
  assert.deepEqual(leu("Ficou configurada a falha na prestação do serviço."), { [FALHA]: "1" }); assert.deepEqual(leu("Não há falha na prestação do serviço."), { [FALHA]: "-1" });
  assert.deepEqual(leu("Rejeito a alegação de culpa exclusiva do consumidor."), { [CULPA]: "-1" }); assert.deepEqual(leu("Condeno a ré a restituir em dobro os valores descontados."), { [DOBRO]: "1" }); assert.deepEqual(leu("Rejeito a preliminar de ilegitimidade passiva."), { [ILEG]: "-1" });
});
test("mero aborrecimento: 'ultrapassa' é rejeitar o argumento da defesa, 'não passa de' é acolher", () => {
  assert.deepEqual(leu("A situação ultrapassa o mero aborrecimento e gera dano moral."), { [ABORRECE]: "-1" }); assert.deepEqual(leu("O fato não passa de mero aborrecimento."), { [ABORRECE]: "1" });
});
test("o que a parte alegou, a regra geral, outro julgado e a receita médica não contam", () => {
  for (const x of ["O réu sustenta que não houve falha na prestação do serviço.", "A autora assevera que houve falha na prestação do serviço.", "A indenização depende de falha na prestação do serviço.", "Não há prova da prescrição médica do remédio."]) assert.deepEqual(leu(x), {}, x);
});
test("quando acolhe uma parte e rejeita outra: vale em parte só onde faz sentido", () => {
  const os2 = [[1, ""], [-1, ""]]; assert.equal(decisao(PRESC, os2, "procedente"), 1); assert.equal(decisao(ILEG, os2, "improcedente"), 1); assert.equal(decisao("A cláusula ou a cobrança é abusiva", os2, "procedente em parte"), 1); assert.equal(decisao("A cláusula ou a cobrança é abusiva", os2, "improcedente"), -1);
  assert.equal(decisao(FALHA, os2, "improcedente"), 0); assert.equal(decisao(CULPA, os2, "procedente"), 0); assert.equal(decisao(CULPA, [[1, ""], [1, ""]], "improcedente"), 1);
});
test("cada argumento tem dono, nome único e cabe na linha", () => { assert.equal(new Set(ARGUMENTOS.map((a) => a.nome)).size, ARGUMENTOS.length); for (const a of ARGUMENTOS) { assert.match(a.lado, /^(quem|defesa|reu)$/); assert.ok(a.nome.length <= 62, a.nome); } });
test("digitar acha por qualquer pedaço do nome, sem acento, por abreviação e por apelido", () => {
  const varas = [["1ª Vara Cível", "Lages"], ["1ª Vara Criminal", "Lages"], ["Vara da Fazenda Pública, Exec. Fiscais e Reg. Públicos", "Lages"], ["Vara da Família", "Laguna"]].map(([nome, detalhe]) => ({ nome, detalhe })), v = (t) => procurar(t, varas).map((x) => x.nome);
  assert.deepEqual(v("1a civel lages"), ["1ª Vara Cível"]); assert.deepEqual(v("execução fiscal"), ["Vara da Fazenda Pública, Exec. Fiscais e Reg. Públicos"]); assert.deepEqual(v("familia"), ["Vara da Família"]); assert.equal(v("lages").length, 3); assert.deepEqual(v("xyz"), []); assert.equal(v("").length, 4);
  const b2 = abrir({ resultados: R, varas: [["V", "Lages"]], assuntos: ["Dano Moral por Protesto", "Indenização por Dano Moral", "Inclusão Indevida em Cadastro de Inadimplentes", "Atraso de vôo", "Leve (Criminal)"], conta: [[0, 0, 0, 0, 3], [0, 1, 0, 0, 90], [0, 2, 0, 0, 40], [0, 3, 0, 2, 20], [0, 4, 0, 3, 12]] });
  const a = (t) => procurar(t, assuntosCom(b2, b2.linhas)).map((x) => x.nome);
  assert.equal(a("dano moral")[0], "Indenização por Dano Moral", "o que tem poucas sentenças vem depois"); assert.deepEqual(a("nome sujo"), ["Inclusão Indevida em Cadastro de Inadimplentes"]); assert.deepEqual(a("avião"), ["Atraso de vôo"]); assert.deepEqual(a("lesão corporal"), ["Leve (Criminal)"]);
  assert.equal(assuntosCom(b2, [...b2.linhas, { ...b2.linhas[0], resultado: "acordo", n: 5 }]).find((x) => x.nome === "Dano Moral por Protesto").total, 8, "a lista mostra todas as sentenças, como a página que ela abre"); assert.equal(esclarecer("Furto"), "");
});
test("os três campos são de digitar, com nome e lista ligada a cada um", () => {
  const h = fs.readFileSync("site/varas.html", "utf8"); for (const n of ["Comarca", "Vara", "Assunto"]) { assert.match(h, new RegExp(`<label for="${n.toLowerCase()}">${n}</label>`)); assert.match(h, new RegExp(`id="${n.toLowerCase()}" type="text" role="combobox"[^>]*aria-controls="lista${n}"`)); assert.match(h, new RegExp(`id="lista${n}" role="listbox"`)); } assert.doesNotMatch(h, /<select/);
});
test("cada barra tem uma cor só, a porcentagem e a conta por escrito", () => {
  const j = fs.readFileSync("site/varas.js", "utf8"); assert.match(j, /sim: "Pedido aceito", nao: "Pedido negado"/); assert.match(j, /Acolhido em <strong>/); assert.match(j, /Acolher é o juiz concordar com o argumento/); assert.match(j, /Ficam de fora as sentenças em que não deu para ler/); assert.doesNotMatch(j, /marca-estado|legenda-vara/);
});
test("os dados publicados têm só número, assunto, data e resultado, e as contas fecham com o índice", () => {
  const d = JSON.parse(fs.readFileSync("site/varas/indice.json", "utf8")), a = JSON.parse(fs.readFileSync("site/varas/argumentos.json", "utf8")); let total = 0;
  for (let v = 0; v < d.varas.length; v++) for (const l of JSON.parse(fs.readFileSync(`site/varas/${v}.json`, "utf8"))) { total++; if (l.length !== 5 || !/^\d+$/.test(l[0]) || !d.assuntos[l[1]] || !/^\d{4}-\d\d-\d\d$/.test(l[3]) || !d.resultados[l[4]] || l[3] < d.de || l[3] > d.ate) assert.fail(`linha estranha na vara ${v}`); }
  assert.equal(total, d.conta.reduce((s, l) => s + l[4], 0)); assert.deepEqual(a.nomes, ARGUMENTOS.map((x) => [x.nome, x.lado])); assert.ok(a.conta.every((l) => l.length === 5 && l.every(Number.isInteger) && a.nomes[l[0]] && d.assuntos[l[1]] && d.varas[l[2]]));
});
const { montar, ligar: ligarTemas, ASSUNTO_DO_TEMA } = await import("../indexador/temas-varas.mjs");
test("temas e varas: o arquivo publicado é o que as contas dão, e cada tema leva a um assunto que existe", () => {
  const d = JSON.parse(fs.readFileSync("site/varas/temas.json", "utf8")); assert.deepEqual(d, montar(), "rode node indexador/temas-varas.mjs"); assert.ok(Object.keys(d.temas).length > 50);
  for (const x of Object.values(d.temas)) assert.ok(x.n >= MINIMO && x.sim <= x.n);
  assert.throws(() => ligarTemas({ de: "", ate: "", resultados: R, assuntos: [], varas: [], conta: [] }, []), /tema não existe/); assert.ok(!("golpe-e-fraude-bancaria" in ASSUNTO_DO_TEMA), "o TJSC não tem assunto próprio para golpe: não se liga a outro parecido");
});
test("o cartão do tema diz o período e a conta, avisa quando são poucas e quando o assunto é mais amplo", () => {
  const d = { de: "2026-11-24", ate: "2026-12-28" }, f = (x) => fraseDoTema(d, x);
  assert.equal(f({ n: 325, sim: 225 }), "De 24/11 a 28/12/2026, quem entrou com a ação ganhou em 69% das 325 sentenças que julgaram o caso, no todo ou em parte. Escolha a comarca e a vara.");
  assert.match(f({ n: 35, sim: 23 }), /ganhou em 23 das 35 sentenças que julgaram o caso, no todo ou em parte\. São poucas: use como exemplo\./); assert.match(f({ n: 14, sim: 14 }), /ganhou nas 14 sentenças/); assert.doesNotMatch(f({ n: 35, sim: 23 }), /%/);
  assert.match(f({ n: 271, sim: 239, crime: true, nota: "todos os casos de tráfico" }), /o juiz condenou em 88% das 271 sentenças que julgaram o caso, no todo ou em parte\. A conta junta todos os casos de tráfico\./); assert.match(fraseDoTema({ de: "2026-11-24", ate: "2027-01-30" }, { n: 50, sim: 25 }), /^De 24\/11\/2026 a 30\/01\/2027,/);
});
test("a página das varas aponta de volta para os temas do assunto", () => {
  const d = { temas: { a: { titulo: "A", assunto: "Seguro" }, b: { titulo: "B", assunto: "Seguro" }, c: { titulo: "C", assunto: "Cheque" } } };
  assert.deepEqual(temasDoAssunto(d, "Seguro"), [{ slug: "a", titulo: "A" }, { slug: "b", titulo: "B" }]); assert.deepEqual(temasDoAssunto(null, "Seguro"), []);
});
