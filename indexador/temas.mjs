// Monta as páginas "Entendimentos": cada tema é uma pesquisa pronta sobre a base.
// Uso: node indexador/temas.mjs [slug...]          grava <publicar>/entendimentos/*.json
//      node indexador/temas.mjs --ler slug [n] [TRIBUNAL]   grava dados/leitura/<slug>.json, para ler e anotar
import fs from "node:fs";
import path from "node:path";
import { Buscador } from "../site/nucleo/busca.js";
import { semAcento, fimDoTitulo } from "../site/nucleo/texto.js";
import { fonteLocal } from "./fonte_local.mjs";
import { emSegredo } from "../site/formatar.js";
import { quemCriminal, quemCivel } from "./quem.mjs";

const PUB = process.env.INDICE ?? "dados/publicar", SAIDA = path.join(PUB, "entendimentos");
// Os resumos foram escritos com estes dois tribunais; os outros entram na pesquisa, mas não no placar do tema.
const TRIBUNAIS = ["STJ", "TJSC"];
const RECENTES = 20, POR_RECORTE = 5, PENAL = new Set(["Criminal", "Execução penal"]);
const ler = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const limpo = (s) => semAcento(s).replace(/\s+/g, " ");
const re = (s) => (s ? new RegExp(s) : null);

export async function acharTema(b, tema) {
  // "tambem" traz outras formas de pedir o mesmo assunto; vale a melhor posição de cada acórdão
  const achados = new Map(); let consulta; await b.cobertura();
  const tribunais = TRIBUNAIS.filter((t) => b.tribunais.has(t));
  for (const q of [tema.pesquisa, ...(tema.tambem ?? [])]) {
    const r = await b.buscar(q, { tribunais, filtros: tema.filtros ?? {} }); consulta ??= r.consulta;
    if (r.ampliada) { console.log(`  ${tema.slug}: "${q}" só achou por aproximação; não usada`); continue; }
    for (let i = 0; i < r.total; i += 400) (await r.pagina(i, 400)).forEach((d, j) => { const a = achados.get(d.uid); if (!a) achados.set(d.uid, { d, pos: i + j }); else a.pos = Math.min(a.pos, i + j); });
  }
  const todos = [...achados.values()].sort((a, c) => a.pos - c.pos || (a.d.uid < c.d.uid ? -1 : 1)).map((x) => x.d);
  const noTitulo = re(tema.noTitulo), noTexto = re(tema.noTexto), fora = re(tema.foraDoTitulo), recortes = tema.recortes.map((x) => re(x.regra));
  const vistos = new Set(), docs = [];
  for (const d of todos) {
    const t = limpo(d.ementa), cab = limpo(d.ementa.slice(0, fimDoTitulo(d.ementa)));
    if ((noTitulo && !noTitulo.test(cab)) || (noTexto && !noTexto.test(t)) || (fora && fora.test(cab))) continue;
    d.classeProc = d.processo.replace(/ (?:[\d.\-/]+|em segredo de justiça)$/, "");
    // Só vale o que a ementa diz. Deduzir pelo resultado ("negou e manteve a prisão, logo foi a defesa") só funciona
    // para quem perdeu e faz o percentual de negados de cada lado parecer maior do que é.
    if (tema.penal || PENAL.has(tema.area)) d.quem = quemCriminal(d.classeProc, d.ementa);
    else d.quem = tema.habeas && /^(HC|RHC|Habeas Corpus.*)$/.test(d.classeProc) ? tema.habeas : quemCivel(d.classeProc, d.ementa, tema.partes);
    d.mascara = recortes.reduce((m, x, i) => m | (x.test(t) ? 1 << i : 0), 0);
    const id = emSegredo(d) ? d.uid : d.processo;   // sem número, não dá para saber se é o mesmo processo
    d.repetido = vistos.has(id); vistos.add(id);
    docs.push(d);
  }
  return { docs, consulta };
}

// 40 a 100 acórdãos para ler: os mais relevantes, reforço dos que aceitaram e os mais novos
export function escolherLeitura(docs, n = 60) {
  const unicos = docs.filter((d) => !d.repetido), sel = new Map(), por = (l, k) => { for (const d of l) { if (sel.size >= k) break; sel.set(d.uid, d); } };
  // os mais relevantes de cada tribunal, um de cada por vez: o que um tribunal julga não representa o outro
  const filas = Object.values(Object.groupBy(unicos, (d) => d.tribunal)), vez = [];
  for (let i = 0; i < n; i++) for (const f of filas) if (f[i]) vez.push(f[i]);
  por(vez, Math.round(n * 0.65));
  por(unicos.filter((d) => ["aceitou", "em_parte"].includes(d.resultado)), Math.round(n * 0.87));
  por([...unicos].sort((a, b) => (a.julgado < b.julgado ? 1 : -1)), n);
  por(unicos, n);
  return [...sel.values()];
}

export function precedentesDoTema(tema, prec) {
  const s = (tema.sumulas ?? []).map((n) => prec.sumulas.find((x) => x.numero === n)).filter(Boolean).map((x) => ({ nome: `Súmula ${x.numero} do STJ`, texto: x.texto, julgado: x.julgado, situacao: x.cancelada ? "Cancelada" : "", link: x.link }));
  const t = (tema.temas ?? []).map((n) => prec.temas.find((x) => x.tipo === "Tema" && x.numero === n)).filter(Boolean).map((x) => ({ nome: `Tema repetitivo ${x.numero} do STJ`, texto: x.tese || x.questao, semTese: !x.tese, julgado: x.julgado, situacao: x.situacao, link: x.link }));
  return [...doSTF(tema, prec).map((x) => ({ nome: NOME_STF[x.tipo](x.numero), texto: x.tese || x.questao, semTese: !x.tese, situacao: x.tese ? "" : "Ainda sem decisão final", link: x.link })), ...s, ...t];
}
const NOME_STF = { RG: (n) => `Tema ${n} do STF (repercussão geral)`, SV: (n) => `Súmula Vinculante ${n} do STF`, ADI: (n) => `ADI ${n} do STF` };
const doSTF = (tema, prec) => Object.entries(tema.stf ?? {}).flatMap(([tipo, l]) => l.map((n) => {
  const x = prec.stf.find((y) => y.tipo === tipo && y.numero === n); if (!x) throw new Error(`${tema.slug}: ${tipo} ${n} do STF não está na lista oficial`); return x; }));
export const lerPrecedentes = () => { const p = ler("dados/precedentes/STJ.json"), f = ler("dados/precedentes/STF.json"); return { ...p, stf: f.itens, atualizado: [p.atualizado, f.atualizado].sort()[0] }; };
// tudo o que é oficial e fala do assunto; serve para avisar quando surgir algo novo
export function vigiados(tema, prec) {
  const v = re(tema.vigiar), r = {};
  for (const x of doSTF(tema, prec)) r[NOME_STF[x.tipo](x.numero)] = x.tese ? "com tese" : "sem tese";
  if (!v) return r;
  for (const x of prec.sumulas) if (v.test(limpo(x.texto)) || tema.sumulas?.includes(x.numero)) r[`Súmula ${x.numero}`] = x.cancelada ? "cancelada" : "vigente";
  for (const x of prec.temas) if (x.tipo === "Tema" && (v.test(limpo(`${x.questao} ${x.tese}`)) || tema.temas?.includes(x.numero))) r[`Tema ${x.numero}`] = x.tese ? `com tese (${x.julgado})` : "sem tese";
  return r;
}
export function retrato(docs, tema, prec) {
  const placar = {}; for (const d of docs) placar[d.resultado] = (placar[d.resultado] ?? 0) + 1;
  return { ate: docs.reduce((m, d) => (d.julgado > m ? d.julgado : m), ""), total: docs.length, placar, precedentes: vigiados(tema, prec) };
}
// Um tema só é refeito se surgir súmula ou repetitivo, ou se o resultado mudar claramente.
export function mudancas(antes, docs, tema, prec) {
  if (!antes) return [];
  const m = [], agora = vigiados(tema, prec);
  for (const [k, v] of Object.entries(agora)) if (antes.precedentes[k] !== v) m.push(`${/STF/.test(k) ? k : k + " do STJ"}: ${antes.precedentes[k] ? "situação alterada" : "novo"}`);
  const novos = docs.filter((d) => d.julgado > antes.ate), taxa = (p, n) => ((p.aceitou ?? 0) + (p.em_parte ?? 0)) / n, pn = retrato(novos, tema, prec).placar;
  if (novos.length >= 50) { const a = taxa(antes.placar, antes.total), n = taxa(pn, novos.length); if (Math.abs(n - a) >= 0.1) m.push(`recursos aceitos passaram de ${Math.round(a * 100)}% para ${Math.round(n * 100)}% nos ${novos.length} acórdãos mais novos`); }
  return m;
}

async function principal() {
  const args = process.argv.slice(2), temas = ler("temas/temas.json"), prec = lerPrecedentes(), b = new Buscador(fonteLocal(PUB));
  if (args[0] === "--ler") {
    fs.mkdirSync("dados/leitura", { recursive: true });
    const tema = temas.find((t) => t.slug === args[1]), { docs } = await acharTema(b, tema), arq = `temas/notas/${tema.slug}.json`;
    // com um tribunal no fim, separa só os dele que ainda não foram lidos (para completar a comparação entre tribunais)
    const lidos = args[3] && fs.existsSync(arq) ? ler(arq).notas : {}, l = escolherLeitura(docs.filter((d) => !args[3] || (d.tribunal === args[3] && !lidos[d.uid])), +(args[2] ?? 60));
    fs.writeFileSync(`dados/leitura/${tema.slug}.json`, "[\n" + l.map((d) => JSON.stringify({ uid: d.uid, processo: d.processo, orgao: d.orgao, julgado: d.julgado, decisao: d.decisao, ementa: d.ementa })).join(",\n") + "\n]\n");
    console.log(`${tema.slug}: ${docs.length} acórdãos no tema, ${l.length} para ler, ${l.reduce((s, d) => s + d.ementa.length, 0)} letras`); return;
  }
  fs.mkdirSync(SAIDA, { recursive: true });
  const cob = await b.cobertura(), indice = [], avisos = [];
  for (const tema of temas) {
    if (args.length && !args.includes(tema.slug)) continue;
    const { docs, consulta } = await acharTema(b, tema), arq = `temas/notas/${tema.slug}.json`, n = fs.existsSync(arq) ? ler(arq) : null;
    for (const d of docs) if (n?.notas[d.uid]) d.nota = n.notas[d.uid];
    const dim = { tribunal: [], orgao: [], ano: [], resultado: [], quem: [] }, ix = (k, v) => { let i = dim[k].indexOf(v); if (i < 0) i = dim[k].push(v) - 1; return i; }, cubo = new Map();
    // A leitura corrige a regra nas contas, mas não acrescenta: a amostra lida tem reforço dos que aceitaram e mudaria o percentual.
    for (const d of docs) { d.conta = d.quem && d.nota ? d.nota.quem ?? null : d.quem; if (d.nota) d.quem = d.nota.quem ?? null; const c = [ix("tribunal", d.tribunal), ix("orgao", d.orgao), ix("ano", d.julgado.slice(0, 4)), ix("resultado", d.resultado), ix("quem", d.conta ?? ""), d.mascara].join(); cubo.set(c, (cubo.get(c) ?? 0) + 1); }
    const sel = new Map(), por = (l) => l.forEach((d) => sel.set(d.uid, d)), unicos = docs.filter((d) => !d.repetido);
    por(docs.filter((d) => d.nota)); if (!n) por(unicos.slice(0, 40));
    const recentes = [...unicos].sort((a, c) => (a.julgado < c.julgado ? 1 : -1)); por(recentes.slice(0, RECENTES));
    // cada tribunal aparece na lista, mesmo que seus acórdãos sejam mais antigos que os do STJ
    if (dim.tribunal.length > 1) for (const t of dim.tribunal) { por(unicos.filter((d) => d.tribunal === t).slice(0, 12)); por(recentes.filter((d) => d.tribunal === t).slice(0, 6)); }
    tema.recortes.forEach((_, i) => { const l = unicos.filter((d) => d.mascara & (1 << i)); por(l.slice(0, POR_RECORTE)); por([...l].sort((a, c) => (a.julgado < c.julgado ? 1 : -1)).slice(0, POR_RECORTE)); });
    const mudou = mudancas(n?.retrato, docs, tema, prec); if (mudou.length) avisos.push(`${tema.titulo}: ${mudou.join("; ")}`);
    const ordem = new Map(docs.map((d, i) => [d.uid, i])), datas = docs.map((d) => d.julgado).sort();
    const quemPoucos = docs.filter((d) => d.conta).length < docs.length / 3, quem = {};
    if (!quemPoucos) for (const d of docs) if (d.conta) { const x = (quem[d.conta] ??= { total: 0, negou: 0 }); x.total++; if (d.resultado === "negou") x.negou++; }
    const base = { slug: tema.slug, titulo: tema.titulo, area: tema.area, pergunta: tema.pergunta, pesquisa: tema.pesquisa, total: docs.length, de: datas[0], ate: datas.at(-1), resumo: !!n, placar: docs.reduce((p, d) => ((p[d.resultado] = (p[d.resultado] ?? 0) + 1), p), {}), nomes: tema.nomes ?? null, relacao: n?.resumo.tribunais?.relacao ?? null };
    fs.writeFileSync(path.join(SAIDA, `${tema.slug}.json`), JSON.stringify({ ...base, filtros: tema.filtros ?? {}, atualizado: cob.tribunais.map((t) => t.atualizado).sort().at(-1),
      avisos: cob.tribunais.filter((t) => t.aviso && docs.some((d) => d.tribunal === t.sigla)).map((t) => `${t.sigla}: ${t.aviso}`), lados: tema.lados, semComparacao: tema.semComparacao ?? null, quemPoucos, recortes: tema.recortes.map((x) => x.nome), dim, cubo: [...cubo].map(([k, v]) => [...k.split(",").map(Number), v]),
      precedentes: precedentesDoTema(tema, prec), precedentesEm: prec.atualizado, consulta, texto: n ? { ...n.resumo, feito: n.feito, lidos: Object.keys(n.notas).length, de: [...new Set(Object.keys(n.notas).map((u) => u.split("-")[0]))] } : null, mudou,
      docs: [...sel.values()].sort((a, c) => ordem.get(a.uid) - ordem.get(c.uid)).map((d) => ({ uid: d.uid, tribunal: d.tribunal, processo: d.processo, orgao: d.orgao, relator: d.relator, julgado: d.julgado, publicado: d.publicado, materia: d.materia, resultado: d.resultado, decisao: d.decisao, ementa: d.ementa, link: d.link, quem: d.quem ?? "", m: d.mascara, nota: d.nota && { texto: d.nota.nota, lado: d.nota.lado, trecho: d.nota.trecho } })) }));
    indice.push({ ...base, quem, busca: `${tema.apelidos ?? ""}, ${tema.recortes.map((x) => x.nome).join(", ")}` });
    const q = Object.groupBy(docs, (d) => d.conta ?? "não identificado"); console.log(`${tema.slug}: ${docs.length} acórdãos | ${Object.entries(q).map(([k, v]) => `${k} ${v.length}`).join(", ")} | recortes ${tema.recortes.map((_, i) => docs.filter((d) => d.mascara & (1 << i)).length)} | ${(fs.statSync(path.join(SAIDA, `${tema.slug}.json`)).size / 1e3).toFixed(0)} KB`);
  }
  if (!args.length) fs.writeFileSync(path.join(SAIDA, "indice.json"), JSON.stringify({ temas: indice }));
  if (avisos.length) console.log("\nPRECISAM SER REFEITOS\n" + avisos.join("\n"));
}
if (process.argv[1]?.endsWith("temas.mjs")) await principal();
