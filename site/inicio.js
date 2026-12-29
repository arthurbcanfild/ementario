// Mesmo HTML da página inicial antes e depois do JavaScript: a montagem não precisa baixar a busca.
import { num, dataBr, esc } from "./formatar.js";
import { icone } from "./icones.js";

// Tamanho e data da base, junto da busca. Milhões com uma casa, sempre para baixo: nunca anuncia mais do que há.
export function htmlNumeros(ts) {
  if (!ts.length) return "";
  const total = ts.reduce((s, t) => s + t.n, 0), mi = Math.floor(total / 1e5) / 10;
  const quanto = mi >= 1 ? `${mi.toLocaleString("pt-BR")} ${mi < 2 ? "milhão" : "milhões"} de acórdãos` : `${num(total)} acórdãos`;
  return `<a href="cobertura.html">${quanto}</a> · ${ts.length} ${ts.length === 1 ? "base" : "bases"} · <span class="junto">atualizado em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}</span>`;
}

export function htmlInicio(temas) {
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
  <section class="convite-ia painel-ui" aria-labelledby="tituloIa">
    <div><h2 id="tituloIa">Pergunte pela sua IA</h2><p>Conte o caso ao Claude ou ao ChatGPT, e a IA pesquisa aqui por você. Sem cadastro no Ementário.</p></div>
    <a class="botao cheio" href="ia.html">Ligar minha IA</a>
  </section>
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
    </div>
  </section>`;
}
