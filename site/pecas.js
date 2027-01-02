// Peças usadas na pesquisa e nas páginas de entendimento.
import { separar } from "./divisorias.js";
import { CONFIG, RESULTADOS, LUGAR } from "./config.js";
import { num, esc, dataBr, assuntos, paginaTema, processoBr, quando, soEmenta, emSegredo, siglaBr } from "./formatar.js"; import { citacao, referenciaAbnt, nomeRelator } from "./nucleo/citar.js";
import { donoDoRecurso } from "./nucleo/quem.js";
import { analisarDesfecho } from "./nucleo/desfecho.js";
import { chavesLegislacaoDoTexto, formatarLegislacao } from "./nucleo/legislacao.js";
import { lerPasta, naPasta, guardar, tirar, guardarTrecho, destaquesPessoais, CORES_TRECHO, atribuirColecao, confirmarRetirada } from "./guardados.js";
import { lerColecoes, salvarColecao, colecaoDe } from "./colecoes.js";
import { iniciarPreferencias } from "./preferencias-leitura.js";
if (typeof document !== "undefined" && document.body && typeof document.addEventListener === "function") iniciarPreferencias();
export const $ = (id) => document.getElementById(id);

let relogio;
export function recado(t) {
  const caixa = document.querySelector("dialog[open] .leitor-recado") ?? $("recado");
  clearTimeout(relogio);
  for (const outra of document.querySelectorAll(".recado")) if (outra !== caixa) outra.hidden = true;
  if (!caixa) return;
  const mensagem = document.createElement("span"); mensagem.textContent = t;
  const fechar = Object.assign(document.createElement("button"), { type: "button", className: "fechar-recado", textContent: "×" });
  fechar.setAttribute("aria-label", "Fechar aviso");
  const ocultar = () => { caixa.hidden = true; clearTimeout(relogio); };
  fechar.onclick = ocultar;
  caixa.replaceChildren(mensagem, fechar); caixa.hidden = false;
  relogio = setTimeout(ocultar, 3500);
}
export async function copiar(texto, ok) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const a = Object.assign(document.createElement("textarea"), { value: texto });
    (document.querySelector("dialog[open]") ?? document.body).append(a); a.select();
    const deu = document.execCommand("copy"); a.remove();
    if (!deu) { recado("Seu navegador não deixou copiar. Selecione o texto e copie à mão."); return false; }
  }
  recado(ok); return true;
}

export const chavesDe = (placar) => Object.keys(RESULTADOS).filter((k) => placar[k]);
export const porCento = (n, total) => { const x = (100 * n) / total; return n && x < 1 ? "menos de 1%" : `${Math.round(x)}%`; };
// Com `filtrar`, cada linha é um botão que liga e desliga aquele resultado; `escolhidos` são os ligados.
export function barraPlacar(placar, total, { filtrar = false, escolhidos = [] } = {}) {
  return `<ul class="legenda${escolhidos.length ? " com-escolha" : ""}">${chavesDe({ ...Object.fromEntries(escolhidos.map((k) => [k, 0.1])), ...placar }).map((k) => {
    const n = placar[k] ?? 0, x = `<i style="background:${RESULTADOS[k].cor}"></i><span>${RESULTADOS[k].nome}</span><b>${num(n)}<small>${porCento(n, total).replace("menos de ", "&lt;")}</small></b>`;
    return `<li>${filtrar ? `<button type="button" data-resultado="${k}" aria-pressed="${escolhidos.includes(k)}">${x}</button>` : x}</li>`;
  }).join("")}</ul>`;
}
export const faixa = (placar) => `<div class="faixa" aria-hidden="true">${chavesDe(placar).map((k) => `<i style="flex:${placar[k]};background:${RESULTADOS[k].cor}"></i>`).join("")}</div>`;
// Rótulos na faixa recolhida: a compreensão não depende só da cor.
export function legendaResumo(placar) {
  const total = Object.values(placar).reduce((s, n) => s + n, 0);
  return `<span class="legenda-resumo">${chavesDe(placar).map(k => `<span><i aria-hidden="true" style="background:${RESULTADOS[k].cor}"></i>${esc(RESULTADOS[k].nome)} <b>${total < 30 ? num(placar[k]) : porCento(placar[k], total).replace("menos de ", "&lt;")}</b></span>`).join("")}</span>`;
}
export const NOTA_PLACAR = "Isto é o resultado do recurso, não quem ganhou a causa. A base pode não ter todos os julgados.";

// Quem recorreu ou pediu. Cada tema pode trocar "autor" e "réu" por nomes do assunto ("Consumidor", "Banco").
export const NOMES_QUEM = { defesa: "Defesa", mp: "Ministério Público", autor: "Autor", reu: "Réu", "": "Não deu para identificar" };
// Quantos recursos foram aceitos. Com poucos casos, percentual engana: diz a conta.
export function aceitosEm(placar) {
  const total = Object.values(placar).reduce((s, n) => s + n, 0), n = (placar.aceitou ?? 0) + (placar.em_parte ?? 0); if (!total) return "";
  return total < 30 ? `${num(n)} de ${num(total)} aceitos, no todo ou em parte` : `${n ? porCento(n, total).replace(/^m/, "M") : "Nenhum"} dos recursos ou pedidos ${n ? "aceitos" : "aceito"}, no todo ou em parte`;
}

// Áreas em botões, com a cor de cada uma. `aberta`: a área escolhida.
const areasDe = (temas) => [...new Set(temas.map((t) => t.area))];
export const gradeAreas = (temas, aberta = "") => `<div class="areas" role="group" aria-label="Áreas">${areasDe(temas).map((a) => `<button type="button" data-area="${esc(a)}" aria-pressed="${a === aberta}">${esc(a)}</button>`).join("")}</div>`;
const DIFEREM = { parte: "diferem em parte", diferente: "decidem de forma diferente" };
const DIFERE = { parte: `difere em parte do ${CONFIG.estado}`, diferente: `decide diferente do ${CONFIG.estado}` };
// os dois tribunais que o tema compara, quando não são o STJ e o de base
const PAR = { Eleitoral: "TSE e TRE-SC", Trabalhista: "TST e TRT-12" };
const diferenca = (t, estado) => (estado ? DIFERE[t.estados?.[estado]] && `${estado} ${DIFERE[t.estados[estado]]}` : DIFEREM[t.relacao] && `${PAR[t.area] ?? `STJ e ${CONFIG.estado}`} ${DIFEREM[t.relacao]}`);
// `inteiro`: com os assuntos de cada tema e o aviso de diferença entre os tribunais (com `estado`, a dele com o de base)
export const listaTemas = (temas, inteiro = false, estado = "") => `<ul class="temas">${temas.map((t) => `<li><a href="${paginaTema(esc(t.slug))}"><b>${esc(t.titulo)}</b>${inteiro ? `<span>${esc(assuntos(t.assuntos, 90).replace(/^./, (c) => c.toUpperCase()))}</span>${diferenca(t, estado) ? `<small>${esc(diferenca(t, estado))}</small>` : ""}` : ""}</a></li>`).join("")}</ul>`;

// Página de temas: as áreas e, embaixo, a lista da que está aberta. As outras ficam escondidas no HTML, e não de fora, para o buscador achar o link de cada tema.
export const areaComTemas = (a, l, escondida = false, estado = "") => `<section class="area"${escondida ? " hidden" : ""}><h2 class="secao">${esc(a)}</h2>${listaTemas(l.filter((t) => t.area === a), true, estado)}</section>`;
// A área aberta: com muitos temas, cada divisória abre a lista dela. `abertas`: as que já estavam abertas ao voltar para a página.
export const pastaDaArea = (area, temas, estado = "", abertas = []) => separar(area, temas).map(([nome, l]) => nome
  ? `<details class="divisoria" data-divisoria="${esc(nome)}"${abertas.includes(nome) ? " open" : ""}><summary><h2>${esc(nome)}</h2><small>${l.length}<span class="so-leitor"> ${l.length === 1 ? "tema" : "temas"}</span></small></summary>${listaTemas(l, true, estado)}</details>`
  : listaTemas(l, true, estado)).join("");
export const temasPorArea = (temas, aberta = "", estado = "") => gradeAreas(temas, aberta) + areasDe(temas).map((a) => areaComTemas(a, temas, a !== aberta, estado)).join("");

// Pilhas de processos: uma por ano, cada folha com a cor do resultado. Puro, para poder testar.
// anos: { 2024: { negou: 10, ... } } -> { vale, pilhas: { 2024: ["negou", "negou", "aceitou"] } }
export function empilhar(porAno, maxFolhas = 14) {
  const soma = (a) => Object.values(porAno[a]).reduce((s, x) => s + x, 0), topo = Math.max(...Object.keys(porAno).map(soma));
  let vale = 1; for (let p = 1; vale * maxFolhas < topo; p *= 10) for (const m of [1, 2, 3, 4, 5, 8]) if (vale * maxFolhas < topo) vale = m * p;
  const pilhas = {};
  for (const a of Object.keys(porAno)) {
    const n = soma(a), folhas = n ? Math.max(1, Math.round(n / vale)) : 0, ks = Object.keys(RESULTADOS).filter((k) => porAno[a][k]);
    const cota = ks.map((k) => (folhas * porAno[a][k]) / n), q = cota.map(Math.floor);
    ks.map((_, i) => i).sort((x, y) => cota[y] - q[y] - (cota[x] - q[x])).slice(0, folhas - q.reduce((s, x) => s + x, 0)).forEach((i) => q[i]++);
    pilhas[a] = ks.flatMap((k, i) => Array(q[i]).fill(k));
  }
  return { vale, pilhas };
}
// `porAno`: o que as pilhas mostram. `ano`: o ano escolhido, que fica realçado. `aoEscolher(ano ou "")`: torna cada ano um botão.
export function graficoAnos(caixa, tabela, porAno, { nova = false, ano = "", aoEscolher = null } = {}) {
  const lista = Object.keys(porAno), min = Math.min(...lista), max = Math.max(...lista), anos = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const soma = (a) => Object.values(porAno[a] ?? {}).reduce((s, x) => s + x, 0), foco = caixa.contains(document.activeElement) ? document.activeElement.dataset.ano : null;
  const { vale, pilhas } = empilhar(porAno), P = 7, maior = Math.max(...Object.values(pilhas).map((x) => x.length));
  const L = caixa.clientWidth || 340, base = maior * P + 24, A = base + 26, passo = L / anos.length, w = Math.min(64, passo * 0.74);
  let s = "";
  anos.forEach((a, i) => {
    const cx = passo * (i + 0.5), p = pilhas[a] ?? [], n = soma(a), clica = aoEscolher && n;
    s += `<g data-ano="${a}" class="${ano && ano != a ? "apagado" : ""}" ${clica ? `tabindex="0" role="button" aria-pressed="${ano == a}"` : `role="img"`} aria-label="${a}: ${num(n)} ${n === 1 ? "acórdão" : "acórdãos"}"><rect class="alvo" x="${passo * i}" y="0" width="${passo}" height="${A}"/>` +
      p.map((k, j) => `<rect class="folha-p" x="${(cx - w / 2 + (((j * 7 + a * 3) % 5) - 2) * 0.9).toFixed(1)}" y="${base - (j + 1) * P + 1}" width="${w.toFixed(1)}" height="${P - 2}" rx="1" fill="${RESULTADOS[k].cor}" style="animation-delay:${j * 18}ms"/>`).join("") +
      `<text class="total" x="${cx}" y="${base - p.length * P - 6}" text-anchor="middle">${num(n)}</text><text class="ano" x="${cx}" y="${A - 7}" text-anchor="middle">${passo < 33 ? `’${String(a).slice(2)}` : a}</text></g>`;
  });
  caixa.classList.toggle("nova", nova);
  caixa.innerHTML = `<svg viewBox="0 0 ${L} ${A}" role="group" aria-label="Acórdãos por ano">${s}<line x1="0" x2="${L}" y1="${base + 1}" y2="${base + 1}" stroke="var(--tinta)" stroke-width="1.5"/></svg><p class="nota">${vale === 1 ? "Cada folha é um acórdão." : `Cada folha vale cerca de ${num(vale)} acórdãos.`}</p><div class="dica" hidden></div>`;
  const dica = caixa.querySelector(".dica"), chaves = Object.keys(RESULTADOS).filter((k) => anos.some((a) => porAno[a]?.[k])), qual = (e) => e.target.closest?.("[data-ano]")?.dataset.ano;
  if (foco) caixa.querySelector(`[data-ano="${foco}"]`)?.focus({ preventScroll: true });
  caixa.onpointermove = (e) => {
    const a = e.pointerType === "mouse" && qual(e); dica.hidden = !a || !porAno[a]; if (dica.hidden) return;
    dica.innerHTML = `<b>${a}</b><br>` + chaves.filter((k) => porAno[a][k]).map((k) => `${RESULTADOS[k].nome}: ${num(porAno[a][k])}`).join("<br>");
    dica.style.top = caixa.querySelector("svg").clientHeight + 2 + "px"; dica.style.left = Math.max(0, Math.min(L - dica.offsetWidth, passo * (a - min + 0.5) - dica.offsetWidth / 2)) + "px";
  };
  caixa.onpointerleave = () => (dica.hidden = true);
  caixa.onclick = (e) => { const a = qual(e); if (aoEscolher && a && porAno[a]) aoEscolher(a == ano ? "" : a); };
  caixa.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); caixa.onclick(e); } };
  const vistos = ano ? [+ano] : anos;
  tabela.innerHTML = `<table><thead><tr><th>Ano</th>${chaves.map((k) => `<th class="n">${RESULTADOS[k].nome}</th>`).join("")}</tr></thead><tbody>${vistos.map((a) => `<tr><td>${a}</td>${chaves.map((k) => `<td class="n">${num(porAno[a]?.[k] ?? 0)}</td>`).join("")}</tr>`).join("")}${vistos.length > 1 ? `<tr><th>Total</th>${chaves.map((k) => `<th class="n">${num(vistos.reduce((s, a) => s + (porAno[a]?.[k] ?? 0), 0))}</th>`).join("")}</tr>` : ""}</tbody></table>`;
}

// ---------- ementa
// Fim do verbete: as frases em maiúsculas que abrem a ementa ("AGRAVO REGIMENTAL. FURTO. ...").
export function fimDoVerbete(t) {
  let fim = 0;
  for (const m of t.matchAll(/[^.]*(?:\.(?!\s)[^.]*)*(?:\.\s*|$)/g)) {
    const letras = m[0].replace(/[^A-Za-zÀ-ÿ]/g, ""), altas = letras.replace(/[^A-ZÀ-Þ]/g, "");
    if (!m[0] || (letras.length && altas.length < letras.length * 0.8)) break;
    fim = m.index + m[0].length;
  }
  fim -= /(?:^|\s)(?:\d{1,2}|[IVX]{1,4})\.\s*$/.exec(t.slice(0, fim))?.[0].trimStart().length ?? 0; // o "1." já é do item seguinte
  return fim >= 12 ? fim : 0;
}
// Onde a ementa muda de item: "I. Caso em exame", "1. ...", "2. ...", só quando a numeração segue em ordem.
const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
export function itensDaEmenta(t) {
  const cortes = []; let num1 = 1, rom = 0;
  for (const m of t.matchAll(/(?<=[.;:”"\])]\s)(?:([IVX]{1,4})|(\d{1,2}))(?:\.|\s[-–])\s+(?=[A-ZÀ-Þ“"(])/g)) {
    if (m[1] && m[1] === ROMANOS[rom]) { rom++; cortes.push(m.index); }
    else if (m[2] && +m[2] === num1) { num1++; cortes.push(m.index); }
  }
  return cortes;
}
function comMarcas(texto, marcas, de, ate) {
  let s = "", p = de;
  for (const [a, b] of marcas) { if (b <= de || a >= ate) continue; s += esc(texto.slice(p, Math.max(p, a))) + `<mark>${esc(texto.slice(Math.max(a, de), Math.min(b, ate)))}</mark>`; p = Math.min(b, ate); }
  return s + esc(texto.slice(p, ate));
}
function comDestaques(texto, marcas, pessoais, de, ate) {
  if(!pessoais.length)return comMarcas(texto,marcas,de,ate);
  const busca=marcas.filter(([a,b])=>a<ate&&b>de), trechos=pessoais.filter(t=>t.inicio<ate&&t.fim>de);
  if(!trechos.length)return comMarcas(texto,busca,de,ate);
  const cortes=[...new Set([de,ate,...busca.flat(),...trechos.flatMap(t=>[t.inicio,t.fim])].filter(x=>x>=de&&x<=ate))].sort((a,b)=>a-b);
  return cortes.slice(0,-1).map((a,i)=>{
    const b=cortes[i+1], t=trechos.findLast(x=>x.inicio<=a&&x.fim>=b), trecho=esc(texto.slice(a,b));
    return t?`<mark class="marca-pessoal" data-cor="${esc(t.cor)}" title="Destaque do caderno">${trecho}</mark>`:busca.some(([x,y])=>x<=a&&y>=b)?`<mark>${trecho}</mark>`:trecho;
  }).join("");
}
export function marcar(texto, marcas, de = 0, ate = texto.length, pessoais=[]) {
  const v = Math.min(ate, fimDoVerbete(texto));
  return (v > de ? `<span class="verbete">${comDestaques(texto, marcas, pessoais, de, v)}</span>` : "") + comDestaques(texto, marcas, pessoais, Math.max(de, v), ate);
}
// Ementa inteira, com um parágrafo por item. O texto não muda, só a quebra de linha.
export function ementaInteira(texto, marcas, pessoais = []) {
  const v = fimDoVerbete(texto), c = [...new Set([0, ...(v ? [v] : []), ...itensDaEmenta(texto)])].filter((x) => x < texto.length).sort((a, b) => a - b);
  return c.map((x, i) => `<p>${marcar(texto, marcas, x, c[i + 1] ?? texto.length, pessoais)}</p>`).join("");
}
// "Tese de julgamento", que as ementas novas trazem no fim: é a frase que se cita. Devolve [começo, fim] de cada tese, sem o número nem as aspas.
export function tesesDaEmenta(texto) {
  const m = /teses? de julgamento\s*:?\s*["“”]?\s*/i.exec(texto); if (!m) return [];
  const ini = m.index + m[0].length, resto = texto.slice(ini), fim = ini + (/["“”]?\s*(?:_{3,}|Dispositivos? relevantes?|Jurisprud[êe]ncia relevante|Legisla[çc][ãa]o relevante|Ac[óo]rd[ãa]o elaborado)/i.exec(resto)?.index ?? resto.length);
  const cortes = [ini, ...[...texto.slice(ini, fim).matchAll(/\s["“”]?(?=\d{1,2}[.)]\s+["“”]?[A-ZÀ-Þ])/g)].map((x) => ini + x.index + x[0].length), fim];
  return cortes.slice(0, -1).map((a, i) => { const t = texto.slice(a, cortes[i + 1]); return [a + (/^\d{1,2}[.)]\s+["“”]?/.exec(t)?.[0].length ?? 0), a + t.replace(/["“”\s]+$/, "").length, cortes[i + 1] - a]; }).filter((x) => x[2] > 25).map(([a, b]) => [a, b]);
}
// Na lista cabe uma: fica a que mais fala do que foi pesquisado; sem nada disso, null.
export function teseDaEmenta(texto, marcas) {
  let melhor = null, nota = marcas.length ? 0 : -1; // sem nada para destacar (número do processo, pasta), vale a primeira
  for (const [a, b] of tesesDaEmenta(texto)) {
    const n = new Set(marcas.filter((x) => x[0] >= a && x[1] <= b).map((x) => texto.slice(...x).toLowerCase())).size;
    if (n > nota) { nota = n; melhor = [a, b]; }
  }
  return melhor;
}
export function melhorTrecho(texto, marcas, tam = 340) {
  if (texto.length <= tam * 1.25) return [0, texto.length];
  let melhor = 0, nota = -1; const v = fimDoVerbete(texto); // com a mesma força, vale a frase corrida, e não o verbete em maiúsculas
  for (const [a] of marcas.length ? marcas : [[0]]) {
    const ini = Math.max(0, a - 70), dentro = marcas.filter((m) => m[0] >= ini && m[1] <= ini + tam);
    const n = new Set(dentro.map((m) => texto.slice(...m).toLowerCase())).size * 3 + dentro.length + (ini === 0 ? 1.5 : 0) + (v && a >= v ? 2 : 0);
    if (n > nota) { nota = n; melhor = ini; }
  }
  if (v > melhor && v - melhor < 60) melhor = v;
  while (melhor > 0 && !/\s/.test(texto[melhor - 1])) melhor--;
  let fim = Math.min(texto.length, melhor + tam);
  while (fim < texto.length && !/\s/.test(texto[fim])) fim++;
  return [melhor, fim];
}
export function alternarEmenta(botao, d, marcas) {
  const li = botao.closest("[data-i]"), caixa = li.querySelector(".ementa"), aberta = caixa.dataset.curta !== undefined;
  if (aberta) { caixa.innerHTML = caixa.dataset.curta; delete caixa.dataset.curta; if (li.getBoundingClientRect().top < 0) li.scrollIntoView(); }
  else { caixa.dataset.curta = caixa.innerHTML; caixa.innerHTML = ementaInteira(d.ementa, marcas, destaquesPessoais(d)); }
  li.querySelector(".detalhes").hidden = aberta;
  botao.textContent = aberta ? "Ler ementa" : "Fechar ementa"; botao.setAttribute("aria-expanded", !aberta);
}
// Botões de cada acórdão da lista. `achar(i)`: o acórdão daquela linha; `marcasDe(d)`: o que destacar na ementa inteira
export function atosDoAcordao(b, achar, marcasDe) {
  const d = achar(b.closest("[data-i]").dataset.i), a = b.dataset.a;
  if (a === "citar") copiar(citacao(d), "Citação copiada.");
  if (a === "abnt") copiar(referenciaAbnt(d), "Referência ABNT copiada.");
  if (a === "ementa") copiar(`${d.ementa}\n${citacao(d)}`, "Ementa e citação copiadas.");
  if (a === "enviar") navigator.share({ text: `${citacao(d)}${soEmenta(d) ? "" : `\n${d.link}`}` }).catch(() => {}); // fechou sem enviar
  if (a === "inteira") alternarEmenta(b, d, marcasDe(d));
  if (a === "mais") { const painel = b.hasAttribute("aria-controls") && $(b.getAttribute("aria-controls")); b.setAttribute("aria-expanded", painel ? !(painel.hidden = !painel.hidden) : b.closest(".atos").classList.toggle("com-mais")); }
  if (a === "destacar") abrirDestaque(b,d,marcasDe(d));
  if (a === "caderno") abrirCaderno(b,d);
  if (a === "guardar") {
    const tinha = naPasta(d.uid); if (tinha && !confirmarRetirada(d.uid)) return;
    if (!(tinha ? tirar(d.uid) : guardar(d))) return recado("Seu navegador não deixou guardar. Copie a citação.");
    for (const x of document.querySelectorAll(`[data-a=guardar][data-uid="${CSS.escape(d.uid)}"]`)) marcarGuardado(x, !tinha);
    // O botão e o contador da navegação são a confirmação; não interrompem a leitura.
  }
}
// Captura a seleção antes de o botão receber o foco, inclusive dentro do leitor.
function selecaoNaEmenta(b) {
  const caixa=b.closest("[data-i]")?.querySelector(".ementa"), sel=window.getSelection?.();
  if(!caixa || !sel?.rangeCount || sel.isCollapsed)return null;
  const r=sel.getRangeAt(0);
  if(!caixa.contains(r.startContainer)||!caixa.contains(r.endContainer))return null;
  const antes=r.cloneRange(); antes.selectNodeContents(caixa); antes.setEnd(r.startContainer,r.startOffset);
  const bruto=r.cloneContents().textContent ?? "", texto=bruto.trim();
  return texto?{texto,inicio:antes.cloneContents().textContent.length+bruto.length-bruto.trimStart().length}:null;
}
if(typeof document!=="undefined" && document.addEventListener && document.body) document.addEventListener("pointerdown",e=>{
  const b=e.target.closest("[data-a=destacar],[data-a=mais]"), s=b&&selecaoNaEmenta(b); if(!b)return;
  // na decisão aberta, "Destacar trecho" fica dentro de "Mais": o primeiro toque já guarda o que estava selecionado
  for(const x of b.closest("[data-i]").querySelectorAll("[data-a=destacar]"))x.selecaoDestaque=s??(b===x?x.selecaoDestaque:null);
},true);
function abrirDestaque(botao,d,marcas) {
  const s=selecaoNaEmenta(botao) ?? botao.selecaoDestaque; delete botao.selecaoDestaque;
  const janela=document.createElement("dialog"); janela.id="dialogDestaque"; janela.setAttribute("aria-labelledby","tituloDestaque");
  janela.innerHTML=`<form class="folha" id="formDestaque"><header><h2 id="tituloDestaque">Destacar trecho</h2><button class="botao leve" type="button" data-fechar>Fechar</button></header>
    <div class="corpo colecao-form"><label for="trechoTexto">Trecho da ementa</label><textarea id="trechoTexto" class="campo" rows="5" maxlength="2000" required placeholder="Selecione ou cole um trecho exato da ementa."></textarea>
    <label for="trechoCor">Cor</label><select id="trechoCor">${Object.entries(CORES_TRECHO).map(([v,n])=>`<option value="${v}">${n}</option>`).join("")}</select>
    <label for="trechoNota">Observação (opcional)</label><textarea id="trechoNota" class="campo" rows="2" maxlength="300"></textarea>
    <p class="nota">A decisão e o trecho serão guardados em Minha pasta, apenas neste navegador.</p><p class="erro-filtros" role="alert" id="trechoErro" hidden></p></div>
    <footer><button class="botao leve" type="button" data-fechar>Cancelar</button><button class="botao cheio" type="submit">Guardar destaque</button></footer></form>`;
  document.body.append(janela); janela.querySelector("#trechoTexto").value=s?.texto ?? "";
  janela.querySelector("form").onsubmit=e=>{
    e.preventDefault(); const texto=janela.querySelector("#trechoTexto").value;
    const r=guardarTrecho(d,texto,janela.querySelector("#trechoCor").value,janela.querySelector("#trechoNota").value,texto===s?.texto?s.inicio:undefined);
    if(r.erro){const erro=janela.querySelector("#trechoErro"); erro.textContent=r.erro; erro.hidden=false; return;}
    const li=botao.closest("[data-i]"), caixa=li?.querySelector(".ementa");
    if(caixa)caixa.innerHTML=ementaInteira(d.ementa,marcas,destaquesPessoais(d));
    for(const b of document.querySelectorAll("[data-a=guardar]")) if(b.dataset.uid===d.uid && !b.hasAttribute("data-remover-pasta")) marcarGuardado(b,true);
    janela.close(); document.dispatchEvent(new CustomEvent("ementario:destaque",{detail:{uid:d.uid}})); recado("Destaque guardado em Minha pasta.");
  };
  janela.addEventListener("click",e=>{if(e.target===janela||e.target.closest("[data-fechar]"))janela.close();});
  janela.addEventListener("close",()=>{janela.remove();if(botao.isConnected)botao.focus({preventScroll:true});});
  janela.showModal();
}
function abrirCaderno(botao,d) {
  const janela=document.createElement("dialog"), lista=lerColecoes(), anterior=lerPasta().find(x=>x.uid===d.uid), atual=colecaoDe(anterior??{},lista);
  janela.setAttribute("aria-labelledby","tituloAtribuirCaderno");
  janela.innerHTML=`<form class="folha"><header><h2 id="tituloAtribuirCaderno">${atual?"Mover decisão entre cadernos":"Adicionar ao caderno"}</h2><button class="botao leve" type="button" data-fechar>Fechar</button></header>
  <div class="corpo colecao-form"><label for="destinoCaderno">Caderno de pesquisa</label><select id="destinoCaderno">${lista.map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("")}<option value="">Criar novo caderno</option></select><label for="novoCaderno">Nome do novo caderno</label><input class="campo" id="novoCaderno" maxlength="60"><p class="nota">Cada decisão pode ficar em um caderno e permanece em Minha pasta. As anotações e os destaques são preservados.</p><p class="erro-filtros" role="alert" hidden></p></div>
  <footer><button class="botao leve" type="button" data-fechar>Cancelar</button><button class="botao cheio" type="submit">Guardar no caderno</button></footer></form>`;
  document.body.append(janela);
  const select=janela.querySelector("select"), nome=janela.querySelector("input"), erro=janela.querySelector("[role=alert]");
  if(atual)select.value=atual;
  const mostrar=()=>{nome.hidden=!!select.value;nome.previousElementSibling.hidden=!!select.value;nome.required=!select.value;erro.hidden=true;};
  select.onchange=mostrar;mostrar();
  janela.querySelector("form").onsubmit=e=>{
    e.preventDefault();let id=select.value;
    if(!id){const r=salvarColecao(nome.value);if(r.erro){erro.textContent=r.erro;erro.hidden=false;return;}id=r.colecao.id;select.add(new Option(r.colecao.nome,id));select.value=id;mostrar();}
    const ok=naPasta(d.uid)?atribuirColecao(d.uid,id):guardar({...d,colecao:id});
    if(!ok){erro.textContent="Seu navegador não deixou guardar a decisão.";erro.hidden=false;return;}
    for(const b of document.querySelectorAll("[data-a=guardar]"))if(b.dataset.uid===d.uid && !b.hasAttribute("data-remover-pasta"))marcarGuardado(b,true);
    janela.close();recado("Decisão guardada no caderno.");
  };
  janela.addEventListener("click",e=>{if(e.target===janela||e.target.closest("[data-fechar]"))janela.close();});
  janela.addEventListener("close",()=>{janela.remove();if(botao.isConnected)botao.focus({preventScroll:true});});
  janela.showModal();
}
export const PODE_ENVIAR = typeof navigator !== "undefined" && !!navigator.share; // o "compartilhar" do próprio aparelho
const marcarGuardado = (b, sim) => { b.textContent = sim ? "Salvo" : "Guardar"; b.setAttribute("aria-pressed", sim); b.title = sim ? "Retirar da Minha pasta" : "Guardar em Minha pasta"; };
// A ordem da lista, à mão: um toque troca, sem abrir os filtros.
export const ORDENS = { relevancia: "Principais", recentes: "Mais recentes", citacoes: "Mais citados" };
export const botoesOrdem = (atual, { citacoes = false } = {}) => Object.entries(ORDENS).filter(([v]) => citacoes || v !== "citacoes").map(([v, n]) => `<button type="button" data-ordem="${v}" aria-pressed="${v === atual}">${n}</button>`).join("");
// Indicador discreto de citações recebidas na base (só aparece quando processado e > 0; nunca exibe "0" para tribunal não processado).
export function seloCitacoes(d) {
  const c = d?.citacoes;
  if (!c?.processado || !c.n) return "";
  const texto = c.escopo === "processo"
    ? `Processo citado em ${num(c.n)} ${c.n === 1 ? "decisão" : "decisões"} da base`
    : `Citado em ${num(c.n)} ${c.n === 1 ? "decisão" : "decisões"} da base`;
  const detalhe = c.escopo === "processo"
    ? `Este processo possui ${num(c.decisoes)} acórdãos na base; a contagem refere-se ao processo, não necessariamente a esta decisão específica. A quantidade de citações não indica força vinculante, vigência ou superação do entendimento.`
    : "Contagem baseada apenas nas ementas já processadas desta base. A quantidade de citações não representa força vinculante, atualidade ou superação do precedente.";
  return `<div class="citacoes-meta"><span class="citacoes-selo">${esc(texto)}</span><details class="ajuda-contextual"><summary aria-label="Sobre a contagem de citações">?</summary><p class="nota">${esc(detalhe)}</p></details></div>`;
}
// Um toque mostra só um tribunal, com o placar dele. Aparece quando a pesquisa achou acórdãos em mais de um.
export function botoesCorte(contas, escolhido = "") {
  const l = Object.entries(contas).sort((a, b) => b[1] - a[1]); if (l.length < 2 && !escolhido) return "";
  if (escolhido && !contas[escolhido]) l.push([escolhido, 0]);
  return [["", "Todos"], ...l.map(([s, n]) => [s, `${esc(siglaBr(s))} <small>${num(n)}</small>`])].map(([s, t]) => `<button type="button" data-corte="${esc(s)}" aria-pressed="${s === escolhido}">${t}</button>`).join("");
}
export const quantosAcordaos = (n) => `${num(n)} ${n === 1 ? "acórdão" : "acórdãos"}`;
export const copiarCitacoes = (docs) => copiar(docs.map(citacao).join("\n"), docs.length === 1 ? "Citação copiada." : `${num(docs.length)} citações copiadas.`);
// A tarja diz de quem é o recurso quando a ementa deixa claro: "Negou" sozinho faz parecer que a tese perdeu, e pode ser o contrário.
export function tarjaDe(d, dono = donoDoRecurso(d)) {
  const R = RESULTADOS[d.resultado] ?? RESULTADOS.nao_identificado; if (!dono || !R.dono) return R.nome;
  return `${R.dono} ${/^(?:HC|Habeas Corpus)\b/.test(d.processo) ? "pedido" : "recurso"} ${dono}`;
}
export function seloDesfecho(d, dono) {
  const { vencedor, motivos, efeitos } = analisarDesfecho(d, dono);
  if (!vencedor && !motivos.length && !efeitos.length) return "";
  const partes = [];
  if (efeitos.length) partes.push(`<span class="desfecho-lado">${esc(efeitos.map(e => e.nome).join(" · "))}</span>`);
  if (vencedor) partes.push(`<span class="desfecho-lado">No recurso: ${esc(vencedor.rotulo.replace(/^./, c => c.toLowerCase()))}</span>`);
  if (motivos.length) {
    const rotuloMotivo = motivos.map((m) => m.nome).join(" · ");
    partes.push(`<span class="desfecho-motivos">${vencedor || efeitos.length ? "· " : ""}<b>Menções na ementa:</b> ${esc(rotuloMotivo)}</span>`);
  }
  const ajuda = efeitos.length
    ? "Efeito identificado por uma expressão no dispositivo ou no final da ementa. Não equivale ao resultado de todos os pedidos; confira a decisão."
    : "Sinais automáticos da ementa e do recurso. Não indicam quem ganhou a causa; os fundamentos citados podem não ser a razão decisiva do julgamento.";
  return `<div class="desfecho-meta"><span>${partes.join(" ")}</span><button class="ajuda-icone" type="button" data-ajuda="${esc(ajuda)}" aria-label="Sobre a leitura automática do desfecho">?</button></div>`;
}
// O índice antigo pode devolver apenas proximidade textual do artigo e da lei.
// Não escondemos acórdãos nem alteramos o total: avisamos quando a exata
// referência exigida não pôde ser reconhecida novamente no texto integral.
export function seloLegislacao(d, consulta, filtros = {}) {
  const obrigatorias = [...new Set(consulta?.referenciasLegislativas ?? consulta?.legislacao?.map(r => r.id) ?? [])];
  if (!obrigatorias.length) return "";
  const chaves = chavesLegislacaoDoTexto(d.ementa ?? "");
  const exatas = new Set(consulta?.legislacao?.map(r => r.id) ?? []);
  const alternativas = filtros.legModo === "qualquer" && (filtros.legislacao?.length ?? 0) > 1 ? filtros.legislacao : [];
  const faltam = obrigatorias.filter(id => (!alternativas.includes(id) || exatas.has(id)) && !chaves.has(id));
  if (alternativas.length && !alternativas.some(id => chaves.has(id))) faltam.push(alternativas.join(" ou "));
  if (!faltam.length) return "";
  const detalhe = "O reconhecimento automático não localizou na ementa: " + faltam.map(id => id.split(" ou ").map(x => formatarLegislacao(x, { curto: true })).join(" ou ")).join("; ") + ". A busca pode ter retornado uma aproximação. Confira o texto e o acórdão oficial.";
  return `<div class="desfecho-meta"><span>Referência legal não confirmada na ementa</span><button class="ajuda-icone" type="button" data-ajuda="${esc(detalhe)}" aria-label="Sobre a referência legislativa não confirmada">?</button></div>`;
}
// `nota`: html já pronto que entra antes da ementa. `pasta`: na página Minha pasta, o botão é de tirar
export function itemAcordao(d, marcas, i, { nota = "", tam = 280, dono, pasta = false, painel = false, comparar = "", consulta = null, filtrosLeg = {} } = {}) {
  const quem = dono ?? donoDoRecurso(d);
  const tese = teseDaEmenta(d.ementa, marcas), [a, b] = tese ? [tese[0], Math.min(tese[1], fimDaPalavra(d.ementa, tese[0] + tam * 1.4))] : melhorTrecho(d.ementa, marcas, tam), R = RESULTADOS[d.resultado] ?? RESULTADOS.nao_identificado, tem = pasta || naPasta(d.uid), proc = processoBr(d.processo), m = /^(.*?) ?([\d.\-/]+)$/.exec(proc);
  return `<li data-i="${esc(i)}"><p class="desfecho"><span class="sigla">${esc(siglaBr(d.tribunal))}</span><span class="tarja" style="background:${R.cor};color:var(--r-texto-${["aceitou", "negou", "nao_conheceu"].includes(d.resultado) ? "forte" : "suave"})">${esc(tarjaDe(d, quem))}</span>${d.novo ? `<span class="novo">Novo</span>` : ""}</p>
      <h3>${m ? `${esc(m[1])} <span class="junto">${esc(m[2])}</span>` : esc(proc)}</h3>
      <p class="dados">${esc(quando(d).replace(/^./, (c) => c.toUpperCase()))}. ${esc([d.orgao, d.relator && `rel. ${nomeRelator(d)}`].filter(Boolean).join(", "))}</p>${pasta ? "" : seloDesfecho(d, quem)}${pasta ? "" : seloLegislacao(d, consulta, filtrosLeg)}${pasta ? "" : seloCitacoes(d)}${pasta ? "" : nota}
      <div class="detalhes" hidden><p>${esc(d.materia)}.${d.decisao ? ` Decisão: ${esc(d.decisao.replace(/\.$/, ""))}.` : ""}</p>${soEmenta(d) ? `<p>${emSegredo(d) ? "Processo em segredo de justiça: o tribunal publica só a ementa, e aqui o número e o link não aparecem. Para conferir, pesquise um trecho da ementa no site dele." : "O tribunal publica só a ementa deste processo. Para conferir, pesquise o número no site dele."}</p>` : ""}
        <p class="links"><button type="button" data-a="citar">Copiar citação</button><button type="button" data-a="abnt">Copiar em ABNT</button><button type="button" data-a="destacar" aria-haspopup="dialog">Destacar trecho</button>${pasta?"":'<button type="button" data-a="caderno" aria-haspopup="dialog">Adicionar ao caderno</button>'}${PODE_ENVIAR ? `<button type="button" data-a="enviar">Enviar</button>` : ""}<button type="button" data-preferencias-leitura aria-haspopup="dialog">Aa Leitura</button></p></div>
      <div class="ementa">${tese ? "<b>Tese:</b> " : a ? "… " : ""}${marcar(d.ementa, marcas, a, b)}${(tese ? b < tese[1] : b < d.ementa.length) ? " …" : ""}</div>
      <div class="atos"><button class="botao ${pasta ? "leve" : "cheio"}" type="button" data-a="ementa">${painel ? `<span>Copiar<span class="resto"> ementa</span></span>` : "Copiar ementa"}</button>${pasta ? "" : `<button class="botao pasta" type="button" data-a="guardar" data-uid="${esc(d.uid)}" aria-pressed="${tem}" title="${tem ? "Retirar da Minha pasta" : "Guardar em Minha pasta"}">${tem ? "Salvo" : "Guardar"}</button>`}<button class="botao texto" type="button" data-a="inteira" aria-expanded="false"${painel ? ' aria-haspopup="dialog" aria-controls="leitorAcordao"' : ""}>${painel ? `<span>Ler<span class="resto"> ementa</span></span>` : "Ler ementa"}</button>${painel ? `<button class="botao leve atos-mais" type="button" data-a="mais" aria-expanded="false" aria-label="Mais ações">Mais</button>` : ""}${pasta ? "" : comparar}<a href="${esc(d.link)}" target="_blank" rel="noopener">${soEmenta(d) ? "Pesquisar" : "Abrir"} no ${esc(d.tribunal)}</a></div>${pasta ? `<details class="pasta-detalhe" data-organizar="${esc(d.uid)}"><summary>Organizar e mais ações${d.nota || d.trechos?.length ? ' <span>· Com notas ou destaques</span>' : ""}</summary>${nota}<div class="pasta-acoes-secundarias">${comparar}<button class="botao texto" type="button" data-a="guardar" data-remover-pasta data-uid="${esc(d.uid)}">Retirar da pasta</button></div></details>` : ""}</li>`;
}
const fimDaPalavra = (t, i) => { let f = Math.min(t.length, Math.round(i)); while (f < t.length && !/\s/.test(t[f])) f++; return f; };

// Janela para levar os acórdãos à IA da própria pessoa
export function abrirIa(texto, explica) {
  $("corpoIa").innerHTML = `<p>${explica}</p>
    <p><button class="botao cheio" type="button" id="copiarIa">Copiar pergunta e acórdãos</button></p>
    <p>Depois, cole na sua IA:</p><div class="linha-botoes"><a class="botao leve" href="https://chatgpt.com/" target="_blank" rel="noopener">Abrir ChatGPT</a><a class="botao leve" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir Claude</a><a class="botao leve" href="https://gemini.google.com/app" target="_blank" rel="noopener">Abrir Gemini</a></div>
    <p>Para não precisar colar, <a href="ia.html">ligue o Ementário ao Claude ou ao ChatGPT</a>: a IA pesquisa sozinha.</p>
    <p class="nota">Nada é enviado por este site. A IA pode errar: confira cada decisão no link oficial.</p>
    <details><summary>Ver o texto (${num(texto.length)} letras)</summary><pre>${esc(texto)}</pre></details>`;
  $("copiarIa").onclick = () => copiar(texto, "Copiado. Agora cole na sua IA."); $("folhaIa").showModal();
}

// Escolha de tribunais. Ninguém escolheu: valem os que abrem sozinhos (os outros têm "padrao": false).
export const padroes = (ts) => ts.filter((t) => t.padrao !== false).map((t) => t.sigla);
export const listaTribunais = (ts, marcados = []) => { const m = marcados.length ? marcados : padroes(ts); return ts.map((t) => `<label><input type="checkbox" value="${esc(t.sigla)}" ${m.includes(t.sigla) ? "checked" : ""}><b>${esc(siglaBr(t.sigla))}</b><span>${esc(LUGAR[t.sigla] ?? t.nome ?? "")}</span></label>`).join(""); };
const emFila = (l) => l.map(siglaBr).join(", ").replace(/, ([^,]+)$/, " e $1");
export function nomeDaEscolha(ts, marcados = []) {
  const l = ts.map((t) => t.sigla).filter((s) => (marcados.length ? marcados : padroes(ts)).includes(s));
  return l.length > 1 && l.length === ts.length ? "Todos os tribunais" : l.length > 4 ? `${l.slice(0, 2).map(siglaBr).join(", ")} e mais ${l.length - 2}` : emFila(l);
}

// Diz onde a pesquisa foi feita quando ninguém escolheu tribunal e há outros de fora: "horas extras" sem o TST engana.
export function ondeProcurou(ts, marcados = []) {
  const fora = ts.filter((t) => t.padrao === false), dentro = ts.filter((t) => t.padrao !== false).map((t) => t.sigla);
  if (marcados.length || !fora.length || !dentro.length) return "";
  return `<p class="onde">Procuramos no ${emFila(dentro)}. <span>Incluir também: ${fora.map((t) => `<button type="button" data-incluir="${esc(t.sigla)}">${esc(siglaBr(t.sigla))}</button>`).join(" ")}</span></p>`;
}

// Questão que o STJ, o STF ou o TST ainda vai decidir. Só a lista do STJ diz quem fica parado até lá.
export const SUSPENDE = { todos: "Param todos os processos sobre o assunto", segunda: "Param os que já estão na segunda instância", recurso: "Param só os recursos ao STJ", nenhum: "Os processos continuam andando" };
export const cortar = (t, max = 380) => { const v = t.length > max ? t.slice(0, max - 120).replace(/\s+\S*$/, "") : ""; return v ? `${esc(v)} … <details class="resto"><summary>Ler o texto inteiro</summary>${esc(t)}</details>` : esc(t); };
export const aDecidir = (x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.nome)}</a>${x.desde ? ` <small>desde ${dataBr(x.desde)}</small>` : ""}${x.comecou ? " <small>o julgamento já começou</small>" : ""}${x.admissao ? " <small>o STF ainda vai dizer se aceita julgar</small>" : ""}
  <div>${cortar(x.questao ?? x.texto)}</div>${x.suspende || x.ordem ? `<details class="resto parado"><summary><span class="para" data-para="${esc(x.suspende || "ver")}">${esc(SUSPENDE[x.suspende] ?? "Ver se os processos param")}</span></summary>${esc(x.ordem)} <span class="nota">Texto da lista do STJ.</span></details>` : ""}${x.temas?.length ? `<p class="no-site">${x.temas.map((t) => `<a href="${paginaTema(esc(t.slug))}">Ver o tema: ${esc(t.titulo)}</a>`).join("")}</p>` : ""}</li>`;
