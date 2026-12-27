// Temas prontos, por área. A área aberta e o filtro ficam no endereço, para o "voltar" do navegador não perder nada.
import { fonteWeb } from "./fonte_web.js";
import { $, areaComTemas, temasPorArea } from "./pecas.js";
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
// Sem filtro, as áreas e os temas da escolhida; com filtro, tudo o que foi achado, por área.
function desenhar() {
  const l = filtrarTemas(temas, est), areas = [...new Set(l.map((t) => t.area))], q = est.texto.trim(), filtrou = q || est.dif;
  const temDif = temas.some((t) => difere(t, est.estado)), par = est.estado ? `${est.estado} e ${CONFIG.estado}` : `STJ e ${CONFIG.estado}`;
  $("caixaDif").hidden = !temDif && !est.dif; $("nomeDif").textContent = `Só onde ${par} diferem`;
  $("quantos").textContent = !filtrou ? `${temas.length} temas. ${est.estado ? `Em ${temas.filter((t) => t.tribunais?.includes(est.estado)).length}, o ${est.estado} aparece ao lado do STJ. ` : ""}Escolha a área.` : l.length ? `${l.length} de ${temas.length} temas` : `Nenhum tema pronto${q ? ` sobre “${q}”` : ""}${est.dif ? ` com diferença entre ${par}` : ""}.`;
  $("temas").innerHTML = filtrou ? areas.map((a) => areaComTemas(a, l, false, est.estado)).join("") : temasPorArea(temas, est.area, est.estado);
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
  $("temas").addEventListener("click", (e) => { const a = e.target.closest("button[data-area]")?.dataset.area; if (!a) return;
    est.area = est.area === a ? "" : a; desenhar(); $("temas").querySelector(`button[data-area="${CSS.escape(a)}"]`).focus({ preventScroll: true });
    const h = $("temas").querySelector(".area:not([hidden]) h2"); if (h && h.getBoundingClientRect().bottom > innerHeight - 90) h.scrollIntoView({ behavior: "smooth", block: "center" }); });
  $("filtro").addEventListener("submit", (e) => { e.preventDefault(); $("f").blur(); }); // o filtro já é ao digitar: Enter só recolhe o teclado
  desenhar();
  if (est.area && !est.texto && !est.dif && !location.hash) {
    $("temas").querySelector(".area:not([hidden])")?.scrollIntoView({ block: "start" });
  }
} catch { $("temas").innerHTML = "<p>Não foi possível carregar os temas. Confira sua conexão e recarregue a página.</p>"; }
