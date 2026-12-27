// Temas prontos, por área. A área aberta e o filtro ficam no endereço, para o "voltar" do navegador não perder nada.
import { fonteWeb } from "./fonte_web.js";
import { $, areaComTemas } from "./pecas.js";
import { filtrarTemas, difere } from "./sugestoes.js";
import { emOrdem } from "./comparar.js";
import { lerEstado, guardarEstado } from "./guardados.js";
import { CONFIG, LUGAR } from "./config.js";
import { esc } from "./formatar.js";

const p = new URLSearchParams(location.search), est = { texto: p.get("f") ?? "", area: p.get("area"), dif: p.get("dif") === "1", estado: lerEstado() };
let temas = [];

function gravar() {
  const u = new URLSearchParams(), q = est.texto.trim(); if (q) u.set("f", q); if (est.dif) u.set("dif", "1"); if (est.area && !q && !est.dif) u.set("area", est.area);
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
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
function desenhar() {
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

try {
  ({ temas } = await fonteWeb(CONFIG.dados).json("entendimentos/indice.json", true));
  if (!temas.some((t) => t.area === est.area)) est.area = "";
  $("f").value = est.texto;
  $("filtro").hidden = $("quantos").hidden = false;
  $("f").addEventListener("input", () => { est.texto = $("f").value; desenhar(); });
  $("dif").checked = est.dif;
  // o estado escolhido abre ao lado do STJ em todos os temas e fica guardado neste navegador
  const estados = emOrdem(new Set(temas.flatMap((t) => t.tribunais ?? []).filter((s) => s.startsWith("TJ")))); if (!estados.includes(est.estado)) est.estado = "";
  $("estado").innerHTML = estados.map((s) => `<option value="${s === CONFIG.estado ? "" : esc(s)}">${esc(LUGAR[s] ?? s)} (${esc(s)})</option>`).join(""); $("estado").value = est.estado; $("caixaEstado").hidden = estados.length < 2;
  $("estado").addEventListener("change", () => { est.estado = $("estado").value; guardarEstado(est.estado); if (!temas.some((t) => difere(t, est.estado))) $("dif").checked = est.dif = false; desenhar(); });
  $("dif").addEventListener("change", () => { est.dif = $("dif").checked; desenhar(); });
  $("preferencias").open = est.dif;
  $("todasAreas").onclick = () => {
    est.area = est.texto = $("f").value = "";
    est.dif = $("dif").checked = false;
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
