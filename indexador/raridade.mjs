// Gera site/nucleo/raridade.js: em que parte dos acórdãos cada palavra aparece, na média de tribunais de ramos diferentes.
// Com a tabela no site, "Decisões parecidas" sabe quais palavras identificam o caso sem perguntar ao índice palavra por palavra.
// Uso: node indexador/raridade.mjs [endereço dos dados]. Lê só o dicionário dos índices já publicados; refazer uma vez por ano basta.
import fs from "node:fs";
import { Buscador } from "../site/nucleo/busca.js";
import { fonteWeb } from "../site/fonte_web.js";
import { inflar } from "../site/nucleo/inflar.js";
import { CONFIG } from "../site/config.js";

const TRIBUNAIS = ["TJSC", "STJ", "TRF4", "TST"], MINIMO = 0.0015; // abaixo de 0,15% dos acórdãos, a palavra já conta como rara
const fonte = fonteWeb(process.argv[2] ?? `${CONFIG.endereco}dados/`, 8000), b = new Buscador(fonte), soma = new Map();
for (const sigla of TRIBUNAIS) {
  const partes = await b.abrir([sigla], true), df = new Map(), total = partes.reduce((s, t) => s + t.n, 0);
  for (const t of partes) for (const p of new Set(t.termos.map((x) => x[1]))) {
    const arq = await fonte.ler(t.arq(`termos-${p}.bin`));
    for (const [, parte, o, n] of t.termos) if (parte === p)
      for (const [termo, e] of Object.entries(JSON.parse(new TextDecoder().decode(await inflar(arq.subarray(o, o + n))))))
        if (/^[a-z]{3,}$/.test(termo)) df.set(termo, (df.get(termo) ?? 0) + e[0]);
  }
  for (const [termo, n] of df) soma.set(termo, (soma.get(termo) ?? 0) + n / total / TRIBUNAIS.length);
}
// Guarda em degraus: a palavra do degrau k aparece em cerca de 2^(-k/2) dos acórdãos
const degraus = [];
for (const [termo, f] of soma) if (f >= MINIMO) (degraus[Math.round(-2 * Math.log2(Math.min(1, f)))] ??= []).push(termo);
const linhas = Array.from(degraus, (l) => `  "${(l ?? []).sort().join(" ")}",`);
fs.writeFileSync(new URL("../site/nucleo/raridade.js", import.meta.url), `// Gerado por indexador/raridade.mjs (não editar à mão). Linha k: palavras que aparecem em cerca de 2^(-k/2) dos acórdãos.
const DEGRAUS = [
${linhas.join("\n")}
];
const PESO = new Map(DEGRAUS.flatMap((l, k) => l.split(" ").filter(Boolean).map((p) => [p, k * Math.LN2 / 2])));
export const RARA = ${(-Math.log(MINIMO)).toFixed(2)}; // peso de quem não está na tabela
// Quanto a palavra ajuda a identificar o assunto: perto de 0 em "recurso", alto em "codeshare".
export const raridade = (termo) => PESO.get(termo) ?? RARA;
`);
console.log(`${[...soma.values()].filter((f) => f >= MINIMO).length} palavras na tabela`);
process.exit(0);
