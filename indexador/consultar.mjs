// node indexador/consultar.mjs "assunto" [n]
import { Buscador } from "../site/nucleo/busca.js";
import { fonteLocal } from "./fonte_local.mjs";
const f = fonteLocal(process.env.INDICE ?? "dados/publicar"), b = new Buscador(f);
await b.abrir(); const base = { ...f.uso };
const t0 = performance.now(), r = await b.buscar(process.argv[2]), docs = await r.pagina(0, +(process.argv[3] ?? 5));
console.log(`${r.total} achados em ${(performance.now() - t0).toFixed(0)} ms | abertura ${(base.bytes / 1e3).toFixed(0)} KB | busca ${f.uso.pedidos - base.pedidos} pedidos, ${((f.uso.bytes - base.bytes) / 1e3).toFixed(0)} KB`, r.placar, r.anos ? "" : "");
for (const d of docs) console.log(`\n[${d.pontos.toFixed(1)}] ${d.processo} | ${d.orgao} | ${d.julgado} | ${d.materia} | ${d.resultado}\n  ${d.ementa.slice(0, 260)}`);
