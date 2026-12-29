// Interface da calculadora de execução penal (progressão de regime e prescrição penal).
import { FRACOES_LEP, calcularProgressao, calcularPrescricao } from "./nucleo/execucao-penal.js";
import { br, hoje, baixarMemoriaDocx } from "./textos_calculo.js";
import { esc, num } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id);
let relogio, ultProg = null, ultPresc = null;
const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };

// Abas
const guias = [$("tabProg"), $("tabPresc")];
function abrirAba(g, foco) {
  for (const x of guias) {
    const e = x === g;
    x.setAttribute("aria-selected", e);
    x.tabIndex = e ? 0 : -1;
    $(x.getAttribute("aria-controls")).hidden = !e;
  }
  if (foco) g.focus();
}
guias.forEach((g, i) => {
  g.onclick = () => abrirAba(g);
  g.onkeydown = (e) => {
    const p = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (p) { e.preventDefault(); abrirAba(guias[(i + p + guias.length) % guias.length], true); }
  };
});

// Preencher frações da LEP
$("fracaoId").innerHTML = FRACOES_LEP.map((f) => `<option value="${esc(f.id)}">${esc(f.rotulo)}</option>`).join("");

// ---------- Progressão de regime
const formProg = $("formProg"), cProg = (n) => formProg.elements[n];
function memoriaProg(r) {
  const t = [
    "MEMÓRIA DE CÁLCULO — PROGRESSÃO DE REGIME (ART. 112 DA LEP)",
    `Pena total: ${r.penaTexto} (${num(r.penaDias)} dias; convenção 1 ano = 365 dias, 1 mês = 30 dias)`,
    `Fração aplicada: ${r.fracao.pct}% — inciso ${r.fracao.inciso} do art. 112 da LEP (${r.fracao.rotulo})`,
    `Lapso exigido (${r.fracao.pct}%): ${r.exigidoTexto} (${num(r.exigidoDias)} dias)`,
    `Detração informada: ${num(r.detracao)} dias`,
    `Remição total: ${num(r.remicao.total)} dias (trabalho: ${r.remicao.trabalho}; estudo: ${r.remicao.estudo}${r.remicao.bonusCiclo ? ` + ${r.remicao.bonusCiclo} bônus conclusão` : ""}; leitura: ${r.remicao.leitura})`,
    `Tempo já computado como cumprido: ${num(r.cumpridoAntes)} dias`,
    `Saldo restante para o requisito objetivo: ${r.jaAtingiu ? "0 dias (requisito atingido)" : `${r.faltamTexto} (${num(r.faltamDias)} dias)`}`,
  ];
  if (r.dataBase) {
    t.push(`Data-base: ${br(r.dataBase)}`);
    t.push(`Data provável do requisito objetivo: ${br(r.dataProvavel)}`);
  }
  t.push("", "Observação: cálculo estimativo para requisito objetivo. Para crimes anteriores a 23/01/2020 (Pacote Anticrime), pode valer fração anterior (1/6, 2/5 ou 3/5) se mais benéfica. Confira sempre o atestado de pena no SEEU.");
  return t.join("\n");
}

function refazerProg() {
  const r = calcularProgressao({
    anos: cProg("anos").value,
    meses: cProg("meses").value,
    dias: cProg("dias").value,
    fracaoId: cProg("fracaoId").value,
    dataBase: cProg("dataBase").value,
    detracaoDias: cProg("detracaoDias").value,
    diasTrabalho: cProg("diasTrabalho").value,
    horasEstudo: cProg("horasEstudo").value,
    concluiuCiclo: cProg("concluiuCiclo").checked,
    livros: cProg("livros").value,
  });
  const caixa = $("resProg");
  if (r.erro) { ultProg = null; caixa.innerHTML = `<div class="aviso"><p>${esc(r.erro)}</p></div>`; return; }
  ultProg = r;
  caixa.innerHTML = `
    <div class="total-geral">
      <h2>${r.dataProvavel ? "Data provável para progressão" : "Tempo exigido para progressão"}</h2>
      <p class="valor-total">${r.dataProvavel ? br(r.dataProvavel) : r.faltamTexto}</p>
      <p class="nota">${r.jaAtingiu ? "O tempo de detração e remição já alcança o requisito objetivo." : `Faltam ${r.faltamTexto} (${num(r.faltamDias)} dias) a partir da data-base.`}</p>
    </div>
    <div class="rolagem"><table><tbody>
      <tr><th scope="row">Pena total</th><td class="n">${esc(r.penaTexto)} (${num(r.penaDias)} dias)</td></tr>
      <tr><th scope="row">Requisito (${r.fracao.pct}%, art. 112, ${r.fracao.inciso})</th><td class="n"><b>${esc(r.exigidoTexto)}</b> (${num(r.exigidoDias)} dias)</td></tr>
      <tr><th scope="row">Detração + remição</th><td class="n">${num(r.cumpridoAntes)} dias (detração: ${num(r.detracao)} · remição: ${num(r.remicao.total)})</td></tr>
      <tr><th scope="row">Restante para o lapso</th><td class="n"><b>${num(r.faltamDias)} dias</b></td></tr>
    </tbody></table></div>
    <div class="acoes">
      <button class="botao cheio" type="button" id="copiarProg">Copiar memória</button>
      <button class="botao" type="button" id="docxProg">Baixar Word (.docx)</button>
      <button class="botao" type="button" id="imprimirProg">Imprimir ou salvar em PDF</button>
    </div>
    <p class="nota sem-impressao">A remição conta como pena cumprida (art. 128 da LEP). Para fatos anteriores a 23/01/2020, confira se a fração antiga (1/6, 2/5 ou 3/5) é mais favorável. Veja os temas <a href="tema-tempo-para-progredir.html">Tempo para progredir</a>, <a href="tema-progressao-de-regime.html">Progressão de regime</a> e <a href="tema-remicao-de-pena.html">Remição de pena</a>.</p>`;
  $("copiarProg").onclick = async () => { try { await navigator.clipboard.writeText(memoriaProg(ultProg)); recado("Memória copiada."); } catch { recado("Não foi possível copiar."); } };
  $("docxProg").onclick = () => baixarMemoriaDocx(memoriaProg(ultProg), "Memória de cálculo — Progressão de regime", "memoria-progressao-regime.docx");
  $("imprimirProg").onclick = () => print();
}

// ---------- Prescrição penal
const formPresc = $("formPresc"), cPresc = (n) => formPresc.elements[n];
function memoriaPresc(r) {
  const t = [
    "MEMÓRIA DE CÁLCULO — PRESCRIÇÃO PENAL (ART. 109 DO CÓDIGO PENAL)",
    `Pena informada: ${r.penaTexto} (${num(r.penaDias)} dias)`,
    `Prazo-base do art. 109 do CP: ${r.baseAnos} anos${r.anterior2010 ? " (regra anterior à Lei 12.234/2010)" : ""}`,
    ...(r.reincidenteExecutoria ? ["Aumento de 1/3 por reincidência na pretensão executória (art. 110, caput, CP)."] : []),
    ...(r.reduzirMetade ? ["Redução pela metade aplicada (art. 115 do CP — menor de 21 no fato ou maior de 70 na sentença)."] : []),
    `Prazo prescricional aplicável: ${r.prazoTexto}`,
  ];
  if (r.dataMarco) {
    t.push(`Marco inicial: ${br(r.dataMarco)}`);
    t.push(`Data-limite (art. 10 do CP, inclui o dia do começo): ${br(r.dataLimite)}`);
    t.push(`Situação na data de hoje (${br(hoje())}): ${r.prescrito ? "Prazo já ultrapassado (verifique causas interruptivas ou suspensivas)" : "Dentro do prazo"}`);
  }
  t.push("", "Observação: verifique sempre causas interruptivas (art. 117 do CP) e suspensivas (art. 116 do CP e art. 366 do CPP) no processo.");
  return t.join("\n");
}

function refazerPresc() {
  const r = calcularPrescricao({
    anos: cPresc("anos").value,
    meses: cPresc("meses").value,
    dias: cPresc("dias").value,
    dataMarco: cPresc("dataMarco").value,
    reduzirMetade: cPresc("reduzirMetade").checked,
    reincidenteExecutoria: cPresc("reincidenteExecutoria").checked,
    anterior2010: cPresc("anterior2010").checked,
    hojeIso: hoje(),
  });
  const caixa = $("resPresc");
  if (r.erro) { ultPresc = null; caixa.innerHTML = `<div class="aviso"><p>${esc(r.erro)}</p></div>`; return; }
  ultPresc = r;
  caixa.innerHTML = `
    <div class="total-geral">
      <h2>${r.dataLimite ? "Data-limite da prescrição" : "Prazo prescricional"}</h2>
      <p class="valor-total">${r.dataLimite ? br(r.dataLimite) : esc(r.prazoTexto)}</p>
      <p class="nota">${r.dataLimite ? `Prazo: <b>${esc(r.prazoTexto)}</b> · Marco inicial: ${br(r.dataMarco)}${r.prescrito ? ' · Prazo ultrapassado em relação a hoje<span class="sem-impressao"> (verifique interrupções)</span>' : ""}` : "Informe a data do marco inicial para ver o dia em que o prazo termina."}</p>
    </div>
    <div class="acoes">
      <button class="botao cheio" type="button" id="copiarPresc">Copiar memória</button>
      <button class="botao" type="button" id="docxPresc">Baixar Word (.docx)</button>
      <button class="botao" type="button" id="imprimirPresc">Imprimir ou salvar em PDF</button>
    </div>
    <p class="nota sem-impressao">No Direito Penal (art. 10 do CP), inclui-se o dia do começo e exclui-se o do vencimento. Confira sempre causas interruptivas (art. 117) e suspensivas (art. 116). Veja o tema <a href="tema-prescricao-penal.html">Prescrição penal</a>.</p>`;
  $("copiarPresc").onclick = async () => { try { await navigator.clipboard.writeText(memoriaPresc(ultPresc)); recado("Memória copiada."); } catch { recado("Não foi possível copiar."); } };
  $("docxPresc").onclick = () => baixarMemoriaDocx(memoriaPresc(ultPresc), "Memória de cálculo — Prescrição penal", "memoria-prescricao-penal.docx");
  $("imprimirPresc").onclick = () => print();
}

for (const ev of ["input", "change"]) {
  formProg.addEventListener(ev, refazerProg);
  formPresc.addEventListener(ev, refazerPresc);
}
formProg.addEventListener("submit", (e) => e.preventDefault());
formPresc.addEventListener("submit", (e) => e.preventDefault());
$("limparProg").onclick = () => { formProg.reset(); cProg("dataBase").value = hoje(); refazerProg(); };
$("limparPresc").onclick = () => { formPresc.reset(); refazerPresc(); };

cProg("dataBase").value = hoje();
refazerProg();
refazerPresc();
