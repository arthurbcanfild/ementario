import assert from "node:assert/strict";
import { Buscador } from "../../site/nucleo/busca.js";
import { fonteWeb } from "../../site/fonte_web.js";

const raiz = new URL(process.argv[2] || "http://127.0.0.1:8080/");
globalThis.location = raiz;
const ler = (rota, headers) => fetch(new URL(rota, raiz), { headers });
const resposta = await ler("dados/cobertura.json");
assert.equal(resposta.status, 200);
const { tribunais } = await resposta.json();
const longe = [];
for (const t of tribunais) {
  for (const p of t.partes) {
    // Ano antigo que não coube na imagem: a página lê do repositório de dados, com a mesma conferência.
    if (p.onde) { assert.match(p.onde, /^https:\/\/arthurbcanfild\.github\.io\/jurisprudencia-dados-\d+\/$/); longe.push(p.id); }
    const dir = (p.onde ?? "dados/") + p.id + "/";
    const ind = await (await ler(dir + "indice.json")).json();
    assert.equal(ind.versao, p.versao);
    assert.equal(ind.n, p.n);
    const trecho = await ler(dir + "texto-0.bin", { Range: "bytes=11-42" });
    assert.equal(trecho.status, 206);
    assert.match(trecho.headers.get("content-range"), /^bytes 11-42\/[0-9]+$/);
    assert.equal((await trecho.arrayBuffer()).byteLength, 32);
  }
}
console.log("partes nos repositórios de dados:", longe.join(", ") || "nenhuma");
assert.equal((await ler("dados/inexistente.bin")).status, 404);
const base = "dados/" + tribunais[0].partes[0].id + "/";
assert.equal((await ler(base + "texto-0.bin", { Range: "bytes=9999999999-" })).status, 416);
for (const arq of ["", "sitemap.xml", "config.js"]) {
  const r = await ler(arq);
  assert.equal(r.status, 200);
  assert.doesNotMatch(await r.text(), /ementario\.invalid/);
}

// Conferência explícita do catálogo (os testes mínimos podem usar catálogo vazio).
if (process.env.VALIDAR_TEMAS === "1") {
  const r = await ler("dados/entendimentos/indice.json");
  assert.equal(r.status, 200);
  const { temas } = await r.json();
  assert.ok(temas?.length, "Catálogo de temas vazio");
  assert.equal(new Set(temas.map(t => t.slug)).size, temas.length);
  const { paginaTema } = await import("../../site/formatar.js");
  const sitemap = await (await ler("sitemap.xml")).text();
  for (const tema of temas) {
    assert.match(tema.slug, /^[a-z0-9-]+$/);
    assert.ok(sitemap.includes(new URL(paginaTema(tema.slug), raiz).href), "Tema fora do sitemap: " + tema.slug);
  }
  // Primeira e última página do catálogo, mais uma do meio.
  for (const t of new Set([temas[0], temas.at(-1), temas[Math.floor(temas.length / 2)]])) {
    const detalhe = await ler("dados/entendimentos/" + t.slug + ".json");
    assert.equal(detalhe.status, 200);
    const dados = await detalhe.json();
    assert.equal(dados.slug, t.slug); assert.equal(dados.total, t.total);
    assert.equal((await ler(paginaTema(t.slug))).status, 200);
  }
  console.log("temas:", temas.length, "páginas no sitemap");
}

async function pesquisar(url, tribunais, consulta) {
  const motor = new Buscador(fonteWeb(new URL("dados/", url).href, 15000));
  const r = await motor.buscar(consulta, { tribunais });
  assert.ok(r.total > 0);
  return { total: r.total, pagina: await r.pagina(0, 10) };
}
for (const [siglas, texto] of [[["TJSC"], '"guarda compartilhada"'], [["STJ", "STF"], "dano moral"]]) {
  const atual = await pesquisar(raiz, siglas, texto);
  if (process.argv[3]) assert.deepEqual(atual, await pesquisar(process.argv[3], siglas, texto));
  console.log(siglas.join(", "), texto, atual.total);
}

// Verificações adicionais quando a base já possui os novos índices (expansão legislativa e citações).
const todasPartes = tribunais.flatMap((t) => t.partes.map((p) => ({ sigla: t.sigla, ...p })));
const siglasComLeg = [];
for (const t of tribunais) {
  const ind0 = await (await ler(`${t.partes[0].onde ?? "dados/"}${t.partes[0].id}/indice.json`)).json();
  if (ind0.leg === 1) siglasComLeg.push(t.sigla);
}
if (siglasComLeg.length) {
  const motor = new Buscador(fonteWeb(new URL("dados/", raiz).href, 15000));
  for (const consulta of ["CPP 226", "CDC 14", "Lei Maria da Penha art. 24-A"]) {
    const r = await motor.buscar(consulta, { tribunais: siglasComLeg });
    console.log("legislação:", consulta, r.total);
  }
}

const rLeg = await ler("dados/legislacao.json");
if (rLeg.status === 200) {
  const leg = await rLeg.json();
  assert.ok(Array.isArray(leg.diplomas));
  if (leg.parcial === false) assert.equal(leg.partesProcessadas?.length, todasPartes.length);
  console.log("catálogo legislação:", leg.diplomas.length, "diplomas, parcial=", Boolean(leg.parcial));
}

const rMeta = await ler("dados/citacoes/meta.json");
if (rMeta.status === 200) {
  const meta = await rMeta.json();
  const rIdx = await ler(`dados/citacoes/grafo-idx.json?v=${meta.versao}`);
  assert.equal(rIdx.status, 200);
  const idx = await rIdx.json();
  assert.equal(idx.versao, meta.versao);
  if (idx.blocos?.length) {
    const [chave0, shard0, off0, tam0] = idx.blocos[0];
    const fim = Math.min(off0 + tam0 - 1, off0 + 31);
    const trecho = await ler(`dados/citacoes/grafo-${shard0}.bin?v=${meta.versao}`, { Range: `bytes=${off0}-${fim}` });
    assert.equal(trecho.status, 206);
    assert.equal((await trecho.arrayBuffer()).byteLength, fim - off0 + 1);
    const motor = new Buscador(fonteWeb(new URL("dados/", raiz).href, 15000));
    const entry = await motor.grafoCitacoes(chave0);
    assert.ok(entry && entry.alvos?.length);
    const [parteId, d, uid] = entry.alvos[0];
    const aberto = await motor.abrirDecisao(parteId, d, uid);
    assert.equal(aberto?.uid, uid);
    assert.equal(await motor.abrirDecisao(parteId, d, "uid-invalido-teste"), null);
  }
  console.log("citações:", meta.totalAlvosCitados, "processos citados,", meta.totalLigacoes, "ligações");
}
