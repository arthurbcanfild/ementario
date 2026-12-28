// O que o STJ, o STF e o TST ainda vão decidir. Lê um arquivo pronto (dados/entendimentos/a-decidir.json); o filtro fica no endereço.
import { fonteWeb } from "./fonte_web.js";
import { $, aDecidir } from "./pecas.js";
import { CONFIG } from "./config.js";
import { esc, num, dataBr } from "./formatar.js";
import { semAcento } from "./nucleo/texto.js";

const p = new URLSearchParams(globalThis.location?.search), PAGINA = 20;
const est = { texto: p.get("f") ?? "", area: p.get("area") ?? "", t: p.get("t") ?? "", para: p.get("para") === "1" };
const CASAS = ["STJ", "STF", "TST"], PARAM = new Set(["todos", "segunda", "recurso"]);
let itens = [], em = {}, mostrados = PAGINA, selecionadoChave = "";
const ehCelular = () => globalThis.matchMedia?.("(max-width: 620px)")?.matches ?? false;
const rolarParaResultados = () => { $("quantos")?.scrollIntoView?.({ behavior: "smooth", block: "start" }); };
const chaveItem = (x) => `${x.t}-${x.n}`;
const normBusca = (s) => semAcento(String(s ?? "")).toLowerCase().replace(/(\d)\.(\d{3})\b/g, "$1$2");

export function filtrar(l, { texto = "", area = "", t = "", para = false }) {
  const q = normBusca(texto).split(/\s+/).filter(Boolean);
  return l.filter((x) => (!t || x.t === t) && (!area || x.area === area) && (!para || PARAM.has(x.suspende)) && (!q.length || q.every((w) => (x.busca ??= normBusca(`${x.nome} ${x.n} ${x.questao} ${x.area} ${(x.temas ?? []).map((y) => y.titulo).join(" ")}`)).includes(w))));
}

const cortarPrevia = (s, max = 96) => {
  const limpo = String(s ?? "").replace(/\s+/g, " ").trim();
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max);
  const ultimo = corte.lastIndexOf(" ");
  return (ultimo > max * 0.6 ? corte.slice(0, ultimo) : corte).replace(/[.,;:–—-]+$/, "") + "…";
};

export function previaPendente(x, max = 96, { foraDoFiltro = false } = {}) {
  const partes = [x.t];
  if (x.area) partes.push(x.area);
  if (x.julgado) partes.push("Já julgado (tese por publicar)");
  else if (PARAM.has(x.suspende)) partes.push("Para processos");
  if (foraDoFiltro && !x.julgado) partes.push("em outros filtros");
  if (x.questao) partes.push(cortarPrevia(x.questao, max));
  return partes.join(" · ");
}

function ordenarCandidatos(lista, texto) {
  const mNum = /(?:^|\b)(?:tema\s*(?:n[ºo°.]*\s*)?)?(\d{1,5})(?:\b|$)/i.exec(normBusca(texto));
  const numAlvo = mNum ? String(Number(mNum[1])) : "";
  return [...lista].sort((a, b) => {
    const aExato = numAlvo && String(a.n) === numAlvo ? 1 : 0;
    const bExato = numAlvo && String(b.n) === numAlvo ? 1 : 0;
    return bExato - aExato || Number(Boolean(a.julgado)) - Number(Boolean(b.julgado));
  });
}

export function sugerirPendentes(lista, { texto = "", area = "", t = "", para = false } = {}, limite = 6) {
  const bruto = String(texto ?? "").trim();
  if (!bruto || (!/\d/.test(bruto) && bruto.length < 2)) {
    return { itens: [], total: 0, foraDoFiltro: false };
  }
  const mCasa = /\b(stj|stf|tst)\b/i.exec(bruto);
  const casaHint = mCasa ? mCasa[1].toUpperCase() : "";
  const conflitoCasa = Boolean(t && casaHint && casaHint !== t);

  const dentro = ordenarCandidatos(filtrar(lista, { texto: bruto, area, t, para }), bruto);
  if (dentro.length && !conflitoCasa) {
    return { itens: dentro.slice(0, limite).map((item) => ({ item, foraDoFiltro: false })), total: dentro.length, foraDoFiltro: false };
  }
  if (!area && !t && !para) {
    return { itens: [], total: 0, foraDoFiltro: false };
  }
  const amplo = ordenarCandidatos(filtrar(lista, { texto: bruto, t: conflitoCasa ? casaHint : "", area: "", para: false }), bruto);
  if (amplo.length) {
    return { itens: amplo.slice(0, limite).map((item) => ({ item, foraDoFiltro: true })), total: amplo.length, foraDoFiltro: true };
  }
  return { itens: dentro.slice(0, limite).map((item) => ({ item, foraDoFiltro: false })), total: dentro.length, foraDoFiltro: false };
}

function urlDaEscolha(item, foraDoFiltro) {
  const u = new URLSearchParams({ f: item.nome });
  const t = foraDoFiltro ? (est.t && est.t !== item.t ? item.t : est.t) : est.t;
  const area = foraDoFiltro ? (est.area && est.area !== item.area ? "" : est.area) : est.area;
  const para = foraDoFiltro ? (est.para && !PARAM.has(item.suspende) ? false : est.para) : est.para;
  if (t) u.set("t", t);
  if (area) u.set("area", area);
  if (para) u.set("para", "1");
  return `?${u}`;
}

function desenhar() {
  const u = new URLSearchParams(); if (est.texto.trim()) u.set("f", est.texto.trim()); if (est.t) u.set("t", est.t); if (est.area) u.set("area", est.area); if (est.para) u.set("para", "1");
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
  const semCasa = filtrar(itens, { ...est, t: "" }), l = est.t ? semCasa.filter((x) => x.t === est.t) : semCasa;
  let faltam = l.filter((x) => !x.julgado), prontos = l.filter((x) => x.julgado);
  if (selecionadoChave) {
    const pos = faltam.findIndex((x) => chaveItem(x) === selecionadoChave);
    if (pos > 0) faltam = [faltam[pos], ...faltam.slice(0, pos), ...faltam.slice(pos + 1)];
  }
  const conta = (t) => semCasa.filter((x) => !x.julgado && (!t || x.t === t)).length;
  $("tribunal").innerHTML = ["", ...CASAS].map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === est.t}">${t || "Todos"} <small>${conta(t)}</small></button>`).join("");
  $("quantos").textContent = faltam.length ? `${faltam.length} ${faltam.length === 1 ? "questão espera" : "questões esperam"} decisão. As mais novas de cada tribunal vêm primeiro.` : "Nenhuma questão com esse filtro.";
  if (faltam.length) {
    $("lista").innerHTML = faltam.slice(0, mostrados).map(aDecidir).join("");
  } else {
    const temFiltro = Boolean(est.t || est.area || est.para);
    const amplos = temFiltro && est.texto.trim() ? filtrar(itens, { texto: est.texto }).filter((x) => !x.julgado) : [];
    $("lista").innerHTML = amplos.length
      ? `<li class="vazio"><p>Nenhuma questão com os filtros atuais. Encontramos <b>${num(amplos.length)}</b> ${amplos.length === 1 ? "questão" : "questões"} em outros tribunais ou áreas.</p><button type="button" class="botao leve" data-limpar-filtros>Mostrar todas as questões</button></li>`
      : prontos.length
        ? `<li class="vazio"><p>Esta questão já foi julgada e aguarda a publicação da tese oficial — veja abaixo em <b>Já julgadas</b>.</p></li>`
        : "";
  }
  $("mais").hidden = faltam.length <= mostrados;
  $("avisos").hidden = false;
  $("avisos").innerHTML = (prontos.length ? `<details class="dobra" id="jaJulgadas"${!faltam.length ? " open" : ""}><summary>Já julgadas, mas a tese ainda não saiu na lista oficial (${prontos.length})</summary><ul class="oficiais a-decidir">${prontos.map(aDecidir).join("")}</ul></details>` : "") +
    `<h2>Se o seu processo parou</h2><p>A lei permite pedir que o processo continue quando o caso é diferente da questão que vai ser decidida (art. 1.037, §§ 9º a 13, do CPC). O prazo para julgar é de um ano, e nem sempre é cumprido (§ 4º).</p>
    <p class="nota">Só a lista do STJ informa a data de escolha e se os processos param. No STF e no TST, confira na página do tema. A área foi separada pelo site, por palavras. Fontes: Superior Tribunal de Justiça, lista de ${dataBr(em.STJ)}; Banco Nacional de Precedentes do CNJ (STF), lista de ${dataBr(em.STF)}; TST, lista de ${dataBr(em.TST)}.</p>`;
}

function ligarSugestoesPendentes(campo, caixa, aoEscolher, aoVerTodos) {
  let opcoes = [], n = -1;
  const fechar = () => {
    caixa.hidden = true; n = -1;
    campo.setAttribute("aria-expanded", "false");
    campo.removeAttribute("aria-activedescendant");
  };
  const marcar = (i) => {
    n = i;
    opcoes.forEach((o, j) => o.setAttribute("aria-selected", j === n));
    if (n >= 0) {
      campo.setAttribute("aria-activedescendant", opcoes[n].id);
      opcoes[n].scrollIntoView({ block: "nearest" });
    } else campo.removeAttribute("aria-activedescendant");
  };
  const abrir = () => {
    const sug = sugerirPendentes(itens, { ...est, texto: campo.value }, 6);
    if (!sug.itens.length) return fechar();
    let i = 0;
    const linhas = sug.itens.map(({ item, foraDoFiltro }) =>
      `<a role="option" id="sug${i++}" class="sug-sumula" href="${esc(urlDaEscolha(item, foraDoFiltro))}" data-chave="${esc(chaveItem(item))}" data-fora="${foraDoFiltro ? "1" : ""}"><b>${esc(item.nome)}</b><small>${esc(previaPendente(item, 96, { foraDoFiltro }))}</small></a>`
    );
    if (sug.total > sug.itens.length) {
      linhas.push(`<a role="option" id="sug${i++}" class="tema" href="#" data-ver-todos="${sug.foraDoFiltro ? "1" : ""}"><b>Ver todas as ${num(sug.total)} questões</b><small>${sug.foraDoFiltro ? "Ajusta os filtros e mostra a lista completa" : "Fecha o teclado e mostra a lista abaixo"}</small></a>`);
    }
    caixa.innerHTML = linhas.join("");
    opcoes = [...caixa.children];
    caixa.hidden = false;
    campo.setAttribute("aria-expanded", "true");
    marcar(-1);
  };
  campo.addEventListener("input", abrir);
  campo.addEventListener("focus", () => {
    if (ehCelular()) $("filtro").scrollIntoView?.({ block: "start", behavior: "smooth" });
    if (campo.value.trim()) abrir();
  });
  campo.addEventListener("keydown", (e) => {
    if (caixa.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); return fechar(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const t = opcoes.length + 1;
      marcar(((n + 1 + (e.key === "ArrowDown" ? 1 : t - 1)) % t) - 1);
    }
    if (e.key === "Enter" && n >= 0) { e.preventDefault(); opcoes[n].click(); }
  });
  caixa.addEventListener("click", (e) => {
    const verTodos = e.target.closest("[data-ver-todos]");
    if (verTodos && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); fechar();
      aoVerTodos(verTodos.dataset.verTodos === "1");
      return;
    }
    const opt = e.target.closest("[data-chave]");
    if (opt && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); fechar();
      aoEscolher(opt.dataset.chave, opt.dataset.fora === "1");
    }
  });
  document.addEventListener("click", (e) => { if (!caixa.contains(e.target) && e.target !== campo) fechar(); });
  return fechar;
}

if (typeof document !== "undefined") try {
  ({ em, itens } = await fonteWeb(CONFIG.dados).json("entendimentos/a-decidir.json", true));
  const areas = [...new Set(itens.map((x) => x.area))].sort((a, b) => (a === "Outros assuntos") - (b === "Outros assuntos") || a.localeCompare(b, "pt-BR"));
  if (!areas.includes(est.area)) est.area = ""; if (!CASAS.includes(est.t)) est.t = "";
  $("area").innerHTML = `<option value="">Todas</option>${areas.map((a) => `<option>${esc(a)}</option>`).join("")}`;
  $("f").value = est.texto; $("area").value = est.area; $("para").checked = est.para;
  $("filtro").hidden = $("tribunal").hidden = $("quantos").hidden = false;
  const mudou = () => { mostrados = PAGINA; desenhar(); };
  let espera;
  const fecharSugestoes = ligarSugestoesPendentes(
    $("f"),
    $("sugestoes"),
    (chave, foraDoFiltro) => {
      clearTimeout(espera);
      const item = itens.find((x) => chaveItem(x) === chave);
      if (!item) return;
      if (foraDoFiltro) {
        if (est.t && est.t !== item.t) est.t = "";
        if (est.area && est.area !== item.area) { est.area = ""; $("area").value = ""; }
        if (est.para && !PARAM.has(item.suspende)) { est.para = false; $("para").checked = false; }
      }
      selecionadoChave = chave;
      est.texto = $("f").value = item.nome;
      mudou();
      $("f").blur();
      if (item.julgado && $("jaJulgadas")) $("jaJulgadas").scrollIntoView?.({ behavior: "smooth", block: "start" });
      else rolarParaResultados();
    },
    (ajustarFiltros) => {
      clearTimeout(espera);
      selecionadoChave = "";
      est.texto = $("f").value;
      if (ajustarFiltros) {
        est.t = est.area = "";
        est.para = false;
        $("area").value = "";
        $("para").checked = false;
      }
      mudou();
      $("f").blur();
      rolarParaResultados();
    }
  );
  $("f").addEventListener("input", () => { selecionadoChave = ""; clearTimeout(espera); espera = setTimeout(() => { est.texto = $("f").value; mudou(); }, 100); });
  $("area").addEventListener("change", () => { selecionadoChave = ""; est.area = $("area").value; mudou(); fecharSugestoes(); });
  $("para").addEventListener("change", () => { selecionadoChave = ""; est.para = $("para").checked; mudou(); fecharSugestoes(); });
  $("tribunal").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; selecionadoChave = ""; est.t = b.dataset.t; mudou(); fecharSugestoes(); $("tribunal").querySelector(`[data-t="${est.t}"]`).focus({ preventScroll: true }); });
  $("lista").addEventListener("click", (e) => {
    const limpar = e.target.closest("[data-limpar-filtros]");
    if (!limpar) return;
    est.t = est.area = ""; est.para = false; $("area").value = ""; $("para").checked = false; mudou();
  });
  $("mais").addEventListener("click", () => { const n = mostrados; mostrados += PAGINA; desenhar(); $("lista").children[n]?.querySelector("a")?.focus({ preventScroll: true }); });
  $("filtro").addEventListener("submit", (e) => {
    e.preventDefault(); clearTimeout(espera); fecharSugestoes();
    selecionadoChave = ""; est.texto = $("f").value; mudou();
    $("f").blur();
    if (ehCelular()) rolarParaResultados();
  });
  desenhar();
} catch { $("lista").innerHTML = "<li>Não foi possível carregar a lista. Confira sua conexão e recarregue a página.</li>"; }
