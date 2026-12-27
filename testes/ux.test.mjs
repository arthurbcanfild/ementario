import test from "node:test";
import assert from "node:assert/strict";
import { htmlFiltros, lerFiltros } from "../site/filtros.js";
import { jaViuGuia, marcarGuiaVisto, CHAVE_GUIA } from "../site/guia.js";
import { itemAcordao } from "../site/pecas.js";

const tribunais = [{ sigla: "TJSC" }, { sigla: "STJ" }, { sigla: "TST", padrao: false }];
const estado = { t: [], filtros: { tribunal: ["TJSC"] } };
const caixa = (campos, marcados) => ({ querySelectorAll: s => s.includes("[data-escopo]") ? marcados.map(value => ({value})) : campos });
const data = (name, value) => ({ name, value, type: "date" });
test("filtros novos: mantêm a pesquisa automática e o tribunal escolhido", () => {
  assert.deepEqual(lerFiltros(caixa([data("de", "2024-01-01")], ["STJ", "TJSC"]), estado, tribunais), { t: [], filtros: { de: "2024-01-01", tribunal: ["TJSC"] } });
  assert.deepEqual(lerFiltros(caixa([], ["TST"]), estado, tribunais), { t: ["TST"], filtros: {} });
  assert.deepEqual(lerFiltros(caixa([], ["TJSC", "STJ"]), { t: ["TST"], filtros: {} }, tribunais), { t: [], filtros: {} });
});
test("filtros novos: validam datas e seleção de tribunais", () => {
  assert.match(lerFiltros(caixa([data("de", "2025-01-01"), data("ate", "2024-01-01")], ["TJSC"]), estado, tribunais).erro, /data inicial/);
  assert.match(lerFiltros(caixa([], []), estado, tribunais).erro, /pelo menos um tribunal/);
});
test("filtros sem resultados mantêm controles e escolhas", () => {
  const h = htmlFiltros({ t: ["TJSC"], filtros: { materia: ["<Civil>"] } }, {}, tribunais);
  assert.match(h, /data-escopo/); assert.match(h, /name="de"/); assert.match(h, /value="&#60;Civil&#62;" checked/); assert.match(h, /Sem opções/);
});
test("guia é persistente e tolera navegador sem armazenamento", () => {
  const m = new Map(), storage = {getItem: k => m.get(k), setItem: (k,v) => m.set(k,v)};
  assert.equal(jaViuGuia(storage), false); marcarGuiaVisto(storage); assert.equal(m.get(CHAVE_GUIA), "1"); assert.equal(jaViuGuia(storage), true);
  const negado = {getItem() {throw Error()}, setItem() {throw Error()}};
  assert.equal(jaViuGuia(negado), false); assert.doesNotThrow(() => marcarGuiaVisto(negado));
});
test("leitor mostra todo o texto e preserva ações; lista mantém trecho", () => {
  const d = { uid: "teste", tribunal: "TJSC", processo: "Apelação 123", resultado: "negou", ementa: "Texto de exemplo. ".repeat(100) + "Final da ementa.", materia: "Civil", julgado: "2025-01-01", link: "https://example.com" };
  const curta = itemAcordao(d, [], 0, { painel: true }), inteira = itemAcordao(d, [], 0, { completa: true });
  assert.match(curta, /aria-controls="leitorAcordao"/); assert.doesNotMatch(curta, /Final da ementa/);
  assert.match(inteira, /Final da ementa/); assert.doesNotMatch(inteira, /data-a="inteira"/); assert.match(inteira, /data-a="guardar"/); assert.match(inteira, /data-a="abnt"/);
});

test("legenda compacta: identifica resultados e valores sem depender da cor", async () => {
  const { legendaResumo } = await import("../site/pecas.js");
  const h = legendaResumo({ aceitou: 20, em_parte: 10, negou: 70 });
  assert.match(h, /Aceitou <b>20%/);
  assert.match(h, /Aceitou em parte <b>10%/);
  assert.match(h, /Negou <b>70%/);
  assert.doesNotMatch(h, /Não identificado/);
  assert.match(legendaResumo({ aceitou: 2, negou: 1 }), /Aceitou <b>2<\/b>/);
});
