// Temas prontos, por área. A área aberta e o filtro ficam no endereço, para o "voltar" do navegador não perder nada.
import { $, gradeAreas, listaTemas } from "./pecas.js";
import { filtrarTemas } from "./sugestoes.js";
import { CONFIG } from "./config.js";
import { esc } from "./formatar.js";

const p = new URLSearchParams(location.search), est = { texto: p.get("f") ?? "", area: p.get("area"), dif: p.get("dif") === "1" };
let temas = [];

function gravar() {
  const u = new URLSearchParams(), q = est.texto.trim(); if (q) u.set("f", q); if (est.dif) u.set("dif", "1"); if (est.area && !q && !est.dif) u.set("area", est.area);
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
}
// Sem filtro, as áreas e os temas da escolhida; com filtro, tudo o que foi achado, por área.
const daArea = (a, l) => `<section class="area" data-area="${esc(a)}"><h2 class="secao">${esc(a)}</h2>${listaTemas(l.filter((t) => t.area === a), true)}</section>`;
function desenhar() {
  const l = filtrarTemas(temas, est), areas = [...new Set(l.map((t) => t.area))], q = est.texto.trim(), filtrou = q || est.dif;
  $("quantos").textContent = !filtrou ? `${temas.length} temas. Escolha a área.` : l.length ? `${l.length} de ${temas.length} temas` : `Nenhum tema pronto${q ? ` sobre “${q}”` : ""}${est.dif ? " com diferença entre STJ e TJSC" : ""}.`;
  $("temas").innerHTML = filtrou ? areas.map((a) => daArea(a, l)).join("") : gradeAreas(temas, est.area) + (est.area ? daArea(est.area, temas) : "");
  $("naBase").innerHTML = q ? `<p class="procurar"><a class="botao" href="./?q=${encodeURIComponent(q)}">Pesquisar “${esc(q)}” em todos os acórdãos</a></p>` : "";
  gravar();
}

try {
  ({ temas } = await (await fetch(CONFIG.dados + "entendimentos/indice.json", { cache: "no-cache" })).json());
  if (!temas.some((t) => t.area === est.area)) est.area = "";
  $("f").value = est.texto;
  $("filtro").hidden = $("quantos").hidden = false;
  $("f").addEventListener("input", () => { est.texto = $("f").value; desenhar(); });
  $("caixaDif").hidden = !temas.some((t) => t.relacao); $("dif").checked = est.dif;
  $("dif").addEventListener("change", () => { est.dif = $("dif").checked; desenhar(); });
  $("temas").addEventListener("click", (e) => { const a = e.target.closest("button[data-area]")?.dataset.area; if (!a) return;
    est.area = est.area === a ? "" : a; desenhar(); $("temas").querySelector(`button[data-area="${CSS.escape(a)}"]`).focus({ preventScroll: true });
    const h = $("temas").querySelector(".area h2"); if (h && h.getBoundingClientRect().bottom > innerHeight - 90) h.scrollIntoView({ behavior: "smooth", block: "center" }); });
  $("filtro").addEventListener("submit", (e) => { e.preventDefault(); $("f").blur(); }); // o filtro já é ao digitar: Enter só recolhe o teclado
  desenhar();
} catch { $("temas").innerHTML = "<p>Não foi possível carregar os temas. Confira sua conexão e recarregue a página.</p>"; }
