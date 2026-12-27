// O formulário lateral e o diálogo usam o mesmo estado e as mesmas regras.
import { RESULTADOS } from "./config.js";
import { esc, num } from "./formatar.js";
import { listaTribunais, nomeDaEscolha, padroes } from "./pecas.js";

export const CAMPOS = { resultado: "Resultado do recurso", materia: "Matéria", orgao: "Órgão julgador", relator: "Relator", classe: "Classe" };
export const nomeDe = (campo, v) => campo === "resultado" ? RESULTADOS[v]?.nome ?? v : v;
export function htmlFiltros(estado, facetas, tribunais) {
  const f = estado.filtros, abre = sim => sim ? "open" : "";
  const grupo = k => {
    const cont = { ...Object.fromEntries((f[k] ?? []).map(x => [x, 0])), ...facetas[k] };
    const itens = Object.entries(cont).sort((a, b) => b[1] - a[1]);
    return `<div class="filtro"><details ${abre(!!f[k]?.length)}><summary>${CAMPOS[k]}</summary>${itens.length ? `<ul>${itens.map(([v, n]) => `<li><label><input type="checkbox" name="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? "checked" : ""}><span>${esc(nomeDe(k, v))}</span><small>${num(n)}</small></label></li>`).join("")}</ul>` : '<p class="nota">Sem opções para esta pesquisa.</p>'}</details></div>`;
  };
  return `<div class="filtro"><details><summary>Tribunais <span class="escopo-resumo">${esc(nomeDaEscolha(tribunais, estado.t))}</span></summary>
    <div class="escopo-filtros" data-escopo role="group" aria-label="Tribunais pesquisados">${listaTribunais(tribunais, estado.t)}</div>
  </details></div>
  <div class="filtro"><details open><summary>Data do julgamento</summary><div class="periodo"><label>De<input type="date" name="de" value="${esc(f.de ?? "")}"></label><label>Até<input type="date" name="ate" value="${esc(f.ate ?? "")}"></label></div></details></div>
  ${Object.keys(CAMPOS).map(grupo).join("")}`;
}

export function lerFiltros(caixa, estado, tribunais) {
  const f = {};
  for (const i of caixa.querySelectorAll("input[name]")) {
    if (i.type === "date") { if (i.value) f[i.name] = i.value; }
    else if (i.checked) (f[i.name] ??= []).push(i.value);
  }
  if (f.de && f.ate && f.de > f.ate) return { erro: "A data inicial deve ser anterior ou igual à final." };
  const marcados = [...caixa.querySelectorAll("[data-escopo] input:checked")].map(i => i.value);
  if (!marcados.length) return { erro: "Escolha pelo menos um tribunal." };
  const anteriores = estado.t.length ? estado.t : padroes(tribunais);
  const iguais = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  const mudou = !iguais(marcados, anteriores);
  const t = mudou ? (iguais(marcados, padroes(tribunais)) ? [] : marcados) : estado.t;
  if (!mudou && estado.filtros.tribunal) f.tribunal = estado.filtros.tribunal;
  return { t, filtros: f };
}
