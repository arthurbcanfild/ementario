// Lista de modelos de petição: o mesmo HTML na publicação (para quem chega pela busca) e no navegador.
// Uma pasta só, com duas abas: a aba é o lado da pessoa. Dentro, uma divisória por assunto e uma folha com os casos.
import { esc } from "./formatar.js";
import { icone } from "./icones.js";
// Cada modelo tem endereço próprio, feito na publicação: é por ele que o buscador acha o modelo.
export const paginaPeticao = (slug) => `peticao-${slug}.html`;
export const LADOS = { autor: ["Quero pedir", "Petição inicial"], reu: ["Vou me defender", "Contestação"] };
export const abasDoLado = (lado, dizer) => Object.entries(LADOS).map(([k, [nome]]) => `<button type="button" data-lado="${k}" aria-pressed="${k === lado}">${nome}<small>${esc(dizer(k))}</small></button>`).join("");
// Assuntos como a pessoa procura, e não como o tribunal classifica. Área nova sem assunto aparece com o próprio nome, no fim.
const ASSUNTOS = [["Família", ["Família e sucessões"]], ["Compras, bancos e serviços", ["Consumidor", "Bancário", "Saúde"]], ["Carro e moradia", ["Civil", "Imobiliário"]]];
export function porAssunto(l) {
  const com = new Set(ASSUNTOS.flatMap(([, a]) => a)), resto = [...new Set(l.map((m) => m.area).filter((a) => !com.has(a)))].map((a) => [a, [a]]);
  return [...ASSUNTOS, ...resto].map(([nome, areas]) => [nome, l.filter((m) => areas.includes(m.area)).sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"))]).filter(([, c]) => c.length);
}
const ancora = (k, nome) => `${k}-${nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-")}`;
const indice = (g, k) => (g.length < 3 ? "" : `<nav class="divisorias" aria-label="Assuntos">${g.map(([nome, c]) => `<a href="#${ancora(k, nome)}"><span>${esc(nome)}</span> <small>${c.length}</small></a>`).join("")}</nav>`);
const caso = (m, k) => `<li><a href="${paginaPeticao(esc(m.slug))}?lado=${k}">${icone(m.area, m.slug)}<span><b>${esc(m.titulo)}</b><span>${esc(m.frase)}</span></span></a></li>`;
const lista = (g, k) => indice(g, k) + g.map(([nome, casos]) => `<h2 class="divisoria" id="${ancora(k, nome)}">${esc(nome)}</h2><ul class="casos">${casos.map((m) => caso(m, k)).join("")}</ul>`).join("");
export const htmlModelos = (l, lado = "autor") => `<div class="guias-pasta" role="group" aria-label="De que lado você está">${abasDoLado(lado, (k) => LADOS[k][1])}</div>
<div class="pasta-casos">${Object.keys(LADOS).map((k) => `<div data-casos="${k}"${k === lado ? "" : " hidden"}>${lista(porAssunto(l), k)}</div>`).join("")}</div>`;
// O que o modelo traz, escrito na própria página: aparece enquanto a ferramenta abre e é o que o buscador lê.
const pontos = (m, k) => `<h2 class="divisoria">${esc(LADOS[k][1])}: ${esc(m[k].quem)}</h2><ul>${m[k].argumentos.map((a) => `<li><b>${esc(a.titulo)}</b>${a.quando ? `<br>${esc(a.quando)}` : ""}</li>`).join("")}</ul>`;
export const htmlResumoModelo = (m, tema = "") => `<p class="carregando">Abrindo o modelo…</p><p>Estes são os argumentos do modelo. Você marca os que servem ao seu caso.</p>${Object.keys(LADOS).filter((k) => m[k]).map((k) => pontos(m, k)).join("")}${tema ? `<p><a href="${esc(tema)}">Ver como os tribunais decidem este assunto</a></p>` : ""}`;
