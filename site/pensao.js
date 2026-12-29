// Pensão atrasada: liga o formulário à conta (nucleo/pensao.js). O rascunho fica só nesta aba e some quando ela fecha.
import { pensao, meses, salarioDe, faltaSalario, dataValida, somarMeses } from "./nucleo/pensao.js";
import { lerValor } from "./leitura.js";
import { reais, numero, solto, br, hoje, explicar, passo, mesPor, notaIndices, baixarMemoriaDocx } from "./textos_calculo.js";
import { esc } from "./formatar.js";
import "./guardados.js";
import { resumirAjustes, permitirRestaurarRegra, excedeParcelas } from "./ajustes.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n], MAX = 300;
let relogio; const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };
const NOMES_MES = "jan fev mar abr mai jun jul ago set out nov dez".split(" "), mesCurto = (m) => `${NOMES_MES[m.slice(5) - 1]}/${m.slice(0, 4)}`;
const vazio = () => ({ mudou: {}, pago: {}, pagamentos: [], abertos: {} });
let estado = vazio(), indices = null, ultima = null;

// "2025-03" ou, onde o campo de mês é só texto, "03/2025"
const lerMes = (n) => { const v = campo(n).value.trim(), m = /^(\d{1,2})\/(\d{4})$/.exec(v), s = m ? `${m[2]}-${m[1].padStart(2, "0")}` : v; return /^20\d\d-(0[1-9]|1[0-2])$/.test(s) ? s : ""; };
const porSalario = () => campo("tipoValor").value === "salario";
function valorDe(mes) { // o mês corrigido à mão vale também para os seguintes, até a próxima correção
  let v = lerValor(campo("valor").value); for (const [m, x] of Object.entries(estado.mudou).sort()) if (m <= mes) v = x;
  return porSalario() ? Math.round(v * salarioDe(indices.SALARIO, mes)) / 100 : v;
}
const excedeuPeriodo = () => {
  const de = lerMes("de"), ate = lerMes("ate");
  return excedeParcelas(de, ate, MAX, somarMeses);
};
const listaMeses = () => { const de = lerMes("de"), ate = lerMes("ate"), dia = Math.min(31, Math.max(1, +campo("dia").value.replace(/\D/g, "") || 10)); return de && ate && de <= ate && !excedeuPeriodo() ? meses(de, ate, dia) : []; };

/* ---------- mês a mês, um ano por dobra */
function desenharMeses() {
  const l = lerValor(campo("valor").value) && indices ? listaMeses() : [], anos = [...new Set(l.map((x) => x.mes.slice(0, 4)))]; $("mesAmes").hidden = !l.length;
  $("lista").innerHTML = anos.map((a) => { const d = l.filter((x) => x.mes.startsWith(a)), n = d.filter((x) => estado.pago[x.mes]).length; return `<details class="dobra-calc ano-pensao" data-ano="${a}"${(estado.abertos[a] ?? a === anos.at(-1)) ? " open" : ""}><summary>${a}<small>${d.length} ${d.length === 1 ? "mês" : "meses"}${n ? `, ${n} com pagamento` : ""}</small></summary>
    <div class="linha-mes cab" aria-hidden="true"><span>Mês</span><span>${porSalario() ? "Devia (% do salário)" : "Devia (R$)"}</span><span>Pagou no mês (R$)</span></div>
    ${d.map((x) => { const v = porSalario() ? (Object.entries(estado.mudou).sort().filter(([m]) => m <= x.mes).at(-1)?.[1] ?? lerValor(campo("valor").value)) : valorDe(x.mes); return `<div class="linha-mes"><span>${mesCurto(x.mes)}${porSalario() ? `<small>${reais(valorDe(x.mes))}</small>` : ""}</span><input data-mes="${x.mes}" data-k="mudou" inputmode="decimal" value="${solto(v)}" aria-label="Devia em ${mesCurto(x.mes)}"><input data-mes="${x.mes}" data-k="pago" inputmode="decimal" placeholder="0,00" value="${solto(estado.pago[x.mes] ?? 0)}" aria-label="Pagou no próprio mês de ${mesCurto(x.mes)}"></div>`; }).join("")}</details>`; }).join("");
}
$("lista").addEventListener("toggle", (e) => { if (e.target.dataset?.ano) estado.abertos[e.target.dataset.ano] = e.target.open; }, true);
function desenharPagamentos() {
  $("pagamentos").innerHTML = estado.pagamentos.map((x, i) => `<fieldset class="verba" data-i="${i}"><legend class="so-leitor">Pagamento ${i + 1}</legend><div class="campos"><label><span>Valor (R$)</span><input data-k="valor" inputmode="decimal" placeholder="0,00" value="${solto(x.valor)}"></label><label><span>Pago em</span><input type="date" data-k="data" value="${esc(x.data)}"></label></div>
    <div class="campos"><label><span>Abate de</span><select data-k="onde">${[["", "As parcelas mais antigas"], ["prisao", "A cobrança com prisão"], ["penhora", "A cobrança com penhora"]].map(([v, n]) => `<option value="${v}"${v === x.onde ? " selected" : ""}>${n}</option>`).join("")}</select></label></div><button class="botao texto" type="button" data-tirar>Tirar</button></fieldset>`).join("");
}
function mostrarPartes() { for (const x of conta.querySelectorAll("[data-so]")) x.hidden = !x.dataset.so.includes(campo("tipo").value); $("rotuloValor").textContent = porSalario() ? "Quanto por cento?" : "Valor por mês (R$)"; campo("valor").placeholder = porSalario() ? "Ex.: 30" : "0,00"; }

/* ---------- conta */
function refazer() {
  resumirAjustes(conta, estado);
  guardarRascunho(); if (!indices) return; const caixa = $("resultado"), data = campo("data").value, pedido = campo("pedido").value; ultima = null;
  const falta = [!lerValor(campo("valor").value) && (porSalario() ? "a porcentagem do salário mínimo" : "o valor da pensão"), !lerMes("de") && "o primeiro mês atrasado", !lerMes("ate") && "o último mês", lerMes("de") && lerMes("ate") && lerMes("de") > lerMes("ate") && "um último mês depois do primeiro", !dataValida(data) && "a data do cálculo"].filter(Boolean);
  if (falta.length) { caixa.innerHTML = `<div class="vazio"><h2>Resultado</h2><p>Falta informar ${falta.join(", ").replace(/, ([^,]*)$/, " e $1")}.</p></div>`; return barra(); }
  if (excedeuPeriodo()) {
    caixa.innerHTML = `<div class="aviso"><h2>Período muito longo</h2><p>Escolha até ${MAX} meses para calcular todas as parcelas do período.</p></div>`;
    return barra();
  }
  const l = listaMeses().map((x) => ({ ...x, valor: valorDe(x.mes), pago: estado.pago[x.mes] ?? 0 })), pagamentos = estado.pagamentos.filter((x) => x.valor && dataValida(x.data)), incompletos = estado.pagamentos.length - pagamentos.length;
  const p = { data, pedido: dataValida(pedido) ? pedido : "", regra: { tipo: campo("tipo").value, indice: campo("indice").value, taxa: lerValor(campo("taxa").value) }, parcelas: l, pagamentos, multa: campo("multa").checked }, r = pensao(p, indices); ultima = { p, r };
  const parte = (g) => r.linhas.filter((x) => x.grupo === g && x.saldo > 0), periodo = (x) => (x.length > 3 ? `${x.length} parcelas, de ${mesCurto(x[0].mes)} a ${mesCurto(x.at(-1).mes)}` : x.map((y) => mesCurto(y.mes)).join(", ").replace(/, ([^,]*)$/, " e $1")), [pr, pe] = [parte("prisao"), parte("penhora")];
  const vencer = l.filter((x) => x.vencimento > data).length, velhas = r.linhas.some((x) => x.saldo > 0 && x.vencimento < somarMeses(p.pedido || data, -24)), semSM = porSalario() && l.some((x) => x.vencimento <= data && faltaSalario(indices.SALARIO, x.mes));
  const avisos = [...notaIndices(r, p), incompletos && "Há pagamento sem valor ou sem data: ele não entrou.", ...pagamentos.filter((x) => estado.pago[x.data.slice(0, 7)] === x.valor).map((x) => `O pagamento de ${reais(x.valor)} em ${mesCurto(x.data.slice(0, 7))} está na tabela e também como atrasado. Se for o mesmo, tire um dos dois.`), pagamentos.some((x) => x.data > data) && "Há pagamento depois do dia do cálculo: ele não entrou.", r.avisos.includes("sobra") && `Os pagamentos passaram do que havia para abater em ${reais(r.sobra)}.`, r.avisos.includes("mais no mês") && "Em algum mês, o que foi pago passa do valor devido. A diferença não foi descontada dos outros meses.", vencer && `${vencer === 1 ? "Uma parcela ainda não venceu" : `${vencer} parcelas ainda não venceram`} no dia do cálculo e ${vencer === 1 ? "ficou" : "ficaram"} de fora.`, semSM && `O salário mínimo novo ainda não está no site: usei o de ${reais(indices.SALARIO.taxas.at(-1))}.`].filter(Boolean);
  caixa.innerHTML = `<div class="total-geral"><h2>Total em ${br(data)}</h2><p class="valor-total">${reais(r.total)}</p></div>
    <div class="duas-cobrancas"><section><h3>Cobrança com prisão</h3><p class="valor-parte">${reais(r.prisao)}</p><p>${pr.length ? periodo(pr) : "Nada em aberto"}</p></section><section><h3>Cobrança com penhora</h3><p class="valor-parte">${reais(r.penhora + r.multa + r.honorarios523)}</p><p>${pe.length ? `${periodo(pe)}${r.multa ? `, com ${reais(r.multa + r.honorarios523)} de multa e honorários` : ""}` : "Nada em aberto"}</p></section></div>
    <details class="dobra-calc"><summary>Como as parcelas são divididas?</summary><p class="nota">A prisão alcança as três parcelas que venceram antes do pedido e as que vencerem depois (Súmula 309 do STJ e art. 528, § 7º, do CPC). ${p.pedido ? "" : "Como o pedido ainda não foi feito, a conta usa o dia do cálculo. "}As mais antigas são cobradas com penhora. Quem cobra pode escolher a penhora para tudo.</p></details>
    ${avisos.map((a) => `<p class="nota">${a}</p>`).join("")}
    <div class="acoes"><button class="botao cheio" type="button" id="copiar">Copiar memória de cálculo</button><button class="botao" type="button" id="baixarDocx">Baixar Word (.docx)</button><button class="botao" type="button" id="imprimir">Imprimir ou salvar em PDF</button></div>
    <details class="dobra-calc memoria"><summary>Parcela por parcela</summary><p>${explicar(p.regra)}</p>${tabela("Cobrança com prisão", pr)}${tabela("Cobrança com penhora", pe)}
      <p>Correção e juros correm desde o vencimento de cada parcela. Os juros são simples, sobre o valor corrigido.${pagamentos.length ? " Os pagamentos feitos depois abatem da parcela mais antiga para a mais nova e, em cada uma, primeiro os juros (arts. 354 e 355 do Código Civil)." : ""}</p></details>
    ${velhas ? '<details class="dobra-calc"><summary>Há parcelas com mais de dois anos</summary><p>A cobrança de cada parcela prescreve em dois anos (art. 206, § 2º, do Código Civil). O prazo não corre entre pais e filhos durante o poder familiar, em regra até os 18 anos (art. 197, II).</p><p><a href="./?q=prescri%C3%A7%C3%A3o+alimentos+poder+familiar+cumprimento+de+senten%C3%A7a&t=TJSC">Ver o que o TJSC decide sobre isso</a></p></details>' : ""}
    <p class="nota sem-impressao">Pagar só uma parte não afasta a prisão, segundo o TJSC. <a href="tema-prisao-civil-alimentos.html">Ver o tema Prisão por dívida de alimentos</a></p>
    <p class="nota"><span class="sem-impressao">É uma sugestão de cálculo. Vale o que está na decisão e o que o juízo definir. </span>Índices do Banco Central, atualizados em ${br(indices.atualizado)}.</p>`;
  $("copiar").onclick = copiar; $("baixarDocx").onclick = () => baixarMemoriaDocx(memoria(ultima), "Memória de cálculo — Pensão alimentícia em atraso", "memoria-pensao-atrasada.docx"); $("imprimir").onclick = () => { caixa.querySelector(".memoria").open = true; print(); }; barra();
}
const tabela = (nome, l) => (l.length ? `<h3>${nome}</h3><div class="rolagem"><table><thead><tr><th scope="col">Mês</th><th scope="col" class="n">Faltou</th><th scope="col" class="n">Correção e juros</th><th scope="col" class="n">Hoje (R$)</th></tr></thead><tbody>${l.map((x) => `<tr><th scope="row">${mesCurto(x.mes)}${x.abatido ? `<small>menos ${numero(x.abatido)} pagos depois</small>` : ""}</th><td class="n">${numero(x.saldo)}</td><td class="n">${numero(x.corrigido + x.juros - x.saldo)}</td><td class="n"><b>${numero(x.total)}</b></td></tr>`).join("")}</tbody></table></div>` : "");
function barra() { const b = $("barraTotal"); b.hidden = !ultima; document.body.classList.toggle("com-total", !!ultima); if (ultima) { $("barraRotulo").textContent = `Total em ${br(ultima.p.data)}`; $("barraValor").textContent = reais(ultima.r.total); } }

function memoria({ p, r }) {
  const t = ["MEMÓRIA DE CÁLCULO: PENSÃO ALIMENTÍCIA EM ATRASO", `Data do cálculo: ${br(p.data)}`, `Data do pedido: ${p.pedido ? br(p.pedido) : "ainda não feito (usada a data do cálculo)"}`, `Critério: ${explicar(p.regra)}`, "Correção e juros desde o vencimento de cada parcela."];
  if (porSalario()) t.push("Valor fixado em porcentagem do salário mínimo de cada mês.");
  for (const [g, nome, v] of [["prisao", "PARCELAS DO RITO DA PRISÃO (Súmula 309 do STJ; art. 528, § 7º, do CPC)", r.prisao], ["penhora", "PARCELAS DO RITO DA PENHORA (art. 528, § 8º, do CPC)", r.penhora]]) {
    const l = r.linhas.filter((x) => x.grupo === g && x.saldo > 0); if (!l.length) continue; t.push("", nome);
    for (const x of l) t.push(`${mesPor(x.mes)}, vencida em ${br(x.vencimento)}: devido ${reais(x.valor)}${x.pago ? `, pago ${reais(x.pago)}, faltou ${reais(x.saldo)}` : ""}; ${x.passos.map(passo).join("; ") || "sem acréscimo"}; corrigido ${reais(x.corrigido)}, juros ${reais(x.juros)}${x.abatido ? `; abatido por pagamentos posteriores ${reais(x.abatido)}` : ""} = ${reais(x.total)}`);
    t.push(`Soma: ${reais(v)}`);
  }
  if (p.pagamentos.length) t.push("", ...p.pagamentos.map((x) => `Pagamento em ${br(x.data)}: ${reais(x.valor)}${x.onde ? `, abatido da cobrança com ${x.onde === "prisao" ? "prisão" : "penhora"}` : ""}`), "Abatimento da parcela mais antiga para a mais nova e, em cada uma, primeiro nos juros (arts. 354 e 355 do CC).");
  if (r.multa) t.push("", `Multa de 10% sobre a penhora (art. 523, § 1º, do CPC): ${reais(r.multa)}`, `Honorários de 10% sobre a penhora (art. 523, § 1º, do CPC): ${reais(r.honorarios523)}`);
  t.push("", `TOTAL: ${reais(r.total)}`, "", ...notaIndices(r, p), `Índices: Banco Central do Brasil${porSalario() ? ", inclusive o salário mínimo" : ""}.`); return t.join("\n");
}
async function copiar() { try { await navigator.clipboard.writeText(memoria(ultima)); recado("Memória de cálculo copiada."); } catch { recado("Seu navegador não deixou copiar. Use Imprimir."); } }

/* ---------- o que a pessoa mexe */
function mudou(e) {
  const x = e.target, { mes, k } = x.dataset, cx = x.closest("#pagamentos [data-i]");
  if (mes && k === "pago") { const v = lerValor(x.value); if (v) estado.pago[mes] = v; else delete estado.pago[mes]; }
  else if (mes) { if (e.type !== "change") return; const v = lerValor(x.value), geral = lerValor(campo("valor").value); if (v) estado.mudou[mes] = v; else delete estado.mudou[mes]; if (mes === lerMes("de") && v && v !== geral) { delete estado.mudou[mes]; campo("valor").value = solto(v); } desenharMeses(); }
  else if (cx) estado.pagamentos[cx.dataset.i][k] = k === "valor" ? lerValor(x.value) : x.value;
  else if (["tipoValor", "valor", "de", "ate", "dia"].includes(x.name)) { if (x.name === "tipoValor" && e.type === "change") { estado.mudou = {}; campo("valor").value = ""; } desenharMeses(); }
  if (e.type === "change" && (mes || x.name === "valor" || k === "valor") && x.isConnected) x.value = solto(lerValor(x.value));
  mostrarPartes(); clearTimeout(mudou.espera); mudou.espera = setTimeout(refazer, 120);
}
permitirRestaurarRegra(conta);
conta.addEventListener("input", mudou); conta.addEventListener("change", mudou); conta.addEventListener("submit", (e) => e.preventDefault());
conta.addEventListener("click", (e) => { const b = e.target.closest("[data-tirar]"); if (!b) return; estado.pagamentos.splice(b.closest("[data-i]").dataset.i, 1); desenharPagamentos(); refazer(); });
$("maisPagamento").onclick = () => { estado.pagamentos.push({ valor: 0, data: "", onde: "" }); desenharPagamentos(); $("pagamentos").lastElementChild.querySelector("input").focus(); };
function comecar() { conta.reset(); estado = vazio(); campo("data").value = hoje(); campo("ate").value = hoje().slice(0, 7); }
const desenharTudo = () => { mostrarPartes(); desenharMeses(); desenharPagamentos(); refazer(); };
$("limpar").onclick = () => { if (!confirm("Apagar tudo o que foi preenchido?")) return; comecar(); desenharTudo(); for (const d of conta.querySelectorAll(".ajuste")) d.open = false; scrollTo({ top: 0 }); };
$("verConta").onclick = () => $("resultado").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
new IntersectionObserver(([x]) => $("barraTotal").classList.toggle("escondida", x.isIntersecting), { rootMargin: "0px 0px -80px" }).observe($("resultado"));

const RASCUNHO = "ementario.pensao", SOLTOS = ["tipoValor", "valor", "de", "ate", "dia", "pedido", "data", "tipo", "indice", "taxa", "multa"];
function guardarRascunho() { if (!guardarRascunho.pode) return; try { sessionStorage.setItem(RASCUNHO, JSON.stringify({ estado, soltos: Object.fromEntries(SOLTOS.map((n) => [n, n === "multa" ? campo(n).checked : campo(n).value])) })); } catch { /* sem espaço: segue sem rascunho */ } }
function lerRascunho() { try { const g = JSON.parse(sessionStorage.getItem(RASCUNHO)); if (!g) return; estado = { ...vazio(), ...g.estado }; for (const [n, v] of Object.entries(g.soltos)) if (campo(n)) { if (n === "multa") campo(n).checked = v; else campo(n).value = v; } } catch { /* rascunho estragado: começa limpo */ } }

comecar(); lerRascunho(); guardarRascunho.pode = true; mostrarPartes();
try { const r = await fetch("indices.json"); if (!r.ok) throw new Error(r.status); indices = await r.json(); desenharTudo(); } catch (e) { console.error(e); $("resultado").innerHTML = '<div class="aviso erro"><p>Os índices não carregaram. Confira a conexão e abra a página de novo.</p></div>'; }
