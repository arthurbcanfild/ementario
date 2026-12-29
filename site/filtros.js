// O formulário lateral e o diálogo usam o mesmo estado e as mesmas regras.
import { RESULTADOS } from "./config.js";
import { esc, num, siglaBr } from "./formatar.js";
import { listaTribunais, nomeDaEscolha, padroes } from "./pecas.js";
import { combinarFiltro } from "./camaras.js";
import { formatarLegislacao, sugerirLegislacao, interpretarConsultaLegislacao } from "./nucleo/legislacao.js";

export const CAMPOS = { resultado: "Resultado do recurso", materia: "Matéria", orgao: "Órgão julgador", relator: "Relator", classe: "Classe" };
// Fica ao lado do <summary>, nunca dentro: botão dentro de botão confunde o leitor de tela.
const ajuda = (nome, texto) => `<button type="button" class="ajuda-icone" data-ajuda="${esc(texto)}" aria-label="Ajuda: ${esc(nome)}">?</button>`;
const AJUDA = { resultado: "Resultado do recurso, não necessariamente quem venceu a causa.", materia: "Área ou assunto classificado pelo tribunal.", orgao: "Câmara, turma ou outro colegiado que julgou o processo.", relator: "Magistrado responsável pela relatoria do julgamento.", classe: "Tipo de processo ou recurso." };
export const nomeDe = (campo, v) => campo === "resultado" ? RESULTADOS[v]?.nome ?? v : campo === "legislacao" ? formatarLegislacao(v, { curto: true }) : campo === "tribunal" ? siglaBr(v) : v;

function htmlFiltroLegislacao(estado, facetas, catalogoLeg) {
  const selecionadas = estado.filtros.legislacao ?? [];
  const contFac = facetas?.legislacao ?? {};
  const itensAtivos = selecionadas.map((id) => {
    const n = contFac[id];
    const rot = formatarLegislacao(id, { curto: true });
    return `<li data-rotulo="${esc(rot)}"><label><input type="checkbox" name="legislacao" value="${esc(id)}" checked><span>${esc(rot)}</span>${n !== undefined ? `<small>${num(n)}</small>` : ""}</label></li>`;
  }).join("");
  const sugestoesIniciais = !selecionadas.length && catalogoLeg?.diplomas?.length
    ? catalogoLeg.diplomas.slice(0, 4).flatMap((d) => (d.artigos ?? []).slice(0, 1)).map((a) =>
        `<li data-rotulo="${esc(a.rotulo)}"><label><input type="checkbox" name="legislacao" value="${esc(a.id)}"><span>${esc(a.rotulo)}</span><small>${num(a.n)}</small></label></li>`
      ).join("")
    : "";
  return `<div class="filtro com-dica filtro-legislacao">${ajuda("Legislação e artigos", "Digite a lei e o artigo, como CP 155. Para preencher cada campo separadamente, use Lei e artigo na busca.")}<details ${selecionadas.length ? "open" : ""}><summary>Legislação e artigos${selecionadas.length ? ` <span class="escopo-resumo">${selecionadas.length}</span>` : ""}</summary>
    <div class="leg-filtro-caixa">
      <input type="search" class="campo filtro-busca" data-leg-busca autocomplete="off" placeholder="Ex. CP 155 ou CDC 14" aria-label="Adicionar filtro por lei ou artigo">
      <div class="leg-sugestoes" data-leg-sugestoes hidden></div>
    </div>
    <ul data-leg-lista>${itensAtivos}${sugestoesIniciais}</ul>
    <label class="leg-combinar" ${selecionadas.length < 2 ? "hidden" : ""}>Combinar artigos<select data-leg-modo><option value="todos">Todos os artigos</option><option value="qualquer"${estado.filtros.legModo === "qualquer" ? " selected" : ""}>Qualquer artigo</option></select></label>
  </details></div>`;
}

export function htmlFiltros(estado, facetas, tribunais, catalogoLeg = null) {
  const f = estado.filtros, abre = sim => sim ? "open" : "";
  const grupo = k => {
    const cont = { ...Object.fromEntries((f[k] ?? []).map(x => [x, 0])), ...facetas[k] };
    const itens = Object.entries(cont).sort((a, b) => b[1] - a[1]);
    const busca = itens.length > 6 ? `<input type="search" class="campo filtro-busca" data-filtro-busca="${k}" placeholder="Filtrar ${esc(CAMPOS[k].toLowerCase())}…" aria-label="Filtrar ${esc(CAMPOS[k].toLowerCase())}">` : "";
    return `<div class="filtro com-dica">${ajuda(CAMPOS[k], AJUDA[k])}<details ${abre(!!f[k]?.length)}><summary>${CAMPOS[k]}</summary>${itens.length ? `${busca}<ul>${itens.map(([v, n]) => `<li data-rotulo="${esc(nomeDe(k, v))}"><label><input type="checkbox" name="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? "checked" : ""}><span>${esc(nomeDe(k, v))}</span><small>${num(n)}</small></label></li>`).join("")}</ul><p class="nota filtro-vazio" hidden>Nenhuma opção corresponde ao filtro.</p>` : '<p class="nota">Sem opções para esta pesquisa.</p>'}</details></div>`;
  };
  return `<div class="filtro"><details><summary>Tribunais <span class="escopo-resumo">${esc(nomeDaEscolha(tribunais, estado.t))}</span></summary>
    <div class="escopo-filtros" data-escopo role="group" aria-label="Tribunais pesquisados">${listaTribunais(tribunais, estado.t)}</div>
  </details></div>
  <div class="filtro"><details open><summary>Data do julgamento</summary><div class="periodo"><label>De<input type="date" name="de" value="${esc(f.de ?? "")}"></label><label>Até<input type="date" name="ate" value="${esc(f.ate ?? "")}"></label></div></details></div>
  ${htmlFiltroLegislacao(estado, facetas, catalogoLeg)}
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

export function ligarBuscaFiltros(caixa, obterCatalogoLeg = () => null) {
  const adicionarLeg = (detalhe, id, rotulo) => {
    const lista = detalhe.querySelector("[data-leg-lista]");
    if (!lista) return;
    const existente = lista.querySelector(`input[name="legislacao"][value="${CSS.escape(id)}"]`);
    if (existente) { existente.checked = true; return; }
    lista.insertAdjacentHTML("afterbegin", `<li data-rotulo="${esc(rotulo)}"><label><input type="checkbox" name="legislacao" value="${esc(id)}" checked><span>${esc(rotulo)}</span></label></li>`);
  };
  const atualizarModo = () => {
    const label = caixa.querySelector(".leg-combinar");
    if (label) label.hidden = caixa.querySelectorAll('input[name="legislacao"]:checked').length < 2;
  };
  caixa.addEventListener("change", atualizarModo);
  caixa.addEventListener("input", (e) => {
    const legInput = e.target.closest("[data-leg-busca]");
    if (legInput) {
      const box = legInput.closest(".leg-filtro-caixa")?.querySelector("[data-leg-sugestoes]");
      if (!box) return;
      const sugs = sugerirLegislacao(legInput.value, obterCatalogoLeg(), 6);
      if (!sugs.length) { box.hidden = true; box.replaceChildren(); return; }
      box.innerHTML = sugs.map((s) => `<button type="button" class="leg-sug-item" data-leg-escolher="${esc(s.id)}" data-leg-rotulo="${esc(s.rotulo)}"><span>${esc(s.rotulo)}</span>${s.n != null ? `<small>${num(s.n)}</small>` : ""}</button>`).join("");
      box.hidden = false;
      return;
    }
    const campo = e.target.closest("[data-filtro-busca]");
    if (!campo) return;
    const detalhe = campo.closest("details");
    if (detalhe) filtrarListaOpcoes(detalhe, campo.value);
  });
  caixa.addEventListener("click", (e) => {
    const b = e.target.closest("[data-leg-escolher]");
    if (!b) return;
    const detalhe = b.closest("details");
    adicionarLeg(detalhe, b.dataset.legEscolher, b.dataset.legRotulo); atualizarModo();
    const input = detalhe.querySelector("[data-leg-busca]");
    const box = detalhe.querySelector("[data-leg-sugestoes]");
    if (input) input.value = "";
    if (box) { box.hidden = true; box.replaceChildren(); }
  });
  caixa.addEventListener("keydown", (e) => {
    const legInput = e.target.closest("[data-leg-busca]");
    if (!legInput || e.key !== "Enter") return;
    const { refs } = interpretarConsultaLegislacao(legInput.value);
    e.preventDefault();
    const sugestoes = refs.length ? refs : sugerirLegislacao(legInput.value, obterCatalogoLeg(), 6);
    if (!refs.length && sugestoes.length !== 1) {
      legInput.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const detalhe = legInput.closest("details");
    for (const ref of sugestoes) adicionarLeg(detalhe, ref.id, ref.rotulo); atualizarModo();
    legInput.value = "";
    const box = detalhe.querySelector("[data-leg-sugestoes]");
    if (box) { box.hidden = true; box.replaceChildren(); }
  });
}

export function lerFiltros(caixa, estado, tribunais) {
  const f = {};
  for (const i of caixa.querySelectorAll("input[name]")) {
    if (i.type === "date") { if (i.value) f[i.name] = i.value; }
    else if (i.checked) (f[i.name] ??= []).push(i.value);
  }
  if (f.legislacao?.length > 1 && caixa.querySelector("[data-leg-modo]")?.value === "qualquer") f.legModo = "qualquer";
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
