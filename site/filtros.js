// O formulário lateral e o diálogo usam o mesmo estado e as mesmas regras.
import { RESULTADOS } from "./config.js";
import { esc, num } from "./formatar.js";
import { listaTribunais, nomeDaEscolha, padroes } from "./pecas.js";
import { combinarFiltro } from "./camaras.js";

export const CAMPOS = { resultado: "Resultado do recurso", materia: "Matéria", orgao: "Órgão julgador", relator: "Relator", classe: "Classe" };
const ajuda = (nome, texto) => `<button type="button" class="ajuda-icone" data-ajuda="${esc(texto)}" aria-label="Ajuda: ${esc(nome)}">?</button>`;
const AJUDA = { resultado: "Resultado do recurso, não necessariamente quem venceu a causa.", materia: "Área ou assunto classificado pelo tribunal.", orgao: "Câmara, turma ou outro colegiado que julgou o processo.", relator: "Magistrado responsável pela relatoria do julgamento.", classe: "Tipo de processo ou recurso." };
export const nomeDe = (campo, v) => campo === "resultado" ? RESULTADOS[v]?.nome ?? v : v;
export function htmlFiltros(estado, facetas, tribunais) {
  const f = estado.filtros, abre = sim => sim ? "open" : "";
  const grupo = k => {
    const cont = { ...Object.fromEntries((f[k] ?? []).map(x => [x, 0])), ...facetas[k] };
    const itens = Object.entries(cont).sort((a, b) => b[1] - a[1]);
    const busca = itens.length > 6 ? `<input type="search" class="campo filtro-busca" data-filtro-busca="${k}" placeholder="Filtrar ${esc(CAMPOS[k].toLowerCase())}…" aria-label="Filtrar ${esc(CAMPOS[k].toLowerCase())}">` : "";
    return `<div class="filtro"><details ${abre(!!f[k]?.length)}><summary>${CAMPOS[k]} ${ajuda(CAMPOS[k], AJUDA[k])}</summary>${itens.length ? `${busca}<ul>${itens.map(([v, n]) => `<li data-rotulo="${esc(nomeDe(k, v))}"><label><input type="checkbox" name="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? "checked" : ""}><span>${esc(nomeDe(k, v))}</span><small>${num(n)}</small></label></li>`).join("")}</ul><p class="nota filtro-vazio" hidden>Nenhuma opção corresponde ao filtro.</p>` : '<p class="nota">Sem opções para esta pesquisa.</p>'}</details></div>`;
  };
  return `<div class="filtro"><details><summary>Tribunais <span class="escopo-resumo">${esc(nomeDaEscolha(tribunais, estado.t))}</span></summary>
    <div class="escopo-filtros" data-escopo role="group" aria-label="Tribunais pesquisados">${listaTribunais(tribunais, estado.t)}</div>
  </details></div>
  <div class="filtro"><details open><summary>Data do julgamento</summary><div class="periodo"><label>De<input type="date" name="de" value="${esc(f.de ?? "")}"></label><label>Até<input type="date" name="ate" value="${esc(f.ate ?? "")}"></label></div></details></div>
  ${Object.keys(CAMPOS).map(grupo).join("")}`;
}

export function filtrarListaOpcoes(detalhe, termo) {
  let visiveis = 0;
  for (const li of detalhe.querySelectorAll("li[data-rotulo]")) {
    const bate = combinarFiltro(li.dataset.rotulo, termo);
    li.hidden = !bate;
    if (bate) visiveis++;
  }
  const vazio = detalhe.querySelector(".filtro-vazio");
  if (vazio) vazio.hidden = visiveis > 0;
  return visiveis;
}

export function ligarBuscaFiltros(caixa) {
  caixa.addEventListener("input", (e) => {
    const campo = e.target.closest("[data-filtro-busca]");
    if (!campo) return;
    const detalhe = campo.closest("details");
    if (detalhe) filtrarListaOpcoes(detalhe, campo.value);
  });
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
