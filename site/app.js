import { Buscador, destaques } from "./nucleo/busca.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG, RESULTADOS } from "./config.js";
import { num, dataBr, esc, citacao, frasePlacar, perguntaIa } from "./formatar.js";
import { $, recado, copiar, barraPlacar, graficoAnos, itemAcordao, marcar } from "./pecas.js";

const buscador = new Buscador(fonteWeb(CONFIG.dados));
const PAGINA = 10, NA_IA = 15;
const CAMPOS = { resultado: "Resultado", materia: "Matéria", orgao: "Órgão julgador", relator: "Relator", classe: "Classe" };
const EXEMPLOS = ["guarda compartilhada", "plano de saúde cirurgia bariátrica", "tráfico privilegiado", "auxílio-doença", "\"golpe do pix\""];
let estado = { q: "", t: [], filtros: {}, ordem: "relevancia" }, atual = null, mostrados = [], vez = 0, cobertura = null;

const nomeDe = (campo, v) => (campo === "resultado" ? RESULTADOS[v].nome : v);

// ---------- endereço: a pesquisa inteira cabe no link
function lerEndereco() {
  const p = new URLSearchParams(location.search), f = {};
  for (const k of Object.keys(CAMPOS)) if (p.has(k)) f[k] = p.getAll(k);
  for (const k of ["de", "ate"]) if (/^\d{4}-\d\d-\d\d$/.test(p.get(k) ?? "")) f[k] = p.get(k);
  return { q: p.get("q") ?? "", t: p.getAll("t"), filtros: f, ordem: p.get("ordem") === "recentes" ? "recentes" : "relevancia" };
}
function gravarEndereco() {
  const p = new URLSearchParams();
  if (estado.q) p.set("q", estado.q);
  for (const t of estado.t) p.append("t", t);
  for (const [k, v] of Object.entries(estado.filtros)) for (const x of [v].flat()) if (x) p.append(k, x);
  if (estado.ordem !== "relevancia") p.set("ordem", estado.ordem);
  const url = p.size ? "?" + p : location.pathname;
  if (url !== location.search) history.pushState(null, "", url);
}

// ---------- pesquisa
async function pesquisar(gravar = true) {
  const n = ++vez;
  if (gravar) gravarEndereco();
  $("q").value = estado.q; $("ordem").value = estado.ordem;
  document.title = estado.q ? `${estado.q} | ${CONFIG.nome}` : `${CONFIG.nome}: pesquisa gratuita de jurisprudência`;
  document.body.classList.toggle("com-busca", !!estado.q);
  for (const x of ["aviso", "placar", "acoes", "mais"]) $(x).hidden = true;
  $("lista").replaceChildren(); $("ativos").replaceChildren(); $("inicio").hidden = !!estado.q;
  mostrados = [];
  if (!estado.q) { $("carregando").hidden = true; return; }
  $("carregando").hidden = false;
  try {
    const r = await buscador.buscar(estado.q, { tribunais: estado.t, filtros: estado.filtros, ordem: estado.ordem });
    if (n !== vez) return;
    atual = r;
    desenharAvisos(r); desenharAtivos();
    if (r.total) { desenharPlacar(r); await maisResultados(n); }
    if (n !== vez) return;
    $("acoes").hidden = !r.total && !Object.keys(estado.filtros).length;
    $("ia").hidden = !r.total;
  } catch (e) {
    if (n !== vez) return;
    console.error(e);
    aviso(`<p>Não foi possível carregar a base. Confira sua conexão e toque em Buscar de novo.</p>`, true);
  } finally { if (n === vez) $("carregando").hidden = true; }
}
function aviso(html, erro) { $("aviso").innerHTML = html; $("aviso").classList.toggle("erro", !!erro); $("aviso").hidden = !html; }

function desenharAvisos(r) {
  const p = [];
  if (!r.consulta.grupos.length) p.push("Escreva o assunto com palavras mais específicas, por exemplo: guarda compartilhada.");
  else if (!r.total) p.push(Object.keys(estado.filtros).length ? "Nenhum acórdão com esses filtros. Retire algum filtro ou use menos palavras." : "Nenhum acórdão encontrado. Tente menos palavras ou outra forma de dizer o mesmo assunto.");
  if (r.semTermo.length) p.push(`Sem nenhum resultado na base: ${r.semTermo.map((x) => `<b>${esc(x)}</b>`).join(", ")}. A pesquisa seguiu sem ${r.semTermo.length > 1 ? "essas palavras" : "essa palavra"}.`);
  if (r.ampliada && r.total) p.push("Nenhum acórdão tinha todas as palavras. Estes têm a maior parte delas.");
  aviso(p.map((x) => `<p>${x}</p>`).join(""));
}

function desenharPlacar(r) {
  const f = frasePlacar(r.total, r.placar);
  const avisos = cobertura.tribunais.filter((t) => t.aviso && r.facetas.tribunal[t.sigla]).map((t) => `${t.sigla}: ${t.aviso}`);
  const sin = r.consulta.grupos.filter((g) => g.sinonimos?.length > 1);
  const nomes = sin.flatMap((g) => g.sinonimos.filter((s) => s.toLowerCase() !== g.rotulo.toLowerCase()).slice(0, 4)).slice(0, 7);
  $("placar").innerHTML = `<h2>${f.total} sobre ${esc(estado.q)}</h2>
    ${barraPlacar(r.placar, r.total)}
    <p class="nota">Isto é o resultado do recurso, não quem ganhou a causa. A base pode não ter todos os julgados.</p>
    ${nomes.length ? `<p class="nota">Também procuramos: ${nomes.map(esc).join(", ")}. Para buscar só o que você escreveu, use aspas.</p>` : ""}
    <details id="porAno"><summary>Ver por ano</summary><div class="grafico"></div>${avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}<div class="rolagem"></div></details>`;
  $("placar").hidden = false;
  $("porAno").addEventListener("toggle", () => $("porAno").open && !$("porAno").dataset.ok && (($("porAno").dataset.ok = 1), graficoAnos($("porAno").querySelector(".grafico"), $("porAno").querySelector(".rolagem"), r.anos)));
}

// ---------- lista
async function maisResultados(n = vez) {
  const docs = await atual.pagina(mostrados.length, PAGINA);
  if (n !== vez) return;
  const base = mostrados.length; mostrados.push(...docs);
  $("lista").insertAdjacentHTML("beforeend", docs.map((d, i) => itemAcordao(d, destaques(d.ementa, atual.consulta), base + i)).join(""));
  $("mais").hidden = mostrados.length >= atual.total;
}
$("lista").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  const li = b.closest("li"), d = mostrados[li.dataset.i];
  if (b.dataset.a === "citar") copiar(citacao(d), "Citação copiada.");
  if (b.dataset.a === "ementa") copiar(`${d.ementa}\n${citacao(d)}`, "Ementa e citação copiadas.");
  if (b.dataset.a === "inteira") { li.querySelector(".ementa").innerHTML = marcar(d.ementa, destaques(d.ementa, atual.consulta)); b.remove(); }
});
$("mais").onclick = async () => { $("mais").disabled = true; try { await maisResultados(); } catch { recado("Não carregou. Toque de novo."); } $("mais").disabled = false; };

// ---------- filtros
function desenharAtivos() {
  const itens = [];
  for (const [k, v] of Object.entries(estado.filtros)) for (const x of [v].flat()) itens.push([k, x, k === "de" ? `desde ${dataBr(x)}` : k === "ate" ? `até ${dataBr(x)}` : nomeDe(k, x)]);
  $("ativos").innerHTML = itens.map(([k, x, t]) => `<button data-k="${k}" data-v="${esc(x)}" aria-label="Retirar filtro ${esc(t)}">${esc(t)} ✕</button>`).join("");
}
$("ativos").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const { k, v } = b.dataset, f = structuredClone(estado.filtros);
  if (Array.isArray(f[k])) { f[k] = f[k].filter((x) => x !== v); if (!f[k].length) delete f[k]; } else delete f[k];
  estado.filtros = f; pesquisar();
};
$("abrirFiltros").onclick = () => {
  const f = estado.filtros;
  $("corpoFiltros").innerHTML = `<div class="filtro"><details open><summary>Data do julgamento</summary><div class="periodo"><label>De<input type="date" name="de" value="${f.de ?? ""}"></label><label>Até<input type="date" name="ate" value="${f.ate ?? ""}"></label></div></details></div>` +
    Object.entries(CAMPOS).map(([k, nome]) => {
      const cont = { ...Object.fromEntries((f[k] ?? []).map((x) => [x, 0])), ...atual.facetas[k] };
      const itens = Object.entries(cont).sort((a, b) => b[1] - a[1]);
      return `<div class="filtro"><details ${f[k] || k === "resultado" ? "open" : ""}><summary>${nome}</summary><ul>${itens.map(([v, n]) => `<li><label><input type="checkbox" name="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? "checked" : ""}><span>${esc(nomeDe(k, v))}</span><small>${num(n)}</small></label></li>`).join("")}</ul></details></div>`;
    }).join("");
  $("filtros").showModal();
};
$("aplicar").onclick = () => {
  const f = {};
  for (const i of $("corpoFiltros").querySelectorAll("input")) { if (i.type === "date") { if (i.value) f[i.name] = i.value; } else if (i.checked) (f[i.name] ??= []).push(i.value); }
  estado.filtros = f; $("filtros").close(); pesquisar();
};
$("limpar").onclick = () => { estado.filtros = {}; $("filtros").close(); pesquisar(); };
$("ordem").onchange = () => { estado.ordem = $("ordem").value; pesquisar(); };
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });

// ---------- IA da própria pessoa
let textoIa = "";
$("ia").onclick = async () => {
  try {
    const docs = await atual.pagina(0, NA_IA), f = [estado.t.join(", "), ...Object.entries(estado.filtros).map(([k, v]) => (k === "de" ? `desde ${dataBr(v)}` : k === "ate" ? `até ${dataBr(v)}` : [v].flat().map((x) => nomeDe(k, x)).join(", ")))].filter(Boolean).join("; ");
    textoIa = perguntaIa(estado.q, f, docs, atual.total, atual.placar);
    $("corpoIa").innerHTML = `<p>O texto pronto leva os ${docs.length} acórdãos mais relevantes e uma pergunta que pede decisões a favor e contra e proíbe citar julgado fora da lista.</p>
      <p><button class="botao cheio" type="button" id="copiarIa">Copiar pergunta e acórdãos</button></p>
      <p>Depois, cole na sua IA:</p><div class="linha-botoes"><a class="botao leve" href="https://chatgpt.com/" target="_blank" rel="noopener">Abrir ChatGPT</a><a class="botao leve" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir Claude</a></div>
      <p class="nota">Nada é enviado por este site. A IA pode errar: confira cada decisão no link oficial.</p>
      <details><summary>Ver o texto (${num(textoIa.length)} letras)</summary><pre style="white-space:pre-wrap;font:inherit;font-size:.9375rem">${esc(textoIa)}</pre></details>`;
    $("copiarIa").onclick = () => copiar(textoIa, "Copiado. Agora cole na sua IA.");
    $("folhaIa").showModal();
  } catch { recado("Não carregou os acórdãos. Tente de novo."); }
};

// ---------- início
$("busca").addEventListener("submit", (e) => {
  e.preventDefault(); $("q").blur();
  const q = $("q").value.trim(); if (q !== estado.q) estado.filtros = {};
  estado.q = q; pesquisar();
});
$("tribunais").addEventListener("change", (e) => {
  const cs = [...$("tribunais").querySelectorAll("input")];
  if (e.target.value === "") cs.forEach((c) => (c.checked = c.value === ""));
  else { const m = cs.filter((c) => c.value && c.checked); cs[0].checked = !m.length; }
  estado.t = cs.filter((c) => c.value && c.checked).map((c) => c.value);
  if (estado.q) pesquisar();
});
function marcarTribunais() { for (const c of $("tribunais").querySelectorAll("input")) c.checked = c.value ? estado.t.includes(c.value) : !estado.t.length; }
window.addEventListener("popstate", () => { estado = lerEndereco(); marcarTribunais(); pesquisar(false); });

(async () => {
  estado = lerEndereco();
  $("exemplos").innerHTML = EXEMPLOS.map((x) => `<a href="?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join(" ");
  try {
    cobertura = await buscador.cobertura();
  } catch { aviso("<p>Não foi possível carregar a base. Confira sua conexão e recarregue a página.</p>", true); return; }
  const temasInicio = await fetch(CONFIG.dados + "entendimentos/indice.json", { cache: "no-cache" }).then((r) => r.json()).then(({ temas }) => `<h2>Como isso vem sendo decidido</h2><ul class="temas">${[...new Set(temas.map((t) => t.area))].map((a) => temas.find((t) => t.area === a)).map((t) => `<li><a href="tema.html?t=${esc(t.slug)}"><b>${esc(t.titulo)}</b><span>${esc(t.pergunta)}</span></a></li>`).join("")}</ul><p><a class="botao" href="entendimentos.html">Ver os ${temas.length} temas</a></p>`).catch(() => "");
  const ts = cobertura.tribunais, total = ts.reduce((s, t) => s + t.n, 0);
  $("tribunais").insertAdjacentHTML("beforeend", (ts.length > 1 ? [["", "Todos"]] : [["", ts[0].sigla]]).concat(ts.length > 1 ? ts.map((t) => [t.sigla, t.sigla]) : []).map(([v, n]) => `<label><input type="checkbox" value="${v}"><span>${n}</span></label>`).join(""));
  marcarTribunais();
  $("inicio").innerHTML = `<p>${num(total)} acórdãos de ${ts.length === 1 ? `1 tribunal (${ts[0].sigla})` : `${ts.length} tribunais`}, julgados entre ${dataBr(ts.map((t) => t.de).sort()[0])} e ${dataBr(ts.map((t) => t.ate).sort().at(-1))}. Atualizado em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}. <a href="cobertura.html">Ver a cobertura</a></p><p>Escreva o assunto com suas palavras. Use aspas para uma expressão exata e o sinal de menos para excluir uma palavra: <b class="junto">alimentos -avoengos</b>.</p>${temasInicio}`;
  if (estado.q) pesquisar(false); else buscador.abrir(estado.t).catch(() => {}); // adianta o índice
})();
