// Etapa global de cruzamento de citações internas entre todos os tribunais e repositórios publicados.
// Gera índices auxiliares compactados e versionados em `<pasta>/citacoes/`:
// - `meta.json`: versão, tribunais processados (diferencia 0 citações de tribunal não processado) e partes.
// - `contagem-<parteId>.bin`: coluna comprimida (Uint32Array contagens + Uint8Array nº de acórdãos do processo).
// - `grafo-idx.json` + `grafo-<k>.bin`: blocos ordenados lidos sob demanda via HTTP Range.
// Uso: node indexador/citacoes.mjs [pasta_publicar]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { deflateRawSync, inflateRawSync } from "node:zlib";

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

// Função pura para cruzar citações extraídas de múltiplas partes/tribunais.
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
    unicos.sort((a, b) => (b[5] || "").localeCompare(a[5] || ""));
    alvosGlobais.set(procId, unicos);
  }

  // Cruza arestas (citações de saída) com os alvos realmente presentes na cobertura
  const recebidas = new Map(); // alvoId -> { n, uidsVistos: Set, citantes: Array }
  let totalLigacoes = 0;

  for (const ext of extracoes) {
    if (!ext || !Array.isArray(ext.arestas)) continue;
    for (const [d, uid, proprioId, processo, julgado, resultado, alvosCitados] of ext.arestas) {
      for (const alvoId of alvosCitados) {
        // Só contabiliza alvos existentes na cobertura publicada
        if (!alvosGlobais.has(alvoId)) continue;
        // Elimina autocitação entre partes ou no mesmo processo
        if (proprioId && proprioId === alvoId) continue;
        let reg = recebidas.get(alvoId);
        if (!reg) recebidas.set(alvoId, reg = { n: 0, uids: new Set(), citantes: [] });
        // Elimina duplicações do mesmo acórdão citante
        if (reg.uids.has(uid)) continue;
        reg.uids.add(uid);
        reg.n++;
        totalLigacoes++;
        reg.citantes.push([ext.parte, d, uid, ext.tribunal, processo, julgado || "", resultado || "nao_identificado"]);
      }
    }
  }

  // Monta colunas por parte: contagem de citações + quantidade de acórdãos do mesmo processo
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
      rec.citantes.sort((a, b) => (b[5] || "").localeCompare(a[5] || ""));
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

export async function consolidarCitacoes(pasta = "dados/publicar") {
  const arqCob = path.join(pasta, "cobertura.json");
  if (!fs.existsSync(arqCob)) throw new Error(`cobertura.json não encontrado em ${pasta}`);
  const cob = JSON.parse(fs.readFileSync(arqCob, "utf8"));
  const extracoes = [];

  for (const t of cob.tribunais ?? []) {
    for (const p of t.partes ?? [t]) {
      const id = p.id ?? t.sigla;
      try {
        let raw = null;
        if (p.onde) {
          const r = await fetch(`${p.onde}${id}/citacoes-extracao.bin`, { cache: "no-store" });
          if (r.ok) raw = Buffer.from(await r.arrayBuffer());
        } else {
          const arq = path.join(pasta, id, "citacoes-extracao.bin");
          if (fs.existsSync(arq)) raw = fs.readFileSync(arq);
        }
        if (raw) {
          const ext = JSON.parse(inflateRawSync(raw).toString("utf8"));
          if (ext.parte === id && ext.tribunal === t.sigla && ext.n === p.n && ext.versao === p.versao) extracoes.push(ext);
        }
      } catch {
        // Parte ainda não gerou citacoes-extracao.bin: fica fora de tribunaisProcessados
      }
    }
  }

  const res = cruzarCitacoesPartes(extracoes);
  const versao = Date.now().toString(36);
  const destino = path.join(pasta, "citacoes");
  const temp = destino + ".novo";
  fs.rmSync(temp, { recursive: true, force: true });
  fs.mkdirSync(temp, { recursive: true });

  // 1) Grava colunas compactadas por parte
  let bytesColunas = 0;
  for (const [parteId, { contagens, decisoes }] of res.colunasPorParte) {
    const bruto = Buffer.concat([Buffer.from(contagens.buffer), Buffer.from(decisoes.buffer)]);
    const comp = deflateRawSync(bruto, { level: 9 });
    fs.writeFileSync(path.join(temp, `contagem-${parteId}.bin`), comp);
    bytesColunas += comp.length;
  }

  // 2) Grava blocos ordenados do grafo para leitura via HTTP Range
  const chaves = [...res.grafo.keys()].sort((a, b) => (a < b ? -1 : 1));
  const pacote = new PacoteGrafo(temp, "grafo");
  const blocos = [];
  for (let i = 0; i < chaves.length; i += BLOCO_GRAFO) {
    const obj = {};
    for (const k of chaves.slice(i, i + BLOCO_GRAFO)) obj[k] = res.grafo.get(k);
    const comp = deflateRawSync(JSON.stringify(obj), { level: 9 });
    blocos.push([chaves[i], ...pacote.por(comp)]);
  }
  pacote.fechar();
  fs.writeFileSync(path.join(temp, "grafo-idx.json"), JSON.stringify({ versao, blocos }));

  // 3) Grava metadados
  const meta = {
    versao,
    atualizado: new Date().toISOString().slice(0, 10),
    tribunaisProcessados: res.tribunaisProcessados,
    partes: res.partes,
    totalAlvosCitados: res.totalAlvosCitados,
    totalLigacoes: res.totalLigacoes,
  };
  fs.writeFileSync(path.join(temp, "meta.json"), JSON.stringify(meta));

  fs.rmSync(destino, { recursive: true, force: true });
  fs.renameSync(temp, destino);
  console.log(`citações: ${res.totalAlvosCitados} processos citados, ${res.totalLigacoes} ligações, ${res.tribunaisProcessados.length} tribunais | colunas ${(bytesColunas / 1e3).toFixed(1)} KB, grafo ${(pacote.total / 1e3).toFixed(1)} KB`);
  return meta;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await consolidarCitacoes(process.argv[2] ?? "dados/publicar");
}
