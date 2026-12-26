// Roda as 30 pesquisas e mostra os primeiros resultados para conferência humana.
import fs from "node:fs";
import { Buscador } from "../site/nucleo/busca.js";
import { fonteLocal } from "./fonte_local.mjs";
const f = fonteLocal(process.env.INDICE ?? "dados/publicar"), b = new Buscador(f); await b.abrir();
const tempos = [], kb = [];
for (const [area, q] of JSON.parse(fs.readFileSync("testes/pesquisas.json"))) {
  const a = f.uso.bytes, t = performance.now(), r = await b.buscar(q), d = await r.pagina(0, 5);
  tempos.push(performance.now() - t); kb.push((f.uso.bytes - a) / 1e3);
  console.log(`\n# [${area}] ${q}: ${r.total}${r.ampliada ? " (ampliada)" : ""}${r.semTermo.length ? " sem: " + r.semTermo : ""}`);
  for (const x of d) console.log(` ${x.materia.slice(0, 8)}|${x.resultado}| ${x.ementa.replace(/^.{0,400}?(?=)/, "").slice(0, 230)}`);
}
const max = (v) => Math.max(...v).toFixed(0), med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1].toFixed(0);
console.log(`\ntempo mediano ${med(tempos)} ms, pior ${max(tempos)} ms | dados por pesquisa: mediana ${med(kb)} KB, pior ${max(kb)} KB`);
