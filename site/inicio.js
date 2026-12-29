// Mesmo HTML da página inicial antes e depois do JavaScript: a montagem não precisa baixar a busca.
import { num, dataBr, esc } from "./formatar.js";

export function htmlInicio(temas, ts) {
  const total = ts.reduce((s, t) => s + t.n, 0);
  const contas = [
    ["calculadora.html", "Saldo da sentença"],
    ["pensao.html", "Pensão atrasada"],
    ["juros.html", "Juros do contrato e a média"],
    ["dano-moral.html", "Dano moral no TJSC"],
    ["prazos.html", "Prazos processuais"],
    ["execucao-penal.html", "Execução penal e prescrição"]
  ];
  const areas = [
    ["Civil", '<path d="M4 8h24M16 4v22M9 28h14M7 8 2 20h10L7 8Zm18 0-5 12h10L25 8ZM2 20q5 7 10 0m8 0q5 7 10 0"/>'],
    ["Criminal", '<g transform="rotate(40 16 16)"><rect x="6" y="4" width="14" height="13" rx="1"/><path d="M8 2h10M8 19h10M20 9h10v3H20M10 5v11"/></g><path d="M3 29h15M5 26h11"/>'],
    ["Trabalhista", '<rect x="2.5" y="9" width="27" height="19" rx="3"/><path d="M10 9V6q0-2 2-2h8q2 0 2 2v3M3 15q13 6 26 0M16 17v4"/>'],
    ["Consumidor", '<path d="M6 10h20l2 17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2L6 10ZM11 14V8a5 5 0 0 1 10 0v6"/>']
  ];
  const pastas = areas.map(([area, desenho]) => {
    const n = temas.filter((t) => t.area === area).length;
    return n ? `<a class="pasta-area" href="entendimentos.html?area=${encodeURIComponent(area)}" data-area="${esc(area)}">
      <svg width="34" height="34" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${desenho}</svg>
      <b>${esc(area)}</b><span>${n} ${n === 1 ? "tema" : "temas"}</span>
    </a>` : "";
  }).join("");
  return (pastas ? `<section aria-labelledby="porArea">
    <div class="linha-areas"><h2 id="porArea" class="secao">Temas por área</h2>
      <a href="entendimentos.html">Ver todas as áreas</a></div>
    <div class="pastas-area">${pastas}</div>
  </section>` : "") + `
  <section class="ferramentas">
    <h2 class="secao">Ferramentas</h2>
    <div>
      <details><summary>Calculadoras</summary>
        ${contas.map(([url, nome]) => `<a href="${url}">${nome}</a>`).join("")}
      </details>
      <a href="peticoes.html">Modelos de petição</a>
      <a href="sumulas.html">Súmulas, teses e enunciados</a>
      <a href="a-decidir.html">Julgamentos pendentes</a>
      <a href="ia.html">Pesquisar com Claude, ChatGPT ou Antigravity</a>
    </div>
  </section>
  <p class="nota da-base"><a href="cobertura.html">${num(total)} acórdãos</a> · Base atualizada em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}</p>`;
}
