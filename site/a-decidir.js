// O que o STJ, o STF e o TST ainda vão decidir. Lê um arquivo pronto (dados/entendimentos/a-decidir.json); o filtro fica no endereço.
import { fonteWeb } from "./fonte_web.js";
import { $, aDecidir } from "./pecas.js";
import { CONFIG } from "./config.js";
import { esc, dataBr } from "./formatar.js";
import { semAcento } from "./nucleo/texto.js";

const p = new URLSearchParams(globalThis.location?.search), PAGINA = 20;
const est = { texto: p.get("f") ?? "", area: p.get("area") ?? "", t: p.get("t") ?? "", para: p.get("para") === "1" };
const CASAS = ["STJ", "STF", "TST"], PARAM = new Set(["todos", "segunda", "recurso"]);
let itens = [], em = {}, mostrados = PAGINA;

export function filtrar(l, { texto = "", area = "", t = "", para = false }) {
  const q = semAcento(texto).toLowerCase().split(/\s+/).filter(Boolean);
  return l.filter((x) => (!t || x.t === t) && (!area || x.area === area) && (!para || PARAM.has(x.suspende)) && (!q.length || q.every((w) => (x.busca ??= semAcento(`${x.nome} ${x.questao} ${x.area} ${x.temas.map((y) => y.titulo).join(" ")}`).toLowerCase()).includes(w))));
}
function desenhar() {
  const u = new URLSearchParams(); if (est.texto.trim()) u.set("f", est.texto.trim()); if (est.t) u.set("t", est.t); if (est.area) u.set("area", est.area); if (est.para) u.set("para", "1");
  history.replaceState(null, "", u.size ? `?${u}` : location.pathname);
  const semCasa = filtrar(itens, { ...est, t: "" }), l = est.t ? semCasa.filter((x) => x.t === est.t) : semCasa, faltam = l.filter((x) => !x.julgado), prontos = l.filter((x) => x.julgado);
  const conta = (t) => semCasa.filter((x) => !x.julgado && (!t || x.t === t)).length;
  $("tribunal").innerHTML = ["", ...CASAS].map((t) => `<button type="button" data-t="${t}" aria-pressed="${t === est.t}">${t || "Todos"} <small>${conta(t)}</small></button>`).join("");
  $("quantos").textContent = faltam.length ? `${faltam.length} ${faltam.length === 1 ? "questão espera" : "questões esperam"} decisão. As mais novas de cada tribunal vêm primeiro.` : "Nenhuma questão com esse filtro.";
  $("lista").innerHTML = faltam.slice(0, mostrados).map(aDecidir).join("");
  $("mais").hidden = faltam.length <= mostrados;
  $("avisos").hidden = false;
  $("avisos").innerHTML = (prontos.length ? `<details class="dobra"><summary>Já julgadas, mas a tese ainda não saiu na lista oficial (${prontos.length})</summary><ul class="oficiais a-decidir">${prontos.map(aDecidir).join("")}</ul></details>` : "") +
    `<h2>Se o seu processo parou</h2><p>A lei permite pedir que o processo continue quando o caso é diferente da questão que vai ser decidida (art. 1.037, §§ 9º a 13, do CPC). O prazo para julgar é de um ano, e nem sempre é cumprido (§ 4º).</p>
    <p class="nota">Só a lista do STJ informa a data de escolha e se os processos param. No STF e no TST, confira na página do tema. A área foi separada pelo site, por palavras. Fontes: Superior Tribunal de Justiça, lista de ${dataBr(em.STJ)}; Banco Nacional de Precedentes do CNJ (STF), lista de ${dataBr(em.STF)}; TST, lista de ${dataBr(em.TST)}.</p>`;
}

if (typeof document !== "undefined") try {
  ({ em, itens } = await fonteWeb(CONFIG.dados).json("entendimentos/a-decidir.json", true));
  const areas = [...new Set(itens.map((x) => x.area))].sort((a, b) => (a === "Outros assuntos") - (b === "Outros assuntos") || a.localeCompare(b, "pt-BR"));
  if (!areas.includes(est.area)) est.area = ""; if (!CASAS.includes(est.t)) est.t = "";
  $("area").innerHTML = `<option value="">Todas</option>${areas.map((a) => `<option>${esc(a)}</option>`).join("")}`;
  $("f").value = est.texto; $("area").value = est.area; $("para").checked = est.para;
  $("filtro").hidden = $("tribunal").hidden = $("quantos").hidden = false;
  const mudou = () => { mostrados = PAGINA; desenhar(); };
  $("f").addEventListener("input", () => { est.texto = $("f").value; mudou(); });
  $("area").addEventListener("change", () => { est.area = $("area").value; mudou(); });
  $("para").addEventListener("change", () => { est.para = $("para").checked; mudou(); });
  $("tribunal").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; est.t = b.dataset.t; mudou(); $("tribunal").querySelector(`[data-t="${est.t}"]`).focus({ preventScroll: true }); });
  $("mais").addEventListener("click", () => { const n = mostrados; mostrados += PAGINA; desenhar(); $("lista").children[n]?.querySelector("a")?.focus({ preventScroll: true }); });
  $("filtro").addEventListener("submit", (e) => { e.preventDefault(); $("f").blur(); });
  desenhar();
} catch { $("lista").innerHTML = "<li>Não foi possível carregar a lista. Confira sua conexão e recarregue a página.</li>"; }
