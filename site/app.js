import { Buscador, destaques } from "./nucleo/busca.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG, RESULTADOS } from "./config.js";
import { num, dataBr, esc, frasePlacar, perguntaIa } from "./formatar.js";
import { $, recado, copiar, botoesTribunais, barraPlacar, graficoAnos, itemAcordao, atosDoAcordao, gaveta, ondeProcurou, seguirAba, chavesDe, NOTA_PLACAR } from "./pecas.js";
import { ligarSugestoes, temaDaPesquisa } from "./sugestoes.js";
import { ligarTrecho, ehTrecho } from "./colar.js";
import { ligarMinuta } from "./minuta.js";

const buscador = new Buscador(fonteWeb(CONFIG.dados));
const PAGINA = 10, NA_IA = 15;
const CAMPOS = { resultado: "Resultado", materia: "Matéria", orgao: "Órgão julgador", relator: "Relator", classe: "Classe" };
const EXEMPLOS = ["guarda compartilhada", "plano de saúde cirurgia bariátrica", "tráfico privilegiado", "auxílio-doença", "\"golpe do pix\""];
const LARGA = matchMedia("(min-width: 60rem)"); // nela os filtros ficam ao lado da lista
let estado = { q: "", t: [], filtros: {}, ordem: "relevancia" }, atual = null, mostrados = [], vez = 0, cobertura = null, temas = [], naTela = "", fecharSugestoes = () => {};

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
  const n = ++vez; minuta.mostrar(false);
  if (gravar) gravarEndereco();
  $("q").value = estado.q; $("ordem").value = estado.ordem;
  document.title = estado.q ? `${estado.q} | ${CONFIG.nome}` : `${CONFIG.nome}: pesquisa gratuita de jurisprudência`;
  document.body.classList.toggle("com-busca", !!estado.q); $("inicio").hidden = !!estado.q;
  const limparTela = () => { for (const x of ["aviso", "placar", "acoes", "mais"]) $(x).hidden = true; for (const x of ["lista", "ativos", "temaPronto"]) $(x).replaceChildren(); mostrados = []; };
  // ao só mexer em filtro, a tela antiga fica até a nova chegar: nada pula
  const mesma = estado.q && estado.q === naTela; if (!mesma) limparTela();
  if (!estado.q) { $("filtrosLado").replaceChildren(); $("carregando").hidden = true; naTela = ""; return; }
  $("carregando").hidden = mesma; document.body.classList.toggle("atualizando", mesma);
  try {
    const r = await buscador.buscar(estado.q, { tribunais: estado.t, filtros: estado.filtros, ordem: estado.ordem });
    if (n !== vez) return;
    atual = r; naTela = estado.q; if (mesma) limparTela();
    desenharAvisos(r); desenharAtivos(); desenharLado(); desenharTema();
    if (r.total) { desenharPlacar(r); await maisResultados(n); }
    if (n !== vez) return;
    $("acoes").hidden = !r.total && !Object.keys(estado.filtros).length;
    $("ia").hidden = !r.total;
  } catch (e) {
    if (n !== vez) return;
    console.error(e); limparTela(); naTela = "";
    aviso(`<p>Não foi possível carregar a base. Confira sua conexão e toque em Buscar de novo.</p>`, true);
  } finally { if (n === vez) { $("carregando").hidden = true; document.body.classList.remove("atualizando"); } }
}
function aviso(html, erro) { $("aviso").innerHTML = html; $("aviso").classList.toggle("erro", !!erro); $("aviso").hidden = !html; }

function desenharAvisos(r) {
  const p = [];
  if (!r.consulta.grupos.length) p.push("Escreva o assunto com palavras mais específicas, por exemplo: guarda compartilhada.");
  else if (!r.total) p.push(Object.keys(estado.filtros).length ? "Nenhum acórdão com esses filtros. Retire algum filtro ou use menos palavras." : "Nenhum acórdão encontrado. Tente menos palavras ou outra forma de dizer o mesmo assunto.");
  if (r.semTermo.length) p.push(`Sem nenhum resultado na base: ${r.semTermo.map((x) => `<b>${esc(x)}</b>`).join(", ")}. A pesquisa seguiu sem ${r.semTermo.length > 1 ? "essas palavras" : "essa palavra"}.`);
  if (r.ampliada && r.total) p.push("Nenhum acórdão tinha todas as palavras. Estes têm a maior parte delas.");
  aviso(p.map((x) => `<p>${x}</p>`).join("") + (r.total || !r.consulta.grupos.length ? "" : ondeProcurou(cobertura.tribunais, estado.t)));
}

function desenharPlacar(r) {
  const f = frasePlacar(r.total, r.placar);
  const avisos = cobertura.tribunais.filter((t) => t.aviso && r.facetas.tribunal[t.sigla]).map((t) => `${t.sigla}: ${t.aviso}`);
  const sin = r.consulta.grupos.filter((g) => g.sinonimos?.length > 1);
  const nomes = sin.flatMap((g) => g.sinonimos.filter((s) => s.toLowerCase() !== g.rotulo.toLowerCase()).slice(0, 4)).slice(0, 7);
  const [k] = chavesDe(r.placar).sort((x, y) => r.placar[y] - r.placar[x]), n = r.placar[k], diz = RESULTADOS[k].placar;
  const achado = r.total === 1 ? `O tribunal ${diz[0]}.` : n === r.total ? `Todos ${diz[1]}.` : n === 1 ? "" : `${num(n)} ${diz[1]}.`;
  const todos = r.facetas.resultado, ano = anoEscolhido(), chave = [estado.q, estado.filtros.resultado].join(), nova = chave !== ultima; ultima = chave; // a legenda conta todos os resultados, mesmo com um escolhido
  $("placar").innerHTML = `<h2>${f.total}. ${achado}</h2>${ondeProcurou(cobertura.tribunais, estado.t)}<div class="painel"><div class="grafico"></div>${barraPlacar(todos, Object.values(todos).reduce((s, x) => s + x, 0), { filtrar: Object.keys(todos).length > 1, escolhidos: estado.filtros.resultado })}</div>
    <p class="nota">${Object.keys(todos).length > 1 ? "Toque em um resultado ou ano para filtrar. " : ""}${NOTA_PLACAR}</p>
    <details><summary>Entenda estes números</summary><div class="rolagem"></div>
      <p class="nota">“Não conheceu” quer dizer que o recurso nem chegou a ser analisado.</p>
      ${nomes.length ? `<p class="nota">Também procuramos: ${nomes.map(esc).join(", ")}. Para buscar só o que você escreveu, use aspas.</p>` : ""}${avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}</details>`;
  $("placar").hidden = false;
  graficoAnos($("placar").querySelector(".grafico"), $("placar").querySelector(".rolagem"), ano ? r.todosAnos : r.anos, { nova, ano, aoEscolher: Object.keys(r.todosAnos).length > 1 && escolherAno });
}
// Um ano inteiro escolhido no gráfico vira o filtro de data de 1º de janeiro a 31 de dezembro.
let ultima = "";
function anoEscolhido() { const { de, ate } = estado.filtros, a = de?.slice(0, 4); return de === `${a}-01-01` && ate === `${a}-12-31` ? a : ""; }
function escolherAno(a) { const { de, ate, ...f } = estado.filtros; estado.filtros = a ? { ...f, de: `${a}-01-01`, ate: `${a}-12-31` } : f; pesquisar(); }
function desenharTema() {
  const t = temaDaPesquisa(estado.q, temas);
  $("temaPronto").innerHTML = t ? `<a class="tema-pronto" data-area="${esc(t.area)}" href="tema.html?t=${esc(t.slug)}"><b>${esc(t.titulo)}</b><span>Já há uma pasta com resumo, súmulas e decisões dos dois lados. <u>Abrir a pasta</u></span></a>` : "";
}
$("placar").addEventListener("click", (e) => { const b = e.target.closest("[data-resultado]"); if (!b) return;
  const { resultado = [], ...f } = estado.filtros, k = b.dataset.resultado, novo = resultado.includes(k) ? resultado.filter((x) => x !== k) : [...resultado, k];
  estado.filtros = novo.length ? { ...f, resultado: novo } : f; pesquisar().then(() => $("placar").querySelector(`[data-resultado="${k}"]`)?.focus({ preventScroll: true }));
});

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
  atosDoAcordao(b, mostrados, (d) => destaques(d.ementa, atual.consulta));
});
$("mais").onclick = async () => { $("mais").disabled = true; try { await maisResultados(); } catch { recado("Não carregou. Toque de novo."); } $("mais").disabled = false; };

// ---------- filtros
function desenharAtivos() {
  const itens = [];
  const ano = anoEscolhido(); if (ano) itens.push(["ano", ano, ano]);
  for (const [k, v] of Object.entries(estado.filtros)) if (!ano || (k !== "de" && k !== "ate")) for (const x of [v].flat()) itens.push([k, x, k === "de" ? `desde ${dataBr(x)}` : k === "ate" ? `até ${dataBr(x)}` : nomeDe(k, x)]);
  $("ativos").innerHTML = itens.map(([k, x, t]) => `<button data-k="${k}" data-v="${esc(x)}" aria-label="Retirar filtro ${esc(t)}">${esc(t)} ✕</button>`).join("");
}
$("ativos").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.k === "ano") return escolherAno("");
  const { k, v } = b.dataset, f = structuredClone(estado.filtros);
  if (Array.isArray(f[k])) { f[k] = f[k].filter((x) => x !== v); if (!f[k].length) delete f[k]; } else delete f[k];
  estado.filtros = f; pesquisar();
};
function htmlFiltros(abertos) {
  const f = estado.filtros, abre = (k, padrao) => ((abertos ? abertos.includes(k) : padrao) ? "open" : "");
  const ordem = LARGA.matches ? "" : `<div class="filtro"><label class="ordenar">Ordenar por <select name="ordem">${[...$("ordem").options].map((o) => `<option value="${o.value}" ${o.value === estado.ordem ? "selected" : ""}>${o.text}</option>`).join("")}</select></label></div>`;
  return ordem + `<div class="filtro"><details data-c="data" ${abre("data", !LARGA.matches || !!(f.de || f.ate))}><summary>Data do julgamento</summary><div class="periodo"><label>De<input type="date" name="de" value="${f.de ?? ""}"></label><label>Até<input type="date" name="ate" value="${f.ate ?? ""}"></label></div></details></div>` +
    Object.entries(CAMPOS).filter(([k]) => !LARGA.matches || k !== "resultado").map(([k, nome]) => {
      const cont = { ...Object.fromEntries((f[k] ?? []).map((x) => [x, 0])), ...atual.facetas[k] };
      const itens = Object.entries(cont).sort((a, b) => b[1] - a[1]);
      return `<div class="filtro"><details data-c="${k}" ${abre(k, !!f[k] || k === (LARGA.matches ? "materia" : "resultado"))}><summary>${nome}</summary><ul>${itens.map(([v, n]) => `<li><label><input type="checkbox" name="${k}" value="${esc(v)}" ${f[k]?.includes(v) ? "checked" : ""}><span>${esc(nomeDe(k, v))}</span><small>${num(n)}</small></label></li>`).join("")}</ul></details></div>`;
    }).join("");
}
function lerFiltros(caixa) {
  const f = {};
  for (const i of caixa.querySelectorAll("input")) { if (i.type === "date") { if (i.value) f[i.name] = i.value; } else if (i.checked) (f[i.name] ??= []).push(i.value); }
  return f;
}
// Na tela larga os filtros ficam sempre à vista e valem na hora.
function desenharLado() {
  const c = $("filtrosLado");
  if (!LARGA.matches || !estado.q || (!atual?.total && !Object.keys(estado.filtros).length)) { c.replaceChildren(); return; }
  const foco = c.contains(document.activeElement) ? [document.activeElement.name, document.activeElement.value] : null, abertos = c.firstChild ? [...c.querySelectorAll("details[open]")].map((d) => d.dataset.c) : null;
  c.innerHTML = htmlFiltros(abertos);
  if (foco) [...c.querySelectorAll("input")].find((i) => i.name === foco[0] && (i.type === "date" || i.value === foco[1]))?.focus({ preventScroll: true });
}
$("filtrosLado").addEventListener("change", () => { estado.filtros = { ...(estado.filtros.resultado && { resultado: estado.filtros.resultado }), ...lerFiltros($("filtrosLado")) }; pesquisar(); });
LARGA.addEventListener("change", desenharLado);
$("abrirFiltros").onclick = () => { $("corpoFiltros").innerHTML = htmlFiltros(); $("filtros").showModal(); };
$("aplicar").onclick = () => { estado.filtros = lerFiltros($("corpoFiltros")); estado.ordem = $("corpoFiltros").querySelector("[name=ordem]")?.value ?? estado.ordem; $("filtros").close(); pesquisar(); };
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
function irPara(q) { fecharSugestoes(); $("q").blur(); if (q !== estado.q) estado.filtros = {}; estado.q = q; pesquisar(); }
// A minuta tem um lugar no histórico, sem nada escrito no endereço: o botão Voltar do celular funciona.
const minuta = ligarMinuta({ buscar: (q) => buscador.buscar(q, { tribunais: estado.t }), pesquisar: (q) => { irPara(q); scrollTo(0, 0); }, aoSair: () => { minuta.esquecer(); estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; pesquisar(); scrollTo(0, 0); } });
function verMinuta(texto, topicos) {
  estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; vez++; naTela = "";
  if (!history.state?.minuta) history.pushState({ minuta: true }, "", location.pathname);
  pesquisar(false); $("inicio").hidden = true; document.body.classList.add("com-busca"); minuta.abrir(texto, topicos); scrollTo(0, 0);
}
const abrirTrecho = ligarTrecho({ temas: () => temas, verMinuta, pesquisar: (q) => irPara(q),
  carregar: () => fetch(CONFIG.dados + "assuntos.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw Error(r.status); return r.json(); }),
  contar: (q) => buscador.buscar(q, { tribunais: estado.t }).then((r) => r.total) });
$("busca").addEventListener("submit", (e) => {
  e.preventDefault(); const q = $("q").value.trim();
  if (ehTrecho(q)) { $("q").value = estado.q; fecharSugestoes(); abrirTrecho(q); } else irPara(q);
});
seguirAba($("inicio"));
$("tribunais").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
  const l = [...$("tribunais").querySelectorAll("label[hidden]")]; for (const x of l) x.hidden = false; b.remove(); l[0]?.querySelector("input").focus(); });
$("tribunais").addEventListener("change", (e) => {
  const cs = [...$("tribunais").querySelectorAll("input")];
  if (e.target.value === "") cs.forEach((c) => (c.checked = c.value === ""));
  else { const m = cs.filter((c) => c.value && c.checked); cs[0].checked = !m.length; }
  estado.t = cs.filter((c) => c.value && c.checked).map((c) => c.value);
  if (estado.q) pesquisar(); else if (minuta.aberta()) minuta.refazer();
});
document.addEventListener("click", (e) => { const t = e.target.closest("[data-incluir]")?.dataset.incluir; if (!t) return;
  estado.t = [...cobertura.tribunais.filter((x) => x.padrao !== false).map((x) => x.sigla), t]; desenharTribunais(); pesquisar();
  $("tribunais").querySelector(`[value="${t}"]`)?.focus({ preventScroll: true }); });
function desenharTribunais() {
  for (const x of $("tribunais").querySelectorAll("label, button")) x.remove();
  $("tribunais").insertAdjacentHTML("beforeend", botoesTribunais(cobertura.tribunais, estado.t)); marcarTribunais();
}
function marcarTribunais() { for (const c of $("tribunais").querySelectorAll("input")) c.checked = c.value ? estado.t.includes(c.value) : !estado.t.length; }
window.addEventListener("popstate", (e) => {
  estado = lerEndereco(); desenharTribunais(); pesquisar(false);
  if (e.state?.minuta && minuta.tem()) { minuta.mostrar(true); $("inicio").hidden = true; document.body.classList.add("com-busca"); }
});

(async () => {
  estado = lerEndereco();
  $("exemplos").innerHTML = EXEMPLOS.map((x) => `<a href="?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join(" ");
  const lendoTemas = fetch(CONFIG.dados + "entendimentos/indice.json", { cache: "no-cache" }).then((r) => r.json()).then((x) => x.temas).catch(() => []);
  try {
    cobertura = await buscador.cobertura(); if (estado.q) buscador.abrir(estado.t).catch(() => {}); // o índice vem junto com os temas, sem esperar um pelo outro
  } catch { aviso("<p>Não foi possível carregar a base. Confira sua conexão e recarregue a página.</p>", true); return; }
  temas = await lendoTemas;
  fecharSugestoes = ligarSugestoes($("q"), $("sugestoes"), () => temas, irPara);
  const ts = cobertura.tribunais, total = ts.reduce((s, t) => s + t.n, 0);
  desenharTribunais(); $("tribunais").hidden = ts.length < 2;
  $("inicio").innerHTML = (temas.length ? `<h2 class="secao">Ou abra uma pasta</h2><p class="abre">${temas.length} assuntos já organizados, com resumo, números e decisões dos dois lados.</p>${gaveta(temas, { aberta: LARGA.matches ? temas[0].area : "" })}` : "") +
    `<h2 class="secao">O que tem aqui</h2><p class="abre">${num(total)} acórdãos do ${ts.map((t) => t.sigla).join(", ").replace(/, ([^,]+)$/, " e $1")}, julgados de ${dataBr(ts.map((t) => t.de).sort()[0])} a ${dataBr(ts.map((t) => t.ate).sort().at(-1))}. Atualizado em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}. <a href="cobertura.html">Ver a cobertura</a></p><p class="abre">Na pesquisa, use aspas para uma expressão exata, o sinal de menos para excluir uma palavra (<b class="junto">alimentos -avoengos</b>) e OU, em maiúsculas, para somar duas pesquisas (<b>usucapião OU reintegração de posse</b>).</p>`;
  if (estado.q) pesquisar(false); else buscador.abrir(estado.t).catch(() => {}); // adianta o índice
})();
