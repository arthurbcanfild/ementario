// Consolida o catálogo global de legislação a partir dos resumos por parte (locais e remotos).
// Uso: node indexador/legislacao.mjs [pasta_publicar]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { diplomaPorId, formatarLegislacao } from "../site/nucleo/legislacao.js";
import { lerIntermediarioParte, normalizarVersao } from "./intermediarios.mjs";

const MAX_DIPLOMAS = 80;
const MAX_ARTIGOS = 150;
const MAX_CO = 8;

function somarMapa(destino, origem) {
  for (const [k, v] of Object.entries(origem ?? {})) {
    destino[k] = (destino[k] ?? 0) + Number(v || 0);
  }
}

export function mesclarPartesLegislacao(partesDados, { atualizado = new Date().toISOString().slice(0, 10) } = {}) {
  const diplomas = new Map();
  const tribunaisSet = new Set();

  for (const parte of partesDados) {
    if (!parte || !Array.isArray(parte.diplomas)) continue;
    const sigla = parte.tribunal;
    if (sigla) tribunaisSet.add(sigla);

    for (const d of parte.diplomas) {
      let dep = diplomas.get(d.codigo);
      if (!dep) {
        dep = { codigo: d.codigo, n: 0, tribunais: {}, anos: {}, artigos: new Map() };
        diplomas.set(d.codigo, dep);
      }
      dep.n += Number(d.n || 0);
      if (sigla) dep.tribunais[sigla] = (dep.tribunais[sigla] ?? 0) + Number(d.n || 0);
      somarMapa(dep.anos, d.anos);

      for (const a of d.artigos ?? []) {
        let art = dep.artigos.get(a.id);
        if (!art) {
          art = { id: a.id, n: 0, tribunais: {}, anos: {}, co: {} };
          dep.artigos.set(a.id, art);
        }
        art.n += Number(a.n || 0);
        if (sigla) art.tribunais[sigla] = (art.tribunais[sigla] ?? 0) + Number(a.n || 0);
        somarMapa(art.anos, a.anos);
        somarMapa(art.co, a.co);
      }
    }
  }

  const listaDiplomas = [...diplomas.values()]
    .filter((d) => d.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, MAX_DIPLOMAS)
    .map((d) => {
      const info = diplomaPorId(d.codigo) ?? { codigo: d.codigo, sigla: d.codigo, nome: d.codigo, lei: d.codigo, url: "" };
      const artigos = [...d.artigos.values()]
        .filter((a) => a.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, MAX_ARTIGOS)
        .map((a) => ({
          id: a.id,
          rotulo: formatarLegislacao(a.id, { curto: true }),
          n: a.n,
          tribunais: a.tribunais,
          anos: a.anos,
          co: Object.entries(a.co)
            .sort((x, y) => y[1] - x[1])
            .slice(0, MAX_CO)
            .map(([id, n]) => ({ id, rotulo: formatarLegislacao(id, { curto: true }), n })),
        }));
      return {
        codigo: d.codigo,
        sigla: info.sigla,
        nome: info.nome,
        lei: info.lei,
        url: info.url || "",
        ...(info.redacao && { redacao: info.redacao }),
        ...(info.revogada && { revogada: true }),
        n: d.n,
        tribunais: d.tribunais,
        anos: d.anos,
        artigos,
      };
    });

  return {
    versao: Date.now().toString(36),
    atualizado,
    tribunaisProcessados: [...tribunaisSet].sort(),
    diplomas: listaDiplomas,
  };
}

export async function consolidarLegislacao(pasta = "dados/publicar", opts = {}) {
  const arqCob = path.join(pasta, "cobertura.json");
  if (!fs.existsSync(arqCob)) throw new Error(`cobertura.json não encontrado em ${pasta}`);
  const cob = JSON.parse(fs.readFileSync(arqCob, "utf8"));
  const partesDados = [];
  const partesProcessadas = new Set();
  const pastaIntermediarios = opts.pastaIntermediarios ?? process.env.INTERMEDIARIOS ?? "";
  const urlIntermediarios = opts.urlIntermediarios ?? process.env.URL_INTERMEDIARIOS ?? "";

  for (const t of cob.tribunais ?? []) {
    for (const p of t.partes ?? [t]) {
      const id = p.id ?? t.sigla;
      try {
        const enc = await lerIntermediarioParte(
          "legislacao.json",
          { id, tribunal: t.sigla, n: p.n, versao: p.versao, onde: p.onde },
          { pastaPublicar: pasta, pastaIntermediarios, urlIntermediarios },
        );
        if (!enc) continue;
        const x = JSON.parse(enc.buf.toString("utf8"));
        if (normalizarVersao(x.versao) === normalizarVersao(p.versao) && Number(x.n) === Number(p.n) && x.tribunal === t.sigla) {
          partesDados.push(x);
          partesProcessadas.add(id);
        }
      } catch {
        // Parte ainda sem legislacao.json válido: segue sem falhar durante a migração
      }
    }
  }

  const catalogo = mesclarPartesLegislacao(partesDados);
  const tribunais = cob.tribunais ?? [];
  const ids = t => (t.partes ?? [t]).map(p => p.id ?? t.sigla);
  catalogo.partesProcessadas = [...partesProcessadas].sort();
  catalogo.partesTotal = tribunais.flatMap(ids).length;
  catalogo.parcial = catalogo.partesProcessadas.length < catalogo.partesTotal;
  catalogo.tribunaisProcessados = tribunais.filter(t => ids(t).every(id => partesProcessadas.has(id))).map(t => t.sigla).sort();
  const faltam = tribunais.flatMap(ids).filter((id) => !partesProcessadas.has(id));
  if (faltam.length) console.log(`::warning::Catálogo de leis sem ${faltam.join(", ")}: não achei os arquivos dessa versão.`);
  const destino = path.join(pasta, "legislacao.json");
  fs.writeFileSync(destino, JSON.stringify(catalogo));
  console.log(`legislação: ${catalogo.diplomas.length} diplomas, ${catalogo.tribunaisProcessados.length} tribunais (${catalogo.partesProcessadas.length}/${catalogo.partesTotal} partes), ${(fs.statSync(destino).size / 1e3).toFixed(1)} KB`);
  return catalogo;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await consolidarLegislacao(process.argv[2] ?? "dados/publicar");
}
