// Mostra os textos oficiais de um tema (STF, STJ e TST), para quem vai ler e escrever o resumo. Uso: node indexador/oficial.mjs slug...
import fs from "node:fs";
import { lerPrecedentes, precedentesDoTema } from "./temas.mjs";

const temas = JSON.parse(fs.readFileSync("temas/temas.json")), prec = lerPrecedentes();
for (const slug of process.argv.slice(2)) for (const x of precedentesDoTema(temas.find((t) => t.slug === slug), prec)) console.log(`${x.nome}${x.situacao ? ` [${x.situacao}]` : ""}: ${x.semTese ? "(sem tese; a pergunta é) " : ""}${x.texto}\n`);
