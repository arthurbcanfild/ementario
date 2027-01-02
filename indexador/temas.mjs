// Monta as páginas "Entendimentos": cada tema é uma pesquisa pronta sobre a base.
// Uso: node indexador/temas.mjs [slug...]          grava <publicar>/entendimentos/*.json
//      node indexador/temas.mjs --atualizar [slug...]  atualiza temas selecionados sobre um catálogo copiado
//      node indexador/temas.mjs --partes           nos repositórios de dados: só as contas e os acórdãos dos tribunais de lá
//      node indexador/temas.mjs --ler slug [n] [TRIBUNAL]   grava dados/leitura/<slug>.json, para ler e anotar
//      INDICE=https://.../dados/ node indexador/temas.mjs --ler slug novos   só os julgados depois da última leitura, direto do site
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Buscador } from "../site/nucleo/busca.js";
import { semAcento, fimDoTitulo } from "../site/nucleo/texto.js";
import { fonteLocal } from "./fonte_local.mjs";
import { fonteWeb } from "../site/fonte_web.js";
import { emSegredo, dataBr } from "../site/formatar.js";
import { outroEstado } from "../site/config.js";
import { quemCriminal, quemCivel } from "../site/nucleo/quem.js";
import { doAssunto } from "./tst.mjs";
import { aDecidir } from "./adecidir.mjs";

const PUB = process.env.INDICE ?? "dados/publicar", SAIDA = path.join(PUB, "entendimentos");
// Tribunais do tema: estes, ou a lista "tribunais" dele em temas.json. "TJ" vale por todos os estaduais e "TRF", por todos os TRFs, os de hoje e os que entrarem.
const PADRAO = ["STJ", "TJ"], GRUPOS = ["TJ", "TRF"];
export const doTema = (tema, siglas) => siglas.filter((s) => (tema.tribunais ?? PADRAO).some((t) => t === s || (GRUPOS.includes(t) && s.startsWith(t))));
const RECENTES = 20, POR_RECORTE = 5, PENAL = new Set(["Criminal", "Execução penal"]);
const ler = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
// Assinatura dos arquivos do catálogo, antes de conferir_notas ajustar o
// retrato local. Permite ao deploy recusar um Pages atrasado em relação ao Git.
export function assinaturaTemas(pasta = "temas") {
  const h = crypto.createHash("sha256");
  const arquivos = ["temas.json", ...fs.readdirSync(path.join(pasta, "notas")).filter(f => /^[a-z0-9-]+\.json$/.test(f)).sort().map(f => "notas/" + f)];
  for (const f of arquivos) h.update(f + "\0").update(fs.readFileSync(path.join(pasta, f))).update("\0");
  return h.digest("hex");
}
const limpo = (s) => semAcento(s).replace(/\s+/g, " ");
const re = (s) => (s ? new RegExp(s) : null);

// Endereços de outros repositórios onde o tribunal está guardado (vazio: está aqui mesmo).
const deFora = (x) => [...new Set((x.partes ?? []).map((p) => p.onde).filter(Boolean))];
// Muda quando muda o que o tema procura ou recorta: contas feitas com a regra antiga não se juntam às novas.
const soTST = (x) => x.tribunais?.includes("TST");
export const regraDoTema = (x) => crypto.createHash("sha1").update(JSON.stringify([x.pesquisa, x.tambem, x.filtros, x.noTitulo, x.noTexto, x.foraDoTitulo, x.recortes, x.partes, x.habeas, x.penal, ...(soTST(x) ? ["por assunto 1"] : [])])).digest("hex").slice(0, 12);
// Tema que vive dos tribunais de fora (o BPC, dos TRFs): sem nenhum deles, a página enganaria. Outro estado que falte só fica de fora do quadro.
export const incompleto = (faltou, partes) => !partes.length && faltou.some((t) => !outroEstado(t));
// As partes do tema calculadas nos repositórios de dados. O que faltar é avisado e fica de fora até eles publicarem de novo.
export async function partesDeFora(cob, tema, pegar = fetch) {
  const partes = [], faltou = [], donos = cob.tribunais.filter((x) => doTema(tema, [x.sigla]).length);
  for (const onde of new Set(donos.flatMap(deFora))) {
    const siglas = donos.filter((x) => deFora(x).includes(onde)).map((x) => x.sigla), r = await pegar(`${onde}entendimentos/${tema.slug}.json`, { cache: "no-store" }).catch(() => null);
    const p = r?.ok ? await r.json() : null;
    if (p?.regra !== regraDoTema(tema)) { faltou.push(...siglas); console.log(`::warning::${tema.slug}: ${siglas.join(" e ")} de fora. ${onde} ${p ? "usa a regra antiga" : "ainda não tem este tema"}: publique de novo por lá.`); }
    else {
      // O repositório pode guardar também uma parte do TJSC ou do STJ, que nesta montagem já foi contada aqui: só entra o tribunal que mora lá.
      const linhas = p.linhas.filter(([t]) => siglas.includes(t));
      partes.push({ ...p, linhas, total: linhas.reduce((n, l) => n + l[6], 0), docs: p.docs.filter((d) => siglas.includes(d.tribunal)), lidos: p.lidos?.filter((u) => siglas.includes(u.split("-")[0])) });
    }
  }
  return { partes, faltou: [...new Set(faltou)] };
}

// o peso das palavras muda quando a base cresce, e um acórdão já lido pode cair logo abaixo do corte da busca:
// o que falta é procurado pelo trecho citado dele. Continua valendo o filtro do tema, logo abaixo.
async function acharLidos(b, tema, notas, tribunais, achados) {
  for (const [uid, x] of Object.entries(notas ?? {})) {
    if (achados.has(uid) || !tribunais.includes(uid.split("-")[0]) || !x.trecho) continue;
    const r = await b.buscar(x.trecho.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim(), { tribunais: [uid.split("-")[0]], filtros: tema.filtros ?? {}, sinonimos: "temas" });
    const d = (await r.pagina(0, 100)).find((y) => y.uid === uid); if (d) achados.set(uid, { d, pos: 1e6 + achados.size });
  }
}
export function abrirIndice(onde) {
  if (!/^https?:/.test(onde)) return new Buscador(fonteLocal(onde));
  return Object.assign(new Buscador(fonteWeb(onde, 5000)), { web: true });
}
// Os filtros dos temas foram escritos com um corte que tomava "art. 1.022" pelo item 1 e parava ali. Passar por esse corte ou pelo
// certo basta: com o título inteiro entra o que ficava de fora, e nada do que já foi lido e conferido sai.
const corteAntigo = (e) => { const m = /\s(?:1\s?[.\-–)º]|[Ii]\s?[.\-–)]|CASO EM EXAME|Caso em exame)\s?/.exec(e.slice(0, 1500)); return m && m.index > 25 ? m.index : Math.min(300, e.length); };
export function tituloServe(ementa, noTitulo, fora) {
  const serve = (n) => { const cab = limpo(ementa.slice(0, n)); return (!noTitulo || noTitulo.test(cab)) && !fora?.test(cab); };
  const novo = fimDoTitulo(ementa), antigo = corteAntigo(ementa);
  return serve(novo) || (antigo !== novo && serve(antigo));
}
export async function acharTema(b, tema, notas) {
  // "tambem" traz outras formas de pedir o mesmo assunto; vale a melhor posição de cada acórdão
  const achados = new Map(), cob = await b.cobertura(); let consulta;
  // lendo o site no ar, os tribunais do resumo vêm inteiros, com as partes de todos os repositórios
  const tribunais = doTema(tema, cob.tribunais.filter((x) => (b.web ? !outroEstado(x.sigla) : !deFora(x).length)).map((x) => x.sigla));
  if (!tribunais.length) return { docs: [], consulta: null };
  for (const q of [tema.pesquisa, ...(tema.tambem ?? [])]) {
    const r = await b.buscar(q, { tribunais, filtros: tema.filtros ?? {}, sinonimos: "temas" }); consulta ??= r.consulta;
    if (r.ampliada) { console.log(`  ${tema.slug}: "${q}" só achou por aproximação; não usada`); continue; }
    for (let i = 0; i < r.total; i += 400) (await r.pagina(i, 400)).forEach((d, j) => { const a = achados.get(d.uid); if (!a) achados.set(d.uid, { d, pos: i + j }); else a.pos = Math.min(a.pos, i + j); });
  }
  await acharLidos(b, tema, notas, tribunais, achados);
  const todos = [...achados.values()].sort((a, c) => a.pos - c.pos || (a.d.uid < c.d.uid ? -1 : 1)).map((x) => x.d);
  const noTitulo = re(tema.noTitulo), noTexto = re(tema.noTexto), fora = re(tema.foraDoTitulo), recortes = tema.recortes.map((x) => re(x.regra));
  const vistos = new Set(), docs = [];
  for (const d of todos) {
    // no TST, um acórdão trata de vários assuntos: valem só o trecho, o resultado e o recurso do assunto deste tema
    const a = d.tribunal === "TST" ? doAssunto(d.processo.split(" ")[0], d.ementa, noTitulo, fora, tema.partes) : null;
    if (d.tribunal === "TST" && !a) continue;
    const t = limpo(a?.texto ?? d.ementa);
    if ((noTexto && !noTexto.test(t)) || (!a && !tituloServe(d.ementa, noTitulo, fora))) continue;
    d.classeProc = d.processo.replace(/ (?:[\d.\-/]+|em segredo de justiça)$/, "");
    // Só vale o que a ementa diz. Deduzir pelo resultado ("negou e manteve a prisão, logo foi a defesa") só funciona
    // para quem perdeu e faz o percentual de negados de cada lado parecer maior do que é.
    if (a) { d.quem = a.quem; d.resultado = a.resultado ?? d.resultado; d.assunto = a.texto; }
    else if (tema.penal || PENAL.has(tema.area)) d.quem = quemCriminal(d.classeProc, d.ementa);
    else d.quem = tema.habeas && /^(HC|RHC|Habeas Corpus.*)$/.test(d.classeProc) ? tema.habeas : quemCivel(d.classeProc, d.ementa, tema.partes);
    d.mascara = recortes.reduce((m, x, i) => m | (x.test(t) ? 1 << i : 0), 0);
    const id = emSegredo(d) ? d.uid : d.processo;   // sem número, não dá para saber se é o mesmo processo
    d.repetido = vistos.has(id); vistos.add(id);
    docs.push(d);
  }
  return { docs, consulta };
}

const BARRADO = /896, ?§ ?1[.ºo°]*-?a|sumulas? (?:n[.º°o]* ?)?(?:126|422|297|296|337|23)\b|transcricao (?:do|integral|insuficiente|de trecho)|desfundamentad|prequestionament/;
// No TSE, metade dos recursos cai numa súmula sobre reexame de provas ou falta de impugnação: a ementa quase não fala do assunto.
const BARRADO_TSE = /^(?=.*(?:reexame|ausencia de impugnacao|(?:nao|falta de) impugna|nao infirmad|dialeticidade|intempestiv|prequestionament|reiteracao de argumentos|omissao\W+(?:inexist|nao)|sumulas?[^.]{0,30}\b2[4678]\b))/;
// 40 a 100 acórdãos para ler: os mais relevantes, reforço dos que aceitaram e os mais novos
export function escolherLeitura(docs, n = 60) {
  const unicos = docs.filter((d) => !d.repetido), sel = new Map(), por = (l, k) => { for (const d of l) { if (sel.size >= k) break; sel.set(d.uid, d); } };
  // no TST, a maioria é agravo barrado por motivo processual, que não responde à pergunta: primeiro quem uniformiza
  // (SDI-1 e Pleno), depois os recursos de revista que julgaram a questão, dos dois lados, e os mais novos deles
  if (unicos.some((d) => d.tribunal === "TST")) {
    const merito = unicos.filter((d) => /^(?:E-|Emb-|IRR|IncJ|RR|ARR|RRAg)/.test(d.processo) && !BARRADO.test(limpo(d.assunto ?? d.ementa))), deu = (d) => ["aceitou", "em_parte"].includes(d.resultado);
    por(merito.filter((d) => /^(?:Subseção I |Tribunal Pleno)/.test(d.orgao)), Math.round(n * 0.15));
    por(merito.filter(deu), Math.round(n * 0.45)); por(merito.filter((d) => ["negou", "nao_conheceu"].includes(d.resultado)), Math.round(n * 0.75));
    por([...merito].sort((a, b) => (a.julgado < b.julgado ? 1 : -1)), Math.round(n * 0.95)); por(unicos, n);
    return [...sel.values()];
  }
  // os mais relevantes de cada tribunal, um de cada por vez: o que um tribunal julga não representa o outro
  const barrado = (d) => ["TSE", "TRESC"].includes(d.tribunal) && BARRADO_TSE.test(limpo(d.ementa.slice(0, 500)));
  unicos.sort((a, b) => barrado(a) - barrado(b));
  const filas = Object.values(Object.groupBy(unicos, (d) => d.tribunal)), vez = [];
  for (let i = 0; i < n; i++) for (const f of filas) if (f[i]) vez.push(f[i]);
  por(vez, Math.round(n * 0.65));
  por(unicos.filter((d) => ["aceitou", "em_parte"].includes(d.resultado)), Math.round(n * 0.87));
  por([...unicos].sort((a, b) => barrado(a) - barrado(b) || (a.julgado < b.julgado ? 1 : -1)), n);
  por(unicos, n);
  return [...sel.values()];
}

export function precedentesDoTema(tema, prec) {
  const s = (tema.sumulas ?? []).map((n) => prec.sumulas.find((x) => x.numero === n)).filter(Boolean).map((x) => ({ nome: `Súmula ${x.numero} do STJ`, texto: x.texto, julgado: x.julgado, situacao: x.cancelada ? "Cancelada" : "", link: x.link }));
  const t = (tema.temas ?? []).map((n) => prec.temas.find((x) => x.tipo === "Tema" && x.numero === n)).filter(Boolean).map((x) => ({ nome: x.relevancia ? `Tema ${x.numero} do STJ (relevância)` : `Tema repetitivo ${x.numero} do STJ`, texto: x.tese || x.questao, semTese: !x.tese, falta: !!x.porPublicar, julgado: x.julgado, ...(!x.tese && { desde: x.afetado || "", suspende: x.suspende ?? "", ordem: x.ordem ?? "" }), situacao: x.porPublicar ? "Já julgado; a tese ainda não foi publicada" : x.situacao, link: x.link }));
  return [...oficiais(tema, prec).map((x) => ({ nome: nomeOficial(x), texto: x.tese || x.questao, semTese: !x.tese, falta: jaJulgado(x), situacao: x.situacao && NOME_TST[x.tipo] && x.tipo !== "IRR" ? x.situacao : x.tese ? "" : jaJulgado(x) ? "A lista oficial diz “mérito julgado”, mas ainda não traz a tese" : "Ainda sem decisão final", link: x.link })), ...s, ...t];
}
// Quadro "Outras orientações": o que não é decisão de tribunal. `enunciados` no tema traz os números de cadastro da base do CJF.
// O cancelado ou sem redação em vigor não entra: a montagem para, para alguém tirar do tema.
export function orientacoesDoTema(tema, cjf, outras = {}) {
  const doCjf = (tema.enunciados ?? []).map((id) => {
    const x = cjf.itens[id]; if (!x) throw new Error(`${tema.slug}: enunciado de cadastro ${id} não está na lista do CJF`);
    if (!x.texto || /^\W*(?:cancelad|revogad|prejudicad)/i.test(x.texto)) throw new Error(`${tema.slug}: enunciado de cadastro ${id} não vale mais`);
    return { nome: `Enunciado ${x.numero} da ${x.jornada} do CJF`, texto: x.texto, link: cjf.fonte + id };
  });
  return doCjf.concat(Object.entries(tema.orientacoes ?? {}).flatMap(([f, l]) => l.map((n) => {
    const d = outras[f], x = d?.itens[n]; if (!x?.texto) throw new Error(`${tema.slug}: ${f} ${n} não está em coleta/orientacoes.json ou não vale mais`);
    return { nome: d.nome.replace("{}", n), texto: x.texto, link: d.link };
  })));
}
export const fontesDoQuadro = (tema, cjf, outras) => [...(tema.enunciados?.length ? [["Conselho da Justiça Federal", cjf.atualizado]] : []), ...Object.keys(tema.orientacoes ?? {}).map((f) => [outras[f].de, outras[f].atualizado])];
// Só o que já vale: a pesquisa mostra a tese ou a súmula que fala de tudo o que a pessoa escreveu.
export const tesesFixadas = (lista) => [...new Map(lista.flatMap(({ slug, precedentes }) => precedentes.filter((x) => !x.semTese && !x.falta && !/cancelad/i.test(x.situacao ?? "")).map((x) => [x.nome, { nome: x.nome, texto: x.texto.slice(0, 900), link: x.link, slug }]))).values()];
// o STF julga e a tese demora a entrar na lista oficial; nesse meio-tempo os tribunais já aplicam a decisão
const jaJulgado = (x) => !x.tese && /m[ée]rito julgado|ac[óo]rd[ãa]o publicado/i.test(x.situacao ?? "");
const NOME_STF = { RG: (n) => `Tema ${n} do STF (repercussão geral)`, SV: (n) => `Súmula Vinculante ${n} do STF`, ADI: (n) => `ADI ${n} do STF` };
const NOME_TST = { IRR: (n) => `Tema ${n} do TST (recurso repetitivo)`, SUM: (n) => `Súmula ${n} do TST`, OJ1: (n) => `OJ ${n} da SDI-1 do TST`, OJT: (n) => `OJ transitória ${n} da SDI-1 do TST`, OJ2: (n) => `OJ ${n} da SDI-2 do TST`, OJC: (n) => `OJ ${n} da SDC do TST`, OJP: (n) => `OJ ${n} do Pleno do TST` };
export const nomeOficial = (x) => (NOME_STF[x.tipo] ?? NOME_TST[x.tipo])(x.numero);
const listados = (corte, nomes, lista) => Object.entries(nomes ?? {}).flatMap(([tipo, l]) => l.map((n) => {
  const x = lista.find((y) => y.tipo === tipo && y.numero === n); if (!x) throw new Error(`${tipo} ${n} do ${corte} não está na lista oficial`); return x; }));
// do STF e do TST, na ordem escrita no tema; o que foi cancelado vai para o fim
const oficiais = (tema, prec) => [...listados("STF", tema.stf, prec.stf), ...listados("TST", tema.tst, prec.tst ?? []).sort((a, b) => !!a.cancelada - !!b.cancelada)];
const estado = (x) => (x.cancelada ? "cancelada" : x.tese ? (/cancelad/i.test(x.situacao ?? "") && x.tipo !== "IRR" ? "com item cancelado" : "com tese") : jaJulgado(x) ? "julgado, tese fora da lista" : "sem tese");
// "Aguardando a publicação do acórdão" ocupa o lugar da tese, mas não é tese: quando a verdadeira sair, o tema precisa ser relido
export const semAguardando = (temas) => temas.map((x) => (/^\W*aguardando/i.test(x.tese ?? "") ? { ...x, tese: "", porPublicar: true } : x));
export const lerPrecedentes = () => { const [p, f, t] = ["STJ", "STF", "TST"].map((x) => ler(path.join(process.env.PRECEDENTES_LOCAL ?? "dados/precedentes", x + ".json"))); return { ...p, temas: semAguardando(p.temas), stf: f.itens, tst: t.itens, sumulasTST: t.sumulas, cjf: JSON.parse(fs.readFileSync(new URL("../coleta/enunciados_cjf.json", import.meta.url))), outras: JSON.parse(fs.readFileSync(new URL("../coleta/orientacoes.json", import.meta.url))), atualizado: [p.atualizado, f.atualizado].sort()[0], listas: { STJ: p.atualizado, STF: f.atualizado, TST: t.atualizado } }; };
// tudo o que é oficial e fala do assunto; serve para avisar quando surgir algo novo
export function vigiados(tema, prec) {
  const v = re(tema.vigiar), r = {};
  for (const x of oficiais(tema, prec)) r[nomeOficial(x)] = estado(x);
  if (!v) return r;
  // tema do TST: a lista vigiada é a dele, não a do STJ
  if (tema.tribunais?.includes("TST")) { for (const x of prec.tst) if (v.test(limpo(`${x.titulo} ${x.questao} ${x.tese}`))) r[nomeOficial(x)] = estado(x); return r; }
  for (const x of prec.sumulas) if (v.test(limpo(x.texto)) || tema.sumulas?.includes(x.numero)) r[`Súmula ${x.numero}`] = x.cancelada ? "cancelada" : "vigente";
  for (const x of prec.temas) if (x.tipo === "Tema" && (v.test(limpo(`${x.questao} ${x.tese}`)) || tema.temas?.includes(x.numero))) r[`Tema ${x.numero}`] = x.tese ? `com tese (${x.julgado})` : x.porPublicar ? "julgado, tese por publicar" : "sem tese";
  return r;
}
// agravo interno e embargos de declaração são negados quase sempre; uma base que traz mais deles baixa a média
const INTERNO = /^(?:(?:AgRg|AgInt|EDcl)\b|(?:Ag|AgR|ED|EDCiv)-)/, NO_TITULO = /embargos (?:de declara|declarat)|agravos? (?:interno|regimental)/;
const interno = (d) => INTERNO.test(d.processo ?? "") || NO_TITULO.test(limpo((d.ementa ?? "").slice(0, 160)));
export function retrato(docs, tema, prec, partes = []) {
  const tribunais = {}, internos = {}, soma = (t, r, n, onde = tribunais) => { const x = (onde[t] ??= { total: 0, placar: {} }); x.total += n; x.placar[r] = (x.placar[r] ?? 0) + n; };
  for (const d of docs) soma(d.tribunal, d.resultado, 1, interno(d) ? internos : tribunais);
  for (const p of partes) for (const [t, , , r, , , n] of p.linhas) soma(t, r, n);
  return { ate: docs.reduce((m, d) => (d.julgado > m ? d.julgado : m), ""), tribunais, internos, precedentes: vigiados(tema, prec) };
}
// O que saiu de oficial depois do resumo, em palavras: é o único aviso de mudança que aparece na página.
export function novidades(antes, tema, prec) {
  if (!antes) return [];
  return Object.entries(vigiados(tema, prec)).filter(([k, v]) => antes.precedentes[k] !== v).flatMap(([k, v]) => {
    const nome = /STF|TST/.test(k) ? k : `${k} do STJ`, fem = /^(?:S[úu]mula|ADI|OJ)/.test(k), era = antes.precedentes[k], julgado = /^julgado/.test(v);
    if (v === "cancelada") return era ? [`a ${nome} foi cancelada`] : [];
    if (!era) return [`${fem ? "nova" : "novo"} ${nome}${v === "sem tese" ? ", ainda sem decisão" : julgado ? ", já julgado, com a tese por publicar" : ""}`];
    if (julgado) return [`o ${nome} foi julgado, mas a tese ainda não foi publicada`];
    return [`${fem ? "a" : "o"} ${nome} foi ${/^com tese/.test(v) && !/^com tese/.test(era) ? "decidid" : "atualizad"}${fem ? "a" : "o"}`];
  });
}
// Um tema só é refeito se surgir súmula ou repetitivo, ou se o resultado mudar claramente. Cada tribunal é comparado com ele
// mesmo, só no tipo de recurso que ele mais julga no tema (no STJ, em geral, agravos internos; no TJSC, apelações), e pela data
// do julgamento: acórdão antigo que entra porque a coleta cresceu muda a média sem que o tribunal tenha mudado.
// As partes guardadas nos repositórios de dados só trazem o ano e por isso não entram nesta conta.
// Esta lista sai no registro da montagem, para quem cuida do site; a mudança de percentual não aparece na página.
export function mudancas(antes, docs, tema, prec) {
  if (!antes) return [];
  const m = novidades(antes, tema, prec), p100 = (x) => Math.round(x * 100), aceitos = (l) => l.filter((d) => ["aceitou", "em_parte"].includes(d.resultado)).length / l.length;
  for (const [t, l] of Object.entries(Object.groupBy(docs, (d) => d.tribunal))) {
    if (outroEstado(t) || !(antes.tribunais[t] || antes.internos?.[t])) continue; // o resumo do alto da página não fala dele
    const { true: internos = [], false: outros = [] } = Object.groupBy(l, interno), maior = internos.length > outros.length ? internos : outros;
    const velhos = maior.filter((d) => d.julgado <= antes.ate), novos = maior.filter((d) => d.julgado > antes.ate); if (novos.length < 50 || velhos.length < 50) continue;
    const era = aceitos(velhos), agora = aceitos(novos);
    if (Math.abs(agora - era) >= 0.1) m.push(`no ${t}, os ${maior === internos ? "agravos internos e embargos" : "recursos"} aceitos passaram de ${p100(era)}% para ${p100(agora)}% nos ${novos.length.toLocaleString("pt-BR")} acórdãos julgados depois de ${dataBr(antes.ate)}`);
  }
  return m;
}

// O que a página do tema precisa de um conjunto de acórdãos: as contas (uma linha por combinação) e os que aparecem na lista.
export function contarParte(docs, tema, n, { recentes: novos = RECENTES, porRecorte = POR_RECORTE } = {}) {
  const linhas = new Map(), tribunais = [...new Set(docs.map((d) => d.tribunal))];
  for (const d of docs) if (n?.notas[d.uid]) d.nota = n.notas[d.uid];
  // A leitura corrige a regra nas contas, mas não acrescenta: a amostra lida tem reforço dos que aceitaram e mudaria o percentual.
  for (const d of docs) { d.conta = d.quem && d.nota ? d.nota.quem ?? null : d.quem; if (d.nota) d.quem = d.nota.quem ?? null; const c = JSON.stringify([d.tribunal, d.orgao, d.julgado.slice(0, 4), d.resultado, d.conta ?? "", d.mascara]); linhas.set(c, (linhas.get(c) ?? 0) + 1); }
  const sel = new Map(), por = (l) => l.forEach((d) => sel.set(d.uid, d)), unicos = docs.filter((d) => !d.repetido);
  por(docs.filter((d) => d.nota)); if (!n) por(unicos.slice(0, 40));
  const recentes = [...unicos].sort((a, c) => (a.julgado < c.julgado ? 1 : -1)); por(recentes.slice(0, novos));
  // cada tribunal aparece na lista, mesmo que seus acórdãos sejam mais antigos que os do STJ
  if (tribunais.length > 1 || novos < RECENTES) for (const t of tribunais) { por(unicos.filter((d) => d.tribunal === t).slice(0, 12)); por(recentes.filter((d) => d.tribunal === t).slice(0, 6)); }
  tema.recortes.forEach((_, i) => { const l = unicos.filter((d) => d.mascara & (1 << i)); por(l.slice(0, porRecorte)); por([...l].sort((a, c) => (a.julgado < c.julgado ? 1 : -1)).slice(0, porRecorte)); });
  const ordem = new Map(docs.map((d, i) => [d.uid, i])), daBase = docs.filter((d) => !outroEstado(d.tribunal)), datas = (daBase.length ? daBase : docs).map((d) => d.julgado).sort();
  return { total: docs.length, de: datas[0], ate: datas.at(-1), linhas: [...linhas].map(([k, v]) => [...JSON.parse(k), v]),
    docs: [...sel.values()].sort((a, c) => ordem.get(a.uid) - ordem.get(c.uid)).map((d) => ({ uid: d.uid, tribunal: d.tribunal, processo: d.processo, orgao: d.orgao, relator: d.relator, julgado: d.julgado, publicado: d.publicado, ...(d.soPublicacao && { soPublicacao: true }), materia: d.materia, resultado: d.resultado, decisao: d.decisao, ementa: d.ementa, link: d.link, quem: d.quem ?? "", m: d.mascara, nota: d.nota && { texto: d.nota.nota, lado: d.nota.lado, trecho: d.nota.trecho } })) };
}
// Junta o que foi contado aqui e nos repositórios de dados. Total e placar são do STJ e do estado de base; os outros estados ficam só no cubo. Na lista, um acórdão de cada parte por vez, na ordem de cada uma.
export function juntarPartes(partes) {
  const cheias = partes.filter((p) => p.total), daBase = cheias.filter((p) => p.linhas.some(([t]) => !outroEstado(t))), dim = { tribunal: [], orgao: [], ano: [], resultado: [], quem: [] }, cubo = [], placar = {}, contas = {}, docs = [];
  const ix = (k, v) => { const i = dim[k].indexOf(v); return i < 0 ? dim[k].push(v) - 1 : i; };
  for (const p of cheias) for (const [t, o, a, x, q, m, n] of p.linhas) {
    cubo.push([ix("tribunal", t), ix("orgao", o), ix("ano", a), ix("resultado", x), ix("quem", q), m, n]); if (outroEstado(t)) continue;
    placar[x] = (placar[x] ?? 0) + n; const c = (contas[q || "não identificado"] ??= { total: 0, negou: 0 }); c.total += n; if (x === "negou") c.negou += n;
  }
  for (let i = 0; cheias.some((p) => i < p.docs.length); i++) for (const p of cheias) if (p.docs[i]) docs.push(p.docs[i]);
  return { total: Object.values(placar).reduce((s, n) => s + n, 0), de: daBase.map((p) => p.de).sort()[0], ate: daBase.map((p) => p.ate).sort().at(-1), dim, cubo, placar, contas, docs };
}

// O resumo do alto é do STJ e do estado de base; o de cada outro estado diz quantos acórdãos dele foram lidos e só vai se os números dele também forem.
// A ementa do TRT-12 quase nunca diz quem recorreu: ele não entra na conta que decide se o tema mostra esse quadro.
export function poucoDeQuem({ dim, cubo }) {
  const soma = (l) => l.reduce((s, x) => s + x[6], 0), semTRT = cubo.filter(([t]) => dim.tribunal[t] !== "TRT12"), l = semTRT.length ? semTRT : cubo;
  return soma(l.filter((x) => dim.quem[x[4]])) < soma(l) / 3;
}
export function textoDaPagina({ resumo: { estados, ...resumo }, feito, notas }, tribunais) {
  const de = Object.keys(notas).map((u) => u.split("-")[0]), base = de.filter((t) => !outroEstado(t));
  return { ...resumo, feito, lidos: base.length, de: [...new Set(base)], estados: Object.fromEntries(Object.entries(estados ?? {}).filter(([t]) => tribunais.includes(t)).map(([t, e]) => [t, { ...e, lidos: de.filter((x) => x === t).length }])) };
}

async function principal() {
  const args = process.argv.slice(2), temas = ler("temas/temas.json"), prec = args[0] === "--partes" ? null : lerPrecedentes(), b = abrirIndice(PUB);
  const notasDe = (tema) => { const arq = `temas/notas/${tema.slug}.json`; return fs.existsSync(arq) ? ler(arq) : null; };
  if (args[0] === "--ler") {
    fs.mkdirSync("dados/leitura", { recursive: true });
    const tema = temas.find((t) => t.slug === args[1]), nota = notasDe(tema), depois = args[2] === "novos" ? nota.retrato.ate : "";
    let { docs } = depois ? await acharTema(b, { ...tema, filtros: { ...tema.filtros, de: depois } }) : await acharTema(b, tema, nota?.notas); if (depois) docs = docs.filter((d) => d.julgado > depois);
    // com um tribunal no fim, separa só os dele que ainda não foram lidos (para completar a comparação entre tribunais)
    const lidos = (args[3] && nota?.notas) || {}, l = depois ? docs : escolherLeitura(docs.filter((d) => !args[3] || (d.tribunal === args[3] && !lidos[d.uid])), +(args[2] ?? 60));
    fs.writeFileSync(`dados/leitura/${tema.slug}.json`, "[\n" + l.map((d) => JSON.stringify({ uid: d.uid, processo: d.processo, orgao: d.orgao, julgado: d.julgado, decisao: d.decisao, ...(d.assunto ? { resultadoDoAssunto: d.resultado } : {}), ementa: d.assunto && d.ementa.length > 4000 ? d.assunto : d.ementa })).join(",\n") + "\n]\n");
    console.log(`${tema.slug}: ${docs.length} acórdãos ${depois ? `julgados depois de ${dataBr(depois)}` : "no tema"}, ${l.length} para ler, ${l.reduce((s, d) => s + d.ementa.length, 0)} letras`); return;
  }
  if (b.web) throw new Error("O endereço do site só serve para --ler: a montagem precisa do índice em disco");
  fs.mkdirSync(SAIDA, { recursive: true });
  const cob = await b.cobertura(), indice = [], teses = [], avisos = [], gravar = (slug, x) => { const f = path.join(SAIDA, `${slug}.json`); fs.writeFileSync(f, JSON.stringify(x)); return `${(fs.statSync(f).size / 1e3).toFixed(0)} KB`; };
  if (args[0] === "--partes") {
    for (const tema of temas) if (doTema(tema, cob.tribunais.map((x) => x.sigla)).length) {
      const n = notasDe(tema), { docs, consulta } = await acharTema(b, tema, n?.notas), p = contarParte(docs, tema, n, { recentes: 6, porRecorte: 2 });
      console.log(`${tema.slug}: ${p.total} acórdãos | ${gravar(tema.slug, { regra: regraDoTema(tema), lidos: Object.keys(n?.notas ?? {}), consulta, ...p })}`);
    }
    return;
  }
  const incremental = args[0] === "--atualizar", selecionados = incremental ? new Set(args.slice(1)) : null;
  const antigos = incremental ? new Map(ler(path.join(SAIDA, "indice.json")).temas.map((t) => [t.slug, t])) : null;
  if (incremental) for (const slug of selecionados) if (!temas.some((t) => t.slug === slug)) throw new Error("Tema inexistente: " + slug);
  for (const tema of temas) {
    if (incremental && !selecionados.has(tema.slug)) {
      const antigo = antigos.get(tema.slug);
      if (antigo) {
        const detalhe = ler(path.join(SAIDA, tema.slug + ".json"));
        if (detalhe.slug !== tema.slug || detalhe.total !== antigo.total) throw new Error("Catálogo anterior inconsistente: " + tema.slug);
        indice.push(antigo); teses.push({ slug: tema.slug, precedentes: detalhe.precedentes });
      }
      continue;
    }
    if (!incremental && args.length && !args.includes(tema.slug)) continue;
    const n = notasDe(tema), { docs, consulta } = await acharTema(b, tema, n?.notas), { partes, faltou } = await partesDeFora(cob, tema);
    if (incremental && faltou.some((t) => !outroEstado(t))) throw new Error(tema.slug + ": faltam partes essenciais (" + faltou.join(", ") + ")");
    if (incompleto(faltou, partes)) { console.log(`${tema.slug}: fora do site até ${faltou.join(" e ")} publicar a parte dele`); continue; }
    const mudou = mudancas(n?.retrato, docs, tema, prec); if (mudou.length) avisos.push(`${tema.titulo}: ${mudou.join("; ")}`);
    const J = juntarPartes([contarParte(docs, tema, n), ...partes]), { contas } = J, quemPoucos = poucoDeQuem(J), quem = {};
    if (!quemPoucos) for (const [k, v] of Object.entries(contas)) if (k !== "não identificado") quem[k] = v;
    const base = { slug: tema.slug, titulo: tema.titulo, area: tema.area, pergunta: tema.pergunta, assuntos: tema.recortes.map((x) => x.nome), pesquisa: tema.pesquisa, total: J.total, de: J.de, ate: J.ate, resumo: !!n, placar: J.placar, nomes: tema.nomes ?? null, leis: tema.leis ?? [], relacao: n?.resumo.tribunais?.relacao ?? null };
    const texto = n ? textoDaPagina(n, J.dim.tribunal) : null, estados = Object.fromEntries(Object.entries(texto?.estados ?? {}).map(([s, e]) => [s, e.relacao]));
    const tam = gravar(tema.slug, { ...base, filtros: tema.filtros ?? {}, atualizado: cob.tribunais.map((t) => t.atualizado).sort().at(-1),
      avisos: cob.tribunais.filter((t) => t.aviso && J.dim.tribunal.includes(t.sigla)).map((t) => `${t.sigla}: ${t.aviso}`), lados: tema.lados, semComparacao: tema.semComparacao ?? null, quemPoucos, recortes: tema.recortes.map((x) => x.nome), dim: J.dim, cubo: J.cubo,
      precedentes: precedentesDoTema(tema, prec), precedentesEm: soTST(tema) ? prec.sumulasTST : prec.atualizado, orientacoes: orientacoesDoTema(tema, prec.cjf, prec.outras), orientacoesDe: fontesDoQuadro(tema, prec.cjf, prec.outras), consulta: consulta ?? partes[0]?.consulta, texto, mudou: novidades(n?.retrato, tema, prec), docs: J.docs });
    teses.push({ slug: tema.slug, precedentes: precedentesDoTema(tema, prec) });
    indice.push({ ...base, tribunais: J.dim.tribunal, estados, quem, busca: `${tema.apelidos ?? ""}, ${tema.recortes.map((x) => x.nome).join(", ")}` });
    console.log(`${tema.slug}: ${J.total} acórdãos | ${Object.entries(contas).map(([k, v]) => `${k} ${v.total}`).join(", ")} | recortes ${tema.recortes.map((_, i) => J.cubo.reduce((s, c) => s + (c[5] & (1 << i) ? c[6] : 0), 0))} | ${tam}`);
  }
  if (incremental) {
    const publicados = new Set(indice.map((t) => t.slug));
    for (const slug of antigos.keys()) if (!publicados.has(slug)) fs.rmSync(path.join(SAIDA, slug + ".json"), { force: true });
  }
  if (!args.length || incremental) fs.writeFileSync(path.join(SAIDA, "indice.json"), JSON.stringify({ temas: indice, fontesSHA256: assinaturaTemas() })), fs.writeFileSync(path.join(SAIDA, "teses.json"), JSON.stringify({ teses: tesesFixadas(teses) })), gravar("a-decidir", { em: prec.listas, itens: aDecidir(temas, prec) });
  if (avisos.length) console.log("\nPRECISAM SER REFEITOS\n" + avisos.join("\n"));
}
if (process.argv[1]?.endsWith("temas.mjs")) await principal();
