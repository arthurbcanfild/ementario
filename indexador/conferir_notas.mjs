// Confere as notas e o resumo de um tema contra as ementas. Uso: node indexador/conferir_notas.mjs slug...  (com INDICE=https://.../dados/, confere contra o site no ar)
// Barra: acórdão fora da base, trecho que não está na ementa, valor que não está na ementa, citação sem nota,
// processo, súmula ou tema citado que não veio da lista oficial do tema.
import fs from "node:fs";
import path from "node:path";
import { CONFIG, outroEstado } from "../site/config.js";
import { abrirIndice, acharTema, partesDeFora, retrato, lerPrecedentes } from "./temas.mjs";

const PUB = process.env.INDICE ?? "dados/publicar", temas = JSON.parse(fs.readFileSync("temas/temas.json")), prec = lerPrecedentes();
const junto = (s) => s.replace(/\s+/g, " ").trim(), valores = (s) => [...s.matchAll(/R\$\s?([\d.]+(?:,\d+)?)|(\d+(?:,\d+)?)\s?%/g)].map((m) => (m[1] ?? m[2] + "%").replace(/\.$/, ""));
const temValor = (v, e) => { const x = e.replace(/\s/g, ""); return v.endsWith("%") ? x.includes(v) : [v, v.replace(/,00$/, ""), v.replaceAll(".", "")].some((k) => x.includes("R$" + k)); };
const QUEM = [null, "defesa", "mp", "autor", "reu"], LADO = ["favor", "contra", "neutro"];
const CITA = /\[([A-Z0-9]+-[\w-]+)\]/g, FORA = /\b(?:AgRg|AgInt|AREsp|REsp|RHC|HC|EDcl|EREsp|RE|ARE|RMS|RR|AIRR|RRAg|ROT)\b[^.;]{0,20}\d/;
const b = abrirIndice(PUB), cob = await b.cobertura(); let ruim = 0;
for (const slug of process.argv.slice(2)) {
  const tema = temas.find((t) => t.slug === slug), arq = path.join("temas/notas", `${slug}.json`), n = JSON.parse(fs.readFileSync(arq)), erros = [], { docs } = await acharTema(b, tema, n.notas), { partes: deLonge, faltou } = await partesDeFora(b.web ? { tribunais: cob.tribunais.filter((x) => outroEstado(x.sigla)) } : cob, tema, fetch, { soDonos: process.env.TEMAS_REUSO === "1" }),
    partes = b.web ? deLonge.map((p) => ({ ...p, linhas: p.linhas.filter(([t]) => outroEstado(t)) })) : deLonge, porId = new Map([...docs, ...partes.flatMap((p) => p.docs)].map((d) => [d.uid, d]));
  // tribunal guardado em outro repositório que ainda não publicou este tema: as notas dele esperam, não reprovam
  // ou que publicou antes de esta nota existir
  const espera = new Set(faltou), conhece = new Set(partes.flatMap((p) => p.lidos ?? Object.keys(n.notas))), deLa = new Set(partes.flatMap((p) => p.linhas.map((x) => x[0]))), adiar = (uid) => { const t = uid.split("-")[0]; return !porId.has(uid) && (espera.has(t) || (deLa.has(t) && !conhece.has(uid)) || !cob.tribunais.some((x) => x.sigla === t)); }; let adiadas = 0;
  const oficial = (s, onde, ementas = []) => { for (const m of s.matchAll(/\b(Súmula|Tema|OJ|Orientação Jurisprudencial)(?:\s+(?:repetitivo|vinculante|n\.?º?))?\s+([\d.]+\d)/gi)) if (!(/^o/i.test(m[1]) ? Object.entries(tema.tst ?? {}).flatMap(([k, l]) => (k.startsWith("OJ") ? l : [])) : m[1].toLowerCase() === "tema" ? [...(tema.temas ?? []), ...(tema.stf?.RG ?? []), ...(tema.tst?.IRR ?? [])] : [...(tema.sumulas ?? []), ...(tema.stf?.SV ?? []), ...(tema.tst?.SUM ?? [])]).includes(+m[2].replace(".", "")) && !ementas.some((e) => e.replaceAll(".", "").includes(m[2].replace(".", "")))) erros.push(`${onde}: ${m[0]} não está na lista oficial do tema nem na ementa`); if (FORA.test(s.replace(CITA, ""))) erros.push(`${onde}: cita processo pelo número`); };
  let certo = 0, disse = 0, comparou = 0;
  for (const [uid, x] of Object.entries(n.notas)) {
    const d = porId.get(uid); if (adiar(uid)) { adiadas++; continue; } if (!d) { erros.push(`${uid}: não está entre os acórdãos do tema`); continue; }
    if (!QUEM.includes(x.quem)) erros.push(`${uid}: quem inválido`); if (!LADO.includes(x.lado)) erros.push(`${uid}: lado inválido`);
    if (!x.trecho || x.trecho.length < 25 || !junto(d.ementa).includes(junto(x.trecho))) erros.push(`${uid}: trecho não é literal`);
    if (!x.nota || x.nota.length > 330) erros.push(`${uid}: nota vazia ou longa (${x.nota?.length})`);
    for (const v of valores(x.nota ?? "")) if (!temValor(v, d.ementa)) erros.push(`${uid}: valor ${v} não está na ementa`);
    oficial(x.nota ?? "", uid, [d.ementa]);
    if (x.quem) { comparou++; if (d.quem) { disse++; if (d.quem === x.quem) certo++; else console.log(`  regra x leitura ${uid}: ${d.quem} x ${x.quem}`); } } else if (d.quem) console.log(`  regra respondeu ${d.quem} onde a leitura não identificou: ${uid}`);
  }
  const R = n.resumo;
  for (const p of R.pontos) {
    const ids = [...p.texto.matchAll(CITA)].map((m) => m[1]); if (!ids.length) erros.push(`${p.titulo}: sem citação`);
    for (const id of ids) if (!n.notas[id]) erros.push(`${p.titulo}: ${id} não foi lido`);
    for (const v of valores(p.texto)) if (!ids.some(adiar) && !ids.some((id) => porId.get(id) && temValor(v, porId.get(id).ementa))) erros.push(`${p.titulo}: valor ${v} não está nos citados`);
    oficial(p.texto, p.titulo, ids.map((id) => porId.get(id)?.ementa ?? ""));
  }
  // comparação entre tribunais: cada texto só pode citar acórdão lido do próprio tribunal
  if (R.tribunais) {
    const { relacao, comparacao, ...textos } = R.tribunais, todos = [], conta = (t) => Object.keys(n.notas).filter((u) => u.startsWith(`${t}-`)).length;
    if (![null, "igual", "parte", "diferente"].includes(relacao)) erros.push(`tribunais: relação inválida (${relacao})`);
    if (Object.keys(textos).length < 2) erros.push("tribunais: precisa de pelo menos dois");
    for (const [t, texto] of Object.entries(textos)) {
      const ids = [...texto.matchAll(CITA)].map((m) => m[1]), tam = texto.replace(CITA, "").length; todos.push(...ids);
      if (conta(t) < 5) erros.push(`tribunais: só ${conta(t)} acórdãos lidos do ${t}`);
      if (!ids.length) erros.push(`tribunais ${t}: sem citação`); if (tam > 480) erros.push(`tribunais ${t}: texto longo (${tam})`);
      for (const id of ids) if (!n.notas[id] || !id.startsWith(`${t}-`)) erros.push(`tribunais ${t}: ${id} não é acórdão lido do ${t}`);
      for (const v of valores(texto)) if (!ids.some(adiar) && !ids.some((id) => porId.get(id) && temValor(v, porId.get(id).ementa))) erros.push(`tribunais ${t}: valor ${v} não está nos citados`);
      oficial(texto, `tribunais ${t}`, ids.map((id) => porId.get(id)?.ementa ?? ""));
    }
    if (!comparacao || comparacao.length > 340 || comparacao.match(CITA)) erros.push(`tribunais: comparação vazia, longa (${comparacao?.length}) ou com citação`);
    for (const v of valores(comparacao ?? "")) if (!todos.some(adiar) && !todos.some((id) => porId.get(id) && temValor(v, porId.get(id).ementa))) erros.push(`tribunais: valor ${v} da comparação não está nos citados`);
    oficial(comparacao ?? "", "tribunais", todos.map((id) => porId.get(id)?.ementa ?? ""));
  }
  // outros estados: um texto por tribunal, comparado com o do estado de base
  for (const [t, e] of Object.entries(R.estados ?? {})) {
    const ids = [...e.texto.matchAll(CITA)].map((m) => m[1]), tam = e.texto.replace(CITA, "").length, lidos = Object.keys(n.notas).filter((u) => u.startsWith(`${t}-`)).length, c = e.comparacao ?? "";
    if (!outroEstado(t)) erros.push(`estados: ${t} não é outro estado`); if (lidos < 5) erros.push(`estados: só ${lidos} acórdãos lidos do ${t}`);
    if (![null, "igual", "parte", "diferente"].includes(e.relacao)) erros.push(`estados ${t}: relação inválida (${e.relacao})`);
    if (e.relacao && !R.tribunais?.[CONFIG.estado]) erros.push(`estados ${t}: sem texto do ${CONFIG.estado} para comparar`);
    if (["parte", "diferente"].includes(e.relacao) !== !!c || c.length > 240 || c.match(CITA)) erros.push(`estados ${t}: comparação falta, sobra ou é longa (${c.length})`);
    if (!ids.length) erros.push(`estados ${t}: sem citação`); if (tam > 490) erros.push(`estados ${t}: texto longo (${tam})`);
    for (const id of ids) if (!n.notas[id] || !id.startsWith(`${t}-`)) erros.push(`estados ${t}: ${id} não é acórdão lido do ${t}`);
    for (const v of valores(e.texto)) if (!ids.some(adiar) && !ids.some((id) => porId.get(id) && temValor(v, porId.get(id).ementa))) erros.push(`estados ${t}: valor ${v} não está nos citados`);
    if (!ids.some(adiar)) oficial(e.texto, `estados ${t}`, ids.map((id) => porId.get(id)?.ementa ?? ""));
  }
  oficial(R.frase, "frase"); for (const l of ["favor", "contra"]) for (const id of R[l]) if (n.notas[id]?.lado !== l) erros.push(`${id}: listado como ${l}, mas a nota diz ${n.notas[id]?.lado}`);
  if (erros.length) { ruim++; console.log(`${slug}: ${erros.length} problema(s)\n  ` + erros.join("\n  ")); }
  else {
    // sem a parte de algum tribunal, o retrato antigo dele continua valendo
    const novo = retrato(docs, tema, prec, partes); for (const t of faltou) if (n.retrato?.tribunais?.[t]) novo.tribunais[t] = n.retrato.tribunais[t];
    n.retrato = novo; fs.writeFileSync(arq, JSON.stringify(n, null, 1));
    const c = Object.values(n.notas).reduce((o, x) => ((o[x.lado]++), o), { favor: 0, contra: 0, neutro: 0 });
    console.log(`${slug}: ok, ${Object.keys(n.notas).length} notas ${JSON.stringify(c)}; regra de quem recorreu: respondeu ${disse} de ${comparou}, acertou ${certo}${adiadas ? `; ${adiadas} notas ainda sem conferir, de ${faltou.join(" e ")}` : ""}`);
  }
}
process.exit(ruim ? 1 : 0);
