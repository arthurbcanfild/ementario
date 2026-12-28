// Temas prontos, por área e por legislação. O estado fica no endereço, para o "voltar" do navegador não perder nada.
import { fonteWeb } from "./fonte_web.js";
import { Buscador, destaques } from "./nucleo/busca.js";
import { $, areaComTemas, itemAcordao, atosDoAcordao } from "./pecas.js";
import { filtrarTemas, difere } from "./sugestoes.js";
import { emOrdem } from "./comparar.js";
import { lerEstado, guardarEstado } from "./guardados.js";
import { CONFIG, LUGAR } from "./config.js";
import { esc, num } from "./formatar.js";
import { enderecoArtigo, filtrarCatalogoLegislacao, htmlListaDiplomas, htmlDetalheArtigo } from "./legislacao-catalogo.js";

const p = new URLSearchParams(location.search);
const est = {
  modo: p.get("modo") === "legislacao" || p.get("ref") || p.get("diploma") ? "legislacao" : "assunto",
  texto: p.get("f") ?? "",
  area: p.get("area") ?? "",
  dif: p.get("dif") === "1",
  estado: lerEstado(),
  diploma: p.get("diploma") ?? "",
  ref: p.get("ref") ?? "",
  tribunal: p.get("tribunal") ?? "",
  de: p.get("de") ?? "",
  ate: p.get("ate") ?? "",
  ordem: ["recentes", "citacoes"].includes(p.get("ordem")) ? p.get("ordem") : "relevancia",
};
const fonte = fonteWeb(CONFIG.dados);
let temas = [], catalogoLeg = null, falhouLeg = false, buscadorLeg = null, docsLeg = [], consultaLegVez = 0;

function gravar() {
  const u = new URLSearchParams(), q = est.texto.trim();
  if (est.modo === "legislacao") {
    u.set("modo", "legislacao");
    if (q) u.set("f", q);
    if (est.ref) {
      u.set("ref", est.ref);
      if (est.diploma) u.set("diploma", est.diploma);
      if (est.tribunal) u.set("tribunal", est.tribunal);
      if (est.de) u.set("de", est.de);
      if (est.ate) u.set("ate", est.ate);
      if (est.ordem !== "relevancia") u.set("ordem", est.ordem);
    } else if (est.diploma) u.set("diploma", est.diploma);
  } else {
    if (q) u.set("f", q);
    if (est.dif) u.set("dif", "1");
    if (est.area && !q && !est.dif) u.set("area", est.area);
  }
  history.replaceState(history.state, "", u.size ? `?${u}` : location.pathname);
}
// O catálogo tem duas vistas. Os links das áreas aceitam voltar, recarregar e abrir em outra guia.
function catalogo() {
  const contagem = new Map();
  for (const t of temas) contagem.set(t.area, (contagem.get(t.area) ?? 0) + 1);
  const itens = [...contagem].sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
  return `<nav class="indice-areas" aria-label="Áreas do direito">${itens.map(([area, n]) =>
    `<a href="?area=${encodeURIComponent(area)}"><span>${esc(area)}</span><small>${n}<span class="so-leitor"> ${n === 1 ? "tema" : "temas"}</span></small></a>`
  ).join("")}</nav>`;
}

async function garantirCatalogoLeg() {
  if (catalogoLeg || falhouLeg) return catalogoLeg;
  try { catalogoLeg = await fonte.json("legislacao.json", true); }
  catch { falhouLeg = true; }
  return catalogoLeg;
}

async function carregarDecisoesArtigo(ref) {
  const vez = ++consultaLegVez;
  const box = $("legDecisoes");
  if (!box) return;
  box.innerHTML = '<p class="nota">Carregando decisões da base…</p>';
  try {
    buscadorLeg ??= new Buscador(fonte);
    const filtros = { legislacao: [ref] };
    if (est.de) filtros.de = est.de;
    if (est.ate) filtros.ate = est.ate;
    const siglas = (await buscadorLeg.cobertura()).tribunais.map(t => t.sigla);
    if (vez !== consultaLegVez || !box.isConnected) return;
    $("legPesquisaCompleta").href = enderecoArtigo(ref, est, siglas);
    if (est.de && est.ate && est.de > est.ate) {
      box.textContent = "A data inicial deve ser anterior ou igual à final.";
      return;
    }
    const tribunais = est.tribunal ? [est.tribunal] : siglas;
    const r = await buscadorLeg.buscar("", { tribunais, filtros, ordem: est.ordem });
    if (vez !== consultaLegVez || !box.isConnected) return;
    if (!r.total) {
      docsLeg = [];
      box.innerHTML = '<p class="nota">Nenhuma decisão encontrada para este recorte nos tribunais selecionados.</p>';
      return;
    }
    const pagina = await r.pagina(0, 10);
    if (vez !== consultaLegVez || !box.isConnected) return;
    docsLeg = pagina;
    const aviso = r.legislacaoAproximada ? '<p class="nota">Parte dos resultados usa uma busca aproximada por texto.</p>' : "";
    box.innerHTML = aviso + `<p class="nota">${num(r.total)} ${r.total === 1 ? "decisão encontrada" : "decisões encontradas"}${r.total > docsLeg.length ? ` (mostrando as primeiras ${docsLeg.length})` : ""}.</p>` +
      `<ol class="lista" id="listaLeg">${docsLeg.map((d, i) => itemAcordao(d, destaques(d.ementa, r.consulta), i, { consulta: r.consulta, filtrosLeg: filtros })).join("")}</ol>`;
    $("listaLeg")?.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-a]");
      if (b) atosDoAcordao(b, (i) => docsLeg[i], d => destaques(d.ementa, r.consulta));
    });
  } catch {
    if (vez === consultaLegVez && box.isConnected) {
      box.innerHTML = `<p class="nota">Não foi possível carregar a lista agora. <a href="./?leg=${encodeURIComponent(ref)}">Abrir na pesquisa completa</a></p>`;
    }
  }
}

async function desenharLegislacao() {
  $("preferencias").hidden = true;
  $("tituloTemas").innerHTML = "Jurisprudência por <em>legislação</em>";
  $("f").placeholder = "Buscar diploma ou artigo (ex.: CPP 226, CDC 14, Maria da Penha)";
  $("f").setAttribute("aria-label", "Procurar diploma ou artigo");
  if (!catalogoLeg && !falhouLeg) {
    $("temas").innerHTML = '<p class="carregando">Carregando catálogo legislativo…</p>';
    await garantirCatalogoLeg();
    if (est.modo !== "legislacao") return;
  }
  if (!catalogoLeg?.diplomas?.length) {
    $("todasAreas").hidden = true;
    $("quantos").textContent = "Catálogo legislativo ainda não publicado nesta base.";
    $("temas").innerHTML = '<p class="nota">Você já pode pesquisar por artigos diretamente na <a href="./">Pesquisa</a> (ex.: <code>CPP 226</code>, <code>CDC 14</code> ou <code>art. 33, § 4º, da Lei 11.343/06</code>).</p>';
    $("naBase").replaceChildren();
    gravar();
    return;
  }

  const avisoParcial = catalogoLeg.parcial !== false ? '<p class="nota">Catálogo parcial ou ainda sem confirmação de cobertura completa. As contagens abrangem apenas as partes indexadas.</p>' : "";
  if (est.ref) {
    const dipCod = est.ref.split(":")[0];
    const dip = catalogoLeg.diplomas.find((d) => d.codigo === dipCod);
    const art = dip?.artigos?.find((a) => a.id === est.ref) ?? { id: est.ref, n: null, tribunais: {}, anos: {}, co: [] };
    $("todasAreas").hidden = false;
    $("todasAreas").textContent = "← Voltar ao catálogo";
    $("quantos").textContent = dip ? `${dip.nome}` : est.ref;
    $("temas").innerHTML = avisoParcial + htmlDetalheArtigo(art, dip, est);
    $("naBase").replaceChildren();
    gravar();
    $("legTribunal")?.addEventListener("change", () => { est.tribunal = $("legTribunal").value; gravar(); carregarDecisoesArtigo(est.ref); });
    $("legDe")?.addEventListener("change", () => { est.de = $("legDe").value; gravar(); carregarDecisoesArtigo(est.ref); });
    $("legAte")?.addEventListener("change", () => { est.ate = $("legAte").value; gravar(); carregarDecisoesArtigo(est.ref); });
    $("legOrdem")?.addEventListener("change", () => { est.ordem = $("legOrdem").value; gravar(); carregarDecisoesArtigo(est.ref); });
    carregarDecisoesArtigo(est.ref);
    return;
  }

  const filtrados = filtrarCatalogoLegislacao(catalogoLeg, est.texto);
  const totalArts = filtrados.reduce((s, d) => s + (d.artigos?.length ?? 0), 0);
  $("todasAreas").hidden = !est.texto.trim();
  $("todasAreas").textContent = "Limpar filtro";
  $("quantos").textContent = `${num(filtrados.length)} ${filtrados.length === 1 ? "diploma" : "diplomas"} · ${num(totalArts)} artigos catalogados`;
  $("temas").innerHTML = avisoParcial + htmlListaDiplomas(filtrados, { aberto: est.diploma, filtro: est.texto.trim() });
  $("naBase").innerHTML = est.texto.trim() ? `<p class="procurar"><a class="botao" href="./?q=${encodeURIComponent(est.texto.trim())}">Pesquisar “${esc(est.texto.trim())}” em todos os acórdãos</a></p>` : "";
  gravar();
  restaurarCatalogo();
}

function guardarCatalogo() {
  if (est.modo !== "legislacao" || est.ref) return;
  const abertos = [...$("temas").querySelectorAll("[data-diploma][open]")].map(d => d.dataset.diploma);
  const extras = [...$("temas").querySelectorAll("[data-ver-artigos][aria-expanded=true]")].map(b => b.closest("[data-diploma]").dataset.diploma);
  history.replaceState({ ...history.state, catalogo: { abertos, extras, y: scrollY, texto: est.texto } }, "");
}
let restauracaoCatalogo = history.state?.catalogo;
function restaurarCatalogo() {
  const salvo = restauracaoCatalogo;
  restauracaoCatalogo = null;
  if (!salvo || salvo.texto !== est.texto) return;
  for (const d of $("temas").querySelectorAll("[data-diploma]")) {
    d.open = salvo.abertos.includes(d.dataset.diploma);
    if (salvo.extras.includes(d.dataset.diploma)) d.querySelector("[data-ver-artigos]")?.click();
  }
  requestAnimationFrame(() => scrollTo(0, salvo.y));
}
addEventListener("pagehide", guardarCatalogo);

function atualizarModoBotoes() {
  for (const b of $("modoTemas").querySelectorAll("[data-modo]")) {
    b.setAttribute("aria-pressed", b.dataset.modo === est.modo);
  }
}

function desenhar() {
  atualizarModoBotoes();
  if (est.modo === "legislacao") { desenharLegislacao(); return; }
  $("preferencias").hidden = false;
  $("tituloTemas").innerHTML = "Temas por <em>área</em>";
  $("f").placeholder = "Buscar em todos os temas";
  $("f").setAttribute("aria-label", "Procurar um tema");
  const q = est.texto.trim(), filtrou = q || est.dif;
  const lista = filtrarTemas(temas, est).filter(t => filtrou || !est.area || t.area === est.area);
  lista.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  const areas = [...new Set(lista.map(t => t.area))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const par = est.estado ? `${est.estado} e ${CONFIG.estado}` : `STJ e ${CONFIG.estado}`;
  $("caixaDif").hidden = !temas.some(t => difere(t, est.estado)) && !est.dif;
  $("nomeDif").textContent = `Só onde ${par} diferem`;
  $("filtrosTemas").textContent = est.dif ? ` · Divergências entre ${par}` : est.estado ? ` · ${par}` : "";
  const emArea = !filtrou && est.area;
  $("todasAreas").hidden = !emArea && !filtrou;
  $("todasAreas").textContent = filtrou ? "Limpar filtros" : "Todas as áreas";
  const quantidade = `${lista.length} ${lista.length === 1 ? "tema" : "temas"}`;
  $("quantos").textContent = !lista.length ? "Nenhum tema encontrado" : emArea || filtrou ? quantidade : `${quantidade} em ${areas.length} áreas`;
  $("temas").innerHTML = emArea || filtrou
    ? areas.map(a => areaComTemas(a, lista, false, est.estado)).join("")
    : catalogo();
  $("naBase").innerHTML = q ? `<p class="procurar"><a class="botao" href="./?q=${encodeURIComponent(q)}">Pesquisar “${esc(q)}” em todos os acórdãos</a></p>` : "";
  gravar();
}

$("modoTemas").addEventListener("click", (e) => {
  const b = e.target.closest("[data-modo]");
  if (!b || b.dataset.modo === est.modo) return;
  guardarCatalogo();
  location.assign(b.dataset.modo === "legislacao" ? "?modo=legislacao" : location.pathname);
});

$("temas").addEventListener("click", (e) => {
  const mais = e.target.closest("[data-ver-artigos]");
  if (mais) {
    const abertos = mais.getAttribute("aria-expanded") !== "true";
    const detalhe = mais.closest("details"), lista = detalhe.querySelector(".leg-artigos");
    if (abertos) {
      const extras = detalhe.querySelector("template[data-artigos-extras]").content.cloneNode(true);
      for (const item of extras.children) item.dataset.artigoExtra = "";
      lista.append(extras);
    } else {
      for (const item of lista.querySelectorAll("[data-artigo-extra]")) item.remove();
    }
    mais.setAttribute("aria-expanded", String(abertos));
    mais.textContent = abertos ? "Mostrar menos" : "Ver todos os " + num(Number(mais.dataset.total)) + " artigos";
    return;
  }
  const a = e.target.closest("[data-leg-ref]");
  if (!a || e.defaultPrevented) return;
  guardarCatalogo();
  // A navegação nativa cria uma entrada no histórico e preserva o link em novas guias.
  if (!est.ref) {
    const u = new URL(a.href);
    const p = new URLSearchParams(location.search);
    if (p.has("f")) u.searchParams.set("f", p.get("f"));
    u.searchParams.set("diploma", a.dataset.legRef.split(":")[0]);
    a.href = u.href;
  }
});

try {
  ({ temas } = await fonte.json("entendimentos/indice.json", true));
  if (!temas.some((t) => t.area === est.area)) est.area = "";
  $("f").value = est.texto;
  $("filtro").hidden = $("quantos").hidden = false;
  $("f").addEventListener("input", () => { est.texto = $("f").value; if (est.modo === "legislacao" && est.ref) est.ref = ""; desenhar(); });
  $("dif").checked = est.dif;
  // o estado escolhido abre ao lado do STJ em todos os temas e fica guardado neste navegador
  const estados = emOrdem(new Set(temas.flatMap((t) => t.tribunais ?? []).filter((s) => s.startsWith("TJ")))); if (!estados.includes(est.estado)) est.estado = "";
  $("estado").innerHTML = estados.map((s) => `<option value="${s === CONFIG.estado ? "" : esc(s)}">${esc(LUGAR[s] ?? s)} (${esc(s)})</option>`).join(""); $("estado").value = est.estado; $("caixaEstado").hidden = estados.length < 2;
  $("estado").addEventListener("change", () => { est.estado = $("estado").value; guardarEstado(est.estado); if (!temas.some((t) => difere(t, est.estado))) $("dif").checked = est.dif = false; desenhar(); });
  $("dif").addEventListener("change", () => { est.dif = $("dif").checked; desenhar(); });
  $("preferencias").open = est.dif;
  $("todasAreas").onclick = () => {
    if (est.modo === "legislacao") {
      if (est.ref) {
        // Se viemos do catálogo desta página, voltar restaura a árvore e a rolagem.
        const anterior = document.referrer ? new URL(document.referrer) : null;
        if (anterior && anterior.origin === location.origin && anterior.pathname === location.pathname && anterior.searchParams.get("modo") === "legislacao" && !anterior.searchParams.has("ref") && history.length > 1) {
          history.back(); return;
        }
        const u = new URLSearchParams({ modo: "legislacao" });
        if (est.texto) u.set("f", est.texto);
        u.set("diploma", est.ref.split(":")[0]);
        location.assign("?" + u); return;
      }
      else { est.texto = $("f").value = ""; }
    } else {
      est.area = est.texto = $("f").value = "";
      est.dif = $("dif").checked = false;
    }
    desenhar();
    $("f").focus();
  };
  $("filtro").addEventListener("submit", e => { e.preventDefault(); $("f").blur(); });
  desenhar();
} catch {
  const caixa = $("temas");
  const aviso = "<p>Não foi possível carregar os filtros dos temas. Confira sua conexão e recarregue a página.</p>";
  if (caixa.querySelector("[data-catalogo-estatico]")) caixa.insertAdjacentHTML("afterbegin", aviso);
  else caixa.innerHTML = aviso;
}
