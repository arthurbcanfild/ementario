// Tira do site uma parte grande de um tribunal que já está publicada em um repositório de dados, e aponta a pesquisa para lá.
// Roda depois de temas.mjs, assim os Entendimentos continuam contando esses acórdãos.
// Uso: node indexador/mudar.mjs dados/pronto/dados TJSC-novo https://USUARIO.github.io/REPOSITORIO/ [outro endereço...]
// Com mais de um endereço, vale o que tiver mais acórdãos dessa parte.
import fs from "node:fs";
import path from "node:path";
import { juntar } from "./partes.mjs";

const [pasta, id, ...enderecos] = process.argv.slice(2), arq = path.join(pasta, "cobertura.json"), cob = JSON.parse(fs.readFileSync(arq));
const t = cob.tribunais.find((x) => x.partes.some((p) => p.id === id && !p.onde)), aqui = t?.partes.find((p) => p.id === id);
const fica = (motivo) => { console.log(`::warning::${id} continua neste site: ${motivo}`); process.exit(0); };
if (!t) fica("não há essa parte aqui");
let la, onde = enderecos[0]; const falhas = [];
for (const u of enderecos) {
  const r = await fetch(`${u}cobertura.json`, { cache: "no-store" }).catch((e) => ({ status: e.message }));
  if (!r.ok) { falhas.push(`${u} respondeu ${r.status}`); continue; }
  const x = (await r.json()).tribunais.find((y) => y.sigla === t.sigla)?.partes.find((p) => p.id === id);
  if (x && x.n > (la?.n ?? 0)) { la = x; onde = u; }
}
if (!la && falhas.length) fica(falhas.join("; "));
// as duas partes juntas não cabem neste site, então vale a de lá mesmo que falte o que a coleta trouxe depois.
// Menos da metade é sinal de publicação errada.
if (!la || la.n < aqui.n * 0.5) fica(`${onde} tem ${la?.n ?? 0} acórdãos e aqui há ${aqui.n}`);
Object.assign(t, juntar(t.sigla, t.partes.map((p) => (p === aqui ? { ...la, onde } : p))));
fs.writeFileSync(arq, JSON.stringify(cob));
fs.rmSync(path.join(pasta, id), { recursive: true });
if (la.n < aqui.n * 0.97) console.log(`::warning::${onde} está ${aqui.n - la.n} acórdãos atrás: publique de novo por lá.`);
console.log(`${id}: a pesquisa busca ${la.n} acórdãos em ${onde}`);
