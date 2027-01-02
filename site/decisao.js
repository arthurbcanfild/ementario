// A decisão aberta: quem julgou e quando de um lado; resumo, tese e ementa do outro. No celular, um embaixo do outro.
import { esc, dataBr, processoBr, siglaBr, soEmenta, emSegredo, paginaTema } from "./formatar.js";
import { nomeRelator } from "./nucleo/citar.js"; import { donoDoRecurso } from "./nucleo/quem.js"; import { RESULTADOS } from "./config.js";
import { PODE_ENVIAR, ementaInteira, marcar, seloCitacoes, seloDesfecho, seloLegislacao, tarjaDe, tesesDaEmenta } from "./pecas.js";
import { destaquesPessoais, naPasta } from "./guardados.js";

const TESE_MAX = 1500, DECISAO_CURTA = 120; // acima disso, a marca "tese de julgamento" estava no meio do texto, e não no fim
export function htmlTese(texto, marcas = []) {
  const l = tesesDaEmenta(texto); if (!l.length || l.reduce((n, [a, b]) => n + b - a, 0) > TESE_MAX) return "";
  const t = l.map(([a, b]) => marcar(texto, marcas, a, b));
  return `<section class="decisao-tese"><h4>Tese de julgamento</h4>${t.length > 1 ? `<ol>${t.map((x) => `<li>${x}</li>`).join("")}</ol>` : `<p>${t[0]}</p>`}</section>`;
}
// O resumo vem depois, num arquivo à parte. Decisão que ninguém leu para um tema fica sem ele.
export const htmlResumo = (lista) => lista.length ? `<h4>Em resumo</h4>${lista.map(([texto, slug, titulo]) => `<p>${esc(texto)}</p><p class="decisao-de">Escrito para o tema <a href="${paginaTema(esc(slug))}">${esc(titulo)}</a></p>`).join("")}` : "";

export function decisaoAberta(d, marcas, i, { comparar = "", consulta = null, filtrosLeg = {}, depois = "" } = {}) {
  const quem = donoDoRecurso(d), R = RESULTADOS[d.resultado] ?? RESULTADOS.nao_identificado, tem = naPasta(d.uid), proc = processoBr(d.processo), m = /^(.*?) ?([\d.\-/]+)$/.exec(proc);
  const votacao = (d.decisao ?? "").replace(/\.$/, "").replace(/^./, (c) => c.toUpperCase()), curta = votacao.length <= DECISAO_CURTA;
  const linhas = [["Relatoria", d.relator && esc(nomeRelator(d))], ["Órgão", d.orgao && esc(d.orgao)], [d.soPublicacao ? "Publicação" : "Julgamento", esc(dataBr(d.julgado))],
    ["Publicação", d.publicado && !d.soPublicacao && esc(dataBr(d.publicado))], ["Área", d.materia && esc(d.materia)], ["Decisão", curta && votacao && esc(votacao)],
    ["Fonte", `<a href="${esc(d.link)}" target="_blank" rel="noopener">${soEmenta(d) ? "Pesquisar" : "Abrir"} no ${esc(siglaBr(d.tribunal))}</a>`]].filter((x) => x[1]);
  const ato = (a, nome, mais = "") => `<button type="button" data-a="${a}"${mais}>${nome}</button>`, janela = ' aria-haspopup="dialog"';
  return `<article class="decisao" data-i="${esc(i)}">
    <div class="decisao-ficha"><div class="decisao-fixa">
      <p class="desfecho"><span class="sigla">${esc(siglaBr(d.tribunal))}</span><span class="tarja" style="background:${R.cor};color:var(--r-texto-${["aceitou", "negou", "nao_conheceu"].includes(d.resultado) ? "forte" : "suave"})">${esc(tarjaDe(d, quem))}</span></p>
      <h3>${m ? `${esc(m[1])} <span class="junto">${esc(m[2])}</span>` : esc(proc)}</h3>
      <dl>${linhas.map(([n, v]) => `<div><dt>${n}</dt><dd>${v}</dd></div>`).join("")}</dl>
      ${soEmenta(d) ? `<p class="nota">${emSegredo(d) ? "Processo em segredo de justiça: o tribunal publica só a ementa, e aqui o número e o link não aparecem. Para conferir, pesquise um trecho da ementa no site dele." : "O tribunal publica só a ementa deste processo. Para conferir, pesquise o número no site dele."}</p>` : ""}
      ${seloDesfecho(d, quem)}${seloLegislacao(d, consulta, filtrosLeg)}${seloCitacoes(d)}
      <div class="decisao-atos">
        <button class="botao cheio" type="button" data-a="ementa" title="Copia a ementa com a citação">Copiar</button>
        <button class="botao pasta" type="button" data-a="guardar" data-uid="${esc(d.uid)}" aria-pressed="${tem}" title="${tem ? "Retirar da Minha pasta" : "Guardar em Minha pasta"}">${tem ? "Salvo" : "Guardar"}</button>
        <button class="botao leve" type="button" data-a="mais" aria-expanded="false" aria-controls="maisDaDecisao">Mais</button>
      </div>
      <div class="decisao-mais" id="maisDaDecisao" hidden>${ato("citar", "Copiar só a citação")}${ato("abnt", "Copiar em ABNT")}${ato("destacar", "Destacar trecho", janela)}${ato("caderno", "Adicionar ao caderno", janela)}${comparar}${PODE_ENVIAR ? ato("enviar", "Enviar") : ""}</div>
    </div></div>
    <div class="decisao-texto">
      <section class="decisao-resumo" hidden></section>${htmlTese(d.ementa, marcas)}
      <h4>Ementa</h4>
      <div class="ementa">${ementaInteira(d.ementa, marcas, destaquesPessoais(d))}</div>${curta ? "" : `
      <h4>Decisão</h4><div class="decisao-dispositivo"><p>${esc(votacao)}.</p></div>`}${depois}
    </div></article>`;
}
