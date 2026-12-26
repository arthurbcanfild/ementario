// Página de um tema: lê um arquivo pronto (dados/entendimentos/<tema>.json), sem baixar o índice da pesquisa.
import { CONFIG, RESULTADOS, outroEstado } from "./config.js";
import { num, dataBr, esc, processoBr, citacao, frasePlacar } from "./formatar.js";
import { $, recado, copiar, barraPlacar, graficoAnos, itemAcordao, alternarEmenta, porCento, NOMES_QUEM } from "./pecas.js";
import { quadroTribunais } from "./comparar.js";
import { destaques } from "./nucleo/busca.js";

const PAGINA = 5;
const p0 = new URLSearchParams(location.search), slug = (p0.get("t") ?? document.documentElement.dataset.tema ?? "").replace(/[^a-z0-9-]/g, "");
let T, porId, visiveis = [], mostrados = 0;
const est = { tribunal: "", orgao: "", quem: null, ano: "", resultado: "", recortes: new Set(), ordem: "relevancia" };

const nomeQuem = (q) => T.nomes?.[q] ?? NOMES_QUEM[q];
const aceitos = (p) => (p.aceitou ?? 0) + (p.em_parte ?? 0);

// Sem escolher tribunal, valem o STJ e o estado de base; os outros estados entram quando escolhidos.
const principais = () => T.dim.tribunal.filter((t) => !outroEstado(t)), vale = (sigla) => (est.tribunal ? sigla === est.tribunal : !outroEstado(sigla));
// tema de um tribunal só (o TST): no lugar da comparação entre tribunais, a página mostra as turmas dele
const doTST = () => T.dim.tribunal.length === 1 && T.dim.tribunal[0] === "TST", TURMA_MINIMO = 30;
const juntos = () => principais().sort((a) => (a === "STJ" ? -1 : 1)).join(" e ");

// ---------- contas sobre o cubo: [tribunal, órgão, ano, resultado, quem, recortes, quantidade]
function somar({ quem = est.quem, recortes = est.recortes, ano: soAno = est.ano, resultado = est.resultado } = {}) {
  const { dim } = T, dentro = dim.tribunal.map(vale), org = est.orgao ? dim.orgao.indexOf(est.orgao) : -1, q = quem === null ? -1 : dim.quem.indexOf(quem);
  const masc = [...recortes].reduce((m, i) => m | (1 << i), 0), r = { total: 0, placar: {}, anos: {} };
  if (quem !== null && q < 0) return r;
  for (const [t, o, a, x, k, m, n] of T.cubo) {
    if (!dentro[t] || (org >= 0 && o !== org) || (q >= 0 && k !== q) || (m & masc) !== masc) continue;
    const res = dim.resultado[x], ano = dim.ano[a]; if ((soAno && ano !== soAno) || (resultado && res !== resultado)) continue;
    r.total += n; r.placar[res] = (r.placar[res] ?? 0) + n; (r.anos[ano] ??= {})[res] = (r.anos[ano][res] ?? 0) + n;
  }
  return r;
}

// ---------- resumo
const CITAS = /\s*((?:\[[A-Z0-9]+-[\w-]+\]\s*)+)/g;
// "R$ 5.000,00" não pode quebrar entre o cifrão e o número
const escRS = (s) => esc(s).replace(/R\$ (?=\d)/g, "R$\u00a0");
// no meio da frase, o número único (20 algarismos) atrapalha a leitura: fica só na ementa, que abre ao toque
// com vários tribunais, "Apelação Cível" não diz de onde veio: entra a sigla
const varios = () => principais().length > 2;
const curto = (d) => (varios() && / \d{7}-[\d.]+$/.test(d.processo) ? d.tribunal : d.processo.replace(/ \d{7}-[\d.]+$/, ""));
const cita = (id, curta) => { const d = porId.get(id); return d ? `<a class="cita" data-uid="${esc(id)}" href="${esc(d.link)}" target="_blank" rel="noopener">${esc(processoBr(curta ? curto(d) : d.processo))}, <span>${dataBr(d.julgado)}</span></a>` : ""; };
const comCitas = (t) => escRS(t).replace(CITAS, (_, g) => { const l = [...g.matchAll(/\[([^\]]+)\]/g)].map((m) => cita(m[1], true)).filter(Boolean); return l.length ? ` (${l.join("; ")})` : ""; }).replace(/\)(?=[A-ZÀ-Úa-zà-ú])/g, ") ");
function desenharResumo() {
  const R = T.texto;
  if (!R) { $("resumo").innerHTML = `<h2>Resumo</h2><p>Este tema ainda não tem resumo. Os números e os acórdãos abaixo já estão prontos.</p>`; return; }
  const lado = (k) => (R[k].length ? `<div><h3>${esc(T.lados[k])}</h3><ul class="exemplos-lado">${R[k].map((id) => { const d = porId.get(id); return d ? `<li>${escRS(d.nota.texto)} <span class="junto">${cita(id)}</span></li>` : ""; }).join("")}</ul></div>` : `<div><h3>${esc(T.lados[k])}</h3><p>Nenhum entre os acórdãos lidos.</p></div>`);
  $("resumo").innerHTML = `<h2>Resumo</h2>
    <p class="leitura">Leitura de ${num(R.lidos)} acórdãos${R.de?.length ? ` do ${R.de.map(esc).join(", do ").replace(/, (do [^,]+)$/, " e $1")}` : ""} em ${dataBr(R.feito)}. Toque em uma citação para ver a ementa e o link oficial.</p>
    ${T.mudou.length ? `<p class="aviso"><b>Novidade depois deste resumo:</b> ${esc(T.mudou.join("; "))}. O texto abaixo ainda não considera isso.</p>` : ""}
    ${T.leis?.length ? `<div class="aviso atencao">${T.leis.map((l) => `<p><b>A ${/^Lei/.test(l.nome) ? "lei" : "regra"} mudou em ${dataBr(l.desde)}.</b> ${escRS(l.texto)} <a href="${esc(l.link)}" target="_blank" rel="noopener">${/^Lei/.test(l.nome) ? `Ler a ${esc(l.nome)}` : "Ler a notícia do STF"}</a></p>`).join("")}</div>` : ""}
    <p class="frase">${escRS(R.frase)}</p>${R.conclusivo ? "" : `<p>Os acórdãos lidos não permitem uma conclusão única.</p>`}
    ${R.pontos.map((p) => `<h3>${escRS(p.titulo)}</h3><p>${comCitas(p.texto)}</p>`).join("")}`;
  // no celular, recolhido: são duas telas de exemplos entre o resumo e a comparação
  $("lados").innerHTML = `<details ${matchMedia("(min-width: 60rem)").matches ? "open" : ""}><summary><h2>Decisões dos dois lados</h2></summary><div class="dois-lados">${lado("favor")}${lado("contra")}</div></details>`; $("lados").hidden = false;
}

// ---------- comparação entre tribunais
function desenharTribunais() {
  const h = quadroTribunais(T, comCitas); $("tribunais").hidden = $("irTribunais").hidden = !h; $("tribunais").innerHTML = h;
  // primeiro o que o STF e o STJ já fixaram, depois como cada tribunal aplica
  if (h && varios()) { $("tudo").classList.add("varios"); $("tribunais").before($("oficial")); $("irTribunais").before($("partes").querySelector('[href="#oficial"]')); }
  $("irTribunais").textContent = varios() ? "Tribunais" : juntos();
}
$("tribunais").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tribunal]"); if (!b) return;
  est.tribunal = b.dataset.tribunal; est.orgao = ""; desenharFiltros(); refazer(); $("acordaos").scrollIntoView();
});

// ---------- números
const linha = (attr, nome, r, ativo) => `<button type="button" ${attr} aria-pressed="${ativo}" ${r.total ? "" : "disabled"}><span>${esc(nome)}</span><b>${num(r.total)}</b><small>${r.total && !est.resultado ? porCento(aceitos(r.placar), r.total) : "–"}</small></button>`;
const cabeca = (a) => `<div class="linhas-cab" aria-hidden="true"><span>${a}</span><span>Acórdãos</span><span>Aceitos</span></div>`;
function desenharNumeros() {
  const r = somar(), f = frasePlacar(r.total, r.placar), geral = somar({ resultado: "" }), anos = somar({ ano: "" }).anos;
  $("total").textContent = r.total ? f.total : "";
  $("placar").innerHTML = geral.total ? `<p class="nota">O que aconteceu com o recurso ou pedido:</p>${barraPlacar(geral.placar, geral.total, { filtrar: true, escolhidos: est.resultado ? [est.resultado] : [] })}<p class="nota">Toque em um resultado ou em um ano para ver só esses. O placar conta recursos, não teses. Negar o recurso de um lado pode ser vitória do outro.</p>` : `<p>Nenhum acórdão com esses filtros.</p>`;
  $("grafico").innerHTML = $("tabela").innerHTML = ""; if (Object.keys(anos).length) graficoAnos($("grafico"), $("tabela"), anos, { ano: est.ano, aoEscolher: (a) => { est.ano = a; refazer(); } });
  $("recortes").innerHTML = `<div class="linhas">${cabeca("A ementa fala de")}${T.recortes.map((n, i) => linha(`data-r="${i}"`, n, somar({ recortes: new Set([...est.recortes, i]) }), est.recortes.has(i))).join("")}</div>`;
  desenharTurmas();
  const todos = ["defesa", "mp", "autor", "reu", ""].filter((q) => T.dim.quem.includes(q)).map((q) => [q, somar({ quem: q })]), ni = todos.find(([q]) => q === "")?.[1].total ?? 0, soma = todos.reduce((s, [, x]) => s + x.total, 0);
  // com poucos identificados, uma tabela enganaria: fica só a frase
  const poucos = T.quemPoucos; $("notaQuem").textContent = poucos ? `Neste assunto, a ementa só deixa claro quem recorreu em ${num(soma - ni)} de ${num(soma)} acórdãos. É pouco para um placar por quem recorreu; quando dá para saber, está escrito em cada acórdão abaixo.` : `A ementa permitiu identificar em ${num(soma - ni)} de ${num(soma)} acórdãos. O percentual de cada lado vale só para esses.`;
  $("quem").innerHTML = poucos ? "" : `<div class="linhas">${cabeca("Quem recorreu ou pediu")}${todos.map(([q, x]) => linha(`data-q="${q}"`, nomeQuem(q), x, est.quem === q)).join("")}</div>`;
  $("ativos").innerHTML = [...est.recortes].map((i) => [`data-r="${i}"`, T.recortes[i]]).concat(est.tribunal ? [[`data-t="${est.tribunal}"`, est.tribunal]] : [], doTST() && est.orgao ? [[`data-orgao="${esc(est.orgao)}"`, est.orgao]] : [], est.quem === null ? [] : [[`data-q="${est.quem}"`, nomeQuem(est.quem)]], est.ano ? [[`data-ano="${est.ano}"`, est.ano]] : [], est.resultado ? [[`data-resultado="${est.resultado}"`, RESULTADOS[est.resultado].nome]] : []).map(([a, n]) => `<button type="button" ${a} aria-label="Retirar filtro ${esc(n)}">${esc(n)} ✕</button>`).join("");
}
function desenharTurmas() {
  const caixa = $("turmas"); caixa.hidden = !doTST(); if (caixa.hidden) return;
  const cont = new Map(), { orgao } = est; for (const [, o, , , , , n] of T.cubo) cont.set(o, (cont.get(o) ?? 0) + n);
  const l = [...cont].filter(([, n]) => n >= TURMA_MINIMO).map(([o]) => T.dim.orgao[o]).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })).map((o) => { est.orgao = o; return [o, somar()]; }); est.orgao = orgao;
  $("porTurma").innerHTML = `<div class="linhas">${cabeca("Órgão julgador")}${l.map(([o, x]) => linha(`data-orgao="${esc(o)}"`, SECOES[o] ?? o, x, orgao === o)).join("")}</div>`;
}
const SECOES = { "Subseção I Especializada em Dissídios Individuais": "SDI-1 (resolve divergência entre turmas)", "Subseção II Especializada em Dissídios Individuais": "SDI-2 (ações rescisórias e mandados de segurança)", "Seção Especializada em Dissídios Coletivos": "SDC (dissídios coletivos)" };
function desenharFiltros() {
  $("tribunal").innerHTML = `<option value="">${principais().length < T.dim.tribunal.length ? juntos() : T.dim.tribunal.length > 1 ? "Todos" : `${esc(T.dim.tribunal[0])} (único na base)`}</option>` + (T.dim.tribunal.length > 1 ? T.dim.tribunal.map((t) => `<option>${esc(t)}</option>`).join("") : "");
  const cont = new Map(), dentro = T.dim.tribunal.map(vale);
  for (const [t, o, , , , , n] of T.cubo) if (dentro[t]) cont.set(o, (cont.get(o) ?? 0) + n);
  $("orgao").innerHTML = `<option value="">Todos</option>` + [...cont].sort((a, b) => b[1] - a[1]).map(([o, n]) => `<option value="${esc(T.dim.orgao[o])}">${esc(T.dim.orgao[o])} (${num(n)})</option>`).join("");
  $("tribunal").value = est.tribunal; $("orgao").value = est.orgao;
}

// ---------- compartilhar: o endereço próprio do tema mostra título e pergunta no cartão do link
$("compartilhar").onclick = async () => {
  const url = `${CONFIG.endereco}tema-${T.slug}.html`;
  if (navigator.share) try { await navigator.share({ title: T.titulo, text: T.pergunta, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  copiar(url, "Link copiado.");
};

// ---------- acórdãos
function marcasDe(d) {
  if (d.nota?.trecho) { const m = new RegExp(d.nota.trecho.trim().split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")).exec(d.ementa); if (m) return [[m.index, m.index + m[0].length]]; }
  return destaques(d.ementa, T.consulta);
}
const notaDe = (d) => (d.nota ? `<p class="anota"><b>Nota:</b> ${escRS(d.nota.texto)}${d.quem ? ` <span class="junto">Quem recorreu: ${esc(d.quem === "mp" || /^INSS/.test(nomeQuem(d.quem)) ? nomeQuem(d.quem) : nomeQuem(d.quem).toLowerCase())}.</span>` : ""}</p>` : "");
const item = (d) => itemAcordao(d, marcasDe(d), d.uid, { nota: notaDe(d) });
function desenharLista(zerar = true) {
  if (zerar) {
    const masc = [...est.recortes].reduce((m, i) => m | (1 << i), 0);
    visiveis = T.docs.filter((d) => vale(d.tribunal) && (!est.orgao || d.orgao === est.orgao) && (est.quem === null || d.quem === est.quem) && (!est.ano || d.julgado.startsWith(est.ano)) && (!est.resultado || d.resultado === est.resultado) && (d.m & masc) === masc);
    if (est.ordem === "recentes") visiveis = [...visiveis].sort((a, b) => (a.julgado < b.julgado ? 1 : -1));
    mostrados = 0; $("lista").replaceChildren();
    const u = new URLSearchParams({ q: T.pesquisa }); for (const [k, v] of Object.entries(T.filtros)) for (const x of v) u.append(k, x);
    // a pesquisa abre só com os tribunais principais: tema que tem outro precisa dizer quais
    for (const t of est.tribunal ? [est.tribunal] : principais().every((s) => s === "STJ" || s === CONFIG.estado) ? [] : principais()) u.append("t", t); if (est.orgao) u.append("orgao", est.orgao); if (est.resultado && !doTST()) u.append("resultado", est.resultado); if (est.ano) { u.set("de", `${est.ano}-01-01`); u.set("ate", `${est.ano}-12-31`); } if (est.ordem === "recentes") u.set("ordem", "recentes");
    $("naPesquisa").href = "./?" + u;
    const total = somar().total;
    $("notaLista").textContent = visiveis.length ? `Aqui estão ${num(visiveis.length)} dos ${num(total)} acórdãos com esses filtros: os lidos para o resumo, os mais novos e exemplos de cada recorte.` : `Nenhum dos acórdãos separados para esta página tem esses filtros. Veja todos na pesquisa.`;
  }
  const l = visiveis.slice(mostrados, mostrados + PAGINA); mostrados += l.length;
  $("lista").insertAdjacentHTML("beforeend", l.map(item).join("")); $("mais").hidden = mostrados >= visiveis.length;
}

function desenharOficial() {
  const texto = (x) => { const v = x.texto.length > 700 ? x.texto.slice(0, 500).replace(/\s+\S*$/, "") : ""; return v ? `${esc(v)} … <details class="resto"><summary>Ler o texto inteiro</summary>${esc(x.texto)}</details>` : esc(x.texto); };
  $("oficial").innerHTML = `<h2>${doTST() ? "Súmulas, orientações e temas do STF e do TST" : "Súmulas e temas do STF e do STJ"}</h2>` + (T.precedentes.length ? `<ul class="oficiais">${T.precedentes.map((x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.nome)}</a>${x.situacao ? ` <small>${esc(x.situacao)}</small>` : ""}<div>${x.falta ? "Questão: " : x.semTese ? "<b>Ainda sem tese fixada.</b> Questão em análise: " : ""}${texto(x)}</div></li>`).join("")}</ul>
    <p class="nota">Fontes: ${doTST() ? "pesquisa de jurisprudência do TST (súmulas e orientações) e Banco Nacional de Precedentes do CNJ (temas do STF e do TST)" : "Superior Tribunal de Justiça e Banco Nacional de Precedentes do CNJ (textos do STF)"}, listas de ${dataBr(T.precedentesEm)}.</p>` : `<p>Não encontramos súmula ou tema do STF ou do ${doTST() ? "TST" : "STJ"} sobre este assunto.</p>`);
}

const refazer = () => { desenharNumeros(); desenharLista(); };
const alternar = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const x = b.dataset, sel = x.r !== undefined ? `#recortes [data-r="${x.r}"]` : x.resultado ? `#placar [data-resultado="${x.resultado}"]` : x.orgao ? `#porTurma [data-orgao="${x.orgao}"]` : `#quem [data-q="${x.q}"]`;
  if (b.dataset.r !== undefined) { const i = +b.dataset.r; est.recortes.has(i) ? est.recortes.delete(i) : est.recortes.add(i); }
  else if (b.dataset.q !== undefined) est.quem = est.quem === b.dataset.q ? null : b.dataset.q;
  else if (x.resultado) est.resultado = est.resultado === x.resultado ? "" : x.resultado;
  else if (x.orgao) { est.orgao = est.orgao === x.orgao ? "" : x.orgao; desenharFiltros(); }
  else if (x.ano) est.ano = "";
  else if (x.t) { est.tribunal = est.orgao = ""; desenharFiltros(); }
  refazer(); if (e.currentTarget.id !== "ativos") document.querySelector(sel)?.focus({ preventScroll: true });
};
for (const x of ["recortes", "quem", "ativos", "placar", "porTurma"]) $(x).addEventListener("click", alternar);
$("tribunal").onchange = () => { est.tribunal = $("tribunal").value; est.orgao = ""; desenharFiltros(); refazer(); };
$("orgao").onchange = () => { est.orgao = $("orgao").value; refazer(); };
$("ordem").onchange = () => { est.ordem = $("ordem").value; desenharLista(); };
$("mais").onclick = () => desenharLista(false);
document.addEventListener("click", (e) => {
  const c = e.target.closest("a.cita");
  if (c && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); $("citado").innerHTML = item(porId.get(c.dataset.uid)); $("folha").showModal(); $("folha").querySelector(".corpo").scrollTop = 0; return; }
  const b = e.target.closest(".lista button[data-a]"); if (!b) return;
  const li = b.closest("li"), d = porId.get(li.dataset.i);
  if (b.dataset.a === "citar") copiar(citacao(d), "Citação copiada.");
  if (b.dataset.a === "ementa") copiar(`${d.ementa}\n${citacao(d)}`, "Ementa e citação copiadas.");
  if (b.dataset.a === "inteira") alternarEmenta(b, d, marcasDe(d));
});
$("folha").addEventListener("click", (e) => { if (e.target === $("folha") || e.target.closest("[data-fechar]")) $("folha").close(); });

// A barra marca a parte que está na tela. Só em uma coluna: na tela larga, duas partes aparecem ao mesmo tempo.
function marcarParte() {
  const barra = $("partes").firstElementChild, links = [...barra.querySelectorAll("a:not([hidden])")], naTela = new Set();
  const vigia = new IntersectionObserver((es) => {
    for (const e of es) naTela[e.isIntersecting ? "add" : "delete"]("#" + e.target.id);
    const aqui = links.find((a) => naTela.has(a.hash)); if (!aqui) return;
    for (const a of links) a === aqui ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current");
    barra.scrollLeft = aqui.offsetLeft - barra.offsetLeft - 60;
  }, { rootMargin: "-15% 0px -70%" });
  for (const a of links) vigia.observe($(a.hash.slice(1)));
}

try {
  const r = await fetch(`${CONFIG.dados}entendimentos/${slug}.json`, { cache: "no-cache" });
  if (!slug || r.status === 404) throw Object.assign(new Error("tema"), { semTema: true });
  T = await r.json(); porId = new Map(T.docs.map((d) => [d.uid, d]));
  document.title = `${T.titulo} | ${CONFIG.nome}`; document.body.dataset.area = T.area; $("area").hidden = false; $("titulo").textContent = T.titulo; $("pergunta").textContent = T.pergunta; $("compartilhar").hidden = false;
  $("tudo").hidden = $("partes").hidden = false; $("carregando").hidden = true;
  $("limites").innerHTML = `<p class="nota">São ${num(T.total)} acórdãos de ${dataBr(T.de)} a ${dataBr(T.ate)}, encontrados por uma pesquisa pronta. A base pode não ter todos os julgados. Recortes e quem recorreu saem de regras automáticas sobre a ementa e podem ter erro.</p>${doTST() ? `<p class="nota">No TST, o mesmo acórdão costuma tratar de vários assuntos. Aqui o resultado é o deste assunto, tirado do trecho da ementa que fala dele; na pesquisa, aparece o do recurso inteiro. Boa parte é agravo contra a decisão que barrou o recurso: quando ele é negado, em geral o TST não chegou a examinar o assunto.</p>` : ""}${T.avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}`;
  desenharResumo(); desenharTribunais(); desenharFiltros(); desenharNumeros(); desenharOficial(); desenharLista(); if (!matchMedia("(min-width: 60rem)").matches) marcarParte();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
} catch (e) {
  if (!e.semTema) console.error(e);
  $("carregando").hidden = true; $("titulo").textContent = "Entendimentos"; $("aviso").hidden = false; $("aviso").classList.add("erro");
  $("aviso").innerHTML = e.semTema ? `<p>Esse tema não existe. <a href="entendimentos.html">Ver todos os temas</a></p>` : `<p>Não foi possível carregar o tema. Confira sua conexão e recarregue a página.</p>`;
}
