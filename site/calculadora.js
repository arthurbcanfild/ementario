// Calculadora de cumprimento de sentença: liga o formulário à conta. O rascunho fica só nesta aba e some quando ela fecha.
import { calcular, dataValida } from "./nucleo/calculo.js";
import { lerSentenca, lerValor } from "./leitura.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " "), numero = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), solto = (v) => v ? numero(v) : "";
const br = (d) => d ? d.split("-").reverse().join("/") : "", hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const porcento = (v, casas = 4) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: casas })}%`;
const NOMES = { INPC: "INPC", IPCA: "IPCA", IPCAE: "IPCA-E", IGPM: "IGP-M", SELIC: "Selic", LEGAL: "taxa legal" };
let relogio; const recado = (t) => { $("recado").textContent = t; $("recado").hidden = false; clearTimeout(relogio); relogio = setTimeout(() => ($("recado").hidden = true), 3500); };

const TIPOS = ["Dano moral", "Dano material", "Dano estético", "Restituição", "Cobrança", "Aluguéis", "Lucros cessantes", "Multa"];
const AJUDA = {
  "Dano moral": "A correção costuma contar da decisão que fixou o valor (Súmula 362 do STJ). Os juros, da citação, se havia contrato, ou do dia do fato, se não havia (Súmula 54).",
  "Dano estético": "A correção costuma contar da decisão que fixou o valor. Os juros, da citação, se havia contrato, ou do dia do fato, se não havia (Súmula 54 do STJ).",
  "Dano material": "A correção costuma contar do dia do prejuízo (Súmula 43 do STJ). Os juros, da citação, se havia contrato, ou do dia do fato, se não havia (Súmula 54).",
  Restituição: "A correção costuma contar de cada pagamento, e os juros, da citação.", Aluguéis: "Cada aluguel costuma ser corrigido desde o vencimento. Veja no contrato se há multa e juros próprios.",
  Multa: "Veja na decisão desde quando corrigir. Sobre multa diária, em geral não correm juros.",
};
const nova = (x = {}) => ({ nome: "Dano moral", valor: 0, correcao: "", juros: "", repete: false, ate: "", dobro: false, avisoC: "", avisoJ: "", ...x });
const vazio = () => ({ verbas: [nova()], custas: [], pagamentos: [] });
let estado = vazio(), indices = null, ultima = null;

/* ---------- campos que se repetem */
const data = (rotulo, k, v, ajuda = "") => `<label><span>${rotulo}</span><input type="date" data-k="${k}" value="${esc(v)}" min="1995-07-01">${ajuda ? `<small>${esc(ajuda)}</small>` : ""}</label>`;
const dinheiro = (rotulo, v) => `<label><span>${rotulo}</span><input data-k="valor" data-dinheiro inputmode="decimal" placeholder="0,00" value="${solto(v)}"></label>`;
const marca = (k, v, t) => `<label class="confere"><input type="checkbox" data-k="${k}" ${v ? "checked" : ""}><span>${t}</span></label>`;
function desenharVerbas() {
  $("verbas").innerHTML = estado.verbas.map((v, i) => `<fieldset class="verba" data-lista="verbas" data-i="${i}"><legend class="so-leitor">Valor ${i + 1}</legend>
    <div class="campos"><label><span>O que é</span><select data-k="nome">${[...new Set([...TIPOS, v.nome])].map((t) => `<option ${t === v.nome ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>${dinheiro(v.repete ? "Valor de cada mês (R$)" : "Valor (R$)", v.valor)}</div>
    <div class="campos">${data(v.repete ? "Primeiro mês" : "Corrigir desde", "correcao", v.correcao, v.avisoC && !v.correcao ? `A decisão diz: ${v.avisoC}` : "")}${v.repete ? data("Último mês", "ate", v.ate) : ""}${data("Juros desde", "juros", v.juros, v.avisoJ && !v.juros ? `A decisão diz: ${v.avisoJ}` : "")}</div>
    ${AJUDA[v.nome] ? `<p class="nota">${AJUDA[v.nome]}</p>` : ""}
    <div class="marcas">${marca("repete", v.repete, "Repete todo mês")}${marca("dobro", v.dobro, "Em dobro")}${estado.verbas.length > 1 ? `<button class="botao texto" type="button" data-tirar>Tirar</button>` : ""}</div></fieldset>`).join("");
}
const desenharLista = (lista, rotulo) => { $(lista).innerHTML = estado[lista].map((x, i) => `<fieldset class="linha-valor" data-lista="${lista}" data-i="${i}"><legend class="so-leitor">${rotulo} ${i + 1}</legend>${dinheiro(`${rotulo} (R$)`, x.valor)}${data(lista === "custas" ? "Paga em" : "Pago em", "data", x.data)}<button class="botao texto" type="button" data-tirar>Tirar</button></fieldset>`).join(""); };
function desenharTudo() { desenharVerbas(); desenharLista("custas", "Custas"); desenharLista("pagamentos", "Pagamento"); mostrarPartes(); refazer(); }
function mostrarPartes() {
  const tipo = campo("tipo").value, sobre = campo("hSobre").value;
  for (const x of conta.querySelectorAll("[data-so]")) x.hidden = !x.dataset.so.includes(tipo);
  for (const x of conta.querySelectorAll("[data-honorario]")) x.hidden = sobre === "condenacao";
  $("rotuloH").textContent = sobre === "fixo" ? "Valor dos honorários" : "Valor da causa"; campo("hPct").closest("label").hidden = sobre === "fixo";
  $("notaH").textContent = sobre === "fixo" ? "Honorários em valor fixo costumam ser corrigidos desde a decisão que os fixou, com juros desde o trânsito em julgado (art. 85, § 16, do CPC)." : "A correção costuma contar do ajuizamento (Súmula 14 do STJ).";
  for (const x of conta.querySelectorAll("[data-multa]")) x.hidden = !campo("multa").checked;
  $("linhaAntes").hidden = tipo !== "stj" || !estado.verbas.some((v) => v.correcao && v.juros && v.juros < v.correcao && v.juros < "2024-08-30");
}

/* ---------- do formulário para a conta */
const taxaDe = (n) => lerValor(campo(n).value);
function pedidoAtual() {
  const faltam = [], d = campo("data").value, verbas = [], ruim = (x) => x && (!dataValida(x) || x < "1995-07-01");
  estado.verbas.forEach((v, i) => {
    if (!v.valor) { if (v.correcao || v.juros || i) faltam.push(`o valor de “${v.nome}”`); return; }
    if (ruim(v.correcao) || ruim(v.juros) || ruim(v.ate)) return faltam.push(`uma data depois de 01/07/1995 em “${v.nome}”`);
    if (v.repete && !(v.correcao && v.ate)) return faltam.push(`o primeiro e o último mês de “${v.nome}”`);
    if (v.repete && v.ate < v.correcao) return faltam.push(`o último mês depois do primeiro em “${v.nome}”`);
    if (!v.correcao && !v.juros) return faltam.push(`a data da correção ou dos juros de “${v.nome}”`);
    verbas.push({ nome: v.nome, valor: v.valor, dobro: v.dobro, correcao: v.correcao, juros: v.juros, ate: v.repete ? v.ate : "" });
  });
  if (!dataValida(d)) faltam.push("a data do cálculo");
  const sobre = campo("hSobre").value, pct = taxaDe("hPct"), hv = lerValor(campo("hValor").value); let honorarios = null;
  if (sobre === "condenacao") { if (pct) honorarios = { pct }; }
  else if (hv && (pct || sobre === "fixo")) { if (campo("hCorrecao").value || campo("hJuros").value) honorarios = { sobre: "causa", pct: sobre === "fixo" ? 0 : pct, valor: hv, correcao: campo("hCorrecao").value, juros: campo("hJuros").value }; else faltam.push("a data de correção dos honorários"); }
  else if (hv || (pct && sobre === "causa")) faltam.push(hv ? "a porcentagem dos honorários" : "o valor da causa");
  const listas = {}; for (const [l, nome] of [["custas", "das custas"], ["pagamentos", "do pagamento"]]) listas[l] = estado[l].filter((x) => { if (x.valor && dataValida(x.data)) return true; if (x.valor || x.data) faltam.push(x.valor ? `a data ${nome}` : `o valor ${nome}`); return false; });
  const multa = campo("multa").checked; if (multa && !dataValida(campo("multaFim").value)) faltam.push("o último dia do prazo de pagamento"); else if (multa && campo("multaFim").value > d) faltam.push("uma data do cálculo depois do fim do prazo de pagamento");
  return { faltam, pedido: { data: d, verbas, honorarios, custas: listas.custas.map((c) => ({ valor: c.valor, correcao: c.data })), pagamentos: listas.pagamentos, multa: multa && campo("multaFim").value ? { fim: campo("multaFim").value, honorarios: !campo("juizado").checked } : null,
    regra: { tipo: campo("tipo").value, indice: campo("indice").value, taxa: taxaDe("taxa"), antes: campo("antes").checked ? "menos" : "" } } };
}
const explicar = (r) => {
  const i = r.indice ? NOMES[r.indice] : "", t = `${String(r.taxa).replace(".", ",")}% ao mês`;
  if (r.tipo === "titulo") return `${i ? `Correção pelo ${i}` : "Sem correção"} e juros simples de ${t} em todo o período, como está na decisão.`;
  if (r.tipo === "mista") return `Até 29/08/2024: ${i ? `correção pelo ${i}` : "sem correção"} e juros simples de ${t}. Desde 30/08/2024: correção pelo IPCA e juros pela taxa legal (Lei 14.905/2024).`;
  return `Correção pelo ${i || "índice nenhum"} enquanto não há juros. Com juros, até 29/08/2024: só a Selic, em soma simples, que já inclui a correção (Tema 1.368 do STJ). Desde 30/08/2024: correção pelo IPCA e juros pela taxa legal (Lei 14.905/2024).${r.antes ? " Antes de a correção começar, a Selic entrou com o IPCA descontado." : ""}`;
};
const nomeDaLinha = (l, p) => l.grupo === "honorarios" ? `Honorários${p.honorarios.pct ? ` (${String(p.honorarios.pct).replace(".", ",")}%${p.honorarios.sobre ? " do valor da causa" : ""})` : ""}` : l.grupo === "custas" ? "Custas" : `${p.verbas[l.verba].nome}${p.verbas[l.verba].dobro ? ", em dobro" : ""}`;
const passo = (x) => `${br(x.de)} a ${br(x.ate)}: ${NOMES[x.oque] ?? x.oque} ${x.modo === "x" ? porcento(x.valor - 1) : porcento(x.valor)}`;
const mesPor = (s) => { const [a, m] = s.split("-"); return `${m}/${a}`; };
function notaIndices(r, p) {
  const falta = {}; for (const f of r.faltas) { const [s, m] = f.split(" "); (falta[s] ??= []).push(m); }
  return Object.entries(falta).map(([s, m]) => { m.sort(); return s === "LEGAL" || s === "SELIC" ? `A ${NOMES[s]} de ${mesPor(m[0])}${m.length > 1 ? ` a ${mesPor(m.at(-1))}` : ""} ainda não está no site: esses juros não entraram.` : `O ${NOMES[s]} de ${mesPor(m[0])}${m.length > 1 ? " em diante" : ""} ainda não entrou no site: a correção para no mês anterior.`; });
}

function refazer() {
  guardarRascunho(); if (!indices) return;
  const { faltam, pedido: p } = pedidoAtual(), caixa = $("resultado"); ultima = null;
  const lista = faltam.length ? `<div class="aviso"><p>Falta informar ${faltam.join("; ")}.</p></div>` : "";
  if (!p.verbas.length || !dataValida(p.data)) { caixa.innerHTML = lista || `<div class="vazio"><h2>Resultado</h2><p>Preencha o valor e as datas. A conta aparece aqui na hora.</p></div>`; return barra(); }
  const r = calcular(p, indices); ultima = { p, r };
  const linhas = r.linhas.map((l) => `<tr><th scope="row">${esc(nomeDaLinha(l, p))}${l.parcelas.length > 1 ? `<small>${l.parcelas.length} parcelas</small>` : ""}</th><td class="n">${numero(l.corrigido)}</td><td class="n">${numero(l.acrescimo)}</td><td class="n"><b>${numero(l.total)}</b></td></tr>`).join("");
  const extra = (nome, v, sinal = "") => `<tr class="extra"><th scope="row" colspan="3">${nome}</th><td class="n"><b>${sinal}${numero(v)}</b></td></tr>`;
  const semData = p.verbas.flatMap((v) => [!v.juros && `Sem a data dos juros, “${esc(v.nome)}” ficou sem juros.`, !v.correcao && `Sem a data da correção, “${esc(v.nome)}” ficou sem correção monetária.`].filter(Boolean)); ultima.incompleta = !!(faltam.length || semData.length);
  const avisos = [...notaIndices(r, p), ...(r.avisos.includes("sobra") ? [`Os pagamentos passaram da dívida em ${reais(r.sobra)}.`] : []), ...(r.avisos.includes("futuro") ? ["Há data depois do dia do cálculo: nessa parte, nada foi somado."] : [])];
  caixa.innerHTML = `${lista}${semData.length ? `<div class="aviso"><p>${semData.join(" ")}</p></div>` : ""}<div class="total-geral"><h2>Total em ${br(p.data)}</h2><p class="valor-total">${reais(r.total)}</p></div>
    <div class="rolagem"><table><thead><tr><th scope="col">Parte</th><th scope="col" class="n">Corrigido</th><th scope="col" class="n">Juros</th><th scope="col" class="n">Total (R$)</th></tr></thead><tbody>${linhas}
    ${p.pagamentos.length ? extra(`Pagamentos (${reais(r.pago)}, abatidos na data de cada um)`, r.abatido, "− ") : ""}${p.multa ? extra("Multa de 10% (art. 523 do CPC)", r.multa) : ""}${p.multa?.honorarios ? extra("Honorários de 10% (art. 523 do CPC)", r.honorarios523) : ""}</tbody></table></div>
    ${avisos.map((a) => `<p class="nota">${a}</p>`).join("")}
    <div class="acoes"><button class="botao cheio" type="button" id="copiar">Copiar memória de cálculo</button><button class="botao" type="button" id="imprimir">Imprimir ou salvar em PDF</button></div>
    <details class="dobra-calc memoria"><summary>Como chegou nesse valor</summary>
      <p>${explicar(p.regra)}</p>
      ${r.linhas.map((l) => `<h3>${esc(nomeDaLinha(l, p))}</h3>${l.parcelas.map((x) => `<div class="parcela"><p><b>${reais(x.valor)}</b> ${[x.correcao && `corrigido desde ${br(x.correcao)}`, x.juros && `juros desde ${br(x.juros)}`].filter(Boolean).join(", ")}. Total: <b>${reais(x.total)}</b></p><ul>${x.passos.map((s) => `<li>${esc(passo(s))}</li>`).join("")}</ul></div>`).join("")}`).join("")}
      <p>Os juros são simples e correm sobre o valor corrigido. A correção é distribuída pelos dias de cada mês. O dia de partida não conta; o último conta.${p.pagamentos.length ? " Cada pagamento abate primeiro os juros e depois o principal (art. 354 do Código Civil)." : ""}</p></details>
    <p class="nota">É uma sugestão de cálculo. Vale o que está na decisão e o que o juízo definir. Não serve para Fazenda Pública, pensão alimentícia, causas trabalhistas e previdenciárias.</p>
    <p class="nota">Índices do Banco Central, atualizados em ${br(indices.atualizado)}. O método é o da <a href="https://www.tjsc.jus.br/atualizacao-monetaria">planilha da contadoria do TJSC</a>.</p>`;
  $("copiar").onclick = copiar; $("imprimir").onclick = () => { caixa.querySelector(".memoria").open = true; print(); }; barra();
}
function barra() { const b = $("barraTotal"); b.hidden = !ultima; document.body.classList.toggle("com-total", !!ultima); if (ultima) { $("barraRotulo").textContent = ultima.incompleta ? "Total por enquanto: falta data ou valor" : `Total em ${br(ultima.p.data)}`; $("barraValor").textContent = reais(ultima.r.total); } }

function memoria({ p, r }) {
  const t = ["MEMÓRIA DE CÁLCULO", `Data do cálculo: ${br(p.data)}`, `Critério: ${explicar(p.regra)}`, ""];
  for (const l of r.linhas) { t.push(`${nomeDaLinha(l, p)}: corrigido ${reais(l.corrigido)}; juros ${reais(l.acrescimo)}; total ${reais(l.total)}`); for (const x of l.parcelas) t.push(`  ${reais(x.valor)}${x.correcao ? `, correção desde ${br(x.correcao)}` : ""}${x.juros ? `, juros desde ${br(x.juros)}` : ""}: ${x.passos.map(passo).join("; ") || "sem acréscimo"} = ${reais(x.total)}`); }
  t.push("", `Soma: ${reais(r.bruto)}`); if (p.pagamentos.length) { t.push(...p.pagamentos.map((x) => `Pagamento em ${br(x.data)}: ${reais(x.valor)}`), `Abatimento dos pagamentos, primeiro nos juros (art. 354 do CC): ${reais(r.abatido)}`, `Saldo: ${reais(r.saldo)}`); }
  if (p.multa) t.push(`Multa de 10% (art. 523, § 1º, do CPC), prazo encerrado em ${br(p.multa.fim)}: ${reais(r.multa)}`); if (p.multa?.honorarios) t.push(`Honorários de 10% (art. 523, § 1º, do CPC): ${reais(r.honorarios523)}`);
  t.push(`TOTAL: ${reais(r.total)}`, "", ...notaIndices(r, p), "Índices: Banco Central do Brasil (INPC, IPCA, IPCA-15/IPCA-E, IGP-M, Selic mensal e taxa legal)."); return t.join("\n");
}
async function copiar() { try { await navigator.clipboard.writeText(memoria(ultima)); recado("Memória de cálculo copiada."); } catch { recado("Seu navegador não deixou copiar. Use Imprimir."); } }

/* ---------- o que a pessoa mexe */
function mudou(e) {
  const x = e.target, cx = x.closest("[data-lista]"), k = x.dataset.k; if (x.closest("#folhaLeitura")) return;
  if (cx && k) {
    const item = estado[cx.dataset.lista][cx.dataset.i]; item[k] = x.type === "checkbox" ? x.checked : k === "valor" ? lerValor(x.value) : x.value;
    if (e.type === "change" && (k === "nome" || k === "repete")) { if (k === "repete" && !item.repete) item.ate = ""; const n = cx.dataset.i; desenharVerbas(); $("verbas").querySelector(`[data-i="${n}"] [data-k="${k}"]`)?.focus(); }
  }
  if (e.type === "change" && "dinheiro" in x.dataset) x.value = solto(lerValor(x.value));
  mostrarPartes(); clearTimeout(mudou.espera); mudou.espera = setTimeout(refazer, 120);
}
conta.addEventListener("input", mudou); conta.addEventListener("change", mudou); conta.addEventListener("submit", (e) => e.preventDefault());
conta.addEventListener("click", (e) => { const b = e.target.closest("[data-tirar]"); if (!b) return; const cx = b.closest("[data-lista]"); estado[cx.dataset.lista].splice(cx.dataset.i, 1); desenharTudo(); });
const somar = (lista, item) => { estado[lista].push(item); desenharTudo(); [...$(lista).querySelectorAll("[data-lista]")].at(-1).querySelector("input,select").focus(); };
$("maisVerba").onclick = () => { const u = estado.verbas.at(-1); somar("verbas", nova({ nome: TIPOS.find((t) => !estado.verbas.some((v) => v.nome === t)) ?? "Cobrança", juros: u?.juros ?? "" })); };
$("maisCusta").onclick = () => somar("custas", { valor: 0, data: "" }); $("maisPagamento").onclick = () => somar("pagamentos", { valor: 0, data: "" });
$("limpar").onclick = () => { if (!confirm("Apagar tudo o que foi preenchido?")) return; conta.reset(); estado = vazio(); campo("data").value = hoje(); desenharTudo(); scrollTo({ top: 0 }); };
$("verConta").onclick = () => $("resultado").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
new IntersectionObserver(([x]) => $("barraTotal").classList.toggle("escondida", x.isIntersecting), { rootMargin: "0px 0px -80px" }).observe($("resultado"));

const RASCUNHO = "ementario.calculo", SOLTOS = ["tipo", "indice", "taxa", "antes", "hPct", "hSobre", "hValor", "hCorrecao", "hJuros", "multa", "multaFim", "juizado", "data"];
const lerCampo = (n) => { const c = campo(n); return c.type === "checkbox" ? c.checked : c.value; }, porCampo = (n, v) => { const c = campo(n); if (c.type === "checkbox") c.checked = !!v; else c.value = v; };
function guardarRascunho() { try { sessionStorage.setItem(RASCUNHO, JSON.stringify({ estado, soltos: Object.fromEntries(SOLTOS.map((n) => [n, lerCampo(n)])) })); } catch { /* sem espaço: segue sem rascunho */ } }
function lerRascunho() { try { const r = JSON.parse(sessionStorage.getItem(RASCUNHO)); if (!Array.isArray(r?.estado?.verbas) || !r.estado.verbas.length) return; estado = { ...vazio(), ...r.estado }; for (const n of SOLTOS) if (n in r.soltos) porCampo(n, r.soltos[n]); } catch { /* rascunho estragado: começa do zero */ } }

/* ---------- ler a sentença */
const janela = $("folhaLeitura"), usar = $("usar"), texto = $("textoSentenca"); let achado = null, vez = 0;
$("abrirLeitura").onclick = () => janela.showModal(); janela.addEventListener("click", (e) => { if (e.target === janela || e.target.closest("[data-fechar]")) janela.close(); });
const item = (k, titulo, resumo, trecho) => `<li><label><input type="checkbox" data-usa="${k}" checked><span><b>${titulo}</b><small>${resumo}</small></span></label><blockquote>${esc(trecho)}</blockquote></li>`;
function mostrarAchados() {
  const t = texto.value.trim(); achado = t ? lerSentenca(t) : null; const cx = $("achadosSentenca"), a = achado;
  if (!t) { cx.innerHTML = ""; return rodape(false); }
  if (!a) { cx.innerHTML = `<p class="aviso">Não achei valores nem regras de juros nesse texto. Tente a página com a parte final da decisão, ou preencha à mão.</p>`; return rodape(false); }
  const inicio = (d, m) => d ? br(d) : m ? `a decisão diz “${m}”, sem o dia` : "não achei";
  cx.innerHTML = `<h3>O que achei</h3><p class="nota">Confira com a decisão e desmarque o que estiver errado. O site lê por palavras e pode se enganar.</p><ul class="topicos achados">${a.verbas.map((v, i) => item(`v${i}`, `${esc(v.nome)}: ${reais(v.valor)}${v.dobro ? ", em dobro" : ""}`, `Correção: ${inicio(v.correcao, v.correcaoMarco)}. Juros: ${inicio(v.juros, v.jurosMarco)}.${v.cada ? " O valor parece ser para cada pessoa." : ""}`, v.trecho)).join("")}${a.regra ? item("regra", "Correção e juros", { stj: "Juros legais", mista: `${String(a.regra.taxa).replace(".", ",")}% ao mês até 29/08/2024 e, depois, a lei nova` }[a.regra.tipo] + `. Índice: ${NOMES[a.regra.indice]}.`, a.regra.trecho) : ""}${a.honorarios ? item("honorarios", "Honorários", a.honorarios.pct ? `${String(a.honorarios.pct).replace(".", ",")}% sobre ${a.honorarios.sobre === "causa" ? "o valor da causa" : "a condenação"}` : reais(a.honorarios.valor), a.honorarios.trecho) : ""}</ul>${a.datas.length ? `<p class="nota">Datas no texto: ${a.datas.slice(0, 6).map((d) => `${br(d.data)} (${esc(d.marco)})`).join(", ")}.</p>` : ""}`;
  rodape(true); botaoUsar();
}
const rodape = (v) => (usar.closest("footer").hidden = !v);
const marcados = () => new Set([...$("achadosSentenca").querySelectorAll("[data-usa]:checked")].map((x) => x.dataset.usa));
function botaoUsar() { const n = marcados().size; usar.disabled = !n; usar.textContent = n ? "Preencher com isso" : "Marque o que quer usar"; }
$("achadosSentenca").addEventListener("change", botaoUsar);
texto.addEventListener("input", () => { clearTimeout(texto.espera); texto.espera = setTimeout(mostrarAchados, 250); });
$("arquivos").onchange = async (e) => {
  const f = [...e.target.files], n = ++vez; e.target.value = ""; if (!f.length) return;
  const mostra = (t, p) => { if (n !== vez) return; $("lendo").hidden = false; $("lendoTexto").textContent = t; if (p === undefined) $("lendoQuanto").removeAttribute("value"); else $("lendoQuanto").value = p; };
  mostra("Preparando o leitor…"); $("achadosSentenca").innerHTML = "";
  try { const { lerArquivos } = await import("./leitor.js"), t = await lerArquivos(f, (p) => mostra(p ? `Lendo: ${Math.round(p * 100)}%` : "Preparando o leitor…", p || undefined)); if (n !== vez) return; texto.value = t; mostrarAchados(); $("achadosSentenca").scrollIntoView({ block: "start" }); }
  catch (erro) { console.error(erro); if (n === vez) $("achadosSentenca").innerHTML = `<p class="aviso erro">Não consegui ler esse arquivo. Tente um print mais nítido, ou cole o texto.</p>`; }
  if (n === vez) $("lendo").hidden = true;
};
usar.onclick = () => {
  const m = marcados(), a = achado, novas = a.verbas.filter((_, i) => m.has(`v${i}`)).map((v) => nova({ nome: v.nome, valor: v.valor, dobro: v.dobro, correcao: v.correcao, juros: v.juros, avisoC: v.correcaoMarco, avisoJ: v.jurosMarco }));
  if (novas.length) estado.verbas = [...estado.verbas.filter((v) => v.valor), ...novas];
  if (m.has("regra")) { porCampo("tipo", a.regra.tipo); porCampo("indice", a.regra.indice); porCampo("taxa", String(a.regra.taxa).replace(".", ",")); }
  if (m.has("honorarios")) { const h = a.honorarios; porCampo("hSobre", h.pct ? h.sobre : "fixo"); if (h.pct) porCampo("hPct", String(h.pct).replace(".", ",")); else porCampo("hValor", solto(h.valor)); }
  if (a.juizado) porCampo("juizado", true);
  janela.close(); desenharTudo(); $("valores").scrollIntoView(); recado("Preenchido. Confira os valores e as datas.");
};

campo("data").value = hoje(); lerRascunho(); desenharTudo();
try { const r = await fetch("indices.json"); if (!r.ok) throw new Error(r.status); indices = await r.json(); refazer(); } catch (e) { console.error(e); $("resultado").innerHTML = `<div class="aviso erro"><p>Os índices não carregaram. Confira a conexão e abra a página de novo.</p></div>`; }
