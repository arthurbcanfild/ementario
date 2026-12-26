import { Buscador, destaques } from "./nucleo/busca.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG, RESULTADOS } from "./config.js";
import { num, dataBr, esc, processoBr, citacao, frasePlacar, perguntaIa } from "./formatar.js";

const $ = (id) => document.getElementById(id);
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

let relogio;
function recado(t) { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); }
async function copiar(texto, ok) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const a = Object.assign(document.createElement("textarea"), { value: texto });
    (document.querySelector("dialog[open]") ?? document.body).append(a); a.select();
    const deu = document.execCommand("copy"); a.remove();
    if (!deu) { recado("Seu navegador não deixou copiar. Selecione o texto e copie à mão."); return false; }
  }
  recado(ok); return true;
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
  const chaves = Object.keys(RESULTADOS).filter((k) => r.placar[k]), f = frasePlacar(r.total, r.placar);
  const pct = (n) => { const x = (100 * n) / r.total; return x < 1 ? "menos de 1%" : `${Math.round(x)}%`; };
  const avisos = cobertura.tribunais.filter((t) => t.aviso && r.facetas.tribunal[t.sigla]).map((t) => `${t.sigla}: ${t.aviso}`);
  const sin = r.consulta.grupos.filter((g) => g.sinonimos?.length > 1);
  const nomes = sin.flatMap((g) => g.sinonimos.filter((s) => s.toLowerCase() !== g.rotulo.toLowerCase()).slice(0, 4)).slice(0, 7);
  $("placar").innerHTML = `<h2>${f.total} sobre ${esc(estado.q)}</h2>
    <div class="faixa" aria-hidden="true">${chaves.map((k) => `<i style="flex:${r.placar[k]};background:${RESULTADOS[k].cor}"></i>`).join("")}</div>
    <ul class="legenda">${chaves.map((k) => `<li><i style="background:${RESULTADOS[k].cor}"></i><b>${num(r.placar[k])}</b><span>${RESULTADOS[k].placar[r.placar[k] === 1 ? 0 : 1]}</span><small>${pct(r.placar[k])}</small></li>`).join("")}</ul>
    <p class="nota">Isto é o resultado do recurso, não quem ganhou a causa. A base pode não ter todos os julgados.</p>
    ${nomes.length ? `<p class="nota">Também procuramos: ${nomes.map(esc).join(", ")}. Para buscar só o que você escreveu, use aspas.</p>` : ""}
    <details id="porAno"><summary>Ver por ano</summary><div class="grafico"></div>${avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}<div class="rolagem"></div></details>`;
  $("placar").hidden = false;
  $("porAno").addEventListener("toggle", () => $("porAno").open && !$("porAno").dataset.ok && desenharAnos(r, chaves), { once: false });
}

function desenharAnos(r, chaves) {
  $("porAno").dataset.ok = 1;
  const caixa = $("porAno").querySelector(".grafico"), min = Math.min(...Object.keys(r.anos)), max = Math.max(...Object.keys(r.anos));
  const anos = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const soma = (a) => Object.values(r.anos[a] ?? {}).reduce((s, x) => s + x, 0), topo = Math.max(...anos.map(soma));
  const L = caixa.clientWidth || 340, A = 190, base = A - 24, alt = base - 22, passo = L / anos.length, w = Math.min(24, passo * 0.6);
  let s = `<line x1="0" x2="${L}" y1="${base + .5}" y2="${base + .5}" stroke="var(--linha)"/>`;
  anos.forEach((a, i) => {
    const cx = passo * (i + 0.5), n = soma(a); let y = base;
    const presentes = chaves.filter((k) => r.anos[a]?.[k]);
    presentes.forEach((k, j) => {
      const h = Math.max(1, (alt * r.anos[a][k]) / topo), ultimo = j === presentes.length - 1, hh = Math.max(0.75, h - (ultimo ? 0 : 2)), q = ultimo ? Math.min(4, hh) : 0;
      y -= h;
      const x0 = cx - w / 2, yt = y + (h - hh), yb = yt + hh;
      s += `<path fill="${RESULTADOS[k].cor}" d="M${x0} ${yb}V${yt + q}Q${x0} ${yt} ${x0 + q} ${yt}H${x0 + w - q}Q${x0 + w} ${yt} ${x0 + w} ${yt + q}V${yb}Z"/>`;
    });
    s += `<text class="total" x="${cx}" y="${y - 6}" text-anchor="middle">${num(n)}</text><text x="${cx}" y="${A - 6}" text-anchor="middle">${a}</text><rect data-ano="${a}" x="${passo * i}" y="0" width="${passo}" height="${A}" fill="transparent"/>`;
  });
  caixa.innerHTML = `<svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Acórdãos por ano e resultado; os números estão na tabela abaixo">${s}</svg><div class="dica" hidden></div>`;
  const dica = caixa.querySelector(".dica");
  const mostrar = (e) => {
    const a = e.target.dataset?.ano; dica.hidden = !a; if (!a) return;
    dica.innerHTML = `<b>${a}</b><br>` + chaves.filter((k) => r.anos[a]?.[k]).map((k) => `${RESULTADOS[k].nome}: ${num(r.anos[a][k])}`).join("<br>");
    const x = +e.target.getAttribute("x") + passo / 2; dica.style.left = Math.max(0, Math.min(L - dica.offsetWidth, x - dica.offsetWidth / 2)) + "px";
  };
  caixa.onpointermove = caixa.onpointerdown = mostrar; caixa.onpointerleave = () => (dica.hidden = true);
  $("porAno").querySelector(".rolagem").innerHTML = `<table><thead><tr><th>Ano</th>${chaves.map((k) => `<th class="n">${RESULTADOS[k].nome}</th>`).join("")}</tr></thead><tbody>${anos.map((a) => `<tr><td>${a}</td>${chaves.map((k) => `<td class="n">${num(r.anos[a]?.[k] ?? 0)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

// ---------- lista
function marcar(texto, marcas, de = 0, ate = texto.length) {
  let s = "", p = de;
  for (const [a, b] of marcas) { if (b <= de || a >= ate) continue; s += esc(texto.slice(p, Math.max(p, a))) + `<mark>${esc(texto.slice(Math.max(a, de), Math.min(b, ate)))}</mark>`; p = Math.min(b, ate); }
  return s + esc(texto.slice(p, ate));
}
function melhorTrecho(texto, marcas, tam = 420) {
  if (texto.length <= tam * 1.25) return [0, texto.length];
  let melhor = 0, nota = -1;
  for (const [a] of marcas.length ? marcas : [[0]]) {
    const ini = Math.max(0, a - 70), dentro = marcas.filter((m) => m[0] >= ini && m[1] <= ini + tam);
    const n = new Set(dentro.map((m) => texto.slice(...m).toLowerCase())).size * 3 + dentro.length + (ini === 0 ? 1.5 : 0);
    if (n > nota) { nota = n; melhor = ini; }
  }
  while (melhor > 0 && !/\s/.test(texto[melhor - 1])) melhor--;
  let fim = Math.min(texto.length, melhor + tam);
  while (fim < texto.length && !/\s/.test(texto[fim])) fim++;
  return [melhor, fim];
}
async function maisResultados(n = vez) {
  const docs = await atual.pagina(mostrados.length, PAGINA);
  if (n !== vez) return;
  const base = mostrados.length; mostrados.push(...docs);
  $("lista").insertAdjacentHTML("beforeend", docs.map((d, i) => {
    const m = destaques(d.ementa, atual.consulta), [a, b] = melhorTrecho(d.ementa, m), R = RESULTADOS[d.resultado], cortada = a > 0 || b < d.ementa.length;
    return `<li data-i="${base + i}"><span class="desfecho"><i style="background:${R.cor}"></i>${R.nome}</span>
      <h3>${esc(d.tribunal)}, ${esc(processoBr(d.processo))}</h3>
      <p class="dados">${esc(d.orgao)}, relator(a) ${esc(d.relator)}. Julgado em ${dataBr(d.julgado)}. ${esc(d.materia)}.</p>
      <p class="ementa">${a ? "… " : ""}${marcar(d.ementa, m, a, b)}${b < d.ementa.length ? " …" : ""}</p>
      ${d.decisao ? `<p class="decidiu">Decisão: ${esc(d.decisao)}.</p>` : ""}
      <div class="linha-botoes">${cortada ? `<button class="botao leve" data-a="inteira">Ler ementa inteira</button>` : ""}<button class="botao leve" data-a="citar">Copiar citação</button><button class="botao leve" data-a="ementa">Copiar com ementa</button><a class="botao leve" href="${esc(d.link)}" target="_blank" rel="noopener">Abrir no ${esc(d.tribunal)}</a></div></li>`;
  }).join(""));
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
  const ts = cobertura.tribunais, total = ts.reduce((s, t) => s + t.n, 0);
  $("tribunais").insertAdjacentHTML("beforeend", (ts.length > 1 ? [["", "Todos"]] : [["", ts[0].sigla]]).concat(ts.length > 1 ? ts.map((t) => [t.sigla, t.sigla]) : []).map(([v, n]) => `<label><input type="checkbox" value="${v}"><span>${n}</span></label>`).join(""));
  marcarTribunais();
  $("inicio").innerHTML = `<p>${num(total)} acórdãos de ${ts.length === 1 ? `1 tribunal (${ts[0].sigla})` : `${ts.length} tribunais`}, julgados entre ${dataBr(ts.map((t) => t.de).sort()[0])} e ${dataBr(ts.map((t) => t.ate).sort().at(-1))}. Atualizado em ${dataBr(ts.map((t) => t.atualizado).sort().at(-1))}. <a href="cobertura.html">Ver a cobertura</a></p><p>Escreva o assunto com suas palavras. Use aspas para uma expressão exata e o sinal de menos para excluir uma palavra: <b class="junto">alimentos -avoengos</b>.</p>`;
  if (estado.q) pesquisar(false); else buscador.abrir(estado.t).catch(() => {}); // adianta o índice
})();
