// Peças usadas na pesquisa e nas páginas de entendimento.
import { RESULTADOS } from "./config.js";
import { num, dataBr, esc, processoBr, citacao, quando, soEmenta, emSegredo } from "./formatar.js";
export const $ = (id) => document.getElementById(id);

let relogio;
export function recado(t) { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); }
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
export const NOTA_PLACAR = "Isto é o resultado do recurso, não quem ganhou a causa. A base pode não ter todos os julgados.";

// Quem recorreu ou pediu. Cada tema pode trocar "autor" e "réu" por nomes do assunto ("Consumidor", "Banco").
export const NOMES_QUEM = { defesa: "Defesa", mp: "Ministério Público", autor: "Autor", reu: "Réu", "": "Não deu para identificar" };
// O percentual precisa dizer o que foi negado e, quando a base permite saber, de quem era o pedido.
export function desfecho(t) {
  const quem = Object.entries(t.quem ?? {}).filter(([, x]) => x.total >= 30).sort((a, b) => b[1].total - a[1].total);
  return `<small>${num(t.total)} acórdãos${t.placar.negou ? `, ${porCento(t.placar.negou, t.total)} negaram o recurso ou pedido` : ""}.</small>` +
    (quem.length ? `<small class="pediu">Pedidos negados: ${quem.map(([q, x]) => `${esc(t.nomes?.[q] ?? NOMES_QUEM[q])} ${porCento(x.negou, x.total)} de ${num(x.total)}`).join(", ")}.</small>` : "");
}
export const cores = () => `<ul class="cores">${Object.values(RESULTADOS).map((r) => `<li><i style="background:${r.cor}"></i>${esc(r.nome)}</li>`).join("")}</ul>`;

// Um tema na lista. `placar`: mostra também a faixa com os resultados e avisa quando os tribunais diferem.
const DIFEREM = { parte: "STJ e TJSC diferem em um ponto", diferente: "STJ e TJSC decidem de forma diferente" };
const umTema = (t, placar) => `<li><a href="tema.html?t=${esc(t.slug)}"><b>${esc(t.titulo)}</b><span>${esc(t.pergunta)}</span>${placar && t.placar ? faixa(t.placar) + desfecho(t) + (DIFEREM[t.relacao] ? `<small class="diferem">${DIFEREM[t.relacao]}</small>` : "") : ""}</a></li>`;
// Uma pasta por área, aberta, com os temas dentro.
export const pasta = (area, temas) => `<section class="pasta" data-area="${esc(area)}"><h2>${esc(area)}</h2><ul class="temas">${temas.map((t) => umTema(t, true)).join("")}</ul></section>`;

// Gaveta: as pastas ficam umas na frente das outras, só com a aba à mostra, e abrem ao toque (uma por vez).
// `aberta`: área que já começa aberta; no celular nenhuma, para ver todas de uma vez.
export const gaveta = (temas, { aberta = "", placar = false } = {}) => `<div class="gaveta" style="--ultima:${Math.max(1, new Set(temas.map((t) => t.area)).size - 1)}">${[...new Set(temas.map((t) => t.area))].map((a, i) => {
  const l = temas.filter((t) => t.area === a);
  return `<details class="pasta" name="gaveta" data-area="${esc(a)}" style="--i:${i}" ${a === aberta ? "open" : ""}><summary><span class="aba"><b>${esc(a)}</b> <small>${l.length} ${l.length === 1 ? "tema" : "temas"}</small></span></summary><ul class="temas">${l.map((t) => umTema(t, placar)).join("")}</ul></details>`;
}).join("")}</div>`;
// Ao trocar de pasta, a anterior fecha: a aba tocada não pode sumir para cima da tela.
export const seguirAba = (caixa) => caixa.addEventListener("toggle", (e) => { if (e.target.open) setTimeout(() => { if (e.target.getBoundingClientRect().top < 0) e.target.scrollIntoView({ behavior: "smooth" }); }, 320); }, true);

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
export function marcar(texto, marcas, de = 0, ate = texto.length) {
  const v = Math.min(ate, fimDoVerbete(texto));
  return (v > de ? `<span class="verbete">${comMarcas(texto, marcas, de, v)}</span>` : "") + comMarcas(texto, marcas, Math.max(de, v), ate);
}
// Ementa inteira, com um parágrafo por item. O texto não muda, só a quebra de linha.
export function ementaInteira(texto, marcas) {
  const v = fimDoVerbete(texto), c = [...new Set([0, ...(v ? [v] : []), ...itensDaEmenta(texto)])].filter((x) => x < texto.length).sort((a, b) => a - b);
  return c.map((x, i) => `<p>${marcar(texto, marcas, x, c[i + 1] ?? texto.length)}</p>`).join("");
}
export function melhorTrecho(texto, marcas, tam = 340) {
  if (texto.length <= tam * 1.25) return [0, texto.length];
  let melhor = 0, nota = -1;
  for (const [a] of marcas.length ? marcas : [[0]]) {
    const ini = Math.max(0, a - 70), dentro = marcas.filter((m) => m[0] >= ini && m[1] <= ini + tam);
    const n = new Set(dentro.map((m) => texto.slice(...m).toLowerCase())).size * 3 + dentro.length + (ini === 0 ? 1.5 : 0);
    if (n > nota) { nota = n; melhor = ini; }
  }
  while (melhor > 0 && !/\s/.test(texto[melhor - 1])) melhor--;
  let fim = Math.min(texto.length, melhor + tam);
  while (fim < texto.length && !/\s/.test(texto[fim])) fim++;
  return [melhor, fim];
}
export function alternarEmenta(botao, d, marcas) {
  const li = botao.closest("li"), caixa = li.querySelector(".ementa"), aberta = caixa.dataset.curta !== undefined;
  if (aberta) { caixa.innerHTML = caixa.dataset.curta; delete caixa.dataset.curta; if (li.getBoundingClientRect().top < 0) li.scrollIntoView(); }
  else { caixa.dataset.curta = caixa.innerHTML; caixa.innerHTML = ementaInteira(d.ementa, marcas); }
  botao.textContent = aberta ? "Ler ementa inteira" : "Recolher ementa"; botao.setAttribute("aria-expanded", !aberta);
}
// Botões de cada acórdão da lista: `marcasDe(d)` diz o que destacar na ementa inteira
export function atosDoAcordao(b, docs, marcasDe) {
  const d = docs[b.closest("li").dataset.i];
  if (b.dataset.a === "citar") copiar(citacao(d), "Citação copiada.");
  if (b.dataset.a === "ementa") copiar(`${d.ementa}\n${citacao(d)}`, "Ementa e citação copiadas.");
  if (b.dataset.a === "inteira") alternarEmenta(b, d, marcasDe(d));
}
// `nota`: html já pronto que entra antes da ementa
export function itemAcordao(d, marcas, i, { nota = "", tam = 340 } = {}) {
  const [a, b] = melhorTrecho(d.ementa, marcas, tam), R = RESULTADOS[d.resultado], cortada = a > 0 || b < d.ementa.length, curta = d.decisao && d.decisao.length <= 90;
  return `<li data-i="${i}"><p class="desfecho"><span class="tarja" style="background:${R.cor};color:${R.texto}">${R.nome}</span>${curta ? `<span>${esc(d.decisao)}</span>` : ""}</p>
      <h3>${esc(d.tribunal)}, ${esc(processoBr(d.processo))}</h3>
      <p class="dados">${esc(d.orgao)}, relator(a) ${esc(d.relator)}. ${quando(d).replace(/^./, (c) => c.toUpperCase())}. ${esc(d.materia)}.</p>${nota}
      <div class="ementa">${a ? "… " : ""}${marcar(d.ementa, marcas, a, b)}${b < d.ementa.length ? " …" : ""}</div>
      ${cortada ? `<button class="ler" type="button" data-a="inteira" aria-expanded="false">Ler ementa inteira</button>` : ""}${d.decisao && !curta ? `<p class="decidiu">Decisão: ${esc(d.decisao)}.</p>` : ""}
      <div class="atos"><button type="button" data-a="citar">Copiar citação</button><button type="button" data-a="ementa">Copiar ementa</button><a href="${esc(d.link)}" target="_blank" rel="noopener">${soEmenta(d) ? "Pesquisar" : "Abrir"} no ${esc(d.tribunal)}</a></div>${soEmenta(d) ? `<p class="nota">${emSegredo(d) ? "Processo em segredo de justiça: o tribunal publica só a ementa, e aqui o número e o link não aparecem. Para conferir, pesquise um trecho da ementa no site dele." : "O tribunal publica só a ementa deste processo. Para conferir, pesquise o número no site dele."}</p>` : ""}</li>`;
}

// Escolha de tribunais. Os que não abrem sozinhos ("padrao": false) ficam atrás de "Mais tribunais", a menos que já estejam no link.
export function botoesTribunais(ts, marcados = []) {
  if (ts.length < 2) return "";
  const extra = ts.filter((t) => t.padrao === false), caixa = (v, n, some) => `<label${some ? " hidden" : ""}><input type="checkbox" value="${esc(v)}"><span>${esc(n)}</span></label>`;
  const some = extra.filter((t) => !marcados.includes(t.sigla));
  return caixa("", extra.length ? "Principais" : "Todos") + ts.map((t) => caixa(t.sigla, t.sigla, some.includes(t))).join("") + (some.length ? `<button type="button">Mais ${some.length} ${some.length === 1 ? "tribunal" : "tribunais"}</button>` : "");
}

// Diz onde a pesquisa foi feita quando ninguém escolheu tribunal e há outros de fora: "horas extras" sem o TST engana.
export function ondeProcurou(ts, marcados = []) {
  const fora = ts.filter((t) => t.padrao === false), dentro = ts.filter((t) => t.padrao !== false).map((t) => t.sigla);
  if (marcados.length || !fora.length || !dentro.length) return "";
  return `<p class="onde">Procuramos no ${dentro.join(", ").replace(/, ([^,]+)$/, " e $1")}. <span>Incluir também: ${fora.map((t) => `<button type="button" data-incluir="${esc(t.sigla)}">${esc(t.sigla)}</button>`).join(" ")}</span></p>`;
}
