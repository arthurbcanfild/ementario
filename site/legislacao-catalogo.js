// Catálogo de jurisprudência por legislação (modo "Por legislação" em Temas).
// Carrega `dados/legislacao.json` sob demanda e usa a base real para listar diplomas,
// artigos mais citados, evolução temporal, artigos frequentemente citados juntos e decisões.
import { esc, num } from "./formatar.js";
import { semAcento } from "./nucleo/texto.js";
import { diplomaPorId, formatarLegislacao } from "./nucleo/legislacao.js";

const normal = (s) => semAcento(String(s ?? "")).replace(/\s+/g, " ").trim();

export function filtrarCatalogoLegislacao(catalogo, texto = "") {
  const diplomas = catalogo?.diplomas ?? [];
  const q = normal(texto);
  if (!q) return diplomas;
  const termos = q.split(/[^a-z0-9]+/).filter(Boolean);
  const saida = [];
  for (const d of diplomas) {
    const cab = normal(`${d.codigo} ${d.sigla} ${d.nome} ${d.lei}`);
    const bateDiploma = termos.every((t) => cab.includes(t));
    const artigos = (d.artigos ?? []).filter((a) => {
      const alvo = normal(`${a.id} ${a.rotulo} ${cab}`);
      return termos.every((t) => alvo.includes(t));
    });
    if (bateDiploma) saida.push(d);
    else if (artigos.length) saida.push({ ...d, artigos });
  }
  return saida;
}

export function htmlEvolucaoAnual(anosObj = {}) {
  const pares = Object.entries(anosObj)
    .filter(([a, n]) => /^\d{4}$/.test(a) && Number(n) > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  if (!pares.length) return '<p class="nota">Sem série anual disponível para este dispositivo.</p>';
  const max = Math.max(...pares.map(([, n]) => n), 1);
  return `<div class="leg-evolucao" role="list" aria-label="Evolução anual de decisões">${pares.map(([ano, n]) => {
    const pct = Math.max(6, Math.round((n / max) * 100));
    return `<div class="leg-ano" role="listitem"><span class="leg-ano-rotulo">${esc(ano)}</span><span class="leg-ano-barra" aria-hidden="true"><i style="width:${pct}%"></i></span><small>${num(n)}</small></div>`;
  }).join("")}</div>`;
}

export function htmlListaDiplomas(diplomas, { aberto = "", filtro = "" } = {}) {
  if (!diplomas.length) return '<p class="nota">Nenhum diploma ou artigo corresponde ao filtro.</p>';
  return `<div class="leg-arvore">${diplomas.map((d) => {
    const info = diplomaPorId(d.codigo) ?? d;
    const expandido = Boolean(filtro || aberto === d.codigo);
    const artigos = d.artigos ?? [], limite = filtro ? 40 : 12;
    const item = a => `<li><a href="?modo=legislacao&ref=${encodeURIComponent(a.id)}" data-leg-ref="${esc(a.id)}"><span>${esc(a.rotulo || formatarLegislacao(a.id, { curto: true }))}</span><small>${num(a.n)} ${a.n === 1 ? "decisão" : "decisões"}</small></a></li>`;
    return `<details class="leg-diploma" data-diploma="${esc(d.codigo)}"${expandido ? " open" : ""}>
      <summary>
        <span class="leg-dip-nome"><b>${esc(d.nome || info.nome)}</b>${d.revogada ? ' <span class="selo-leg">Revogada</span>' : ""}${d.lei && d.lei !== d.nome ? ` <small>${esc(d.lei)}</small>` : ""}</span>
        <span class="leg-dip-conta">${num(d.n)} ${d.n === 1 ? "decisão" : "decisões"}</span>
      </summary>
      ${d.redacao ? `<p class="nota leg-redacao">${esc(d.redacao)}${d.url ? ` <a href="${esc(d.url)}" target="_blank" rel="noopener">Texto oficial (Planalto)</a>` : ""}</p>` : ""}
      ${artigos.length
        ? `<ul class="leg-artigos">${artigos.slice(0, limite).map(item).join("")}</ul>${artigos.length > limite ? `<template data-artigos-extras>${artigos.slice(limite).map(item).join("")}</template><button class="botao texto leg-ver-todos" type="button" data-ver-artigos data-total="${artigos.length}" aria-expanded="false">Ver todos os ${num(artigos.length)} artigos</button>` : ""}`
        : `<p class="nota">Sem artigos detalhados neste recorte. <a href="./?leg=${encodeURIComponent(d.codigo)}">Ver todas as decisões</a></p>`}
    </details>`;
  }).join("")}</div>`;
}

export function enderecoArtigo(id, { tribunal, de, ate, ordem }, siglas) {
  const u = new URLSearchParams({ leg: id });
  for (const t of tribunal ? [tribunal] : siglas) u.append("t", t);
  if (de) u.set("de", de);
  if (ate) u.set("ate", ate);
  if (["recentes", "citacoes"].includes(ordem)) u.set("ordem", ordem);
  return "./?" + u;
}

export function htmlDetalheArtigo(artigo, diploma, { tribunal = "", de = "", ate = "", ordem = "relevancia" } = {}) {
  const info = diplomaPorId(diploma?.codigo ?? artigo.id) ?? diploma ?? {};
  const titulo = formatarLegislacao(artigo.id);
  const tribunais = Object.entries(artigo.tribunais ?? {}).sort((a, b) => b[1] - a[1]);
  const urlBusca = enderecoArtigo(artigo.id, { tribunal, de, ate, ordem }, Object.keys(artigo.tribunais ?? {}));

  return `<article class="leg-detalhe" data-leg-detalhe="${esc(artigo.id)}">
    <div class="leg-detalhe-topo">
      <div>
        <h2>${esc(titulo)}</h2>
        <p class="nota">${artigo.n == null ? "Contagem fora do catálogo" : num(artigo.n) + (artigo.n === 1 ? " decisão indexada na base" : " decisões indexadas na base")}${info.lei ? ` · ${esc(info.lei)}` : ""}${info.url ? ` · <a href="${esc(info.url)}" target="_blank" rel="noopener">Texto oficial (Planalto)</a>` : ""}</p>
      </div>
      <a id="legPesquisaCompleta" class="botao cheio" href="${esc(urlBusca)}">Abrir na pesquisa completa</a>
    </div>
    ${info.redacao ? `<details class="ajuda-contextual"><summary aria-label="Sobre a redação vigente deste dispositivo">? Redação e vigência</summary><p class="nota">${esc(info.redacao)}</p></details>` : ""}
    <div class="leg-controles">
      ${tribunais.length ? `<label>Tribunal<select id="legTribunal"><option value="">Todos${artigo.n == null ? "" : " (" + num(artigo.n) + ")"}</option>${tribunais.map(([s, n]) => `<option value="${esc(s)}"${tribunal === s ? " selected" : ""}>${esc(s)} (${num(n)})</option>`).join("")}</select></label>` : ""}
      <label>De<input type="date" id="legDe" value="${esc(de)}"></label>
      <label>Até<input type="date" id="legAte" value="${esc(ate)}"></label>
      <label>Ordem<select id="legOrdem">
        <option value="relevancia"${ordem === "relevancia" ? " selected" : ""}>Principais</option>
        <option value="recentes"${ordem === "recentes" ? " selected" : ""}>Mais recentes</option>
        <option value="citacoes"${ordem === "citacoes" ? " selected" : ""}>Mais citados</option>
      </select></label>
    </div>
    ${artigo.n != null ? `<details class="leg-secao"><summary>Evolução anual na base</summary>${htmlEvolucaoAnual(artigo.anos)}</details>` : ""}
    ${artigo.co?.length ? `<details class="leg-secao">
      <summary>Artigos citados em conjunto</summary>
      <div class="leg-co">${artigo.co.map((c) => `<a class="leg-chip" href="?modo=legislacao&ref=${encodeURIComponent(c.id)}" data-leg-ref="${esc(c.id)}">${esc(c.rotulo)} <small>${num(c.n)}</small></a><a class="leg-chip-comb" href="./?leg=${encodeURIComponent(artigo.id)}&leg=${encodeURIComponent(c.id)}" title="Pesquisar os dois dispositivos juntos">+</a>`).join("")}</div>
    </details>` : ""}
    <section class="leg-secao">
      <h3>Decisões correspondentes</h3>
      <div id="legDecisoes"><p class="nota">Carregando decisões…</p></div>
    </section>
  </article>`;
}
