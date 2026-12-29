import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { Buscador } from "../site/nucleo/busca.js";
import { fonteLocal } from "../indexador/fonte_local.mjs";
import { consolidarLegislacao } from "../indexador/legislacao.mjs";
import { consolidarCitacoes, cruzarCitacoesPartes } from "../indexador/citacoes.mjs";
import { conferirSnapshot, gravarIntermediariosParte, lerIntermediarioParte, sha256Hex } from "../indexador/intermediarios.mjs";

function criarBaseTeste(arq) {
  execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
  const db = new DatabaseSync(arq);
  const ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  // Cria documentos suficientes (>= 64 bytes nas listas) para exercitar blocos compactados (< 0) e ~l: sem posições ([0,0,0])
  for (let i = 0; i < 45; i++) {
    ins.run(
      `STJ-${i}`, `s${i}`, "STJ", i === 0 ? "REsp 1900100" : i === 1 ? "REsp 1900200" : i === 2 ? "EDcl no REsp 1900200" : `REsp ${2000000 + i}`,
      i === 2 ? "EDcl" : "REsp", "Sexta Turma", "Min. A", `2025-01-${String((i % 28) + 1).padStart(2, "0")}`, "2025-02-01",
      `PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. ${i === 2 ? "Embargos no REsp 1.900.200/SC." : ""} A inobservância do art. 226 do CPP invalida a prova. Aplica-se ainda o art. 33, § 4º, da Lei nº 11.343/06 e o art. 14 do CDC.`,
      "unânime", "Criminal", i % 2 ? "aceitou" : "negou", `https://exemplo/stj/${i}`, "t",
    );
  }
  for (let i = 0; i < 35; i++) {
    ins.run(
      `TJSC-${i}`, `t${i}`, "TJSC", `Apelação ${5000000 + i}-11.2025.8.24.0001`,
      "Apelação", "1ª Câmara Criminal", "Des. X", `2025-03-${String((i % 28) + 1).padStart(2, "0")}`, "2025-04-01",
      `PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. Segue o REsp 1.900.100/SC e o REsp 1.900.200/SC com base no art. 226 do CPP e art. 24-A da Lei Maria da Penha.`,
      "unânime", "Criminal", "aceitou", `https://exemplo/tjsc/${i}`, "t",
    );
  }
  db.close();
}

test("armazenamento: ~l: não grava posições, blocos >= 64B usam DEFLATE bruto e intermediários ficam separados com SHA-256", async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "reidx-arm-"));
  const arq = path.join(pasta, "base.sqlite");
  const pub = path.join(pasta, "pub");
  const interm = path.join(pasta, "interm");
  criarBaseTeste(arq);

  try {
    execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, pub, "STJ", "TJSC"], {
      env: { ...process.env, INTERMEDIARIOS: interm },
    });

    // 1) Nenhum arquivo intermediário deve existir em pub/<parte>/
    for (const id of ["STJ", "TJSC"]) {
      assert.equal(fs.existsSync(path.join(pub, id, "citacoes-extracao.bin")), false);
      assert.equal(fs.existsSync(path.join(pub, id, "legislacao.json")), false);
      assert.equal(fs.existsSync(path.join(interm, id, "manifesto.json")), true);
      assert.equal(fs.existsSync(path.join(interm, id, "legislacao.json")), true);
      assert.equal(fs.existsSync(path.join(interm, id, "citacoes-extracao.bin")), true);
    }

    // 2) Verifica no dicionário de termos do STJ que todos os ~l: têm posições [0,0,0], termos comuns têm blocos negativos (< 0) e a versão é determinística
    const ind = JSON.parse(fs.readFileSync(path.join(pub, "STJ", "indice.json"), "utf8"));
    assert.match(ind.versao, /^[0-9a-f]{12}$/);
    const pub2 = path.join(pasta, "pub2");
    execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, pub2, "STJ"], {
      env: { ...process.env, INTERMEDIARIOS: path.join(pasta, "interm2") },
    });
    const ind2 = JSON.parse(fs.readFileSync(path.join(pub2, "STJ", "indice.json"), "utf8"));
    assert.equal(ind2.versao, ind.versao, "versão deve ser determinística para a mesma base");
    let viuLeg = 0, viuCompactado = 0;
    const dics = {};
    for (const [, p, o, n] of ind.termos) {
      dics[p] ??= fs.readFileSync(path.join(pub, "STJ", `termos-${p}.bin`));
      const bl = JSON.parse(zlib.inflateRawSync(dics[p].subarray(o, o + n)).toString("utf8"));
      for (const [k, e] of Object.entries(bl)) {
        if (k.startsWith("~l:")) {
          viuLeg++;
          assert.deepEqual(e.slice(4, 7), [0, 0, 0], `${k} não deveria gravar posições`);
        }
        if (e[3] < 0 || e[6] < 0) viuCompactado++;
      }
    }
    assert.ok(viuLeg > 0, "deveria haver tokens ~l:");
    assert.ok(viuCompactado > 0, "deveria haver blocos compactados com sinal negativo");

    // 3) Consolidação global lê intermediários separados e passa na conferência de integridade
    const cat = await consolidarLegislacao(pub, { pastaIntermediarios: interm });
    assert.equal(cat.parcial, false);
    assert.deepEqual(cat.tribunaisProcessados, ["STJ", "TJSC"]);

    const meta = await consolidarCitacoes(pub, { pastaIntermediarios: interm });
    assert.equal(meta.parcial, false);
    assert.deepEqual(meta.tribunaisProcessados, ["STJ", "TJSC"]);
    assert.equal(meta.totalAlvosCitados, 2);
    assert.equal(meta.totalLigacoes, 70); // 35 TJSC citam REsp 1900100 + 35 citam REsp 1900200 (autocitação do EDcl ignorada)

    const conf = conferirSnapshot(pub, { pastaIntermediarios: interm, exigirCompletude: true });
    assert.equal(conf.ok, true, JSON.stringify(conf.erros));
    assert.equal(conf.resumo.partes, 2);
    assert.equal(conf.resumo.acordaos, 80);

    // 4) Adulteração de SHA-256 em intermediário é rejeitada silenciosamente na consolidação e falha na conferência
    const arqCitStj = path.join(interm, "STJ", "citacoes-extracao.bin");
    const origBytes = fs.readFileSync(arqCitStj);
    fs.writeFileSync(arqCitStj, Buffer.concat([origBytes, Buffer.from([0])]));
    const confCorrompido = conferirSnapshot(pub, { pastaIntermediarios: interm, exigirCompletude: true });
    assert.equal(confCorrompido.ok, false);
    assert.ok(confCorrompido.erros.some((e) => /SHA-256/.test(e)));
    const metaParcial = await consolidarCitacoes(pub, { pastaIntermediarios: interm });
    assert.equal(metaParcial.parcial, true);
    assert.deepEqual(metaParcial.tribunaisProcessados, ["TJSC"]);
    fs.writeFileSync(arqCitStj, origBytes); // restaura
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("citações SQLite em disco: produz resultado idêntico à função pura em memória e trata cobertura parcial por parte", async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "cit-sqlite-par-"));
  const pub = path.join(pasta, "pub");
  const interm = path.join(pasta, "interm");
  fs.mkdirSync(pub, { recursive: true });

  const ext1 = {
    tribunal: "STJ", parte: "STJ-1", versao: "v1", n: 3,
    alvos: {
      "STJ:RESP:100": [[0, "S-0", "REsp 100", "2024-01-10", "aceitou"]],
      "STJ:RESP:200": [[1, "S-1", "REsp 200", "2024-02-10", "negou"], [2, "S-2", "EDcl no REsp 200", "2024-03-10", "negou"]],
    },
    arestas: [[2, "S-2", "STJ:RESP:200", "EDcl no REsp 200", "2024-03-10", "negou", ["STJ:RESP:200", "STJ:RESP:100"]]],
  };
  const ext2 = {
    tribunal: "TJSC", parte: "TJSC", versao: "v2", n: 2,
    alvos: { "CNJ:50000011120258240001": [[0, "T-0", "Apelação 5000001-11.2025.8.24.0001", "2025-01-01", "aceitou"]] },
    arestas: [
      [0, "T-0", "CNJ:50000011120258240001", "Apelação 5000001-11.2025.8.24.0001", "2025-01-01", "aceitou", ["STJ:RESP:100", "STJ:RESP:200", "STJ:RESP:999"]],
      [1, "T-1", "CNJ:50000022220258240001", "Apelação 5000002-22.2025.8.24.0001", "2025-02-01", "negou", ["STJ:RESP:100", "STJ:RESP:100"]],
    ],
  };

  // Cobertura tem uma 2ª parte do STJ (STJ-2) ainda sem intermediário -> STJ NÃO pode entrar em tribunaisProcessados!
  fs.writeFileSync(path.join(pub, "cobertura.json"), JSON.stringify({
    tribunais: [
      { sigla: "STJ", n: 5, partes: [{ id: "STJ-1", n: 3, versao: "v1" }, { id: "STJ-2", n: 2, versao: "v1" }] },
      { sigla: "TJSC", n: 2, partes: [{ id: "TJSC", n: 2, versao: "v2" }] },
    ],
  }));
  for (const ext of [ext1, ext2]) {
    const dir = path.join(interm, ext.parte);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "citacoes-extracao.bin"), zlib.deflateRawSync(JSON.stringify(ext)));
  }

  try {
    const puro = cruzarCitacoesPartes([ext1, ext2]);
    const meta = await consolidarCitacoes(pub, { pastaIntermediarios: interm });

    assert.equal(meta.parcial, true);
    assert.deepEqual(meta.tribunaisProcessados, ["TJSC"]); // STJ está incompleto (falta STJ-2)
    assert.deepEqual(meta.partesProcessadas, ["STJ-1", "TJSC"]);
    assert.equal(meta.partesTotal, 3);
    assert.equal(meta.totalAlvosCitados, puro.totalAlvosCitados);
    assert.equal(meta.totalLigacoes, puro.totalLigacoes);

    // Compara colunas byte-a-byte
    for (const [pid, { contagens, decisoes }] of puro.colunasPorParte) {
      const bruto = zlib.inflateRawSync(fs.readFileSync(path.join(pub, "citacoes", `contagem-${pid}.bin`)));
      assert.deepEqual(bruto, Buffer.concat([Buffer.from(contagens.buffer), Buffer.from(decisoes.buffer)]));
    }

    // Compara entradas do grafo
    const idx = JSON.parse(fs.readFileSync(path.join(pub, "citacoes", "grafo-idx.json"), "utf8"));
    const shard0 = fs.readFileSync(path.join(pub, "citacoes", "grafo-0.bin"));
    const lido = {};
    for (const [, s, o, n] of idx.blocos) {
      assert.equal(s, 0);
      Object.assign(lido, JSON.parse(zlib.inflateRawSync(shard0.subarray(o, o + n)).toString("utf8")));
    }
    assert.deepEqual(lido, Object.fromEntries(puro.grafo));
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("pipeline Fly.io: baixar.py (com checksums) + compactar.py preservam blocos < 0 e [0,0,0] e servem buscas legislativas e grafo", async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "fly-e2e-"));
  const arq = path.join(pasta, "base.sqlite");
  const pub = path.join(pasta, "pub");
  const interm = path.join(pasta, "interm");
  const flyOut = path.join(pasta, "fly");
  criarBaseTeste(arq);

  try {
    execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, pub, "STJ", "TJSC"], {
      env: { ...process.env, INTERMEDIARIOS: interm },
    });
    await consolidarLegislacao(pub, { pastaIntermediarios: interm });
    await consolidarCitacoes(pub, { pastaIntermediarios: interm });

    // Cria arquivos auxiliares mínimos esperados por baixar.py + manifesto checksums.json
    fs.mkdirSync(path.join(pub, "entendimentos"), { recursive: true });
    fs.mkdirSync(path.join(pub, "precedentes"), { recursive: true });
    fs.writeFileSync(path.join(pub, "assuntos.json"), "{}");
    fs.writeFileSync(path.join(pub, "entendimentos/indice.json"), JSON.stringify({ temas: [] }));
    fs.writeFileSync(path.join(pub, "entendimentos/a-decidir.json"), "{}");
    fs.writeFileSync(path.join(pub, "entendimentos/teses.json"), "{}");
    for (const s of ["STF", "STJ", "TST"]) fs.writeFileSync(path.join(pub, `precedentes/${s}.json`), "[]");

    const arquivosHash = {};
    const caminhar = (dir, rel = "") => {
      for (const f of fs.readdirSync(dir)) {
        const full = path.join(dir, f), r = rel ? `${rel}/${f}` : f;
        if (fs.statSync(full).isDirectory()) caminhar(full, r);
        else arquivosHash[r] = sha256Hex(fs.readFileSync(full));
      }
    };
    caminhar(pub);
    fs.writeFileSync(path.join(pub, "checksums.json"), JSON.stringify({ arquivos: arquivosHash }));

    execFileSync("python3", ["deploy/fly/baixar.py"], { env: { ...process.env, ORIGEM_DADOS: pub, SAIDA_DADOS: flyOut } });
    execFileSync("python3", ["deploy/fly/compactar.py"], { env: { ...process.env, SAIDA_DADOS: flyOut } });
    // Idempotência: rodar compactar.py uma segunda vez não duplica sufixo -z1
    execFileSync("python3", ["deploy/fly/compactar.py"], { env: { ...process.env, SAIDA_DADOS: flyOut } });
    const cobFly = JSON.parse(fs.readFileSync(path.join(flyOut, "cobertura.json"), "utf8"));
    for (const t of cobFly.tribunais) {
      for (const p of t.partes) {
        assert.match(p.versao, /-z1$/);
        assert.doesNotMatch(p.versao, /-z1-z1$/);
      }
    }

    // Buscador lê o índice final do Fly (com -z1, blocos negativos e ~l: sem posições)
    const b = new Buscador(fonteLocal(flyOut));
    const rLeg = await b.buscar("CPP 226", { tribunais: ["STJ", "TJSC"] });
    assert.equal(rLeg.total, 80);
    const rPenha = await b.buscar("Lei Maria da Penha art. 24-A", { tribunais: ["STJ", "TJSC"] });
    assert.equal(rPenha.total, 35);
    const rCit = await b.buscar("reconhecimento fotográfico", { tribunais: ["STJ"], ordem: "citacoes" });
    const top = await rCit.pagina(0, 3);
    assert.equal(top[0].citacoes.n, 35);
    const g = await b.grafoCitacoes("STJ:RESP:1900200");
    assert.equal(g.escopo, "processo");
    assert.equal(g.decisoes, 2);
    assert.equal(g.n, 35);
    const [parteId, d, uid] = g.alvos[0];
    assert.equal((await b.abrirDecisao(parteId, d, uid))?.uid, uid);
    assert.equal(await b.abrirDecisao(parteId, d, "uid-errado"), null);

    // Valida que baixar.py rejeita checksum corrompido
    const arqCorromper = path.join(pub, "legislacao.json");
    fs.writeFileSync(arqCorromper, fs.readFileSync(arqCorromper, "utf8") + " ");
    assert.throws(() => {
      execFileSync("python3", ["deploy/fly/baixar.py"], {
        env: { ...process.env, ORIGEM_DADOS: pub, SAIDA_DADOS: path.join(pasta, "fly-fail") },
        stdio: "pipe",
      });
    });
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("workflow de reindexação: manual apenas, sem coleta externa e com verificação de 930 MiB", () => {
  const yml = fs.readFileSync(new URL("../.github/workflows/reindexar.yml", import.meta.url), "utf8");
  assert.match(yml, /workflow_dispatch:/);
  assert.doesNotMatch(yml, /^\s*(schedule|push):/m);
  assert.doesNotMatch(yml, /coleta\/(baixar_stj|coletor|stf|tjba|tjdft|tjpr|tjrr|tjsc|trf2|trf4|trf6|trsc|tst)\.py/);
  assert.match(yml, /INTERMEDIARIOS:\s*dados\/intermediarios/);
  assert.match(yml, /930/);
  assert.match(yml, /indexador\/citacoes\.mjs/);
  assert.match(yml, /indexador\/intermediarios\.mjs/);
});

test("validação HTTP do Fly: deploy/fly/testar.mjs aprova snapshot com Range 206/416, legislação e grafo de citações", async () => {
  const http = await import("node:http");
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "fly-http-"));
  const arq = path.join(pasta, "base.sqlite");
  const pub = path.join(pasta, "pub");
  const interm = path.join(pasta, "interm");
  const flyDados = path.join(pasta, "srv", "dados");
  const srvRoot = path.join(pasta, "srv");

  execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
  const db = new DatabaseSync(arq);
  const ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  ins.run("STJ-0", "s0", "STJ", "REsp 1900100", "REsp", "Terceira Turma", "Min. A", "2025-01-10", "2025-01-10",
    "CIVIL. DANO MORAL. Aplica-se o art. 14 do CDC e o art. 226 do CPP.", "unânime", "Consumidor", "aceitou", "https://exemplo/0", "t");
  ins.run("STF-0", "f0", "STF", "RE 123456", "RE", "Primeira Turma", "Min. B", "2025-02-10", "2025-02-10",
    "CONSTITUCIONAL. DANO MORAL. Precedente REsp 1.900.100/SC.", "unânime", "Civil", "negou", "https://exemplo/1", "t");
  ins.run("TJSC-0", "t0", "TJSC", "Apelação 5000001-11.2025.8.24.0001", "Apelação", "1ª Câmara", "Des. X", "2025-03-10", "2025-03-10",
    'FAMÍLIA. GUARDA COMPARTILHADA. Aplica-se o art. 24-A da Lei Maria da Penha e o REsp 1.900.100/SC.', "unânime", "Família e sucessões", "aceitou", "https://exemplo/2", "t");
  db.close();

  let server;
  try {
    execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, pub, "STF", "STJ", "TJSC"], {
      env: { ...process.env, INTERMEDIARIOS: interm },
    });
    await consolidarLegislacao(pub, { pastaIntermediarios: interm });
    await consolidarCitacoes(pub, { pastaIntermediarios: interm });
    fs.mkdirSync(path.join(pub, "entendimentos"), { recursive: true });
    fs.mkdirSync(path.join(pub, "precedentes"), { recursive: true });
    fs.writeFileSync(path.join(pub, "assuntos.json"), "{}");
    fs.writeFileSync(path.join(pub, "entendimentos/indice.json"), JSON.stringify({ temas: [] }));
    fs.writeFileSync(path.join(pub, "entendimentos/a-decidir.json"), "{}");
    fs.writeFileSync(path.join(pub, "entendimentos/teses.json"), "{}");
    for (const s of ["STF", "STJ", "TST"]) fs.writeFileSync(path.join(pub, `precedentes/${s}.json`), "[]");

    execFileSync("python3", ["deploy/fly/baixar.py"], { env: { ...process.env, ORIGEM_DADOS: pub, SAIDA_DADOS: flyDados } });
    execFileSync("python3", ["deploy/fly/compactar.py"], { env: { ...process.env, SAIDA_DADOS: flyDados } });
    fs.writeFileSync(path.join(srvRoot, "index.html"), "<!doctype html><title>Ementário</title>");
    fs.writeFileSync(path.join(srvRoot, "sitemap.xml"), "<urlset></urlset>");
    fs.writeFileSync(path.join(srvRoot, "config.js"), "export const CONFIG = {};");

    server = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
      if (p.endsWith("/")) p += "index.html";
      const file = path.resolve(srvRoot, p.slice(1));
      if (!file.startsWith(srvRoot + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404).end("404");
        return;
      }
      const size = fs.statSync(file).size;
      const rng = req.headers.range;
      if (rng) {
        const m = /^bytes=(\d+)-(\d*)$/.exec(rng);
        const start = Number(m?.[1] ?? NaN);
        const end = m?.[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
        if (!Number.isFinite(start) || start >= size || end < start) {
          res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
          return;
        }
        res.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { "Content-Length": size });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const { port } = server.address();
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const { stdout: out } = await promisify(execFile)("node", ["deploy/fly/testar.mjs", `http://127.0.0.1:${port}/`], { encoding: "utf8" });
    assert.match(out, /catálogo legislação:/);
    assert.match(out, /citações: 1 processos citados, 2 ligações/);
  } finally {
    server?.closeAllConnections?.();
    await new Promise((ok) => (server ? server.close(ok) : ok()));
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test("parte que mora em outro repositório: se a versão daqui é mais nova, usa o arquivo guardado com a versão de lá", async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "partes-")), fetchReal = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchReal; fs.rmSync(pasta, { recursive: true, force: true }); });
  const grava = (sub, versao, texto) => gravarIntermediariosParte({ pastaIntermediarios: path.join(pasta, sub), pastaPublicarParte: pasta, parteId: "TJSC-novo", tribunal: "TJSC", versao, n: 7, legBuf: Buffer.from(texto), citBuf: Buffer.from("c") });
  grava("aqui", "nova", "daqui"); const guardado = path.join(grava("guardado", "antiga", "de lá").dir, "/");
  globalThis.fetch = async (u) => { const f = path.join(guardado, String(u).replace(/^.*TJSC-novo-/, "")); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response("", { status: 404 }); };
  const ler = async (versao) => (await lerIntermediarioParte("legislacao.json", { id: "TJSC-novo", tribunal: "TJSC", n: 7, versao, onde: "https://exemplo/" }, { pastaPublicar: pasta, pastaIntermediarios: path.join(pasta, "aqui"), urlIntermediarios: "https://guardado/" }))?.buf.toString();
  assert.equal(await ler("nova"), "daqui"); assert.equal(await ler("antiga-z1"), "de lá"); assert.equal(await ler("outra"), undefined);
});
