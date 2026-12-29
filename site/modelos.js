// Lista de modelos de petição: o mesmo HTML na publicação (para quem chega pela busca) e no navegador.
import { esc } from "./formatar.js";
export const htmlModelos = (l) => `<div class="modelos">${l.map((m) => `<article class="modelo" data-area="${esc(m.area)}"><h2>${esc(m.titulo)}</h2><p>${esc(m.frase)}</p>
  <div class="de-que-lado"><a href="peticoes.html?t=${esc(m.slug)}&amp;lado=autor">Quero pedir<small>${esc(m.autor)}</small></a><a href="peticoes.html?t=${esc(m.slug)}&amp;lado=reu">Vou me defender<small>${esc(m.reu)}</small></a></div></article>`).join("")}</div>`;
