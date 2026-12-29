// Busca instantânea de súmulas, teses repetitivas, OJs e enunciados no navegador.
import { montarCatalogo, filtrarCatalogo, sugerirSumulas, previaSumula, destacarTexto, consultaParaAcordaos, ORIGENS, TIPOS } from "./nucleo/sumulas.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG } from "./config.js";
import { esc, num, dataBr } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id);
const PAGINA = 25;
const ROTULO_ORIGEM = { "": "Todas", STF: "STF", STJ: "STJ", TST: "TST", CJF: "CJF", FONAJE: "FONAJE", FONAJEF: "FONAJEF", FONAVID: "FONAVID", Outras: "CNJ / Outras" };

const params = new URLSearchParams(globalThis.location?.search);
const est = {
  texto: params.get("q") ?? "",
  origem: ORIGENS.includes(params.get("origem")) ? params.get("origem") : "",
  tipo: Object.hasOwn(TIPOS, params.get("tipo") ?? "") ? params.get("tipo") : "",
  colecao: params.get("colecao") ?? "",
  incluirCanceladas: params.get("canceladas") === "1",
};

let itens = [], mostrados = PAGINA, visiveis = [], datas = {}, fontesForuns = [], faltaram = [], relogio, selecionadoId = params.get("verbete") ?? "";
const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };
const ehCelular = () => globalThis.matchMedia?.("(max-width: 620px)")?.matches ?? false;
const rolarParaResultados = () => { $("quantos")?.scrollIntoView?.({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }); };

function urlDaEscolha(item, foraDoFiltro) {
  const u = new URLSearchParams({ q: item.titulo, verbete: item.id });
  const tipo = foraDoFiltro ? (est.tipo && est.tipo !== item.tipo ? item.tipo : est.tipo) : est.tipo;
  const origem = foraDoFiltro ? (est.origem && est.origem !== item.origem ? item.origem : est.origem) : est.origem;
  const colecao = foraDoFiltro ? (est.colecao && est.colecao !== item.colecao ? item.colecao : est.colecao) : est.colecao;
  if (origem) u.set("origem", origem);
  if (tipo) u.set("tipo", tipo);
  if (colecao) u.set("colecao", colecao);
  if (est.incluirCanceladas || item.cancelada) u.set("canceladas", "1");
  return `?${u}`;
}

function cartao(x, idx) {
  const linkSeguro = /^https?:\/\//i.test(x.link) ? x.link : "";
  const badges = [
    `<span class="sigla">${esc(x.origem === "Outras" ? "CNJ / Outras" : x.origem)}</span>`,
    x.cancelada ? `<span class="selo-sumula selo-cancelada">${esc(x.situacao || "Cancelada")}</span>` : "",
    x.tipo === "enunciado" ? `<span class="selo-sumula">Não vinculante</span>` : "",
    !x.cancelada && x.semTese ? `<span class="selo-sumula selo-pendente">Ainda sem tese</span>` : "",
    x.julgado ? `<small>${esc(dataBr(x.julgado))}</small>` : "",
  ].filter(Boolean).join("");
  const textoHtml = destacarTexto(x.texto, est.texto);
  const questaoHtml = x.questao ? `<details class="sumula-questao"><summary>Questão submetida a julgamento</summary><p>${destacarTexto(x.questao, est.texto)}</p></details>` : "";
  // "Aprovado" é o normal de uma súmula: só avisa quando há algo diferente.
  const notaSituacao = x.situacao && !x.cancelada && !/^aprovad[ao]\.?$/i.test(x.situacao) ? `<p class="nota">Situação: ${esc(x.situacao)}</p>` : "";
  const notaLeis = x.leis ? `<p class="nota">${esc(x.leis)}</p>` : "";
  const assuntosHtml = x.editorial && x.assuntos.length ? `<p class="nota">Assuntos: ${destacarTexto(x.assuntos.join(" · "), est.texto)}</p>` : "";
  const notaEditorial = x.editorial && x.texto ? `<p><b>Síntese editorial:</b> ${textoHtml}</p>` : "";
  const aviso = x.nota ? `<p class="nota">${esc(x.nota)}${/^https:\/\//i.test(x.conferir) ? ` <a href="${esc(x.conferir)}" target="_blank" rel="noopener">Conferir referência</a>` : ""}</p>` : "";
  return `<li class="sumula-item${x.cancelada ? " sumula-cancelada" : ""}">
    <div class="sumula-cabeca">${badges}</div>
    <h2>${destacarTexto(x.titulo, est.texto)}</h2>
    ${x.editorial ? assuntosHtml + notaEditorial : `<p class="sumula-texto">${textoHtml}</p>`}
    ${aviso}${questaoHtml}${notaSituacao}${notaLeis}
    <div class="sumula-acoes">
      <button type="button" class="botao leve" data-copiar="${idx}">${x.editorial ? "Copiar referência" : "Copiar texto"}</button>
      <a class="botao leve" href="${esc(consultaParaAcordaos(x))}">${x.tipo === "enunciado" ? "Pesquisar menções" : "Pesquisar acórdãos"}</a>
      ${linkSeguro ? `<a class="botao texto" href="${esc(linkSeguro)}" target="_blank" rel="noopener">Fonte oficial</a>` : ""}
    </div>
  </li>`;
}

function desenhar() {
  const u = new URLSearchParams();
  if (selecionadoId) u.set("verbete", selecionadoId);
  if (est.texto.trim()) u.set("q", est.texto.trim());
  if (est.origem) u.set("origem", est.origem);
  if (est.tipo) u.set("tipo", est.tipo);
  if (est.colecao) u.set("colecao", est.colecao);
  if (est.incluirCanceladas) u.set("canceladas", "1");
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);

  const semOrigem = filtrarCatalogo(itens, { ...est, origem: "", colecao: "" });
  const conta = (o) => (o ? semOrigem.filter((x) => x.origem === o).length : semOrigem.length);
  $("origem").innerHTML = ["", ...ORIGENS]
    .filter((o) => !o || o === est.origem || itens.some((x) => x.origem === o))
    .map((o) => `<option value="${esc(o)}">${esc(o ? ROTULO_ORIGEM[o] : "Todas as origens")} (${num(conta(o))})</option>`)
    .join("");
  $("origem").value = est.origem;
  for (const b of $("tiposRapidos").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.tipo === est.tipo));
  const origensDisponiveis = ORIGENS.filter(o => o === est.origem || semOrigem.some(x => x.origem === o));
  $("origensRapidas").hidden = Boolean(est.texto.trim()) || !origensDisponiveis.length;
  $("origem").closest("label").hidden = !$("origensRapidas").hidden;
  $("origensRapidas").innerHTML = ["", ...origensDisponiveis].map(o => `<button type="button" data-origem="${esc(o)}" aria-pressed="${o === est.origem}">${esc(o ? ROTULO_ORIGEM[o] : "Todas as origens")}</button>`).join("");
  const series = fontesForuns.filter(c => c.origem === est.origem);
  $("caixaColecao").hidden = series.length <= 1;
  $("colecao").innerHTML = '<option value="">Todas as áreas</option>' + series.map(c => `<option value="${esc(c.codigo)}">${esc(c.serie)}</option>`).join("");
  $("colecao").value = est.colecao;
  visiveis = filtrarCatalogo(itens, est);
  if (selecionadoId) {
    const pos = visiveis.findIndex((x) => x.id === selecionadoId);
    if (pos > 0) visiveis = [visiveis[pos], ...visiveis.slice(0, pos), ...visiveis.slice(pos + 1)];
  }
  $("avisoForuns").hidden = !(est.tipo === "enunciado" || fontesForuns.some(c => c.origem === est.origem) || visiveis.slice(0, mostrados).some(x => x.editorial));

  $("quantos").textContent = visiveis.length
    ? `${num(visiveis.length)} ${visiveis.length === 1 ? "verbete encontrado" : "verbetes encontrados"}${est.texto.trim() ? ` para “${est.texto.trim()}”` : ""}.`
    : "Nenhuma súmula, tese ou enunciado encontrado com esses filtros.";

  if (visiveis.length) {
    $("lista").innerHTML = visiveis.slice(0, mostrados).map(cartao).join("");
  } else {
    const temFiltro = Boolean(est.tipo || est.origem || est.colecao);
    const amplos = temFiltro && est.texto.trim()
      ? filtrarCatalogo(itens, { texto: est.texto, incluirCanceladas: est.incluirCanceladas })
      : [];
    $("lista").innerHTML = amplos.length
      ? `<li class="vazio"><p>Nenhum verbete com os filtros atuais. Encontramos <b>${num(amplos.length)}</b> ${amplos.length === 1 ? "resultado" : "resultados"} em outros tipos ou origens.</p><button type="button" class="botao leve" data-limpar-filtros>Mostrar todos os resultados</button></li>`
      : `<li class="vazio"><p>Tente menos palavras, busque pelo número (ex.: <b>385</b>) ou marque <b>Incluir históricos</b>.</p></li>`;
  }
  $("mais").hidden = visiveis.length <= mostrados;
}

function ligarSugestoesSumulas(campo, caixa, aoEscolherItem, aoVerTodos) {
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
    const sug = sugerirSumulas(itens, { ...est, texto: campo.value }, 6);
    if (!sug.itens.length) return fechar();
    let i = 0;
    const linhas = sug.itens.map(({ item, foraDoFiltro }) =>
      `<a role="option" id="sug${i++}" class="sug-sumula" href="${esc(urlDaEscolha(item, foraDoFiltro))}" data-id="${esc(item.id)}" data-fora="${foraDoFiltro ? "1" : ""}"><b>${esc(item.titulo)}</b><small>${esc(previaSumula(item, 96, { foraDoFiltro }))}</small></a>`
    );
    if (sug.total > sug.itens.length) {
      linhas.push(`<a role="option" id="sug${i++}" class="tema" href="#" data-ver-todos="${sug.foraDoFiltro ? "1" : ""}"><b>Ver todos os ${num(sug.total)} resultados</b><small>${sug.foraDoFiltro ? "Ajusta os filtros e mostra a lista completa" : "Fecha o teclado e mostra a lista abaixo"}</small></a>`);
    }
    caixa.innerHTML = linhas.join("");
    opcoes = [...caixa.children];
    caixa.hidden = false;
    campo.setAttribute("aria-expanded", "true");
    marcar(-1);
  };
  campo.addEventListener("input", abrir);
  caixa.addEventListener("mousedown", e => { if (e.target.closest("[role=option]")) e.preventDefault(); });
  campo.addEventListener("blur", () => { setTimeout(() => { if (document.activeElement !== campo && !caixa.contains(document.activeElement)) fechar(); }, 100); });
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
    const opt = e.target.closest("[data-id]");
    if (opt && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); fechar();
      aoEscolherItem(opt.dataset.id, opt.dataset.fora === "1");
    }
  });
  document.addEventListener("click", (e) => { if (!caixa.contains(e.target) && e.target !== campo) fechar(); });
  return fechar;
}

if (typeof document !== "undefined") {
  const fonte = fonteWeb(CONFIG.dados);
  const pedidos = await Promise.allSettled([
    fonte.json("precedentes/STJ.json", true),
    fonte.json("precedentes/STF.json", true),
    fonte.json("precedentes/TST.json", true),
    fetch("enunciados.json").then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
  ]);
  const [rStj, rStf, rTst, rEnu] = pedidos;
  const stj = rStj.status === "fulfilled" ? rStj.value : (faltaram.push("STJ"), null);
  const stf = rStf.status === "fulfilled" ? rStf.value : (faltaram.push("STF"), null);
  const tst = rTst.status === "fulfilled" ? rTst.value : (faltaram.push("TST"), null);
  const enunciados = rEnu.status === "fulfilled" ? rEnu.value : (faltaram.push("Enunciados"), null);

  itens = montarCatalogo({ stj, stf, tst, enunciados });
  fontesForuns = enunciados?.fontesForuns ?? [];
  if (!fontesForuns.some(c => c.codigo === est.colecao && c.origem === est.origem)) est.colecao = "";
  datas = { STJ: stj?.atualizado, STF: stf?.atualizado, TST: tst?.atualizado, Enunciados: enunciados?.atualizado };

  if (!itens.length) {
    $("lista").innerHTML = "<li>Não foi possível carregar as listas oficiais agora. Confira sua conexão e recarregue a página.</li>";
  } else {
    $("tiposRapidos").innerHTML = [["", "Todos"], ["sumula", "Súmulas"], ["tema", "Teses"], ["enunciado", "Enunciados"], ["oj", "OJs"]].map(([k,nome]) => `<button type="button" data-tipo="${k}" aria-pressed="false">${nome}</button>`).join("");
    $("f").value = est.texto;
    $("canceladas").checked = est.incluirCanceladas;
    $("filtro").hidden = $("quantos").hidden = false;

    const mudou = () => { mostrados = PAGINA; desenhar(); };
    let espera;
    const fecharSugestoes = ligarSugestoesSumulas(
      $("f"),
      $("sugestoes"),
      (id, foraDoFiltro) => {
        clearTimeout(espera);
        const item = itens.find((x) => x.id === id);
        if (!item) return;
        if (foraDoFiltro) {
          if (est.tipo && est.tipo !== item.tipo) { est.tipo = item.tipo; }
          if (est.origem && est.origem !== item.origem) { est.origem = item.origem; }
          if (est.colecao && est.colecao !== item.colecao) { est.colecao = item.colecao || ""; }
        }
        if (item.cancelada && !est.incluirCanceladas) {
          est.incluirCanceladas = true;
          $("canceladas").checked = true;
        }
        selecionadoId = item.id;
        est.texto = $("f").value = item.titulo;
        mudou();
        $("f").blur();
        rolarParaResultados();
      },
      (ajustarFiltros) => {
        clearTimeout(espera);
        selecionadoId = "";
        est.texto = $("f").value;
        if (ajustarFiltros) {
          est.tipo = est.origem = est.colecao = "";
        }
        mudou();
        $("f").blur();
        rolarParaResultados();
      }
    );
    $("f").addEventListener("input", () => { selecionadoId = ""; clearTimeout(espera); espera = setTimeout(() => { est.texto = $("f").value; mudou(); }, 100); });
    $("tiposRapidos").addEventListener("click", e => {
      const b = e.target.closest("[data-tipo]"); if (!b) return;
      clearTimeout(espera); selecionadoId = ""; est.texto = $("f").value;
      est.tipo = b.dataset.tipo;
      if (est.origem && !itens.some(x => x.origem === est.origem && (!est.tipo || x.tipo === est.tipo))) est.origem = est.colecao = "";
      mudou(); fecharSugestoes();
    });
    $("origensRapidas").addEventListener("click", e => {
      const b = e.target.closest("[data-origem]"); if (!b) return;
      const origem = b.dataset.origem;
      clearTimeout(espera); selecionadoId = ""; est.origem = origem; est.colecao = "";
      mudou(); fecharSugestoes();
      $("origensRapidas").querySelectorAll("button").forEach(n => { if (n.dataset.origem === origem) n.focus(); });
    });
    $("canceladas").addEventListener("change", () => { selecionadoId = ""; est.incluirCanceladas = $("canceladas").checked; mudou(); fecharSugestoes(); });
    $("origem").addEventListener("change", () => { selecionadoId = ""; est.origem = $("origem").value; est.colecao = ""; mudou(); fecharSugestoes(); });
    $("colecao").addEventListener("change", () => { selecionadoId = ""; est.colecao = $("colecao").value; mudou(); fecharSugestoes(); });
    $("mais").addEventListener("click", () => { mostrados += PAGINA; desenhar(); });
    $("filtro").addEventListener("submit", (e) => {
      e.preventDefault(); clearTimeout(espera); fecharSugestoes();
      selecionadoId = ""; est.texto = $("f").value; mudou();
      $("f").blur();
      if (ehCelular()) rolarParaResultados();
    });
    $("lista").addEventListener("click", async (e) => {
      const limpar = e.target.closest("[data-limpar-filtros]");
      if (limpar) {
        est.tipo = est.origem = est.colecao = "";
        mudou();
        return;
      }
      const b = e.target.closest("button[data-copiar]"); if (!b) return;
      const item = visiveis[Number(b.dataset.copiar)]; if (!item) return;
      const textoCopia = `${item.titulo}${item.cancelada ? ` (${item.situacao || "Cancelada"})` : ""}${item.editorial ? "" : ": " + item.texto}${item.link ? `\nFonte: ${item.link}` : ""}`;
      try { await navigator.clipboard.writeText(textoCopia); recado(item.editorial ? "Referência copiada." : "Texto copiado."); }
      catch { recado("Seu navegador não deixou copiar."); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target?.closest?.("input, textarea, select")) return;
      e.preventDefault(); $("f").focus(); $("f").select();
    });

    const fontesOk = Object.entries(datas).filter(([, d]) => d).map(([k, d]) => `${k} (${dataBr(d)})`).join(", ");
    $("avisos").hidden = false;
    $("avisos").innerHTML = `${faltaram.length ? `<div class="aviso"><p>Não foi possível carregar agora: ${esc(faltaram.join(", "))}.</p></div>` : ""}<p class="nota">Fontes oficiais carregadas: ${esc(fontesOk)}. Confira sempre a redação vigente no site oficial antes de citar em peça.</p>`;
    if (fontesForuns.length) {
      $("avisos").insertAdjacentHTML("beforeend", `<details class="dobra"><summary>Fontes e edições dos fóruns</summary><p class="nota">Textos obtidos das listagens públicas oficiais (CNJ/FONAJE, AJUFE/FONAJEF e TJSE/FONAVID). Enunciados são orientações não vinculantes; confira sempre a redação vigente na fonte oficial.</p><ul class="oficiais">${fontesForuns.map(c => `<li><a href="${esc(c.fonte)}" target="_blank" rel="noopener">${esc(c.origem)} · ${esc(c.serie)}</a><div>${esc(c.edicao)} · consulta em ${esc(dataBr(c.consultado))}</div></li>`).join("")}</ul></details>`);
    }
    desenhar();
  }
}
