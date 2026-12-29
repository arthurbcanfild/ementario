// Motor local de recomendação de decisões relacionadas (sem IA externa, APIs pagas ou embeddings).
// Combina artigos de lei em comum, súmulas/temas em comum, precedentes citados em comum,
// similaridade textual (reaproveitando o motor BM25 existente), matéria, classe, tribunal e período.
import { tokens, fimDoTitulo } from "./texto.js";
import { extrairLegislacao, formatarLegislacao } from "./legislacao.js";
import { extrairCitacoes, identidadeDoProcesso } from "./citacoes.js";

// Dispositivos excessivamente genéricos recebem peso reduzido para evitar recomendações superficiais.
const ARTIGOS_GENERICOS = new Set([
  "CF:5", "CF:37", "CF:93", "CPC:85", "CPC:489", "CPC:1022", "CPC:1021", "CPC:373",
  "CPC1973:535", "CPC1973:20", "CPP:619", "CPP:386",
]);

// Termos processuais genéricos que não identificam o tema material da decisão.
const GENERICAS = new Set(
  "recurso apelacao agravo embargos declaracao interno regimental instrumento especial extraordinario acordao decisao sentenca ementa processo judicial autos pedido pleito merito preliminar direito civil penal processo constitucional administrativo tributario provimento desprovimento negado provido conhecido recurso voto relator ministro desembargador camara turma tribunal justica estado uniao autor reu parte recorrente recorrido agravante agravado embargante embargado apelante apelado lei artigo inciso paragrafo sumula tema jurisprudencia precedente caso exame tese julgamento"
    .split(" ")
    .map((p) => tokens(p)[0]?.t)
    .filter(Boolean)
);

function anoDe(d) {
  const m = /^(\d{4})/.exec(String(d?.julgado ?? d?.publicado ?? ""));
  return m ? Number(m[1]) : 0;
}

function bonitoTermo(t) {
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

// Extrai o perfil de sinais de uma decisão (artigos, súmulas/temas, precedentes citados e termos salientes).
export function perfilDaDecisao(doc) {
  const ementa = String(doc?.ementa ?? "");
  const legRefs = extrairLegislacao(ementa, { incluirDiplomasSoltos: false });
  const artigos = new Set();
  const subdivisoes = new Set();
  for (const r of legRefs) {
    if (!r.artigo) continue;
    const base = `${r.diploma}:${r.artigo}`;
    artigos.add(base);
    if (r.id !== base) subdivisoes.add(r.id);
  }

  const proprioId = identidadeDoProcesso(doc) ?? "";
  const cits = extrairCitacoes(ementa, { proprioProcessoId: proprioId, proprioTribunal: doc?.tribunal ?? "" });
  const sumulasTemas = new Map();
  const precedentes = new Map();
  for (const c of cits) {
    if (c.tipo === "sumula" || c.tipo === "sumula_vinculante" || c.tipo === "tema") sumulasTemas.set(c.id, c.rotulo);
    else if (c.tipo === "processo") precedentes.set(c.id, c.rotulo);
  }

  const corte = fimDoTitulo(ementa);
  const pesoTermos = new Map();
  const formaTermo = new Map();
  for (const k of tokens(ementa)) {
    if (k.vazia || k.t.length < 4 || /^\d+$/.test(k.t) || GENERICAS.has(k.t)) continue;
    const w = k.i < corte ? 2.5 : 1;
    pesoTermos.set(k.t, (pesoTermos.get(k.t) ?? 0) + w);
    if (!formaTermo.has(k.t)) formaTermo.set(k.t, ementa.slice(k.i, k.f).toLowerCase());
  }
  const termosSalientes = [...pesoTermos.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([t]) => t);

  return {
    proprioId,
    artigos,
    subdivisoes,
    sumulasTemas,
    precedentes,
    termosSet: new Set(termosSalientes),
    termosSalientes,
    formaTermo,
    materia: doc?.materia ?? "",
    classe: doc?.classe ?? "",
    tribunal: doc?.tribunal ?? "",
    ano: anoDe(doc),
  };
}

// Calcula a pontuação multi-sinal de semelhança entre `origem` e `candidato` + motivos legíveis.
// Não usa popularidade (quantidade de citações) como critério de ordenação.
export function pontuarSemelhanca(origemDoc, candidatoDoc, perfilOrigem = perfilDaDecisao(origemDoc)) {
  if (!candidatoDoc || candidatoDoc.uid === origemDoc?.uid) return null;
  const cand = perfilDaDecisao(candidatoDoc);
  // Evita sugerir outro acórdão do mesmíssimo processo (ex.: EDcl do próprio REsp)
  if (perfilOrigem.proprioId && cand.proprioId && perfilOrigem.proprioId === cand.proprioId) return null;

  let pontos = 0;
  const motivos = [];
  const sinaisSubstantivos = { leg: 0, st: 0, prec: 0, texto: 0 };

  // 1) Subdivisões e artigos de lei em comum
  const subComuns = [...perfilOrigem.subdivisoes].filter((id) => cand.subdivisoes.has(id));
  const artComuns = [...perfilOrigem.artigos].filter((id) => cand.artigos.has(id));
  const artMostrados = new Set();
  for (const id of subComuns) {
    const base = id.split(":").slice(0, 2).join(":");
    pontos += ARTIGOS_GENERICOS.has(base) ? 1.5 : 4.5;
    sinaisSubstantivos.leg++;
    artMostrados.add(base);
    if (motivos.length < 3) motivos.push(formatarLegislacao(id, { curto: true }));
  }
  for (const id of artComuns) {
    if (artMostrados.has(id)) continue;
    const generico = ARTIGOS_GENERICOS.has(id);
    pontos += generico ? 0.9 : 3.2;
    sinaisSubstantivos.leg++;
    if (!generico && motivos.length < 3) motivos.push(formatarLegislacao(id, { curto: true }));
  }

  // 2) Súmulas e temas em comum
  for (const [id, rotulo] of perfilOrigem.sumulasTemas) {
    if (!cand.sumulasTemas.has(id)) continue;
    pontos += id.startsWith("TEMA:") ? 4.2 : 3.4;
    sinaisSubstantivos.st++;
    if (motivos.length < 3) motivos.push(rotulo);
  }

  // 3) Precedentes citados em comum (acoplamento bibliográfico)
  let precComuns = 0;
  for (const [id, rotulo] of perfilOrigem.precedentes) {
    if (!cand.precedentes.has(id)) continue;
    precComuns++;
    pontos += 2.6;
    sinaisSubstantivos.prec++;
    if (precComuns === 1 && motivos.length < 3) motivos.push(`Cita ${rotulo}`);
  }

  // 4) Similaridade temática / textual (Jaccard ponderado nos termos salientes + BM25 se disponível)
  const termosComuns = perfilOrigem.termosSalientes.filter((t) => cand.termosSet.has(t));
  const uniao = new Set([...perfilOrigem.termosSet, ...cand.termosSet]).size || 1;
  const jaccard = termosComuns.length / uniao;
  if (termosComuns.length >= 2) {
    pontos += Math.min(4.5, termosComuns.length * 0.75 + jaccard * 5);
    sinaisSubstantivos.texto = termosComuns.length;
    if (motivos.length < 3) {
      const destaque = termosComuns.slice(0, 2).map((t) => perfilOrigem.formaTermo.get(t) ?? t).join(" · ");
      motivos.push(bonitoTermo(destaque));
    }
  }

  // Exige ao menos algum sinal substantivo (não recomenda só por ter mesma matéria ou tribunal)
  if (sinaisSubstantivos.leg + sinaisSubstantivos.st + sinaisSubstantivos.prec === 0 && sinaisSubstantivos.texto < 2) {
    return null;
  }

  // 5) Sinais complementares de matéria, classe, tribunal e proximidade temporal
  if (perfilOrigem.materia && cand.materia === perfilOrigem.materia && perfilOrigem.materia !== "Não informado") {
    pontos += 0.9;
    if (motivos.length < 2) motivos.push(perfilOrigem.materia);
  }
  if (perfilOrigem.classe && cand.classe === perfilOrigem.classe && perfilOrigem.classe !== "Não informado") {
    pontos += 0.35;
  }
  if (perfilOrigem.tribunal && cand.tribunal === perfilOrigem.tribunal) {
    pontos += 0.25;
  }
  if (perfilOrigem.ano && cand.ano) {
    const diff = Math.abs(perfilOrigem.ano - cand.ano);
    if (diff <= 1) pontos += 0.3;
    else if (diff <= 3) pontos += 0.15;
  }

  // Pequeno ajuste pela pontuação BM25 retornada pelo buscador, sem deixar dominar os sinais jurídicos
  if (typeof candidatoDoc.pontos === "number" && candidatoDoc.pontos > 0) {
    pontos += Math.min(1.5, Math.log1p(candidatoDoc.pontos) * 0.45);
  }

  return {
    doc: candidatoDoc,
    pontos: Number(pontos.toFixed(3)),
    motivos: motivos.slice(0, 3),
  };
}

// Busca candidatos leves reaproveitando o motor BM25 e índices invertidos existentes (sem varrer a base)
// e devolve as melhores decisões relacionadas com explicação dos motivos.
export async function recomendarRelacionadas(doc, buscador, { limite = 5, tribunais = [] } = {}) {
  if (!doc || !buscador) return [];
  const perfil = perfilDaDecisao(doc);
  const escopo = tribunais.length ? tribunais : (doc.tribunal ? [doc.tribunal] : []);
  const consultas = [];

  // Consulta 1: termos salientes do título/ementa (reaproveita BM25)
  const termosConsulta = perfil.termosSalientes
    .slice(0, 5)
    .map((t) => perfil.formaTermo.get(t) ?? t)
    .join(" ");
  if (termosConsulta) {
    consultas.push(buscador.buscar(termosConsulta, { tribunais: escopo }).then((r) => r.pagina(0, 18)).catch(() => []));
  }

  // Consulta 2: artigo específico principal (não genérico) ou súmula/tema principal
  const artPrincipal = [...perfil.subdivisoes, ...perfil.artigos].find((id) => !ARTIGOS_GENERICOS.has(id.split(":").slice(0, 2).join(":")));
  if (artPrincipal) {
    consultas.push(buscador.buscar("", { tribunais: escopo, filtros: { legislacao: [artPrincipal] } }).then((r) => r.pagina(0, 15)).catch(() => []));
  } else {
    const stPrincipal = [...perfil.sumulasTemas.values()][0];
    if (stPrincipal) {
      consultas.push(buscador.buscar(stPrincipal, { tribunais: escopo }).then((r) => r.pagina(0, 15)).catch(() => []));
    }
  }

  if (!consultas.length) return [];
  const lotes = await Promise.all(consultas);
  const candidatos = new Map();
  for (const lote of lotes) {
    for (const c of lote) {
      if (c?.uid && c.uid !== doc.uid && !candidatos.has(c.uid)) candidatos.set(c.uid, c);
    }
  }

  const ranqueados = [];
  for (const cand of candidatos.values()) {
    const r = pontuarSemelhanca(doc, cand, perfil);
    if (r) ranqueados.push(r);
  }
  ranqueados.sort((a, b) => b.pontos - a.pontos || String(b.doc.julgado ?? "").localeCompare(String(a.doc.julgado ?? "")));
  return ranqueados.slice(0, limite);
}
