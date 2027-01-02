// Decisões parecidas, sem IA: compara o texto pelas palavras e expressões que identificam o caso.
// Palavra que aparece em quase todo acórdão ("recurso", "sentença") quase não conta; palavra rara ("codeshare", "habilitação") conta muito.
// Artigos, súmulas, temas e precedentes em comum somam pontos. Quantidade de citações não entra na conta.
import { tokens, fimDoTitulo } from "./texto.js";
import { extrairLegislacao, formatarLegislacao } from "./legislacao.js";
import { extrairCitacoes, identidadeDoProcesso } from "./citacoes.js";
import { raridade, RARA } from "./raridade.js";

// Dispositivos que aparecem em qualquer assunto: em comum, dizem pouco.
const ARTIGOS_GENERICOS = new Set([
  "CF:5", "CF:37", "CF:93", "CPC:85", "CPC:489", "CPC:932", "CPC:1022", "CPC:1021", "CPC:1026", "CPC:373", "CPC:487", "CPC:485",
  "CPC1973:535", "CPC1973:20", "CPP:619", "CPP:386",
]);
// Frases prontas de julgamento: iguais em ementas de assuntos diferentes.
const FRASES_PRONTAS = [
  /prequestionamento[^.]*\./gi,
  /(?:o )?(?:julgador|magistrado|juiz|[óo]rg[ãa]o julgador)[^.]{0,40}n[ãa]o est[áa][^.]{0,40}obrigad[^.]*\./gi,
  /honor[áa]rios (?:advocat[íi]cios )?recursais[^.]*\./gi,
  /recursos? (?:\S+ ){0,3}(?:conhecid|desprovid|provid|n[ãa]o provid)[^.]*\./gi,
  /(?:dispositivos?|jurisprud[êe]ncia) relevantes? citad[ao]s?:?[\s\S]*$/gi,
  /\bdocumento eletr[ôo]nico[\s\S]*$/gi,
];
const MODELO = new Set("iii viii vii caso exame questao discussao razao decidir dispositiv tese julgament ementa acordao voto relator condao".split(" "));
const RESULTADOS = { aceitou: ["aceitou", "em_parte"], negou: ["negou"], outros: ["nao_conheceu", "outro", "nao_identificado"] };
// Verbo ou advérbio raro não identifica assunto: "exaustivamente", "restringiu", "enfrentando".
const feicao = (p) => (/(?:mente|ndo|[aei]ram|[aei]sse|[aei]ssem|[aei]riam?)$/.test(p) ? 0.3 : /[aei]r$/.test(p) ? 0.6 : 1);

const semFrasesProntas = (texto) => FRASES_PRONTAS.reduce((t, r) => t.replace(r, (m) => " ".repeat(m.length)), String(texto ?? ""));
const normal = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// No texto colado pode haver nome de parte. Palavra com maiúscula no meio da frase e desconhecida da tabela sai da comparação:
// nome de gente não é assunto, e o site não deve procurar por ele.
const pareceNome = (limpo, k) => /^\p{Lu}/u.test(limpo.slice(k.i, k.f)) && raridade(k.t) >= RARA;

// Palavras e pares de palavras vizinhas do texto, cada um com o peso que tem para identificar o assunto
function vetorDe(texto, semNomes = false) {
  const limpo = semFrasesProntas(texto), corte = fimDoTitulo(limpo), conta = new Map(), forma = new Map();
  const soma = (t, p, w, i, f) => { const x = conta.get(t); if (x) { x.n += w; return; } conta.set(t, { n: w, p }); forma.set(t, [i, f]); };
  let antes = null;
  for (const k of tokens(limpo)) {
    if (k.vazia || k.t.length < 3 || /\d/.test(k.t) || MODELO.has(k.t)) { if (!k.vazia) antes = null; continue; }
    if (semNomes && pareceNome(limpo, k)) { antes = null; continue; }
    const r = raridade(k.t) * feicao(normal(limpo.slice(k.i, k.f))), w = k.i < corte ? 1.6 : 1;
    soma(k.t, r, w, k.i, k.f);
    // "não comparecimento", "busca e apreensão": a expressão vale a média das duas palavras
    if (antes && k.p - antes.p <= 2 && !/[.;:]/.test(limpo.slice(antes.f, k.i))) soma(`${antes.t} ${k.t}`, (r + antes.r) / 2, w, antes.i, k.f);
    antes = { t: k.t, p: k.p, r, i: k.i, f: k.f };
  }
  const v = new Map(); let n = 0;
  for (const [t, { n: q, p }] of conta) { const x = (1 + Math.log(q)) * p; if (x > 0) { v.set(t, x); n += x * x; } }
  return { v, n: Math.sqrt(n) || 1, escrita: (t) => limpo.slice(...forma.get(t)).toLowerCase().replace(/\s+/g, " ") };
}

export function perfilDaDecisao(doc) {
  const ementa = String(doc?.ementa ?? ""), artigos = new Set(), subdivisoes = new Set(), sumulasTemas = new Map(), precedentes = new Map();
  for (const r of extrairLegislacao(ementa, { incluirDiplomasSoltos: false })) {
    if (!r.artigo) continue;
    const base = `${r.diploma}:${r.artigo}`; artigos.add(base); if (r.id !== base) subdivisoes.add(r.id);
  }
  const proprioId = identidadeDoProcesso(doc) ?? "";
  for (const c of extrairCitacoes(ementa, { proprioProcessoId: proprioId, proprioTribunal: doc?.tribunal ?? "" })) {
    if (["sumula", "sumula_vinculante", "tema"].includes(c.tipo)) sumulasTemas.set(c.id, c.rotulo); else if (c.tipo === "processo") precedentes.set(c.id, c.rotulo);
  }
  return { proprioId, artigos, subdivisoes, sumulasTemas, precedentes, vetor: vetorDe(ementa, !doc?.uid) };
}

// As palavras que vão ao índice: as de maior peso, na ordem
export function termosDeBusca(perfil, maximo = 15) {
  return [...perfil.vetor.v].filter(([t]) => !t.includes(" ") && raridade(t) > 1).sort((a, b) => b[1] - a[1]).slice(0, maximo)
    .map(([t, x]) => [t, x / raridade(t)]); // a raridade volta a entrar com a contagem real do tribunal
}

// Semelhança de 0 a 1 pelo texto, mais o que há de direito em comum, com os motivos para mostrar na tela
export function pontuarSemelhanca(origemDoc, candidatoDoc, perfilOrigem = perfilDaDecisao(origemDoc)) {
  if (!candidatoDoc || (candidatoDoc.uid && candidatoDoc.uid === origemDoc?.uid)) return null;
  const cand = perfilDaDecisao(candidatoDoc);
  if (perfilOrigem.proprioId && cand.proprioId === perfilOrigem.proprioId) return null; // outro acórdão do mesmo processo
  const a = perfilOrigem.vetor, b = cand.vetor, comuns = [];
  let texto = 0;
  for (const [t, x] of a.v) { const y = b.v.get(t); if (y) { texto += x * y; comuns.push([t, x * y]); } }
  texto /= a.n * b.n;

  const motivos = [], juntos = (k) => [...perfilOrigem[k]].filter((id) => cand[k].has(id));
  let direito = 0;
  const vistos = new Set();
  for (const id of [...juntos("subdivisoes"), ...juntos("artigos")]) {
    const base = id.split(":").slice(0, 2).join(":"); if (vistos.has(base)) continue; vistos.add(base);
    const generico = ARTIGOS_GENERICOS.has(base); direito += generico ? 0.005 : 0.03;
    if (!generico && motivos.length < 2) motivos.push(formatarLegislacao(id, { curto: true }));
  }
  for (const [id, rotulo] of perfilOrigem.sumulasTemas) if (cand.sumulasTemas.has(id)) { direito += 0.04; if (motivos.length < 2) motivos.push(rotulo); }
  for (const [id, rotulo] of perfilOrigem.precedentes) if (cand.precedentes.has(id)) { direito += 0.04; if (motivos.length < 2) motivos.push(`Cita ${rotulo}`); }

  // motivos pelo texto: as expressões que mais pesaram, sem repetir palavra; de preferência duas palavras juntas, que se entendem sozinhas
  const usadas = new Set(), forca = ([t, x]) => x * (t.includes(" ") ? 2.5 : 1);
  for (const [t] of comuns.sort((x, y) => forca(y) - forca(x))) {
    if (motivos.length >= 4) break;
    const ps = t.split(" "); if (ps.some((p) => usadas.has(p) || p.length < 4 || raridade(p) < 1.5)) continue;
    ps.forEach((p) => usadas.add(p)); motivos.push(a.escrita(t));
  }
  const fortes = comuns.filter(([t]) => !t.includes(" ") && raridade(t) >= 2).length;
  if (fortes < 2 && !direito) return null;
  return { doc: candidatoDoc, pontos: Number((texto + Math.min(0.15, direito)).toFixed(4)), motivos };
}

// Ementas repetidas (ações em massa) ocupariam a lista inteira: fica a primeira de cada texto
const digital = (e) => normal(e).replace(/[^a-z]/g, "").slice(0, 400);

// Decisões parecidas com um acórdão da base ou com um texto colado, separadas pelo que aconteceu com o recurso.
export async function decisoesParecidas(doc, buscador, { limite = 4, tribunais = [] } = {}) {
  const vazio = { aceitou: [], negou: [], outros: [] };
  if (!doc?.ementa || !buscador) return vazio;
  const perfil = perfilDaDecisao(doc), termos = termosDeBusca(perfil);
  if (termos.length < 2) return vazio;
  const escopo = tribunais.length ? tribunais : doc.tribunal ? [doc.tribunal] : [];
  const propria = digital(doc.ementa);
  const escolher = async (n) => {
    const achados = await buscador.parecidos(termos, { tribunais: escopo, grupos: RESULTADOS, n }), notas = {}, vistos = new Set();
    for (const [k, docs] of Object.entries(achados)) notas[k] = docs.map((d) => pontuarSemelhanca(doc, d, perfil)).filter(Boolean)
      .sort((a, b) => b.pontos - a.pontos || String(b.doc.julgado ?? "").localeCompare(String(a.doc.julgado ?? "")))
      .filter((x) => { const d = digital(x.doc.ementa), novo = !vistos.has(d); vistos.add(d); x.igual = d === propria; return novo; });
    // a régua é a melhor de texto diferente: uma ementa idêntica, de outro processo, não pode derrubar as demais
    const melhor = Math.max(0, ...Object.values(notas).flat().filter((x) => !x.igual).map((x) => Math.min(x.pontos, 0.7)));
    for (const k of Object.keys(notas)) notas[k] = notas[k].filter((x) => x.pontos >= melhor * 0.45).slice(0, limite).map(({ igual, ...x }) => x);
    return { notas, repetidas: Object.values(achados).some((l, i) => l.length === n && Object.values(notas)[i].length < limite && new Set(l.map((d) => digital(d.ementa))).size < n / 2) };
  };
  let { notas, repetidas } = await escolher(limite * 3);
  if (repetidas) ({ notas } = await escolher(limite * 20)); // ação em massa: as cópias ocuparam a seleção; procura mais fundo, com as listas já baixadas
  return notas;
}
