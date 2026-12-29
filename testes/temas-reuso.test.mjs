import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { selecionarTemas } from "../indexador/temas_reuso.mjs";
import { partesDeFora, regraDoTema } from "../indexador/temas.mjs";

const raiz = fileURLToPath(new URL("../", import.meta.url));
const gravar = (p, obj) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(obj)); };
const ler = p => JSON.parse(fs.readFileSync(p));

test("seleção de temas: inclusões, alterações de nota, remoções e reordenação", () => {
  const antes = [{ slug: "a", texto: "a" }, { slug: "b" }, { slug: "remover" }, { slug: "d" }];
  const depois = [{ slug: "b" }, { slug: "a", texto: "novo" }, { slug: "novo" }, { slug: "d" }];
  assert.deepEqual(selecionarTemas(antes, depois, ["temas/notas/d.json"]), ["a", "novo", "d"]);
  assert.throws(() => selecionarTemas(antes, depois, ["temas/notas/orfao.json"]), /sem tema/);
  assert.throws(() => selecionarTemas(antes, [...depois, { slug: "a" }], []), /duplicado/);
});

test("partes remotas: hidratar TJSC não deve duplicar sua contagem num repositório compartilhado", async () => {
  const tema = { slug: "teste", recortes: [] };
  const cob = { tribunais: [{ sigla: "TJSC", partes: [{ id: "TJSC" }] },
    { sigla: "TJPR", partes: [{ id: "TJPR", onde: "url/" }] }] };
  const p = { regra: regraDoTema(tema), total: 7, linhas: [
    ["TJSC", "", "", "", "", 0, 5], ["TJPR", "", "", "", "", 0, 2]],
    docs: [{ uid: "TJSC-1", tribunal: "TJSC" }, { uid: "TJPR-1", tribunal: "TJPR" }],
    lidos: ["TJSC-1", "TJPR-1"] };
  const { partes } = await partesDeFora(cob, tema, async () => ({ ok: true, json: async () => p }), { soDonos: true });
  assert.equal(partes[0].total, 2);
  assert.deepEqual(partes[0].docs.map(d => d.uid), ["TJPR-1"]);
  assert.deepEqual(partes[0].lidos, ["TJPR-1"]);
});

test("publicação incremental de verdade preserva os binários e temas não alterados e remove temas excluídos", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "temas-incremental-"));
  const dados = path.join(tmp, "dados/pronto/dados"), dbPath = path.join(tmp, "base.sqlite");
  const prec = path.join(dados, "precedentes"), cat = path.join(dados, "entendimentos");
  const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: tmp, env: { ...process.env, ...env }, encoding: "utf8" });
  try {
    for (const d of ["indexador", "deploy", "coleta", "site"]) fs.symlinkSync(path.join(raiz, d), path.join(tmp, d), "dir");
    fs.mkdirSync(path.join(tmp, "temas/notas"), { recursive: true });
    execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", dbPath], { cwd: raiz });
    const db = new DatabaseSync(dbPath);
    db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run("STJ-1", "s1", "STJ", "REsp 1900100", "REsp", "Terceira Turma", "Min. A", "2025-01-10", "2025-01-10", "CIVIL. DANO MORAL. A indenização foi mantida.", "unânime", "Civil", "aceitou", "https://exemplo/1", "t");
    db.close();
    execFileSync("node", ["indexador/montar.mjs", dbPath, dados, "STJ"], { cwd: raiz, env: { ...process.env, INTERMEDIARIOS: path.join(tmp, "interm") } });
    gravar(path.join(prec, "STJ.json"), { atualizado: "2025-01-01", sumulas: [], temas: [] });
    gravar(path.join(prec, "STF.json"), { atualizado: "2025-01-01", itens: [] });
    gravar(path.join(prec, "TST.json"), { atualizado: "2025-01-01", itens: [], sumulas: "2025-01-01" });
    const t = slug => ({ slug, titulo: slug, area: "Civil", pergunta: "Dano moral?", pesquisa: "dano moral", recortes: [], lados: { favor: "Aceito", contra: "Negado" }, tribunais: ["STJ"] });
    gravar(path.join(tmp, "temas/temas.json"), [t("intacto"), t("corrigir"), t("remover")]);
    run("git", ["init", "-q"]); run("git", ["add", "temas/temas.json"]);
    run("git", ["-c", "user.name=Teste", "-c", "user.email=teste@example.test", "commit", "-qm", "antes"]);
    const sha = run("git", ["rev-parse", "HEAD"]).trim();
    run("node", ["indexador/temas.mjs"], { INDICE: dados, PRECEDENTES_LOCAL: prec });
    const antes = ler(path.join(cat, "indice.json"));
    const intacto = fs.readFileSync(path.join(cat, "intacto.json"));
    const cobertura = fs.readFileSync(path.join(dados, "cobertura.json"));
    const bin = fs.readFileSync(path.join(dados, "STJ/colunas.bin"));
    gravar(path.join(tmp, "temas/temas.json"), [t("intacto"), { ...t("corrigir"), titulo: "Título novo" }, t("novo")]);
    run("git", ["add", "temas/temas.json"]); run("git", ["-c", "user.name=Teste", "-c", "user.email=teste@example.test", "commit", "-qm", "depois"]);
    const out = run("node", [path.join(raiz, "indexador/temas_reuso.mjs"), sha, "dados/pronto"]);
    const depois = ler(path.join(cat, "indice.json"));
    assert.match(out, /2 tema\(s\) para recalcular/);
    assert.deepEqual(depois.temas.map(t => t.slug), ["intacto", "corrigir", "novo"]);
    assert.equal(depois.temas[1].titulo, "Título novo");
    assert.equal(depois.temas[2].total, 1);
    assert.notEqual(antes.fontesSHA256, depois.fontesSHA256);
    assert.deepEqual(fs.readFileSync(path.join(cat, "intacto.json")), intacto);
    assert.deepEqual(fs.readFileSync(path.join(dados, "cobertura.json")), cobertura);
    assert.deepEqual(fs.readFileSync(path.join(dados, "STJ/colunas.bin")), bin);
    assert.equal(fs.existsSync(path.join(cat, "remover.json")), false);
    assert.ok(fs.existsSync(path.join(cat, "teses.json")));
    assert.ok(fs.existsSync(path.join(cat, "a-decidir.json")));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test("Fly temas: baixa só o catálogo e rejeita base, assinatura ou detalhe incompatíveis", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fly-temas-"));
  const base = path.join(tmp, "base"), pages = path.join(tmp, "pages"), saida = path.join(tmp, "saida");
  const fontes = "a".repeat(64), c = (p) => ({ tribunais: [{ sigla: "STJ", partes: [{ id: "STJ", n: 1, ...p }] }] });
  try {
    gravar(path.join(base, "cobertura.json"), c({ versao: "123-z1" }));
    gravar(path.join(pages, "cobertura.json"), c({ versao: "123", onde: "https://exemplo/" }));
    for (const f of ["precedentes/STF.json", "precedentes/STJ.json", "precedentes/TST.json", "legislacao.json", "citacoes/meta.json"]) {
      gravar(path.join(pages, f), {}); gravar(path.join(base, f), {});
    }
    gravar(path.join(pages, "entendimentos/indice.json"), { fontesSHA256: fontes, temas: [{ slug: "novo", total: 1 }] });
    gravar(path.join(pages, "entendimentos/novo.json"), { slug: "novo", total: 1 });
    gravar(path.join(pages, "entendimentos/teses.json"), {});
    gravar(path.join(pages, "entendimentos/a-decidir.json"), {});
    // Não existe um único arquivo binário na origem: se tentar baixar índices, falha.
    const rodar = (f = fontes) => execFileSync("python3", ["deploy/fly/baixar_temas.py", base], {
      cwd: raiz, env: { ...process.env, ORIGEM_DADOS: pages, SAIDA_DADOS: saida, FONTES_TEMAS: f }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
    });
    assert.match(rodar(), /1 temas baixados; nenhum índice/);
    assert.equal(fs.existsSync(path.join(saida, "STJ")), false);
    assert.deepEqual(ler(path.join(saida, "entendimentos/novo.json")), { slug: "novo", total: 1 });
    assert.throws(() => rodar("b".repeat(64)), /Catálogo no Pages atrasado/);
    gravar(path.join(pages, "entendimentos/novo.json"), { slug: "novo", total: 2 });
    assert.throws(() => rodar(), /Tema inconsistente/);
    gravar(path.join(pages, "cobertura.json"), c({ versao: "456" }));
    assert.throws(() => rodar(), /base do Pages mudou/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
