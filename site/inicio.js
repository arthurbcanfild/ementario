// Mesmo HTML da página inicial antes e depois do JavaScript: a montagem não precisa baixar a busca.
import { num, dataBr, esc } from "./formatar.js";
import { icone } from "./icones.js";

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
  const areas = ["Civil", "Criminal", "Trabalhista", "Consumidor"];
  const pastas = areas.map((area) => {
    const n = temas.filter((t) => t.area === area).length;
    return n ? `<a class="pasta-area" href="entendimentos.html?area=${encodeURIComponent(area)}">
      ${icone(area)}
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
      <a href="varas.html">Como decide cada vara</a>
      <a href="peticoes.html">Modelos de petição</a>
      <a href="sumulas.html">Súmulas, teses e enunciados</a>
      <a href="a-decidir.html">Julgamentos pendentes</a>
      <a href="ia.html">Pesquisar com Claude, ChatGPT ou Antigravity</a>
    </div>
  </section>
  <p class="nota da-base"><a href="cobertura.html">${num(total)} acórdãos</a> · Base atualizada em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}</p>`;
}
