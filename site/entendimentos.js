// Temas prontos, em pastas por área. A pasta aberta e o filtro ficam no endereço, para o "voltar" do navegador não perder nada.
import { $, pasta, gaveta, seguirAba, cores } from "./pecas.js";
import { filtrarTemas } from "./sugestoes.js";
import { CONFIG } from "./config.js";
import { esc } from "./formatar.js";

const p = new URLSearchParams(location.search), est = { texto: p.get("f") ?? "", area: p.get("area"), dif: p.get("dif") === "1" };
let temas = [];

function gravar() {
  const u = new URLSearchParams(), q = est.texto.trim(); if (q) u.set("f", q); if (est.dif) u.set("dif", "1"); if (est.area && !q && !est.dif) u.set("area", est.area);
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
}
// Sem filtro, a gaveta; com filtro, só as pastas em que algo foi achado, já abertas.
function desenhar() {
  const l = filtrarTemas(temas, est), areas = [...new Set(l.map((t) => t.area))], q = est.texto.trim(), filtrou = q || est.dif;
  $("quantos").textContent = !filtrou ? `${temas.length} temas em ${areas.length} áreas` : l.length ? `${l.length} de ${temas.length} temas` : `Nenhum tema pronto${q ? ` sobre “${q}”` : ""}${est.dif ? " com diferença entre STJ e TJSC" : ""}.`;
  $("temas").className = filtrou ? "pastas" : "";
  $("temas").innerHTML = filtrou ? areas.map((a) => pasta(a, l.filter((t) => t.area === a))).join("") : gaveta(temas, { aberta: est.area, placar: true });
  $("oQueE").hidden = !l.length;
  $("naBase").innerHTML = q ? `<p class="procurar"><a class="botao" href="./?q=${encodeURIComponent(q)}">Pesquisar “${esc(q)}” em todos os acórdãos</a></p>` : "";
  gravar();
}

try {
  ({ temas } = await (await fetch(CONFIG.dados + "entendimentos/indice.json", { cache: "no-cache" })).json());
  if (!temas.some((t) => t.area === est.area)) est.area = matchMedia("(min-width: 60rem)").matches ? temas[0].area : "";
  $("f").value = est.texto; $("cores").innerHTML = cores();
  $("filtro").hidden = $("quantos").hidden = false;
  $("f").addEventListener("input", () => { est.texto = $("f").value; desenhar(); });
  $("caixaDif").hidden = !temas.some((t) => t.relacao); $("dif").checked = est.dif;
  $("dif").addEventListener("change", () => { est.dif = $("dif").checked; desenhar(); });
  $("temas").addEventListener("toggle", (e) => { const a = e.target.dataset.area; if (e.target.open) est.area = a; else if (est.area === a) est.area = ""; gravar(); }, true);
  seguirAba($("temas"));
  $("filtro").addEventListener("submit", (e) => { e.preventDefault(); $("f").blur(); }); // o filtro já é ao digitar: Enter só recolhe o teclado
  desenhar();
} catch { $("temas").innerHTML = "<p>Não foi possível carregar os temas. Confira sua conexão e recarregue a página.</p>"; }
