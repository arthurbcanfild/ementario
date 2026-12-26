// Lista de temas prontos, com filtro por palavra e por área. O filtro fica no endereço, para o "voltar" do navegador não perder nada.
import { $, pasta, cores } from "./pecas.js";
import { filtrarTemas } from "./sugestoes.js";
import { CONFIG } from "./config.js";
import { esc } from "./formatar.js";

const p = new URLSearchParams(location.search), est = { texto: p.get("f") ?? "", area: p.get("area") ?? "", dif: p.get("dif") === "1" };
let temas = [];

function desenhar() {
  const l = filtrarTemas(temas, est), areas = [...new Set(l.map((t) => t.area))], q = est.texto.trim(), filtrou = q || est.area || est.dif;
  $("quantos").textContent = filtrou ? (l.length ? `${l.length} de ${temas.length} temas` : `Nenhum tema pronto ${q ? `sobre “${q}”` : ""}${est.area ? ` em ${est.area}` : ""}${est.dif ? " com diferença entre STJ e TJSC" : ""}.`.replace("  ", " ")) : `${temas.length} temas`;
  $("oQueE").hidden = !l.length;
  $("temas").innerHTML = areas.map((a) => pasta(a, l.filter((t) => t.area === a), { h: "h2", placar: true })).join("");
  $("naBase").innerHTML = q ? `<p class="procurar"><a class="botao" href="./?q=${encodeURIComponent(q)}">Pesquisar “${esc(q)}” em todos os acórdãos</a></p>` : "";
  const u = new URLSearchParams(); if (q) u.set("f", q); if (est.area) u.set("area", est.area); if (est.dif) u.set("dif", "1");
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
}

try {
  ({ temas } = await (await fetch(CONFIG.dados + "entendimentos/indice.json", { cache: "no-cache" })).json());
  const areas = [...new Set(temas.map((t) => t.area))]; if (!areas.includes(est.area)) est.area = "";
  $("areas").insertAdjacentHTML("beforeend", ["", ...areas].map((a) => `<label><input type="radio" name="area" value="${esc(a)}" ${a === est.area ? "checked" : ""}><span>${esc(a || "Todas")}</span></label>`).join(""));
  $("f").value = est.texto; $("oQueE").innerHTML = `As cores mostram o que aconteceu com o recurso ou pedido:${cores()}`;
  $("filtro").hidden = $("achados").hidden = false;
  $("f").addEventListener("input", () => { est.texto = $("f").value; desenhar(); });
  $("caixaDif").hidden = !temas.some((t) => t.relacao); $("dif").checked = est.dif;
  $("dif").addEventListener("change", () => { est.dif = $("dif").checked; desenhar(); });
  $("areas").addEventListener("change", (e) => { est.area = e.target.value; desenhar(); });
  $("filtro").addEventListener("submit", (e) => { e.preventDefault(); $("f").blur(); }); // o filtro já é ao digitar: Enter só recolhe o teclado
  desenhar();
} catch { $("temas").innerHTML = "<p>Não foi possível carregar os temas. Confira sua conexão e recarregue a página.</p>"; }
