// A decisão aberta: dados em linhas, resumo de quem já foi lido, tese separada e botões dentro de "Mais".
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { decisaoAberta, htmlTese, htmlResumo } from "../site/decisao.js"; import { tesesDaEmenta } from "../site/pecas.js";
import { PARTES_RESUMO, arquivoDoResumo, dividirResumos, parteDoResumo, resumosDaDecisao } from "../site/resumo-decisao.js";

const EMENTA = "DIREITO CIVIL. CASO DE EXEMPLO. I. Caso em exame. Texto. Tese de julgamento: \"1. O prazo conta da ciência do fato e não da assinatura. 2. A multa exige prova do atraso na entrega.\" Dispositivos relevantes citados: CC, art. 205.";
const d = { uid: "TJSC-1", tribunal: "TJSC", processo: "Apelação 123", resultado: "negou", ementa: EMENTA, materia: "Civil", orgao: "Primeira Câmara", relator: "Fulano de Tal", julgado: "2025-01-02", publicado: "2025-02-03", decisao: "por unanimidade", link: "https://example.com/x" };
const semTags = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("tese: cada item separado, sem número, e a ementa continua inteira", () => {
  assert.deepEqual(tesesDaEmenta(EMENTA).map(([a, b]) => EMENTA.slice(a, b)), ["O prazo conta da ciência do fato e não da assinatura.", "A multa exige prova do atraso na entrega."]);
  const h = decisaoAberta(d, [], 0); assert.match(h, /<ol><li>O prazo conta/); assert.ok(h.indexOf("decisao-tese") < h.indexOf('class="ementa"'));
  const corpo = h.slice(h.indexOf('<div class="ementa">')); assert.match(semTags(corpo), /Dispositivos relevantes citados/);
  assert.match(htmlTese("X. Tese de julgamento: A posse exige prova do tempo e do uso."), /<p>A posse exige/);
  assert.equal(htmlTese("Ementa sem isso."), ""); assert.equal(htmlTese("Tese de julgamento: " + "texto corrido ".repeat(200)), "");
});
test("dados em linhas; à vista só Copiar, Guardar e Mais, e o resto fechado", () => {
  const h = decisaoAberta(d, [], 3, { comparar: "<button data-comparar></button>" }), ficha = h.slice(0, h.indexOf('id="maisDaDecisao"')), mais = h.slice(h.indexOf('id="maisDaDecisao"'), h.indexOf("decisao-texto"));
  assert.match(h, /^<article class="decisao" data-i="3">/);
  for (const [n, v] of [["Relatoria", "Fulano de Tal"], ["Órgão", "Primeira Câmara"], ["Julgamento", "02/01/2025"], ["Publicação", "03/02/2025"], ["Decisão", "Por unanimidade"]]) assert.ok(h.includes(`<dt>${n}</dt><dd>${v}</dd>`), n);
  assert.deepEqual([...ficha.matchAll(/data-a="(\w+)"/g)].map((x) => x[1]), ["ementa", "guardar", "mais"]);
  assert.match(mais, /^id="maisDaDecisao" hidden>/); for (const a of ["citar", "abnt", "destacar", "caderno"]) assert.match(mais, new RegExp(`data-a="${a}"`)); assert.match(mais, /data-comparar/);
});
test("sem data de julgamento, sem relator ou com decisão longa: nada inventado", () => {
  const h = decisaoAberta({ ...d, soPublicacao: true, relator: "", orgao: "", decisao: "Acordam os julgadores. ".repeat(20) }, [], 0);
  assert.match(h, /<dt>Publicação<\/dt><dd>02\/01\/2025/); assert.doesNotMatch(h, /Julgamento<\/dt>|Relatoria|Órgão/);
  assert.doesNotMatch(h, /<dt>Decisão/); assert.match(h, /<h4>Decisão<\/h4>/);
});
test("o que vem da base é escapado na decisão aberta", () => {
  const mau = '"><img src=x onerror=alert(1)>';
  for (const k of ["processo", "orgao", "relator", "decisao", "materia", "ementa", "link", "uid", "tribunal", "julgado", "publicado"]) assert.doesNotMatch(decisaoAberta({ ...d, [k]: mau }, [], 0), /<img/, k);
  assert.doesNotMatch(htmlResumo([[mau, mau, mau]]), /<img/);
});
test("resumos: divididos por decisão, com o tema de origem, e faltar o arquivo não atrapalha", async () => {
  const partes = dividirResumos([{ slug: "a", titulo: "Tema A", docs: [{ uid: "STJ-1", nota: { texto: "Resumo um." } }, { uid: "STJ-2" }] }, { slug: "b", titulo: "Tema B", docs: [{ uid: "STJ-1", nota: { texto: "Outro olhar." } }] }]);
  assert.equal(partes.length, PARTES_RESUMO); assert.equal(partes.reduce((n, p) => n + Object.keys(p).length, 0), 1);
  let baixou = 0; const pegar = async (u) => { baixou++; assert.equal(u, arquivoDoResumo("STJ-1")); return { ok: true, json: async () => partes[parteDoResumo("STJ-1")] }; };
  const l = await resumosDaDecisao("STJ-1", pegar); await resumosDaDecisao("STJ-1", pegar); assert.equal(baixou, 1);
  assert.deepEqual(l, [["Resumo um.", "a", "Tema A"], ["Outro olhar.", "b", "Tema B"]]);
  const h = htmlResumo(l); assert.match(h, /Em resumo/); assert.match(h, /href="tema-b\.html"|href="tema\.html\?t=b"/); assert.equal(htmlResumo([]), "");
  const outra = ["X-1", "X-2", "X-3"].find((u) => parteDoResumo(u) !== parteDoResumo("STJ-1"));
  assert.deepEqual(await resumosDaDecisao(outra, async () => ({ ok: false, status: 404 })), []);
  const usados = new Set(Array.from({ length: 5000 }, (_, i) => parteDoResumo("TJSC-" + i))); assert.equal(usados.size, PARTES_RESUMO);
});
test("a montagem grava um arquivo por parte", () => {
  const cod = fs.readFileSync(new URL("../indexador/paginas.mjs", import.meta.url), "utf8");
  assert.match(cod, /dividirResumos\(lidos\)\.forEach/); assert.match(cod, /resumos\/\$\{i\}\.json/);
});
