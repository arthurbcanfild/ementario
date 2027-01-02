import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { htmlFiltros, lerFiltros } from "../site/filtros.js";
import { jaViuGuia, marcarGuiaVisto, CHAVE_GUIA, CENAS } from "../site/guia.js";
import { itemAcordao } from "../site/pecas.js"; import { decisaoAberta } from "../site/decisao.js";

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
test("guia: cada cena leva a uma ferramenta que existe, e o exemplo não parece dado real", () => {
  const inicio = fs.readFileSync("site/index.html", "utf8"), css = fs.readFileSync("site/estilo.css", "utf8");
  for (const { nome, titulo, texto, acao, palco } of CENAS) {
    assert.ok(nome && titulo && texto.length < 190 && acao.texto, nome);
    if (acao.href) assert.ok(fs.existsSync(`site/${acao.href}`), acao.href); else assert.ok(acao.q || inicio.includes(`id="${acao.abre}"`), nome);
    assert.doesNotMatch(palco, /\d{7}-?\d{2}|\d+ (?:acórdãos|decisões)|TJ[A-Z]{2}|\bSTJ\b/, nome); // sem processo, contagem ou tribunal inventado
  }
  assert.match(inicio, /<span>Exemplo<\/span>/);
  for (const id of ["listaGuia", "palcoGuia", "textoGuia", "acaoGuia", "repetirGuia", "voltarGuia", "seguirGuia"]) assert.ok(inicio.includes(`id="${id}"`), id);
  // as animações do guia só existem para quem não pediu menos movimento
  const fora = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{\n[\s\S]*?\n\}/g, ""); assert.doesNotMatch(fora, /animation: g-/);
});
test("leitor mostra todo o texto e preserva ações; lista mantém trecho", () => {
  const d = { uid: "teste", tribunal: "TJSC", processo: "Apelação 123", resultado: "negou", ementa: "Texto de exemplo. ".repeat(100) + "Final da ementa.", materia: "Civil", julgado: "2025-01-01", link: "https://example.com" };
  const curta = itemAcordao(d, [], 0, { painel: true }), inteira = decisaoAberta(d, [], 0);
  assert.match(curta, /aria-controls="leitorAcordao"/); assert.doesNotMatch(curta, /Final da ementa/);
  assert.match(inteira, /Final da ementa/); assert.doesNotMatch(inteira, /data-a="inteira"/); assert.match(inteira, /data-a="guardar"/); assert.match(inteira, /data-a="abnt"/);
});

test("lista da pesquisa: Mais, nomes completos nos botões e outro no leitor", () => {
  const d = { uid: "t", tribunal: "TJSC", processo: "Apelação 123", resultado: "negou", ementa: "Exemplo.", materia: "Civil", julgado: "2025-01-01", link: "https://example.com" };
  const semTags = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const lista = itemAcordao(d, [], 0, { painel: true }), leitor = decisaoAberta(d, [], 0);
  assert.match(lista, /data-a="mais" aria-expanded="false" aria-label="Mais ações"/); assert.doesNotMatch(leitor, /aria-label="Mais ações"/);
  assert.match(semTags(lista), /Copiar ementa/); assert.match(semTags(lista), /Ler ementa/); assert.match(lista, /Abrir no TJSC/);
  const css = fs.readFileSync(new URL("../site/estilo.css", import.meta.url), "utf8");
  assert.match(css, /\.desfecho-meta:has\(\.desfecho-motivos\):not\(:has\(\.desfecho-lado\)\)/, "o lado vencedor e o aviso de lei continuam à vista");
});

test("filtros: a dica fica fora do summary", async () => {
  const { htmlFiltros } = await import("../site/filtros.js");
  const h = htmlFiltros({ filtros: {}, t: [] }, {}, []);
  assert.match(h, /data-ajuda=/); for (const [s] of h.matchAll(/<summary>.*?<\/summary>/gs)) assert.doesNotMatch(s, /<button/);
});

test("números da base: milhões para baixo, singular e lista vazia", async () => {
  const { htmlNumeros } = await import("../site/inicio.js"), n = (x) => htmlNumeros([{ n: x, atualizado: "2026-12-27" }]);
  assert.match(n(5_999_999), /5,9 milhões de acórdãos/); assert.match(n(1_000_000), />1 milhão de/); assert.match(n(999_999), /999\.999 acórdãos/);
  assert.match(n(7), /1 base ·.*27\/12\/2026/); assert.equal(htmlNumeros([]), "");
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

test("comparação: no máximo três decisões, sem duplicação, sem dados extras", async () => {
  const { alternarComparacao, cartaoComparacao, botaoComparar } = await import("../site/comparacao-acordaos.js");
  const d = uid => ({ uid, processo: "Apelação 123", ementa: "EMENTA. Texto original <protegido>.", resultado: "negou", tribunal: "TJSC", julgado: "2026-01-01", link: "https://example.com", nota: "privada" });
  let l = [];
  for (const uid of ["a","b","c"]) l = alternarComparacao(l,d(uid)).lista;
  assert.equal(l.length,3); assert.ok(!("nota" in l[0])); assert.match(alternarComparacao(l,d("d")).erro,/até 3/);
  assert.deepEqual(alternarComparacao(l,d("b")).lista.map(x => x.uid),["a","c"]);
  assert.match(botaoComparar(d("a"),true),/aria-pressed="true"/);
  const h = cartaoComparacao(l[0],0,true);
  assert.match(h,/Ementa integral/); assert.match(h,/Texto original &#60;protegido&#62;/);
  assert.doesNotMatch(cartaoComparacao({...l[0],link:"javascript:alert(1)"},0),/javascript:/);
});

test("coleções: criação, nomes duplicados, renomear e excluir sem apagar decisões ou notas", async () => {
  const { lerColecoes, salvarColecao, excluirColecao, colecaoDe, filtrarColecao } = await import("../site/colecoes.js");
  const { guardar, lerPasta, atribuirColecao, anotar } = await import("../site/guardados.js");
  const m = new Map(); globalThis.localStorage = {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}; globalThis.document ??= {querySelectorAll:()=>[]};
  const d = {uid:"a",processo:"REsp 1",ementa:"Ementa",tribunal:"STJ"};
  assert.equal(guardar(d),true); assert.equal(anotar("a","minha anotação"),true);
  const {colecao:c} = salvarColecao("  Família  ");
  assert.equal(c.nome,"Família"); assert.match(salvarColecao("família").erro,/Já existe/);
  assert.equal(atribuirColecao("a",c.id),true); assert.equal(guardar(d),true);
  assert.equal(lerPasta()[0].nota,"minha anotação"); assert.equal(colecaoDe(lerPasta()[0],lerColecoes()),c.id);
  assert.equal(filtrarColecao(lerPasta(),lerColecoes(),c.id).length,1);
  assert.equal(salvarColecao("Cliente A",c.id).colecao.id,c.id);
  assert.equal(excluirColecao(c.id),true); assert.equal(filtrarColecao(lerPasta(),lerColecoes(),"").length,1); assert.equal(lerPasta()[0].nota,"minha anotação");
});

test("preferências de leitura: valores válidos, padrões e persistência", async () => {
  const { CHAVE_LEITURA, PADRAO_LEITURA, normalizarLeitura, lerPreferencias, salvarPreferencias, aplicarLeitura } = await import("../site/preferencias-leitura.js");
  assert.deepEqual(normalizarLeitura(null), PADRAO_LEITURA);
  assert.deepEqual(normalizarLeitura({tamanho:"grande",espaco:"invalido",largura:"estreita"}), {tamanho:"grande",espaco:"normal",largura:"estreita"});
  assert.deepEqual(normalizarLeitura({tamanho:"constructor",espaco:[],largura:"__proto__"}), PADRAO_LEITURA);
  const m = new Map(), storage = {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
  assert.deepEqual(lerPreferencias(storage), PADRAO_LEITURA);
  const preferencia = {tamanho:"extra",espaco:"amplo",largura:"ampla"};
  assert.equal(salvarPreferencias(storage,preferencia),true);
  assert.deepEqual(lerPreferencias(storage),preferencia);
  const attrs = {};
  aplicarLeitura({setAttribute:(k,v)=>attrs[k]=v},preferencia);
  assert.deepEqual(attrs,{"data-leitura-tamanho":"extra","data-leitura-espaco":"amplo","data-leitura-largura":"ampla"});
  m.set(CHAVE_LEITURA,"["); assert.deepEqual(lerPreferencias(storage),PADRAO_LEITURA);
  const negado = {getItem(){throw Error()},setItem(){throw Error()}};
  assert.deepEqual(lerPreferencias(negado),PADRAO_LEITURA);
  assert.equal(salvarPreferencias(negado,preferencia),false);
});
