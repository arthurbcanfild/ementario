// Gerenciamento versionado e verificável de arquivos intermediários por parte
// (`legislacao.json` e `citacoes-extracao.bin`), separados dos arquivos publicados no Pages/Fly.
//
// Cada parte possui:
//   - `<pastaInterm>/<parteId>/legislacao.json`
//   - `<pastaInterm>/<parteId>/citacoes-extracao.bin`
//   - `<pastaInterm>/<parteId>/manifesto.json` (versão, n, tribunal, sha256 e timestamp)
//
// Na release GitHub (`RELEASE_INTERMEDIARIOS`, padrão `intermediarios`), cada parte ocupa
// 3 assets fixos com substituição atômica (retenção: apenas a versão vigente por parte):
//   `<parteId>-legislacao.json`, `<parteId>-citacoes-extracao.bin`, `<parteId>-manifesto.json`.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const normalizarVersao = (v) => String(v ?? "").replace(/-z1$/, "");

export function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function gravarIntermediariosParte({
  pastaPublicarParte,
  pastaIntermediarios = "",
  parteId,
  tribunal,
  versao,
  n,
  legBuf,
  citBuf,
}) {
  const manifesto = {
    parte: parteId,
    tribunal,
    versao,
    n,
    geradoEm: new Date().toISOString(),
    arquivos: {
      "legislacao.json": { bytes: legBuf.length, sha256: sha256Hex(legBuf) },
      "citacoes-extracao.bin": { bytes: citBuf.length, sha256: sha256Hex(citBuf) },
    },
  };
  if (pastaIntermediarios) {
    const dir = path.join(pastaIntermediarios, parteId);
    const tmp = dir + ".novo";
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(path.join(tmp, "legislacao.json"), legBuf);
    fs.writeFileSync(path.join(tmp, "citacoes-extracao.bin"), citBuf);
    fs.writeFileSync(path.join(tmp, "manifesto.json"), JSON.stringify(manifesto));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
    return { separado: true, dir, manifesto };
  }
  fs.writeFileSync(path.join(pastaPublicarParte, "legislacao.json"), legBuf);
  fs.writeFileSync(path.join(pastaPublicarParte, "citacoes-extracao.bin"), citBuf);
  return { separado: false, dir: pastaPublicarParte, manifesto };
}

export function validarManifestoParte(manifesto, { id, tribunal, n, versao }, tipo, buf) {
  if (!manifesto || typeof manifesto !== "object") return false;
  if (manifesto.parte !== id || manifesto.tribunal !== tribunal) return false;
  if (Number(manifesto.n) !== Number(n)) return false;
  if (normalizarVersao(manifesto.versao) !== normalizarVersao(versao)) return false;
  const info = manifesto.arquivos?.[tipo];
  if (!info) return false;
  if (Number(info.bytes) !== buf.length) return false;
  if (info.sha256 && sha256Hex(buf) !== info.sha256) return false;
  return true;
}

// Localiza e lê um arquivo intermediário (`legislacao.json` ou `citacoes-extracao.bin`) de uma parte,
// conferindo manifesto/SHA-256 quando presente.
export async function lerIntermediarioParte(
  tipo,
  parte,
  {
    pastaPublicar = "dados/publicar",
    pastaIntermediarios = process.env.INTERMEDIARIOS || "",
    urlIntermediarios = process.env.URL_INTERMEDIARIOS || "",
  } = {},
) {
  const { id, tribunal, n, versao, onde } = parte;

  // 1) Diretório local de intermediários separados (prioridade máxima)
  if (pastaIntermediarios) {
    const dir = path.join(pastaIntermediarios, id);
    const arq = path.join(dir, tipo);
    if (fs.existsSync(arq)) {
      const buf = fs.readFileSync(arq);
      const arqMan = path.join(dir, "manifesto.json");
      // A parte que mora em outro repositório pode ter, aqui, uma versão mais nova que a publicada por lá.
      // Nesse caso o arquivo local não serve, e a busca segue para o que foi guardado com a versão de lá.
      if (!fs.existsSync(arqMan) || validarManifestoParte(JSON.parse(fs.readFileSync(arqMan, "utf8")), { id, tribunal, n, versao }, tipo, buf)) return { buf, origem: arq };
    }
  }

  // 2) Origem HTTP de intermediários versionados (ex.: GitHub Release `intermediarios`)
  if (urlIntermediarios) {
    const base = urlIntermediarios.endsWith("/") ? urlIntermediarios : urlIntermediarios + "/";
    try {
      const [rMan, rArq] = await Promise.all([
        fetch(`${base}${id}-manifesto.json`, { cache: "no-store" }),
        fetch(`${base}${id}-${tipo}`, { cache: "no-store" }),
      ]);
      if (rMan.ok && rArq.ok) {
        const man = await rMan.json();
        const buf = Buffer.from(await rArq.arrayBuffer());
        if (validarManifestoParte(man, { id, tribunal, n, versao }, tipo, buf)) {
          return { buf, origem: `${base}${id}-${tipo}` };
        }
        return null;
      }
    } catch {
      // Segue para fallback local/remoto legado
    }
  }

  // 3) Pasta local da parte (modo tradicional/testes locais)
  if (!onde) {
    const arq = path.join(pastaPublicar, id, tipo);
    if (fs.existsSync(arq)) return { buf: fs.readFileSync(arq), origem: arq };
    return null;
  }

  // 4) Fallback remoto legado no repositório Pages (para compatibilidade na migração)
  try {
    const r = await fetch(`${onde}${id}/${tipo}`, { cache: "no-store" });
    if (r.ok) return { buf: Buffer.from(await r.arrayBuffer()), origem: `${onde}${id}/${tipo}` };
  } catch {
    // Parte ainda não migrada
  }
  return null;
}

// Confere a integridade completa de um diretório de saída (cobertura, índices, legislação, citações e intermediários).
export function conferirSnapshot(pastaPublicar, { pastaIntermediarios = "", referenciaCobertura = null, exigirCompletude = false } = {}) {
  const erros = [];
  const avisos = [];
  const arqCob = path.join(pastaPublicar, "cobertura.json");
  if (!fs.existsSync(arqCob)) return { ok: false, erros: [`cobertura.json ausente em ${pastaPublicar}`], avisos, resumo: null };

  const cob = JSON.parse(fs.readFileSync(arqCob, "utf8"));
  const partes = [];
  let totalDocs = 0;
  let totalBytesIndices = 0;

  for (const t of cob.tribunais ?? []) {
    for (const p of t.partes ?? [t]) {
      const id = p.id ?? t.sigla;
      totalDocs += Number(p.n || 0);
      partes.push({ id, tribunal: t.sigla, n: p.n, versao: p.versao, onde: p.onde || "" });
      if (!p.onde) {
        const dir = path.join(pastaPublicar, id);
        const arqInd = path.join(dir, "indice.json");
        if (!fs.existsSync(arqInd)) {
          erros.push(`${id}: indice.json ausente`);
          continue;
        }
        const ind = JSON.parse(fs.readFileSync(arqInd, "utf8"));
        if (ind.n !== p.n || ind.versao !== p.versao) erros.push(`${id}: divergência entre cobertura.json (n=${p.n}, v=${p.versao}) e indice.json (n=${ind.n}, v=${ind.versao})`);
        if (ind.leg !== 1) avisos.push(`${id}: índice sem flag leg=1`);
        if (fs.existsSync(path.join(dir, "citacoes-extracao.bin"))) avisos.push(`${id}: citacoes-extracao.bin presente na pasta publicada`);
        for (const f of fs.readdirSync(dir)) totalBytesIndices += fs.statSync(path.join(dir, f)).size;
      }
      if (pastaIntermediarios) {
        const dirI = path.join(pastaIntermediarios, id);
        const arqMan = path.join(dirI, "manifesto.json");
        if (!fs.existsSync(arqMan)) {
          erros.push(`${id}: manifesto intermediário ausente em ${dirI}`);
        } else {
          const man = JSON.parse(fs.readFileSync(arqMan, "utf8"));
          for (const tipo of ["legislacao.json", "citacoes-extracao.bin"]) {
            const arq = path.join(dirI, tipo);
            if (!fs.existsSync(arq)) erros.push(`${id}: intermediário ${tipo} ausente`);
            else if (!validarManifestoParte(man, { id, tribunal: t.sigla, n: p.n, versao: p.versao }, tipo, fs.readFileSync(arq))) {
              erros.push(`${id}: falha de versão/SHA-256 em ${tipo}`);
            }
          }
        }
      }
    }
  }

  // Valida legislacao.json global
  const arqLeg = path.join(pastaPublicar, "legislacao.json");
  let legInfo = null;
  if (fs.existsSync(arqLeg)) {
    const leg = JSON.parse(fs.readFileSync(arqLeg, "utf8"));
    legInfo = { diplomas: leg.diplomas?.length ?? 0, partesProcessadas: leg.partesProcessadas?.length ?? 0, partesTotal: leg.partesTotal ?? partes.length, parcial: Boolean(leg.parcial) };
    if (exigirCompletude && leg.parcial) erros.push(`legislacao.json parcial (${legInfo.partesProcessadas}/${legInfo.partesTotal} partes)`);
  } else if (exigirCompletude) {
    erros.push("legislacao.json global ausente");
  }

  // Valida citacoes/ global
  const arqMeta = path.join(pastaPublicar, "citacoes", "meta.json");
  let citInfo = null;
  if (fs.existsSync(arqMeta)) {
    const meta = JSON.parse(fs.readFileSync(arqMeta, "utf8"));
    const arqIdx = path.join(pastaPublicar, "citacoes", "grafo-idx.json");
    if (!fs.existsSync(arqIdx)) {
      erros.push("citacoes/grafo-idx.json ausente");
    } else {
      const idx = JSON.parse(fs.readFileSync(arqIdx, "utf8"));
      if (idx.versao !== meta.versao) erros.push(`citacoes: versão de grafo-idx.json (${idx.versao}) difere de meta.json (${meta.versao})`);
      const shards = new Map();
      for (const [, shard, off, tam] of idx.blocos ?? []) {
        const arq = path.join(pastaPublicar, "citacoes", `grafo-${shard}.bin`);
        shards.set(arq, Math.max(shards.get(arq) ?? 0, off + tam));
      }
      for (const [arq, minTam] of shards) {
        if (!fs.existsSync(arq)) erros.push(`citacoes: arquivo ausente ${path.basename(arq)}`);
        else if (fs.statSync(arq).size < minTam) erros.push(`citacoes: arquivo truncado ${path.basename(arq)}`);
      }
    }
    const partesMap = new Map(partes.map((p) => [p.id, p]));
    for (const [pid, pm] of Object.entries(meta.partes ?? {})) {
      const p = partesMap.get(pid);
      if (!p) erros.push(`citacoes/meta.json referencia parte ausente da cobertura: ${pid}`);
      else if (normalizarVersao(p.versao) !== normalizarVersao(pm.versao) || p.n !== pm.n) {
        erros.push(`citacoes/meta.json desatualizado para ${pid}`);
      }
      if (!fs.existsSync(path.join(pastaPublicar, "citacoes", `contagem-${pid}.bin`))) {
        erros.push(`citacoes/contagem-${pid}.bin ausente`);
      }
    }
    const procCount = Object.keys(meta.partes ?? {}).length;
    citInfo = {
      partesProcessadas: procCount,
      partesTotal: partes.length,
      tribunaisProcessados: meta.tribunaisProcessados?.length ?? 0,
      totalAlvosCitados: meta.totalAlvosCitados ?? 0,
      totalLigacoes: meta.totalLigacoes ?? 0,
      parcial: procCount < partes.length,
    };
    if (exigirCompletude && citInfo.parcial) erros.push(`citacoes/meta.json parcial (${procCount}/${partes.length} partes)`);
  } else if (exigirCompletude) {
    erros.push("citacoes/meta.json ausente");
  }

  // Comparação opcional contra uma cobertura de referência (ex.: snapshot de produção de 5.903.911 acórdãos)
  if (referenciaCobertura) {
    const refPartes = new Map();
    let refTotal = 0;
    for (const t of referenciaCobertura.tribunais ?? []) {
      for (const p of t.partes ?? [t]) {
        refPartes.set(p.id ?? t.sigla, Number(p.n || 0));
        refTotal += Number(p.n || 0);
      }
    }
    const atualMap = new Map(partes.map((p) => [p.id, Number(p.n || 0)]));
    if (exigirCompletude && atualMap.size !== refPartes.size) {
      erros.push(`quantidade de partes (${atualMap.size}) difere da referência (${refPartes.size})`);
    }
    for (const [pid, refN] of refPartes) {
      if (!atualMap.has(pid)) {
        if (exigirCompletude) erros.push(`parte da referência ausente: ${pid}`);
      } else if (atualMap.get(pid) !== refN) {
        avisos.push(`${pid}: contagem ${atualMap.get(pid)} difere da referência ${refN} (delta ${atualMap.get(pid) - refN})`);
      }
    }
    if (exigirCompletude && totalDocs < Math.floor(refTotal * 0.99)) {
      erros.push(`total de acórdãos (${totalDocs}) caiu mais de 1% em relação à referência (${refTotal})`);
    }
  }

  return {
    ok: erros.length === 0,
    erros,
    avisos,
    resumo: {
      partes: partes.length,
      acordaos: totalDocs,
      bytesIndicesLocais: totalBytesIndices,
      legislacao: legInfo,
      citacoes: citInfo,
    },
  };
}

// Publica ou baixa intermediários numa release do GitHub (ex.: tag `intermediarios`), com substituição atômica.
function ghJson(args) {
  return JSON.parse(execFileSync("gh", args, { encoding: "utf8" }));
}

export function publicarIntermediariosRelease(pastaIntermediarios, { repo = process.env.GITHUB_REPOSITORY, tag = process.env.RELEASE_INTERMEDIARIOS || "intermediarios", partes = [] } = {}) {
  if (!repo) throw new Error("GITHUB_REPOSITORY não definido");
  let release;
  try {
    release = ghJson(["api", `repos/${repo}/releases/tags/${tag}`]);
  } catch {
    release = ghJson([
      "api", `repos/${repo}/releases`,
      "-f", `tag_name=${tag}`,
      "-f", "name=Intermediários de indexação",
      "-f", "body=Resumos legislativos e extratos de citações por parte (retenção: apenas a versão vigente de cada parte). Não apagar manualmente durante reindexação.",
      "-F", "prerelease=true",
    ]);
  }
  const ativos = new Map((release.assets ?? []).map((a) => [a.name, a.id]));
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
  if (!token) throw new Error("GH_TOKEN não definido");

  const lista = partes.length ? partes : fs.readdirSync(pastaIntermediarios).filter((d) => fs.statSync(path.join(pastaIntermediarios, d)).isDirectory());
  for (const parteId of lista) {
    const dir = path.join(pastaIntermediarios, parteId);
    for (const nome of ["legislacao.json", "citacoes-extracao.bin", "manifesto.json"]) {
      const arq = path.join(dir, nome);
      if (!fs.existsSync(arq)) throw new Error(`Arquivo ausente para envio: ${arq}`);
      const assetName = `${parteId}-${nome}`;
      const tmpName = `${parteId}-${nome}.novo`;
      if (ativos.has(tmpName)) execFileSync("gh", ["api", "-X", "DELETE", `repos/${repo}/releases/assets/${ativos.get(tmpName)}`]);
      const upOut = execFileSync("curl", [
        "-sSf", "--retry", "3", "-X", "POST",
        "-H", `Authorization: Bearer ${token}`,
        "-H", `Content-Type: ${nome.endsWith(".json") ? "application/json" : "application/octet-stream"}`,
        "--data-binary", `@${arq}`,
        `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(tmpName)}`,
      ], { encoding: "utf8" });
      const novoId = JSON.parse(upOut).id;
      if (ativos.has(assetName)) execFileSync("gh", ["api", "-X", "DELETE", `repos/${repo}/releases/assets/${ativos.get(assetName)}`]);
      execFileSync("gh", ["api", "-X", "PATCH", `repos/${repo}/releases/assets/${novoId}`, "-f", `name=${assetName}`], { stdio: "ignore" });
      ativos.set(assetName, novoId);
    }
    console.log(`intermediários enviados: ${parteId}`);
  }
}

export function baixarIntermediariosRelease(pastaIntermediarios, { repo = process.env.GITHUB_REPOSITORY, tag = process.env.RELEASE_INTERMEDIARIOS || "intermediarios", partes = [] } = {}) {
  if (!repo) throw new Error("GITHUB_REPOSITORY não definido");
  const release = ghJson(["api", `repos/${repo}/releases/tags/${tag}`]);
  const porNome = new Map((release.assets ?? []).map((a) => [a.name, a]));
  const ids = partes.length
    ? partes
    : [...new Set((release.assets ?? []).map((a) => a.name.match(/^(.+)-manifesto\.json$/)?.[1]).filter(Boolean))].sort();

  let baixadas = 0;
  for (const parteId of ids) {
    const dir = path.join(pastaIntermediarios, parteId);
    fs.mkdirSync(dir, { recursive: true });
    for (const nome of ["manifesto.json", "legislacao.json", "citacoes-extracao.bin"]) {
      const a = porNome.get(`${parteId}-${nome}`);
      if (!a) throw new Error(`Asset ausente na release ${tag}: ${parteId}-${nome}`);
      const buf = execFileSync("gh", ["api", `repos/${repo}/releases/assets/${a.id}`, "-H", "Accept: application/octet-stream"], { maxBuffer: 512 * 1024 * 1024 });
      fs.writeFileSync(path.join(dir, nome), buf);
    }
    const man = JSON.parse(fs.readFileSync(path.join(dir, "manifesto.json"), "utf8"));
    for (const tipo of ["legislacao.json", "citacoes-extracao.bin"]) {
      if (!validarManifestoParte(man, { id: man.parte, tribunal: man.tribunal, n: man.n, versao: man.versao }, tipo, fs.readFileSync(path.join(dir, tipo)))) {
        throw new Error(`Falha de SHA-256 ao baixar intermediário ${parteId}/${tipo}`);
      }
    }
    baixadas++;
  }
  console.log(`intermediários baixados e validados: ${baixadas} partes`);
  return baixadas;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [acao, pasta, ...resto] = process.argv.slice(2);
  if (acao === "enviar") {
    publicarIntermediariosRelease(pasta || "dados/intermediarios", { partes: resto });
  } else if (acao === "baixar") {
    baixarIntermediariosRelease(pasta || "dados/intermediarios", { partes: resto });
  } else if (acao === "conferir") {
    const pastaInterm = resto[0] && !resto[0].startsWith("--") ? resto[0] : (process.env.INTERMEDIARIOS || "");
    const exigir = process.argv.includes("--completo");
    const refIdx = process.argv.indexOf("--referencia");
    let ref = null;
    if (refIdx >= 0 && process.argv[refIdx + 1]) {
      const src = process.argv[refIdx + 1];
      ref = /^https?:\/\//.test(src)
        ? await (await fetch(src, { cache: "no-store" })).json()
        : JSON.parse(fs.readFileSync(src, "utf8"));
    }
    const r = conferirSnapshot(pasta || "dados/publicar", { pastaIntermediarios: pastaInterm, referenciaCobertura: ref, exigirCompletude: exigir });
    console.log(JSON.stringify(r, null, 2));
    if (!r.ok) process.exit(1);
  } else {
    console.error("Uso: node indexador/intermediarios.mjs enviar|baixar|conferir <pasta> [...]");
    process.exit(2);
  }
}
