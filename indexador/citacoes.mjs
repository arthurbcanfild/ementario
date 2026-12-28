// Etapa global de cruzamento de citações internas entre todos os tribunais e repositórios publicados.
// Usa SQLite temporário em disco (`node:sqlite`) para cruzar milhões de acórdãos em 2 passadas
// sem manter todas as partes nem o grafo inteiro em memória RAM (compatível com runners de 12 GB).
//
// Gera índices auxiliares compactados e versionados em `<pasta>/citacoes/`:
// - `meta.json`: versão, tribunais processados (diferencia 0 citações de tribunal não processado) e partes.
// - `contagem-<parteId>.bin`: coluna comprimida (Uint32Array contagens + Uint8Array nº de acórdãos do processo).
// - `grafo-idx.json` + `grafo-<k>.bin`: blocos ordenados lidos sob demanda via HTTP Range.
// Uso: node indexador/citacoes.mjs [pasta_publicar]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { lerIntermediarioParte, normalizarVersao } from "./intermediarios.mjs";

const PARTE_MAX = 40e6;
const BLOCO_GRAFO = 64;
const MAX_CITANTES = 40;
const MAX_ALVOS_POR_PROC = 12;

class PacoteGrafo {
  constructor(pasta, nome) { Object.assign(this, { pasta, nome, parte: -1, pos: 0, total: 0, fd: null }); }
  por(buf) {
    if (this.fd === null || (this.pos && this.pos + buf.length > PARTE_MAX)) {
      if (this.fd !== null) fs.closeSync(this.fd);
      this.fd = fs.openSync(path.join(this.pasta, `${this.nome}-${++this.parte}.bin`), "w");
      this.pos = 0;
    }
    fs.writeSync(this.fd, buf);
    const r = [this.parte, this.pos, buf.length];
    this.pos += buf.length;
    this.total += buf.length;
    return r;
  }
  fechar() { if (this.fd !== null) fs.closeSync(this.fd); }
}

// Função pura para cruzar citações extraídas de múltiplas partes/tribunais (usada em testes unitários).
export function cruzarCitacoesPartes(extracoes) {
  const alvosGlobais = new Map(); // processoId -> Array<[parte, d, uid, tribunal, processo, julgado, resultado]>
  const tribunaisProcessados = new Set();
  const partesInfo = new Map();

  for (const ext of extracoes) {
    if (!ext || !ext.parte || !ext.tribunal) continue;
    tribunaisProcessados.add(ext.tribunal);
    partesInfo.set(ext.parte, { tribunal: ext.tribunal, n: Number(ext.n || 0), versao: ext.versao || "" });
    for (const [procId, lista] of Object.entries(ext.alvos ?? {})) {
      let arr = alvosGlobais.get(procId);
      if (!arr) alvosGlobais.set(procId, arr = []);
      for (const [d, uid, processo, julgado, resultado] of lista) {
        arr.push([ext.parte, d, uid, ext.tribunal, processo, julgado || "", resultado || "nao_identificado"]);
      }
    }
  }

  // Deduplica alvos pelo uid (caso o mesmo acórdão apareça em partes sobrepostas)
  for (const [procId, arr] of alvosGlobais) {
    const vistos = new Set();
    const unicos = [];
    for (const item of arr) {
      if (vistos.has(item[2])) continue;
      vistos.add(item[2]);
      unicos.push(item);
    }
    unicos.sort((a, b) => (b[5] || "").localeCompare(a[5] || "") || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
    alvosGlobais.set(procId, unicos);
  }

  // Cruza arestas (citações de saída) com os alvos realmente presentes na cobertura
  const recebidas = new Map(); // alvoId -> { n, uids: Set, citantes: Array }
  let totalLigacoes = 0;

  for (const ext of extracoes) {
    if (!ext || !Array.isArray(ext.arestas)) continue;
    for (const [d, uid, proprioId, processo, julgado, resultado, alvosCitados] of ext.arestas) {
      for (const alvoId of alvosCitados) {
        if (!alvosGlobais.has(alvoId)) continue;
        if (proprioId && proprioId === alvoId) continue;
        let reg = recebidas.get(alvoId);
        if (!reg) recebidas.set(alvoId, reg = { n: 0, uids: new Set(), citantes: [] });
        if (reg.uids.has(uid)) continue;
        reg.uids.add(uid);
        reg.n++;
        totalLigacoes++;
        reg.citantes.push([ext.parte, d, uid, ext.tribunal, processo, julgado || "", resultado || "nao_identificado"]);
      }
    }
  }

  const colunasPorParte = new Map();
  for (const [parteId, info] of partesInfo) {
    colunasPorParte.set(parteId, {
      contagens: new Uint32Array(info.n),
      decisoes: new Uint8Array(info.n),
    });
  }

  const grafo = new Map();
  for (const [procId, alvos] of alvosGlobais) {
    const rec = recebidas.get(procId);
    const n = rec?.n ?? 0;
    const decisoes = alvos.length;
    const escopo = decisoes > 1 ? "processo" : "acordao";
    for (const [parteId, d] of alvos) {
      const col = colunasPorParte.get(parteId);
      if (col && d >= 0 && d < col.contagens.length) {
        col.contagens[d] = n;
        col.decisoes[d] = Math.min(255, decisoes);
      }
    }
    if (n > 0) {
      rec.citantes.sort((a, b) => (b[5] || "").localeCompare(a[5] || "") || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
      grafo.set(procId, {
        n,
        escopo,
        decisoes,
        alvos: alvos.slice(0, MAX_ALVOS_POR_PROC),
        citantes: rec.citantes.slice(0, MAX_CITANTES),
      });
    }
  }

  return {
    tribunaisProcessados: [...tribunaisProcessados].sort(),
    partes: Object.fromEntries(partesInfo),
    totalAlvosCitados: grafo.size,
    totalLigacoes,
    colunasPorParte,
    grafo,
  };
}

// Consolidação global apoiada em SQLite em disco: processa uma parte por vez em duas passadas
// (alvos -> arestas filtradas -> colunas + grafo em streaming), mantendo o pico de RAM constante.
export async function consolidarCitacoes(pasta = "dados/publicar", opts = {}) {
  const arqCob = path.join(pasta, "cobertura.json");
  if (!fs.existsSync(arqCob)) throw new Error(`cobertura.json não encontrado em ${pasta}`);
  const cob = JSON.parse(fs.readFileSync(arqCob, "utf8"));

  const baseTmp = opts.tempDir || process.env.RUNNER_TEMP || os.tmpdir();
  const work = fs.mkdtempSync(path.join(baseTmp, "cit-global-"));
  const dbPath = path.join(work, "citacoes.sqlite");
  const destino = path.join(pasta, "citacoes");
  const temp = destino + ".novo";
  let db = null;

  try {
    db = new DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = OFF;
      PRAGMA synchronous = OFF;
      PRAGMA temp_store = FILE;
      PRAGMA cache_size = -65536;
      CREATE TABLE alvos (
        proc_id TEXT NOT NULL,
        uid TEXT NOT NULL,
        parte TEXT NOT NULL,
        d INTEGER NOT NULL,
        tribunal TEXT NOT NULL,
        processo TEXT NOT NULL,
        julgado TEXT NOT NULL,
        resultado TEXT NOT NULL,
        PRIMARY KEY (proc_id, uid)
      ) WITHOUT ROWID;
      CREATE TABLE arestas (
        alvo_id TEXT NOT NULL,
        citante_uid TEXT NOT NULL,
        parte TEXT NOT NULL,
        d INTEGER NOT NULL,
        tribunal TEXT NOT NULL,
        processo TEXT NOT NULL,
        julgado TEXT NOT NULL,
        resultado TEXT NOT NULL,
        PRIMARY KEY (alvo_id, citante_uid)
      ) WITHOUT ROWID;
    `);

    const insAlvo = db.prepare("INSERT OR IGNORE INTO alvos VALUES (?,?,?,?,?,?,?,?)");
    const partesInfo = new Map();
    const partesArquivos = []; // { id, tribunal, arqBin }
    const pastaIntermediarios = opts.pastaIntermediarios ?? process.env.INTERMEDIARIOS ?? "";
    const urlIntermediarios = opts.urlIntermediarios ?? process.env.URL_INTERMEDIARIOS ?? "";

    // Passada 1: carrega apenas os alvos de uma parte por vez e libera a memória antes da próxima
    for (const t of cob.tribunais ?? []) {
      for (const p of t.partes ?? [t]) {
        const id = p.id ?? t.sigla;
        try {
          const enc = await lerIntermediarioParte(
            "citacoes-extracao.bin",
            { id, tribunal: t.sigla, n: p.n, versao: p.versao, onde: p.onde },
            { pastaPublicar: pasta, pastaIntermediarios, urlIntermediarios },
          );
          if (!enc) continue;
          const ext = JSON.parse(inflateRawSync(enc.buf).toString("utf8"));
          if (
            ext.parte !== id ||
            ext.tribunal !== t.sigla ||
            Number(ext.n) !== Number(p.n) ||
            normalizarVersao(ext.versao) !== normalizarVersao(p.versao)
          ) {
            continue;
          }

          // Guarda o binário localmente se veio da rede, evitando segunda transferência na Passada 2
          let arqBin = enc.origem;
          if (/^https?:\/\//.test(arqBin)) {
            arqBin = path.join(work, `ext-${id}.bin`);
            fs.writeFileSync(arqBin, enc.buf);
          }

          partesInfo.set(id, { tribunal: t.sigla, n: Number(ext.n || 0), versao: ext.versao || p.versao || "" });
          partesArquivos.push({ id, tribunal: t.sigla, arqBin });

          db.exec("BEGIN");
          for (const [procId, lista] of Object.entries(ext.alvos ?? {})) {
            for (const [d, uid, processo, julgado, resultado] of lista) {
              insAlvo.run(procId, uid, id, d, t.sigla, processo, julgado || "", resultado || "nao_identificado");
            }
          }
          db.exec("COMMIT");
        } catch {
          // Parte ainda não gerou citacoes-extracao.bin válido: fica fora de tribunaisProcessados
        }
      }
    }

    // Passada 2: lê arestas uma parte por vez, filtrando contra a tabela indexada `alvos`
    const existeAlvo = db.prepare("SELECT 1 FROM alvos WHERE proc_id = ? LIMIT 1");
    const insAresta = db.prepare("INSERT OR IGNORE INTO arestas VALUES (?,?,?,?,?,?,?,?)");

    for (const { id, tribunal, arqBin } of partesArquivos) {
      const ext = JSON.parse(inflateRawSync(fs.readFileSync(arqBin)).toString("utf8"));
      if (!Array.isArray(ext.arestas) || !ext.arestas.length) continue;
      db.exec("BEGIN");
      for (const [d, uid, proprioId, processo, julgado, resultado, alvosCitados] of ext.arestas) {
        for (const alvoId of alvosCitados) {
          if (proprioId && proprioId === alvoId) continue;
          if (!existeAlvo.get(alvoId)) continue;
          insAresta.run(alvoId, uid, id, d, tribunal, processo, julgado || "", resultado || "nao_identificado");
        }
      }
      db.exec("COMMIT");
    }

    // Passada 3: tabelas de agregação e emissão em streaming de colunas e blocos do grafo
    db.exec(`
      CREATE TABLE decisoes_proc (
        proc_id TEXT PRIMARY KEY,
        decisoes INTEGER NOT NULL
      ) WITHOUT ROWID;
      INSERT INTO decisoes_proc SELECT proc_id, COUNT(*) FROM alvos GROUP BY proc_id;

      CREATE TABLE contagens_proc (
        proc_id TEXT PRIMARY KEY,
        n INTEGER NOT NULL
      ) WITHOUT ROWID;
      INSERT INTO contagens_proc SELECT alvo_id, COUNT(*) FROM arestas GROUP BY alvo_id;

      CREATE INDEX idx_alvos_parte ON alvos (parte);
    `);

    const versao = opts.versao || Date.now().toString(36);
    fs.rmSync(temp, { recursive: true, force: true });
    fs.mkdirSync(temp, { recursive: true });

    // 1) Grava colunas compactadas por parte (aloca apenas 1 parte por vez em RAM)
    let bytesColunas = 0;
    const selColParte = db.prepare(`
      SELECT a.d, COALESCE(c.n, 0) AS n, dp.decisoes
      FROM alvos a
      JOIN decisoes_proc dp ON dp.proc_id = a.proc_id
      LEFT JOIN contagens_proc c ON c.proc_id = a.proc_id
      WHERE a.parte = ?
    `);
    for (const [parteId, info] of partesInfo) {
      const contagens = new Uint32Array(info.n);
      const decisoes = new Uint8Array(info.n);
      for (const row of selColParte.iterate(parteId)) {
        if (row.d >= 0 && row.d < info.n) {
          contagens[row.d] = row.n;
          decisoes[row.d] = Math.min(255, row.decisoes);
        }
      }
      const bruto = Buffer.concat([Buffer.from(contagens.buffer), Buffer.from(decisoes.buffer)]);
      const comp = deflateRawSync(bruto, { level: 9 });
      fs.writeFileSync(path.join(temp, `contagem-${parteId}.bin`), comp);
      bytesColunas += comp.length;
    }

    // 2) Grava blocos ordenados do grafo em streaming para leitura via HTTP Range
    const selAlvosProc = db.prepare(`
      SELECT parte, d, uid, tribunal, processo, julgado, resultado
      FROM alvos
      WHERE proc_id = ?
      ORDER BY julgado DESC, uid ASC
      LIMIT ?
    `);
    const selCitantesProc = db.prepare(`
      SELECT parte, d, citante_uid, tribunal, processo, julgado, resultado
      FROM arestas
      WHERE alvo_id = ?
      ORDER BY julgado DESC, citante_uid ASC
      LIMIT ?
    `);
    const selGrafo = db.prepare(`
      SELECT c.proc_id, c.n, dp.decisoes
      FROM contagens_proc c
      JOIN decisoes_proc dp ON dp.proc_id = c.proc_id
      ORDER BY c.proc_id COLLATE BINARY ASC
    `);

    const pacote = new PacoteGrafo(temp, "grafo");
    const blocos = [];
    let lote = {};
    let primeiraChave = null;
    let qtdLote = 0;
    let totalAlvosCitados = 0;
    let totalLigacoes = 0;

    const descarregarBloco = () => {
      if (!qtdLote) return;
      const comp = deflateRawSync(JSON.stringify(lote), { level: 9 });
      blocos.push([primeiraChave, ...pacote.por(comp)]);
      lote = {};
      primeiraChave = null;
      qtdLote = 0;
    };

    for (const row of selGrafo.iterate()) {
      const procId = row.proc_id;
      const n = Number(row.n);
      const decisoes = Number(row.decisoes);
      totalAlvosCitados++;
      totalLigacoes += n;
      const alvos = [];
      for (const a of selAlvosProc.iterate(procId, MAX_ALVOS_POR_PROC)) {
        alvos.push([a.parte, a.d, a.uid, a.tribunal, a.processo, a.julgado, a.resultado]);
      }
      const citantes = [];
      for (const c of selCitantesProc.iterate(procId, MAX_CITANTES)) {
        citantes.push([c.parte, c.d, c.citante_uid, c.tribunal, c.processo, c.julgado, c.resultado]);
      }
      if (primeiraChave === null) primeiraChave = procId;
      lote[procId] = {
        n,
        escopo: decisoes > 1 ? "processo" : "acordao",
        decisoes,
        alvos,
        citantes,
      };
      qtdLote++;
      if (qtdLote === BLOCO_GRAFO) descarregarBloco();
    }
    descarregarBloco();
    pacote.fechar();
    fs.writeFileSync(path.join(temp, "grafo-idx.json"), JSON.stringify({ versao, blocos }));

    // 3) Grava metadados (um tribunal só entra em tribunaisProcessados se TODAS as suas partes foram processadas)
    const tribunaisCob = cob.tribunais ?? [];
    const idsTribunal = (t) => (t.partes ?? [t]).map((p) => p.id ?? t.sigla);
    const partesTotal = tribunaisCob.flatMap(idsTribunal).length;
    const partesProcessadas = [...partesInfo.keys()].sort();
    const tribunaisProcessados = tribunaisCob
      .filter((t) => idsTribunal(t).every((id) => partesInfo.has(id)))
      .map((t) => t.sigla)
      .sort();

    const meta = {
      versao,
      atualizado: new Date().toISOString().slice(0, 10),
      tribunaisProcessados,
      partesProcessadas,
      partesTotal,
      parcial: partesProcessadas.length < partesTotal,
      partes: Object.fromEntries(partesInfo),
      totalAlvosCitados,
      totalLigacoes,
    };
    fs.writeFileSync(path.join(temp, "meta.json"), JSON.stringify(meta));

    fs.rmSync(destino, { recursive: true, force: true });
    fs.renameSync(temp, destino);
    console.log(
      `citações: ${totalAlvosCitados} processos citados, ${totalLigacoes} ligações, ${tribunaisProcessados.length} tribunais (${partesProcessadas.length}/${partesTotal} partes) | colunas ${(bytesColunas / 1e3).toFixed(1)} KB, grafo ${(pacote.total / 1e3).toFixed(1)} KB`,
    );
    return meta;
  } finally {
    try { db?.close(); } catch { /* ignora */ }
    fs.rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await consolidarCitacoes(process.argv[2] ?? "dados/publicar");
}
