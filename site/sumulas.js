// Busca instantânea de súmulas, teses repetitivas, OJs e enunciados no navegador.
import { montarCatalogo, filtrarCatalogo, destacarTexto, consultaParaAcordaos, ORIGENS, TIPOS } from "./nucleo/sumulas.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG } from "./config.js";
import { esc, num, dataBr } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id);
const PAGINA = 25;
const ROTULO_ORIGEM = { "": "Todas", STF: "STF", STJ: "STJ", TST: "TST", CJF: "CJF", Outras: "CNJ / Outras" };

const params = new URLSearchParams(globalThis.location?.search);
const est = {
  texto: params.get("q") ?? "",
  origem: ORIGENS.includes(params.get("origem")) ? params.get("origem") : "",
  tipo: Object.hasOwn(TIPOS, params.get("tipo") ?? "") ? params.get("tipo") : "",
  incluirCanceladas: params.get("canceladas") === "1",
};

let itens = [], mostrados = PAGINA, visiveis = [], datas = {}, faltaram = [], relogio;
const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };

function cartao(x, idx) {
  const linkSeguro = /^https?:\/\//i.test(x.link) ? x.link : "";
  const badges = [
    `<span class="sigla">${esc(x.origem === "Outras" ? "CNJ / Outras" : x.origem)}</span>`,
    x.cancelada ? `<span class="selo-sumula selo-cancelada">Cancelada</span>` : "",
    !x.cancelada && x.semTese ? `<span class="selo-sumula selo-pendente">Ainda sem tese</span>` : "",
    x.julgado ? `<small>${esc(dataBr(x.julgado))}</small>` : "",
  ].filter(Boolean).join("");
  const textoHtml = destacarTexto(x.texto, est.texto);
  const questaoHtml = x.questao ? `<details class="sumula-questao"><summary>Questão submetida a julgamento</summary><p>${destacarTexto(x.questao, est.texto)}</p></details>` : "";
  const notaSituacao = x.situacao && !/^cancelad/i.test(x.situacao) ? `<p class="nota">Situação: ${esc(x.situacao)}</p>` : "";
  const notaLeis = x.leis ? `<p class="nota">${esc(x.leis)}</p>` : "";
  return `<li class="sumula-item${x.cancelada ? " sumula-cancelada" : ""}">
    <div class="sumula-cabeca">${badges}</div>
    <h2>${destacarTexto(x.titulo, est.texto)}</h2>
    <p class="sumula-texto">${textoHtml}</p>
    ${questaoHtml}${notaSituacao}${notaLeis}
    <div class="sumula-acoes">
      <button type="button" class="botao leve" data-copiar="${idx}">Copiar texto</button>
      <a class="botao leve" href="${esc(consultaParaAcordaos(x))}">Pesquisar acórdãos</a>
      ${linkSeguro ? `<a class="botao texto" href="${esc(linkSeguro)}" target="_blank" rel="noopener">Fonte oficial</a>` : ""}
    </div>
  </li>`;
}

function desenhar() {
  const u = new URLSearchParams();
  if (est.texto.trim()) u.set("q", est.texto.trim());
  if (est.origem) u.set("origem", est.origem);
  if (est.tipo) u.set("tipo", est.tipo);
  if (est.incluirCanceladas) u.set("canceladas", "1");
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);

  const semOrigem = filtrarCatalogo(itens, { ...est, origem: "" });
  visiveis = est.origem ? semOrigem.filter((x) => x.origem === est.origem) : semOrigem;
  const conta = (o) => (o ? semOrigem.filter((x) => x.origem === o).length : semOrigem.length);

  $("origem").innerHTML = ["", ...ORIGENS]
    .filter((o) => !o || itens.some((x) => x.origem === o))
    .map((o) => `<button type="button" data-origem="${esc(o)}" aria-pressed="${o === est.origem}">${esc(ROTULO_ORIGEM[o])} <small>${num(conta(o))}</small></button>`)
    .join("");

  $("quantos").textContent = visiveis.length
    ? `${num(visiveis.length)} ${visiveis.length === 1 ? "verbete encontrado" : "verbetes encontrados"}${est.texto.trim() ? ` para “${est.texto.trim()}”` : ""}.`
    : "Nenhuma súmula, tese ou enunciado encontrado com esses filtros.";

  $("lista").innerHTML = visiveis.length
    ? visiveis.slice(0, mostrados).map(cartao).join("")
    : `<li class="vazio"><p>Tente menos palavras, busque pelo número (ex.: <b>385</b>) ou marque <b>Incluir canceladas</b>.</p></li>`;
  $("mais").hidden = visiveis.length <= mostrados;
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
  const enunciados = rEnu.status === "fulfilled" ? rEnu.value : (faltaram.push("CJF/CNJ"), null);

  itens = montarCatalogo({ stj, stf, tst, enunciados });
  datas = { STJ: stj?.atualizado, STF: stf?.atualizado, TST: tst?.atualizado, Enunciados: enunciados?.atualizado };

  if (!itens.length) {
    $("lista").innerHTML = "<li>Não foi possível carregar as listas oficiais agora. Confira sua conexão e recarregue a página.</li>";
  } else {
    $("tipo").innerHTML = `<option value="">Todos os tipos</option>${Object.entries(TIPOS).map(([k, nome]) => `<option value="${k}">${esc(nome)}</option>`).join("")}`;
    $("f").value = est.texto;
    $("tipo").value = est.tipo;
    $("canceladas").checked = est.incluirCanceladas;
    $("filtro").hidden = $("origem").hidden = $("quantos").hidden = false;

    const mudou = () => { mostrados = PAGINA; desenhar(); };
    let espera;
    $("f").addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(() => { est.texto = $("f").value; mudou(); }, 100); });
    $("tipo").addEventListener("change", () => { est.tipo = $("tipo").value; mudou(); });
    $("canceladas").addEventListener("change", () => { est.incluirCanceladas = $("canceladas").checked; mudou(); });
    $("origem").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-origem]"); if (!b) return;
      est.origem = b.dataset.origem; mudou();
      $("origem").querySelector(`[data-origem="${est.origem}"]`)?.focus({ preventScroll: true });
    });
    $("mais").addEventListener("click", () => { mostrados += PAGINA; desenhar(); });
    $("filtro").addEventListener("submit", (e) => { e.preventDefault(); est.texto = $("f").value; mudou(); $("f").blur(); });
    $("lista").addEventListener("click", async (e) => {
      const b = e.target.closest("button[data-copiar]"); if (!b) return;
      const item = visiveis[Number(b.dataset.copiar)]; if (!item) return;
      const textoCopia = `${item.titulo}${item.cancelada ? " (Cancelada)" : ""}: ${item.texto}${item.link ? `\nFonte: ${item.link}` : ""}`;
      try { await navigator.clipboard.writeText(textoCopia); recado("Texto copiado."); }
      catch { recado("Seu navegador não deixou copiar."); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || e.target?.closest?.("input, textarea, select")) return;
      e.preventDefault(); $("f").focus(); $("f").select();
    });

    const fontesOk = Object.entries(datas).filter(([, d]) => d).map(([k, d]) => `${k} (${dataBr(d)})`).join(", ");
    $("avisos").hidden = false;
    $("avisos").innerHTML = `${faltaram.length ? `<div class="aviso"><p>Não foi possível carregar agora: ${esc(faltaram.join(", "))}.</p></div>` : ""}<p class="nota">Fontes oficiais carregadas: ${esc(fontesOk)}. Confira sempre a redação vigente no site oficial antes de citar em peça.</p>`;
    desenhar();
  }
}
