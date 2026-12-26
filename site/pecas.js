// Peças usadas na pesquisa e nas páginas de entendimento.
import { RESULTADOS } from "./config.js";
import { num, dataBr, esc, processoBr } from "./formatar.js";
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
export function barraPlacar(placar, total) {
  const c = chavesDe(placar);
  return `<div class="faixa" aria-hidden="true">${c.map((k) => `<i style="flex:${placar[k]};background:${RESULTADOS[k].cor}"></i>`).join("")}</div>
    <ul class="legenda">${c.map((k) => `<li><i style="background:${RESULTADOS[k].cor}"></i><b>${num(placar[k])}</b><span>${RESULTADOS[k].placar[placar[k] === 1 ? 0 : 1]}</span><small>${porCento(placar[k], total)}</small></li>`).join("")}</ul>`;
}

// anos: { 2024: { negou: 10, ... } }
export function graficoAnos(caixa, tabela, porAno) {
  const lista = Object.keys(porAno), min = Math.min(...lista), max = Math.max(...lista), anos = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const chaves = Object.keys(RESULTADOS).filter((k) => anos.some((a) => porAno[a]?.[k]));
  const soma = (a) => Object.values(porAno[a] ?? {}).reduce((s, x) => s + x, 0), topo = Math.max(...anos.map(soma));
  const L = caixa.clientWidth || 340, A = 190, base = A - 24, alt = base - 22, passo = L / anos.length, w = Math.min(24, passo * 0.6);
  let s = `<line x1="0" x2="${L}" y1="${base + .5}" y2="${base + .5}" stroke="var(--linha)"/>`;
  anos.forEach((a, i) => {
    const cx = passo * (i + 0.5), n = soma(a); let y = base;
    const presentes = chaves.filter((k) => porAno[a]?.[k]);
    presentes.forEach((k, j) => {
      const h = Math.max(1, (alt * porAno[a][k]) / topo), ultimo = j === presentes.length - 1, hh = Math.max(0.75, h - (ultimo ? 0 : 2)), q = ultimo ? Math.min(4, hh) : 0;
      y -= h;
      const x0 = cx - w / 2, yt = y + (h - hh), yb = yt + hh;
      s += `<path fill="${RESULTADOS[k].cor}" d="M${x0} ${yb}V${yt + q}Q${x0} ${yt} ${x0 + q} ${yt}H${x0 + w - q}Q${x0 + w} ${yt} ${x0 + w} ${yt + q}V${yb}Z"/>`;
    });
    s += `<text class="total" x="${cx}" y="${y - 6}" text-anchor="middle">${num(n)}</text><text x="${cx}" y="${A - 6}" text-anchor="middle">${a}</text><rect data-ano="${a}" x="${passo * i}" y="0" width="${passo}" height="${A}" fill="transparent"/>`;
  });
  caixa.innerHTML = `<svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Acórdãos por ano e resultado; os números estão na tabela abaixo">${s}</svg><div class="dica" hidden></div>`;
  const dica = caixa.querySelector(".dica");
  const mostrar = (e) => {
    const a = e.target.dataset?.ano; dica.hidden = !a; if (!a) return;
    dica.innerHTML = `<b>${a}</b><br>` + chaves.filter((k) => porAno[a]?.[k]).map((k) => `${RESULTADOS[k].nome}: ${num(porAno[a][k])}`).join("<br>");
    const x = +e.target.getAttribute("x") + passo / 2; dica.style.left = Math.max(0, Math.min(L - dica.offsetWidth, x - dica.offsetWidth / 2)) + "px";
  };
  caixa.onpointermove = caixa.onpointerdown = mostrar; caixa.onpointerleave = () => (dica.hidden = true);
  tabela.innerHTML = `<table><thead><tr><th>Ano</th>${chaves.map((k) => `<th class="n">${RESULTADOS[k].nome}</th>`).join("")}</tr></thead><tbody>${anos.map((a) => `<tr><td>${a}</td>${chaves.map((k) => `<td class="n">${num(porAno[a]?.[k] ?? 0)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export function marcar(texto, marcas, de = 0, ate = texto.length) {
  let s = "", p = de;
  for (const [a, b] of marcas) { if (b <= de || a >= ate) continue; s += esc(texto.slice(p, Math.max(p, a))) + `<mark>${esc(texto.slice(Math.max(a, de), Math.min(b, ate)))}</mark>`; p = Math.min(b, ate); }
  return s + esc(texto.slice(p, ate));
}
export function melhorTrecho(texto, marcas, tam = 420) {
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
// `nota`: html já pronto que entra antes da ementa
export function itemAcordao(d, marcas, i, { nota = "", tam = 420 } = {}) {
  const [a, b] = melhorTrecho(d.ementa, marcas, tam), R = RESULTADOS[d.resultado], cortada = a > 0 || b < d.ementa.length;
  return `<li data-i="${i}"><span class="desfecho"><i style="background:${R.cor}"></i>${R.nome}</span>
      <h3>${esc(d.tribunal)}, ${esc(processoBr(d.processo))}</h3>
      <p class="dados">${esc(d.orgao)}, relator(a) ${esc(d.relator)}. Julgado em ${dataBr(d.julgado)}. ${esc(d.materia)}.</p>${nota}
      <p class="ementa">${a ? "… " : ""}${marcar(d.ementa, marcas, a, b)}${b < d.ementa.length ? " …" : ""}</p>
      ${d.decisao ? `<p class="decidiu">Decisão: ${esc(d.decisao)}.</p>` : ""}
      <div class="linha-botoes">${cortada ? `<button class="botao leve" data-a="inteira">Ler ementa inteira</button>` : ""}<button class="botao leve" data-a="citar">Copiar citação</button><button class="botao leve" data-a="ementa">Copiar com ementa</button><a class="botao leve" href="${esc(d.link)}" target="_blank" rel="noopener">Abrir no ${esc(d.tribunal)}</a></div></li>`;
}
