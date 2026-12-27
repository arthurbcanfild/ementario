import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { calcular } from "../site/nucleo/calculo.js"; import { lerData, lerSentenca, lerValor } from "../site/leitura.js";
const I = JSON.parse(fs.readFileSync("site/indices.json", "utf8"));
const conta = (p) => calcular({ regra: { tipo: "stj", indice: "INPC", taxa: 1 }, custas: [], pagamentos: [], ...p }, I);
const perto = (a, b, folga = 0.021) => assert.ok(Math.abs(a - b) <= folga, `${a} deveria ser ${b}`);

// Esperado tirado dos fatores da planilha oficial da contadoria do TJSC (edição de 12/2026), para R$ 10.000,00.
// correção desde, juros desde, até, juros legais (Tema 1.368), 1% e depois a lei nova, INPC + 1% até o fim
const PLANILHA = [
  ["2021-01-15", "2021-06-10", "2024-08-29", 13872.58, 17222.69, 17222.69],
  ["2022-03-10", "2022-08-02", "2026-11-20", 16298.06, 17588.00, 18535.55],
  ["2024-09-15", "2025-01-10", "2026-10-31", 12807.49, 12807.49, 13398.27],
  ["2012-05-05", "2013-02-28", "2026-06-15", 25165.80, 55558.27, 57047.46],
  ["2005-07-01", "2005-07-01", "2025-12-31", 31740.32, 101931.98, 103077.98],
];
test("calculadora dá o mesmo que a planilha da contadoria do TJSC", () => {
  for (const [correcao, juros, data, ...certo] of PLANILHA) ["stj", "mista", "titulo"].forEach((tipo, i) => perto(conta({ data, regra: { tipo, indice: "INPC", taxa: 1 }, verbas: [{ valor: 10000, correcao, juros }] }).total, certo[i]));
});
test("calculadora: honorários, em dobro, parcelas, pagamento e multa do art. 523", () => {
  const v = { valor: 1000, correcao: "2022-03-10", juros: "2022-08-02" }, data = "2026-11-20", um = conta({ data, verbas: [v] }).total;
  perto(conta({ data, verbas: [{ ...v, dobro: true }] }).total, um * 2); perto(conta({ data, verbas: [v], honorarios: { pct: 10 } }).total, um * 1.1);
  const m = conta({ data, verbas: [v], multa: { fim: "2026-10-20", honorarios: true } }); perto(m.multa, um * 0.1); perto(m.total, um * 1.2);
  const j = conta({ data, verbas: [v], multa: { fim: "2026-10-20", honorarios: false } }); assert.equal(j.honorarios523, 0); perto(j.total, um * 1.1);
  const mensal = conta({ data, verbas: [{ valor: 100, correcao: "2024-01-31", juros: "2023-01-01", ate: "2024-04-30" }] }); assert.deepEqual(mensal.linhas[0].parcelas.map((p) => p.correcao), ["2024-01-31", "2024-02-29", "2024-03-31", "2024-04-30"]);
  // pagar tudo no dia zera; pagar a mais sobra
  const quando = conta({ data: "2024-05-10", verbas: [v] }).total, zerou = conta({ data, verbas: [v], pagamentos: [{ data: "2024-05-10", valor: quando + 50 }] }); perto(zerou.total, 0); perto(zerou.sobra, 50); assert.ok(zerou.avisos.includes("sobra"));
});
test("calculadora avisa quando o índice do mês ainda não saiu", () => {
  const curto = structuredClone(I); curto.IPCA.taxas = curto.IPCA.taxas.slice(0, 376); // até 10/2026
  assert.deepEqual(calcular({ data: "2026-11-20", regra: { tipo: "titulo", indice: "IPCA", taxa: 1 }, verbas: [{ valor: 100, correcao: "2026-09-10", juros: "2026-09-10" }], custas: [], pagamentos: [] }, curto).faltas, ["IPCA 2026-11"]);
});
test("leitura da sentença acha valores, datas, regra e honorários", () => {
  assert.deepEqual(["1.234,56", "R$ 10.000", "1234.5", "12,5", "abc"].map(lerValor), [1234.56, 10000, 1234.5, 12.5, 0]); assert.deepEqual(["10 de março de 2022", "5/4/2023", "31/02/2024"].map(lerData), ["2022-03-10", "2023-04-05", ""]);
  const r = lerSentenca(`Dou à causa o valor de R$ 50.000,00. ANTE O EXPOSTO, julgo procedentes os pedidos para condenar a ré ao pagamento de R$ 8.000,00 a título de danos morais, corrigidos pelo INPC desde a presente data e com juros de mora de 1% ao mês a contar do evento danoso (15/03/2021), e a restituir, em dobro, R$ 1.250,40, com correção monetária pelo INPC desde 10/03/2021 e juros de mora de 1% ao mês a partir da citação. Honorários advocatícios de 10% sobre o valor da condenação.`);
  assert.deepEqual(r.verbas.map((v) => [v.nome, v.valor, v.dobro, v.correcao, v.juros, v.jurosMarco]), [["Dano moral", 8000, false, "", "2021-03-15", "evento danoso"], ["Restituição", 1250.4, true, "2021-03-10", "", "citação"]]);
  assert.deepEqual([r.regra.tipo, r.regra.indice, r.regra.taxa, r.honorarios.pct, r.honorarios.sobre], ["mista", "INPC", 1, 10, "condenacao"]);
  assert.equal(lerSentenca("Condeno ao pagamento de R$ 500,00, com juros pela taxa Selic desde a citação.").regra.tipo, "stj"); assert.equal(lerSentenca("Nego provimento ao recurso."), null); assert.equal(lerSentenca(""), null);
});
test("calculadora não manda nada para fora", () => { // os programas de leitura moram no próprio site
  for (const f of ["calculadora.js", "leitura.js", "leitor.js", "nucleo/calculo.js", "nucleo/juros.js", "pensao.js", "nucleo/pensao.js", "juros.js", "dano-moral.js", "nucleo/danomoral.js", "textos_calculo.js"]) assert.doesNotMatch(fs.readFileSync(`site/${f}`, "utf8").replace(/href="https?:[^"]*"|^const TJSC = .*$/gm, ""), /https?:\/\/|sendBeacon|XMLHttpRequest|localStorage/, f);
  assert.match(fs.readFileSync("site/leitor.js", "utf8"), /workerPath.*corePath.*langPath/);
});
test("juros do contrato: média do mês, faixas e parcela", async () => {
  const J = await import("../site/nucleo/juros.js"), taxas = JSON.parse(fs.readFileSync("site/taxas.json", "utf8")), dados = JSON.parse(fs.readFileSync("site/juros-tjsc.json", "utf8")), casos = J.abrirCasos(dados);
  // médias que o próprio TJSC citou, com o mês, em decisões de 2026
  assert.deepEqual([J.mediaDoMes(taxas, "25464", "2023-03"), J.mediaDoMes(taxas, "25464", "2023-01"), J.mediaDoMes(taxas, "25464", "2024-07"), J.mediaDoMes(taxas, "25464", "2011-02"), J.mediaDoMes(taxas, "25464", "2090-01")], [5.4, 5.22, 5.91, null, null]);
  perto(J.aoAno(5.4), 87.97, 0.01); perto(J.aoMes(J.aoAno(2.5)), 2.5, 1e-9); perto(J.parcela(1000, 2, 12), 94.56, 0.01); perto(J.parcela(1200, 0, 12), 100, 1e-9);
  assert.deepEqual([0.8, 1, 1.1, 1.5, 1.51, 2, 3.01].map(J.faixaDe), [0, 0, 1, 2, 3, 4, 6]);
  assert.equal(J.porFaixa(casos).reduce((s, f) => s + f.manteve + f.baixou, 0), casos.length); assert.equal(new Set(casos.map((c) => c.processo)).size, casos.length);
  for (const c of casos) { assert.match(c.id, /^\d{20,}$/); assert.match(c.processo, /^\d{7}-\d\d\.\d{4}\.8\.24\.\d{4}$/); assert.match(c.data, /^202[56]-\d\d-\d\d$/); assert.ok(c.orgao && c.contrato > 0 && c.media > 0 && c.vezes < 12); }
  const p = J.parecidos(casos, 1.6); assert.ok(p[0].vezes > 1.58 && p[0].vezes < 1.62);
});
test("pensão atrasada: ritos, pagamentos e salário mínimo", async () => {
  const P = await import("../site/nucleo/pensao.js"), regra = { tipo: "mista", indice: "INPC", taxa: 1 }, sem = P.meses("2025-08", "2026-12", 10).map((x) => ({ ...x, valor: 500 }));
  assert.deepEqual(P.meses("2024-01", "2024-03", 31).map((x) => x.vencimento), ["2024-01-31", "2024-02-29", "2024-03-31"]);
  // as três que venceram antes do pedido e as de depois; no dia do pedido já é depois
  assert.deepEqual(P.separar(P.meses("2024-01", "2024-07", 10), "2024-06-10").join(), "penhora,penhora,prisao,prisao,prisao,prisao,prisao"); assert.deepEqual(P.separar(P.meses("2024-05", "2024-06", 10), "2024-08-01"), ["prisao", "prisao"]);
  // sem pagamento, é a mesma conta da calculadora de sentença
  for (const tipo of ["stj", "mista", "titulo"]) { const r = { ...regra, tipo }, l = P.meses("2022-03", "2025-02", 5); perto(P.pensao({ data: "2026-11-20", pedido: "2024-01-15", regra: r, parcelas: l.map((x) => ({ ...x, valor: 730 })) }, I).total, conta({ data: "2026-11-20", regra: r, verbas: l.map((x) => ({ valor: 730, correcao: x.vencimento, juros: x.vencimento })) }).total); }
  // esperado de uma conta feita à parte, dia a dia: R$ 200 pagos em 05/2026 e R$ 700 em 20/06/2026 (IPCA até 11/2026)
  const indices = structuredClone(I); indices.IPCA.taxas.length = 377; indices.SELIC.taxas.length = 378; indices.LEGAL.taxas.length = 29;
  const p = P.pensao({ data: "2026-12-26", pedido: "", regra, parcelas: sem.map((x) => ({ ...x, pago: x.mes === "2026-05" ? 200 : 0 })), pagamentos: [{ data: "2026-06-20", valor: 700, onde: "" }], multa: true }, indices);
  perto(p.prisao, 1519.26); perto(p.penhora, 6827.5); perto(p.multa, 682.75); perto(p.total, 1519.26 + 6827.5 * 1.2); assert.equal(p.linhas[0].total, 0); assert.ok(p.linhas[1].abatido > 130);
  const so = P.pensao({ data: "2026-12-26", pedido: "", regra, parcelas: sem, pagamentos: [{ data: "2026-12-20", valor: 9000, onde: "prisao" }] }, indices); assert.equal(so.prisao, 0); assert.ok(so.sobra > 7000 && so.avisos.includes("sobra"));
  assert.deepEqual(["2023-04", "2023-05", "2024-12", "2026-01"].map((m) => P.salarioDe(I.SALARIO, m)), [1302, 1320, 1412, 1621]); assert.ok(P.faltaSalario(I.SALARIO, "2090-01"));
});
test("dano moral: faixas, metade do meio, comparação e dados sem ementa", async () => {
  const D = await import("../site/nucleo/danomoral.js"), dados = JSON.parse(fs.readFileSync("site/dano-moral-tjsc.json", "utf8")), casos = D.abrirCasos(dados), tela = fs.readFileSync("site/dano-moral.js", "utf8");
  assert.deepEqual([1000, 2000, 2000.01, 5000, 10000, 100000, 100001].map(D.faixaDe), [0, 0, 1, 2, 4, 9, 10]);
  const c = [1, 2, 3, 3, 3, 8, 9, 50].map((v) => ({ valor: v * 1000 })), r = D.resumo(c); assert.deepEqual([r.n, r.de, r.ate, r.dentro, r.comum, r.repete, r.menor, r.maior], [8, 2000, 9000, 6, 3000, 3, 1000, 50000]); assert.equal(D.resumo([]), null);
  assert.deepEqual(D.comparar(c, 3000), { menos: 2, igual: 3, mais: 3 }); const f = D.porFaixa(c); assert.deepEqual([f[0].i, f.at(-1).i, f.reduce((s, x) => s + x.n, 0)], [0, 8, 8]);
  assert.equal(new Set(casos.map((x) => x.processo)).size, casos.length); assert.deepEqual(Object.keys(dados).sort(), ["assuntos", "ate", "casos", "de", "orgaos"]);
  for (const x of casos) { assert.match(x.id, /^\d{20,}$/); assert.match(x.processo, /^\d{7}-\d\d\.\d{4}\.8\.24\.\d{4}$/); assert.match(x.data, /^202[4-9]-\d\d-\d\d$/); assert.ok(x.orgao && x.feito && x.valor >= 300 && x.valor <= 1e6); }
  for (const a of dados.assuntos) { assert.match(tela, new RegExp(`["\\s]${a}"?: \\["`), a); const n = casos.filter((x) => x.assunto === a), m = D.resumo(n); assert.ok(m.n >= 20 && m.dentro >= m.n / 2, a); }
  // decisões lidas uma a uma na ementa
  const valor = (p) => { const x = casos.find((y) => y.processo === p); return x && [x.valor, x.feito, x.cada]; }, temas = new Set(JSON.parse(fs.readFileSync("temas/temas.json", "utf8")).map((x) => x.slug));
  assert.deepEqual(valor("5005901-45.2021.8.24.0045"), [8000, "reduziu", false]); assert.deepEqual(valor("5038187-74.2023.8.24.0023"), [1000, "fixou", true]); assert.deepEqual(valor("5057303-89.2021.8.24.0038"), [8000, "aumentou", false]);
  for (const [, t] of tela.matchAll(/", "([a-z-]+)"\],/g)) assert.ok(temas.has(t), t);
});

test("páginas: todo atalho para uma parte da página leva a uma parte que existe", () => {
  const paginas = fs.readdirSync("site").filter((f) => f.endsWith(".html")), texto = Object.fromEntries(paginas.map((f) => [f, fs.readFileSync("site/" + f, "utf8")]));
  let n = 0; for (const f of paginas) for (const [, alvo, parte] of texto[f].matchAll(/href="([a-z0-9-]+\.html)?#([a-z0-9-]+)"/g)) { n++; assert.match(texto[alvo ?? f], new RegExp(`id="${parte}"`), `${f} → ${alvo ?? f}#${parte}`); }
  assert.ok(n > 20); for (const f of paginas) assert.match(texto[f], /<footer class="pe">/, f);
  const inicio = fs.readFileSync("site/inicio.js", "utf8"); for (const f of ["calculadora", "pensao", "juros", "dano-moral"]) assert.ok(inicio.includes(`["${f}.html"`) && fs.existsSync(`site/${f}.html`), f);
});
