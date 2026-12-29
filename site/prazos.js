// Interface da calculadora de prazos processuais.
import { calcularPrazo, RITOS, diaDaSemana } from "./nucleo/prazos.js";
import { br, hoje, baixarMemoriaDocx } from "./textos_calculo.js";
import { esc } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n];
const SEMANA = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
let suspensoes = [], ultima = null, relogio;
const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };

function desenharSuspensoes() {
  $("suspensoes").innerHTML = suspensoes.map((s, i) => `<fieldset class="linha-valor" data-i="${i}">
    <legend class="so-leitor">Suspensão ${i + 1}</legend>
    <label><span>Data</span><input type="date" data-k="data" value="${esc(s.data)}"></label>
    <label><span>Motivo (opcional)</span><input type="text" data-k="motivo" maxlength="80" placeholder="Ex.: Feriado municipal" value="${esc(s.motivo)}"></label>
    <button class="botao texto" type="button" data-tirar>Tirar</button>
  </fieldset>`).join("");
}

function memoria(r) {
  const t = [
    "MEMÓRIA DE CONTAGEM DE PRAZO PROCESSUAL",
    `Regra: ${r.nomeRito} (${r.baseLegal})`,
    `Data da intimação/publicação (excluída): ${br(r.dataBase)} (${SEMANA[diaDaSemana(r.dataBase)]})`,
    `Início da contagem: ${br(r.inicio)} (${SEMANA[diaDaSemana(r.inicio)]})`,
    `Prazo: ${r.totalDias} ${r.uteis ? "dias úteis" : "dias corridos"}${r.dobro ? ` (${r.diasOriginais} dias em dobro)` : ""}`,
    `Vencimento: ${br(r.vencimento)} (${SEMANA[diaDaSemana(r.vencimento)]})`,
    `Recesso forense (20/12 a 20/01): ${r.usaRecesso ? "considerado" : "não considerado"}`,
    "",
    "CONTAGEM DIA A DIA",
  ];
  for (const x of r.linhaTempo) {
    const d = `${br(x.data)} (${SEMANA[diaDaSemana(x.data)]})`;
    t.push(x.conta ? `  Dia ${x.conta}: ${d}${x.motivo ? ` — ${x.motivo}` : ""}` : `  Não conta: ${d} — ${x.motivo}`);
  }
  t.push("", "Observação: esta ferramenta considera feriados nacionais e as suspensões locais informadas acima. Confira sempre feriados estaduais, municipais e portarias do tribunal.");
  return t.join("\n");
}

function refazer() {
  const rito = campo("rito").value;
  const r = calcularPrazo({
    dataBase: campo("dataBase").value,
    dias: campo("dias").value,
    rito,
    dobro: campo("dobro").checked,
    recesso: campo("recesso").checked,
    carnaval: campo("carnaval").checked,
    corpusChristi: campo("corpusChristi").checked,
    suspensoes,
  });
  const caixa = $("resultado");
  if (r.erro) {
    ultima = null;
    caixa.innerHTML = `<div class="aviso"><p>${esc(r.erro)}</p></div>`;
    return;
  }
  ultima = r;
  const linhas = r.linhaTempo.map((x) => `<tr class="${x.conta ? "" : "dia-pulado"}">
    <th scope="row">${br(x.data)} <small>${SEMANA[diaDaSemana(x.data)]}</small></th>
    <td>${x.conta ? `<b>${x.conta}º dia</b>` : "Não conta"}</td>
    <td>${esc(x.motivo || (x.conta === r.totalDias ? "Último dia do prazo" : "Dia útil"))}</td>
  </tr>`).join("");
  caixa.innerHTML = `
    <div class="total-geral">
      <h2>Vencimento do prazo</h2>
      <p class="valor-total">${br(r.vencimento)}</p>
      <p class="nota">${SEMANA[diaDaSemana(r.vencimento)]} · Início em ${br(r.inicio)} (${SEMANA[diaDaSemana(r.inicio)]}) · ${r.totalDias} ${r.uteis ? "dias úteis" : "dias corridos"}${r.dobro ? " (em dobro)" : ""}</p>
    </div>
    <p class="nota">${esc(r.baseLegal)}. O dia da publicação ou intimação (${br(r.dataBase)}) não entra na conta.${r.diasPulados ? ` Foram pulados ${r.diasPulados} ${r.diasPulados === 1 ? "dia não útil ou suspenso" : "dias não úteis ou suspensos"}.` : ""}${r.prorrogado ? " O vencimento caiu em dia não útil e foi prorrogado para o primeiro dia útil seguinte." : ""}</p>
    <div class="acoes">
      <button class="botao cheio" type="button" id="copiar">Copiar memória</button>
      <button class="botao" type="button" id="baixarDocx">Baixar Word (.docx)</button>
      <button class="botao" type="button" id="imprimir">Imprimir ou salvar em PDF</button>
    </div>
    <details class="dobra-calc memoria"><summary>Ver contagem dia a dia (${r.linhaTempo.length} dias)</summary>
      <div class="rolagem"><table><thead><tr><th scope="col">Data</th><th scope="col">Contagem</th><th scope="col">Situação</th></tr></thead><tbody>${linhas}</tbody></table></div>
    </details>
    <p class="nota sem-impressao">Atenção: feriados estaduais, municipais e suspensões por portaria do tribunal (ou indisponibilidade do PJe/eproc) devem ser adicionados manualmente em “Recesso, pontos facultativos e feriados locais”. Confira sempre no sistema oficial.</p>`;
  $("copiar").onclick = async () => {
    try { await navigator.clipboard.writeText(memoria(ultima)); recado("Memória de prazo copiada."); }
    catch { recado("Seu navegador não deixou copiar. Use Imprimir."); }
  };
  $("baixarDocx").onclick = () => baixarMemoriaDocx(memoria(ultima), "Memória de contagem de prazo", "memoria-prazo-processual.docx");
  $("imprimir").onclick = () => { caixa.querySelector(".memoria").open = true; print(); };
}

conta.addEventListener("change", (e) => {
  if (e.target.name === "rito") {
    campo("recesso").checked = RITOS[e.target.value]?.recesso ?? true;
  }
  const cx = e.target.closest("#suspensoes [data-i]");
  if (cx && e.target.dataset.k) suspensoes[cx.dataset.i][e.target.dataset.k] = e.target.value;
  refazer();
});
conta.addEventListener("input", (e) => {
  const cx = e.target.closest("#suspensoes [data-i]");
  if (cx && e.target.dataset.k) suspensoes[cx.dataset.i][e.target.dataset.k] = e.target.value;
  refazer();
});
conta.addEventListener("click", (e) => {
  const bDias = e.target.closest("[data-dias]");
  if (bDias) { campo("dias").value = bDias.dataset.dias; refazer(); return; }
  const bTirar = e.target.closest("[data-tirar]");
  if (bTirar) { suspensoes.splice(bTirar.closest("[data-i]").dataset.i, 1); desenharSuspensoes(); refazer(); }
});
$("maisSuspensao").onclick = () => { suspensoes.push({ data: "", motivo: "" }); desenharSuspensoes(); $("suspensoes").lastElementChild?.querySelector("input")?.focus(); };
$("limpar").onclick = () => { conta.reset(); suspensoes = []; campo("dataBase").value = hoje(); desenharSuspensoes(); refazer(); };
conta.addEventListener("submit", (e) => e.preventDefault());

campo("dataBase").value = hoje();
desenharSuspensoes();
refazer();
