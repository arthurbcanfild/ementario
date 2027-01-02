// Seção expansível "Decisões parecidas e citadas" do leitor de acórdãos:
// 1. Referências citadas (dispositivos legais, súmulas/temas e precedentes com ligação confirmada ou busca aproximada)
// 2. Citações recebidas (diferenciando acórdão vs processo e tribunal processado vs não processado)
// 3. Decisões parecidas, separadas pelo que aconteceu com o recurso, com o que há em comum
import { esc, num, dataBr, processoBr, siglaBr } from "./formatar.js";
import { RESULTADOS } from "./config.js";
import { extrairLegislacao } from "./nucleo/legislacao.js";
import { extrairCitacoes } from "./nucleo/citacoes.js";

export function htmlSecaoRelacionadaVazia() {
  return `<details class="jur-relacionada" data-jur-relacionada>
    <summary>Decisões parecidas e citadas</summary>
    <div class="jur-rel-corpo" data-jur-rel-corpo><p class="nota">Procurando…</p></div>
  </details>`;
}

export function htmlReferenciasCitadas(dispositivos, sumulasTemas, precedentesResolvidos) {
  const blocos = [];
  if (dispositivos.length) {
    blocos.push(`<div class="jur-rel-grupo"><h4>Dispositivos legais</h4><div class="leg-co">${dispositivos.map((r) =>
      `<a class="leg-chip" href="./?leg=${encodeURIComponent(r.id)}" data-leg-ir="${esc(r.id)}">${esc(r.rotulo)}</a>`
    ).join("")}</div></div>`);
  }
  if (sumulasTemas.length) {
    blocos.push(`<div class="jur-rel-grupo"><h4>Súmulas e temas</h4><div class="leg-co">${sumulasTemas.map((c) =>
      `<a class="leg-chip" href="./?q=${encodeURIComponent(c.rotulo)}">${esc(c.rotulo)}</a>`
    ).join("")}</div></div>`);
  }
  if (precedentesResolvidos.length) {
    blocos.push(`<div class="jur-rel-grupo"><h4>Precedentes citados na ementa</h4><ul class="jur-rel-lista">${precedentesResolvidos.map((p) => {
      if (p.confirmado) {
        const [parte, d, uid, trib, proc, julgado] = p.alvo;
        return `<li><div><b>${esc(p.rotulo)}</b><small>${esc(trib)} · ${esc(processoBr(proc))}${julgado ? ` · ${dataBr(julgado)}` : ""} · Ligação confirmada na base</small></div><button type="button" class="botao leve" data-abrir-rel="${esc(parte)}:${d}" data-uid-rel="${esc(uid)}">Ler ementa</button></li>`;
      }
      return `<li><div><b>${esc(p.rotulo)}</b><small>Busca aproximada pelo número (ligação não confirmada no grafo)</small></div><a class="botao texto" href="./?q=${encodeURIComponent(p.numero)}">Buscar número</a></li>`;
    }).join("")}</ul></div>`);
  }
  if (!blocos.length) return '<p class="nota">Nenhuma referência legislativa, súmula, tema ou precedente identificado nesta ementa.</p>';
  return blocos.join("");
}

export function htmlCitacoesRecebidas(rec) {
  if (!rec || !rec.processado) {
    return '<p class="nota">Os dados de citações internas ainda não foram processados para este tribunal.</p>';
  }
  if (!rec.n) {
    return `<p class="nota">Nenhuma decisão ${rec.parcial ? "da parte processada da base" : "desta base"} menciona este julgado ou processo até o momento.</p>`;
  }
  const avisoEscopo = rec.escopo === "processo"
    ? `Este processo possui ${num(rec.decisoes)} acórdãos na base. As ${num(rec.n)} ${rec.n === 1 ? "referência encontrada diz respeito" : "referências encontradas dizem respeito"} ao processo, e não necessariamente a esta decisão específica.`
    : `Citado em ${num(rec.n)} ${rec.n === 1 ? "decisão" : "decisões"} desta base.`;
  const lista = (rec.citantes ?? []).map(([parte, d, uid, trib, proc, julgado, resultado]) => {
    const resNome = RESULTADOS[resultado]?.nome ?? "";
    return `<li><div><b>${esc(trib)} · ${esc(processoBr(proc))}</b><small>${[julgado && dataBr(julgado), resNome].filter(Boolean).join(" · ")}</small></div><button type="button" class="botao leve" data-abrir-rel="${esc(parte)}:${d}" data-uid-rel="${esc(uid)}">Ler ementa</button></li>`;
  }).join("");
  return `<p class="nota">${esc(avisoEscopo)}${rec.parcial ? " A contagem cobre apenas as partes já processadas." : ""}${rec.citantes?.length < rec.n ? ` Mostrando as ${rec.citantes.length} mais recentes.` : ""}</p>
    <details class="ajuda-contextual"><summary aria-label="Sobre a contagem de citações">? Sobre esta contagem</summary><p class="nota">A quantidade de citações reflete apenas as menções identificadas nas ementas desta base e não indica força vinculante, vigência ou superação do entendimento.</p></details>
    ${lista ? `<ul class="jur-rel-lista">${lista}</ul>` : ""}`;
}

// Os dois lados do recurso em abas com a contagem: quem vê o aceito já sabe que existe o negado.
// O que não teve lado (não conhecido) só ganha aba se houver. O número em data-abrir-rec segue a ordem de LADOS.
export const LADOS = [["aceitou", "Recurso aceito"], ["negou", "Recurso negado"], ["outros", "Outros"]];
const SEM = { aceitou: "Nenhuma decisão parecida com recurso aceito.", negou: "Nenhuma decisão parecida com recurso negado." };
export const EXPLICA_LADOS = "Aceito ou negado é o recurso, não a causa: se o banco recorreu e perdeu, está em Recurso negado.";
export function htmlLados(lados, htmlLista) {
  const abas = LADOS.filter(([k]) => k !== "outros" || lados[k]?.length), aberta = abas.find(([k]) => lados[k]?.length)?.[0] ?? "aceitou";
  return `<div class="lados-recurso"><div class="lados-abas" role="group" aria-label="Resultado do recurso">${abas.map(([k, nome]) =>
    `<button type="button" data-lado="${k}" aria-pressed="${k === aberta}">${nome} <small>${lados[k]?.length ?? 0}</small></button>`).join("")}</div>
    ${abas.map(([k]) => `<div data-painel-lado="${k}"${k === aberta ? "" : " hidden"}>${k === "outros" ? '<p class="nota">O tribunal não analisou o recurso, ou o resultado não está claro na ementa.</p>' : ""}${lados[k]?.length ? htmlLista(lados[k], k) : `<p class="nota">${SEM[k]}</p>`}</div>`).join("")}</div>`;
}
// Toque na aba: devolve true quando era com ela
export function trocarLado(e) {
  const b = e.target.closest?.("[data-lado]"); if (!b) return false;
  const caixa = b.closest(".lados-recurso");
  for (const x of caixa.querySelectorAll("[data-lado]")) x.setAttribute("aria-pressed", x === b);
  for (const x of caixa.querySelectorAll("[data-painel-lado]")) x.hidden = x.dataset.painelLado !== b.dataset.lado;
  return true;
}
export const emComum = (motivos) => (motivos.length ? `<p class="jur-rel-motivos">Em comum: ${esc(motivos.join(", "))}</p>` : "");
const comecoDaEmenta = (e) => { const t = String(e ?? "").replace(/\s+/g, " ").trim(); return t.length <= 170 ? t : `${t.slice(0, 170).replace(/\s+\S*$/, "")}…`; };
export function htmlRecomendacoes(lados) {
  let idx = 0;
  if (!LADOS.some(([k]) => lados?.[k]?.length)) return '<p class="nota">Nenhuma decisão parecida nos tribunais escolhidos.</p>';
  return `<p class="nota">${EXPLICA_LADOS}</p>${htmlLados(lados, (lista) => `<ul class="jur-rel-lista">${lista.map(({ doc, motivos }) =>
    `<li><div><b>${esc(siglaBr(doc.tribunal))}, ${esc(processoBr(doc.processo))}</b>
      <small>${[doc.julgado && dataBr(doc.julgado), doc.resultado === "em_parte" && RESULTADOS.em_parte.nome, doc.orgao].filter(Boolean).map(esc).join(", ")}</small>
      <span class="jur-rel-ementa">${esc(comecoDaEmenta(doc.ementa))}</span>${emComum(motivos)}</div>
      <button type="button" class="botao leve" data-abrir-rec="${idx++}">Ler ementa</button></li>`).join("")}</ul>`)}`;
}

// Carrega sob demanda todo o conteúdo da seção "Decisões parecidas e citadas" para um acórdão aberto.
export async function carregarJurisprudenciaRelacionada(doc, buscador, { tribunais = [] } = {}) {
  const dispositivos = extrairLegislacao(doc.ementa, { incluirDiplomasSoltos: false }).slice(0, 12);
  const cits = extrairCitacoes(doc.ementa, { proprioTribunal: doc.tribunal ?? "" });
  const sumulasTemas = cits.filter((c) => c.tipo === "sumula" || c.tipo === "sumula_vinculante" || c.tipo === "tema").slice(0, 10);
  const procs = cits.filter((c) => c.tipo === "processo").slice(0, 10);

  const [precedentesResolvidos, recebidas, parecidas] = await Promise.all([
    Promise.all(procs.map(async (p) => {
      const entry = buscador ? await buscador.grafoCitacoes(p.id).catch(() => null) : null;
      if (entry?.alvos?.length) return { ...p, confirmado: true, alvo: entry.alvos[0] };
      return { ...p, confirmado: false };
    })),
    buscador ? buscador.citacoesRecebidas(doc).catch(() => ({ processado: false })) : { processado: false },
    // a tabela de palavras só é baixada aqui, quando alguém abre a seção
    buscador ? import("./nucleo/recomendacoes.js").then((m) => m.decisoesParecidas(doc, buscador, { limite: 4, tribunais })).catch(() => ({})) : {},
  ]);

  const html = `
    <section class="jur-rel-bloco"><h3>Decisões parecidas</h3>${htmlRecomendacoes(parecidas)}</section>
    <section class="jur-rel-bloco"><h3>O que esta decisão cita</h3>${htmlReferenciasCitadas(dispositivos, sumulasTemas, precedentesResolvidos)}</section>
    <section class="jur-rel-bloco"><h3>Quem cita esta decisão</h3>${htmlCitacoesRecebidas(recebidas)}</section>`;
  const recomendadas = LADOS.flatMap(([k]) => parecidas[k] ?? []);
  return { html, recomendadas, recebidas, dispositivos, sumulasTemas, precedentesResolvidos };
}
