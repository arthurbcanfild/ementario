// Lista de modelos de petição: o mesmo HTML na publicação (para quem chega pela busca) e no navegador.
// Uma pasta só, com duas abas: a aba é o lado da pessoa, e dentro ficam os casos.
import { esc } from "./formatar.js";
import { icone } from "./icones.js";
export const LADOS = { autor: ["Quero pedir", "Petição inicial"], reu: ["Vou me defender", "Contestação"] };
export const abasDoLado = (lado, dizer) => Object.entries(LADOS).map(([k, [nome]]) => `<button type="button" data-lado="${k}" aria-pressed="${k === lado}">${nome}<small>${esc(dizer(k))}</small></button>`).join("");
const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
export const htmlModelos = (l, lado = "autor") => `<div class="guias-pasta" role="group" aria-label="De que lado você está">${abasDoLado(lado, (k) => LADOS[k][1])}</div>
<div class="pasta-casos">${Object.keys(LADOS).map((k) => `<ul class="casos" data-casos="${k}"${k === lado ? "" : " hidden"}>${l.map((m) => `<li><a href="peticoes.html?t=${esc(m.slug)}&amp;lado=${k}">${icone(m.area, m.slug)}<span><b>${esc(m.titulo)}</b><span>${esc(m.frase)}</span><small>Para ${esc(minuscula(m[k]))}</small></span></a></li>`).join("")}</ul>`).join("")}</div>`;
