// Seção expansível "Jurisprudência relacionada" do leitor de acórdãos:
// 1. Referências citadas (dispositivos legais, súmulas/temas e precedentes com ligação confirmada ou busca aproximada)
// 2. Citações recebidas (diferenciando acórdão vs processo e tribunal processado vs não processado)
// 3. Decisões relacionadas (recomendações multi-sinal locais com motivos explícitos)
import { esc, num, dataBr, processoBr, siglaBr } from "./formatar.js";
import { RESULTADOS } from "./config.js";
import { extrairLegislacao } from "./nucleo/legislacao.js";
import { extrairCitacoes } from "./nucleo/citacoes.js";
import { recomendarRelacionadas } from "./nucleo/recomendacoes.js";

export function htmlSecaoRelacionadaVazia() {
  return `<details class="jur-relacionada" data-jur-relacionada>
    <summary>Jurisprudência relacionada</summary>
    <div class="jur-rel-corpo" data-jur-rel-corpo><p class="nota">Abra para consultar dispositivos legais, precedentes citados, citações recebidas e decisões relacionadas.</p></div>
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
        return `<li><div><b>${esc(p.rotulo)}</b><small>${esc(trib)} · ${esc(processoBr(proc))}${julgado ? ` · ${dataBr(julgado)}` : ""} · Ligação confirmada na base</small></div><button type="button" class="botao leve" data-abrir-rel="${esc(parte)}:${d}" data-uid-rel="${esc(uid)}">Abrir no leitor</button></li>`;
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
    return `<li><div><b>${esc(trib)} · ${esc(processoBr(proc))}</b><small>${[julgado && dataBr(julgado), resNome].filter(Boolean).join(" · ")}</small></div><button type="button" class="botao leve" data-abrir-rel="${esc(parte)}:${d}" data-uid-rel="${esc(uid)}">Abrir no leitor</button></li>`;
  }).join("");
  return `<p class="nota">${esc(avisoEscopo)}${rec.parcial ? " A contagem cobre apenas as partes já processadas." : ""}${rec.citantes?.length < rec.n ? ` Mostrando as ${rec.citantes.length} mais recentes.` : ""}</p>
    <details class="ajuda-contextual"><summary aria-label="Sobre a contagem de citações">? Sobre esta contagem</summary><p class="nota">A quantidade de citações reflete apenas as menções identificadas nas ementas desta base e não indica força vinculante, vigência ou superação do entendimento.</p></details>
    ${lista ? `<ul class="jur-rel-lista">${lista}</ul>` : ""}`;
}

export function htmlRecomendacoes(itens) {
  if (!itens.length) return '<p class="nota">Nenhuma decisão relacionada encontrada neste recorte.</p>';
  return `<p class="nota">Sugestões baseadas em dispositivos legais, súmulas, precedentes e termos em comum. Decisões relacionadas podem adotar conclusões jurídicas diferentes.</p>
    <ul class="jur-rel-lista">${itens.map(({ doc, motivos }, idx) => {
      const resNome = RESULTADOS[doc.resultado]?.nome ?? "";
      return `<li><div><b>${esc(siglaBr(doc.tribunal))} · ${esc(processoBr(doc.processo))}</b>
        <span class="jur-rel-motivos">Decisão relacionada · ${esc(motivos.join(" · "))}</span>
        <small>${[doc.julgado && dataBr(doc.julgado), resNome, doc.orgao].filter(Boolean).join(" · ")}</small></div>
        <button type="button" class="botao leve" data-abrir-rec="${idx}">Abrir no leitor</button></li>`;
    }).join("")}</ul>`;
}

// Carrega sob demanda todo o conteúdo da seção "Jurisprudência relacionada" para um acórdão aberto.
export async function carregarJurisprudenciaRelacionada(doc, buscador, { tribunais = [] } = {}) {
  const dispositivos = extrairLegislacao(doc.ementa, { incluirDiplomasSoltos: false }).slice(0, 12);
  const cits = extrairCitacoes(doc.ementa, { proprioTribunal: doc.tribunal ?? "" });
  const sumulasTemas = cits.filter((c) => c.tipo === "sumula" || c.tipo === "sumula_vinculante" || c.tipo === "tema").slice(0, 10);
  const procs = cits.filter((c) => c.tipo === "processo").slice(0, 10);

  const [precedentesResolvidos, recebidas, recomendadas] = await Promise.all([
    Promise.all(procs.map(async (p) => {
      const entry = buscador ? await buscador.grafoCitacoes(p.id).catch(() => null) : null;
      if (entry?.alvos?.length) return { ...p, confirmado: true, alvo: entry.alvos[0] };
      return { ...p, confirmado: false };
    })),
    buscador ? buscador.citacoesRecebidas(doc).catch(() => ({ processado: false })) : { processado: false },
    buscador ? recomendarRelacionadas(doc, buscador, { limite: 5, tribunais }).catch(() => []) : [],
  ]);

  const html = `
    <section class="jur-rel-bloco"><h3>Referências citadas</h3>${htmlReferenciasCitadas(dispositivos, sumulasTemas, precedentesResolvidos)}</section>
    <section class="jur-rel-bloco"><h3>Citações recebidas</h3>${htmlCitacoesRecebidas(recebidas)}</section>
    <section class="jur-rel-bloco"><h3>Decisões relacionadas</h3>${htmlRecomendacoes(recomendadas)}</section>`;
  return { html, recomendadas, recebidas, dispositivos, sumulasTemas, precedentesResolvidos };
}
