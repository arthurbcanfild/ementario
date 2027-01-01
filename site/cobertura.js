import { num, dataBr, esc } from "./formatar.js";
import { CONFIG } from "./config.js";
try {
  const c = await (await fetch(CONFIG.dados + "cobertura.json", { cache: "no-cache" })).json();
  const muitos = c.tribunais.length > 4; // com muitos tribunais, a tabela de cada um fica recolhida
  document.getElementById("dentro").innerHTML = c.tribunais.map((t) => {
    const anos = Object.entries(t.anos), max = Math.max(...anos.map((a) => a[1]));
    const mais = `<table><thead><tr><th>Ano</th><th style="width:60%"><span class="so-leitor">Gráfico</span></th><th class="n">Acórdãos</th></tr></thead><tbody>${anos.map(([a, n]) => `<tr><td>${a}</td><td><span class="barra-ano" style="width:${(100 * n) / max}%"></span></td><td class="n">${num(n)}</td></tr>`).join("")}</tbody></table>${t.aviso ? `<p class="nota">Atenção: ${esc(t.aviso)}</p>` : ""}<p class="nota">Fonte: <a href="${esc(t.url)}">${esc(t.fonte)}</a>${t.licenca ? `, licença ${esc(t.licenca)}` : ""}. Atualizado em ${dataBr(t.atualizado)}.</p>`;
    return `<section class="base"><h2>${esc(t.sigla)}<small>${esc(t.nome)}</small></h2><p><b>${num(t.n)} acórdãos</b>, ${t.partes?.some((p) => p.soPublicacao) ? "publicados" : "julgados"} de ${dataBr(t.de)} a ${dataBr(t.ate)}.</p>${muitos ? `<details><summary>Ver por ano e a fonte</summary>${mais}</details>` : mais}</section>`;
  }).join("");
  document.getElementById("fora").innerHTML = `<table><tbody>${c.pendentes.map((p) => `<tr><th scope="row" style="width:38%">${esc(p.sigla)}</th><td>${esc(p.motivo)}</td></tr>`).join("")}</tbody></table>`;
} catch { document.getElementById("dentro").innerHTML = "<p>Não foi possível carregar. Confira sua conexão e recarregue a página.</p>"; }
