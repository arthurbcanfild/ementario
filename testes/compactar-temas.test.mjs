// Páginas dos temas compactadas: a ida e a volta não mudam nada, e quem lê aceita os dois formatos. Dados inventados.
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process"; import { deflateRawSync } from "node:zlib";
import { compactar, desfazer } from "../indexador/compactar_temas.mjs"; import { lerTema } from "../indexador/paginas.mjs"; import { fonteWeb } from "../site/fonte_web.js";

const tema = (slug) => ({ slug, total: 2, docs: [{ uid: "TJSC-1", ementa: "APELAÇÃO CÍVEL. AÇÃO DE GUARDA. ".repeat(40) }] });
function pasta(slugs = ["guarda", "alimentos"]) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "compactar-")), g = (f, x) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), JSON.stringify(x)); };
  g("entendimentos/indice.json", { temas: slugs.map((slug) => ({ slug, total: 2 })), fontesSHA256: "x" }); g("entendimentos/teses.json", { teses: [] }); g("entendimentos/a-decidir.json", {});
  for (const s of slugs) g(`entendimentos/${s}.json`, tema(s)); return d;
}
const lista = (d) => fs.readdirSync(path.join(d, "entendimentos")).sort(), limpar = (d) => fs.rmSync(d, { recursive: true, force: true });

test("compactar e desfazer: os arquivos voltam byte a byte, e índice, teses e a-decidir ficam em .json", () => {
  const d = pasta(); try {
    const f = path.join(d, "entendimentos/guarda.json"), i = path.join(d, "entendimentos/indice.json"), antes = fs.readFileSync(f), indice = fs.readFileSync(i), r = compactar(d);
    assert.equal(r.temas, 2); assert.ok(r.depois < r.antes / 2);
    assert.deepEqual(lista(d), ["a-decidir.json", "alimentos.bin", "guarda.bin", "indice.json", "teses.json"]);
    assert.equal(JSON.parse(fs.readFileSync(i)).compactado, true); assert.deepEqual(lerTema(d, "guarda"), tema("guarda"));
    assert.equal(compactar(d).temas, 0, "de novo, não faz nada"); assert.equal(desfazer(d).temas, 2);
    assert.ok(fs.readFileSync(f).equals(antes)); assert.ok(fs.readFileSync(i).equals(indice)); assert.deepEqual(lerTema(d, "guarda"), tema("guarda"));
  } finally { limpar(d); }
});
test("compactar: tema sem arquivo ou trocado para tudo, sem apagar nenhum .json", () => {
  const d = pasta(["guarda", "alimentos"]); try {
    fs.writeFileSync(path.join(d, "entendimentos/alimentos.json"), JSON.stringify(tema("outro"))); assert.throws(() => compactar(d), /trocado/);
    assert.ok(fs.existsSync(path.join(d, "entendimentos/guarda.json"))); fs.rmSync(path.join(d, "entendimentos/alimentos.json")); assert.throws(() => compactar(d), /sem arquivo/);
    assert.ok(fs.existsSync(path.join(d, "entendimentos/guarda.json"))); assert.equal(JSON.parse(fs.readFileSync(path.join(d, "entendimentos/indice.json"))).compactado, undefined);
  } finally { limpar(d); }
});
test("leitura pela internet: usa o .bin, cai para o .json antigo no 404 e não esconde outra falha", async () => {
  const original = globalThis.fetch, pedidos = []; let no = {};
  globalThis.fetch = async (u) => { const n = decodeURIComponent(String(u)).split("entendimentos/")[1]; pedidos.push(n); const x = no[n]; return x === undefined ? new Response("", { status: 404 }) : typeof x === "number" ? new Response("", { status: x }) : new Response(x); };
  try {
    const f = fonteWeb("https://exemplo/dados/", 200), txt = Buffer.from(JSON.stringify(tema("guarda")));
    no = { "guarda.bin": deflateRawSync(txt) }; assert.deepEqual(await f.tema("guarda"), tema("guarda")); assert.deepEqual(pedidos, ["guarda.bin"]);
    no = { "guarda.json": txt }; assert.deepEqual(await f.tema("guarda"), tema("guarda"));
    no = {}; await assert.rejects(f.tema("guarda"), (e) => e.status === 404);
    no = { "guarda.bin": 500, "guarda.json": txt }; await assert.rejects(f.tema("guarda"), (e) => e.status === 500);
  } finally { globalThis.fetch = original; }
});
test("Python lê os dois formatos: petições e montagem do Fly", () => {
  const d = pasta(); try {
    const ler = () => JSON.parse(execFileSync("python3", ["-c", "import sys,json;sys.path[:0]=['indexador'];import peticoes;print(json.dumps(peticoes.ler_tema(sys.argv[1],'guarda')))", path.join(d, "entendimentos")], { encoding: "utf8" }));
    const fly = (compactado) => { const s = fs.mkdtempSync(path.join(os.tmpdir(), "fly-")); try { const x = JSON.parse(execFileSync("python3", ["-c", `import sys,json;sys.path[:0]=['deploy/fly'];import baixar;print(json.dumps(baixar.tema('guarda',${compactado ? "True" : "None"})))`], { encoding: "utf8", env: { ...process.env, ORIGEM_DADOS: d, SAIDA_DADOS: s } })); return [x, lista(s)]; } finally { limpar(s); } };
    assert.deepEqual(ler(), tema("guarda")); assert.deepEqual(fly(false), [tema("guarda"), ["guarda.json"]]);
    compactar(d); assert.deepEqual(ler(), tema("guarda")); assert.deepEqual(fly(true), [tema("guarda"), ["guarda.bin"]]);
  } finally { limpar(d); }
});
