// Valores de dano moral do TJSC, por assunto. Tudo acontece no aparelho: o site só baixa a lista de decisões.
import { abrirCasos, porFaixa, faixaDe, resumo, comparar } from "./nucleo/danomoral.js";
import { lerValor } from "./leitura.js";
import { esc, dataBr, num, paginaTema } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n];
const TJSC = "https://eprocwebcon.tjsc.jus.br/consulta2g/externo_controlador.php?acao=jurisprudencia@jurisprudencia/download_inteiro_teor&id_jurisprudencia=";
const cheio = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
const curto = (v) => (v >= 1000 && v % 1000 === 0 ? `R$\u00a0${num(v / 1000)}\u00a0mil` : cheio(v)), decisoes = (n) => `${num(n)} ${n === 1 ? "decisão" : "decisões"}`;
// nome na lista, o que cuidar naquele assunto e o tema do site que explica quando há direito
const ASSUNTOS = {
  "nome-negativado": ["Nome negativado por engano", "", "nome-negativado"],
  desconto: ["Desconto ou empréstimo não contratado", "No TJSC, desconto indevido em benefício previdenciário por empréstimo consignado não gera dano moral automático: é preciso mostrar o prejuízo (Tema 25 de demandas repetitivas do tribunal). Aqui estão só os casos em que houve indenização.", "emprestimo-nao-contratado"],
  acidente: ["Acidente de trânsito, com ferimentos", "O valor sobe com a gravidade do ferimento e com a sequela. O dano estético é outra verba e não entra aqui.", "acidente-de-transito"],
  voo: ["Voo atrasado, cancelado ou mala perdida", "", "atraso-de-voo"],
  morte: ["Morte de parente", "Reúne acidente de trânsito, erro médico e outros casos. O valor costuma ser para cada parente.", "acidente-de-transito"],
  imovel: ["Imóvel com defeito ou entregue com atraso", "Muitas destas decisões são do mesmo empreendimento, o Residencial Park Sul, em que o valor ficou quase sempre em R$ 5 mil.", "vicios-de-construcao"],
  "erro-medico": ["Erro médico, de hospital ou de dentista", "Vai do tratamento dentário malfeito à sequela grave, e por isso os valores variam muito. O caso com morte está em “Morte de parente”.", "erro-medico"],
  "violencia-domestica": ["Violência doméstica, no processo criminal", "É o valor mínimo que o juiz criminal fixa. A vítima ainda pode pedir mais no juízo cível.", "indenizacao-na-sentenca-criminal"],
  "plano-de-saude": ["Plano de saúde que nega tratamento", "", "plano-de-saude-cobertura"],
  ofensa: ["Ofensa, na internet ou fora dela", "", "ofensa-na-internet-e-na-imprensa"],
  veiculo: ["Carro com defeito", "", "carro-usado-com-defeito"],
  scr: ["Registro errado no SCR do Banco Central", "O SCR é o cadastro em que os bancos informam as dívidas de cada cliente.", "nome-negativado"],
  "luz-agua": ["Falta ou corte de luz ou de água", "", "falta-de-energia"],
};
const FEZ = { manteve: "Manteve o valor", aumentou: "Aumentou para", reduziu: "Reduziu para", fixou: "Fixou" };
const POUCAS = 10;
let casos = [], ate = "", faixa = -1, feito = "", mostrar = 5;

const doAssunto = (a = campo("assunto").value) => casos.filter((c) => c.assunto === a);
function camaras() {
  const n = new Map(); for (const c of doAssunto()) n.set(c.orgao, (n.get(c.orgao) ?? 0) + 1); const antes = campo("camara").value, l = [...n].filter(([, q]) => q >= POUCAS).sort((a, b) => b[1] - a[1]);
  campo("camara").innerHTML = `<option value="">Todas (${num(doAssunto().length)})</option>${l.map(([o, q]) => `<option value="${esc(o)}">${esc(o)} (${num(q)})</option>`).join("")}`; if (l.some(([o]) => o === antes)) campo("camara").value = antes;
}
const nomeFaixa = (f) => (f.ate === Infinity ? `Mais de ${num(f.de / 1000)} mil` : f.de ? `${num(f.de / 1000)} a ${num(f.ate / 1000)} mil` : `Até ${num(f.ate / 1000)} mil`);
const naFrase = (f) => (f.ate === Infinity ? `com mais de ${curto(f.de)}` : f.de ? `de ${curto(f.de)} a ${curto(f.ate)}` : `de até ${curto(f.ate)}`);
const entre = (r) => (r.de === r.ate ? curto(r.de) : r.de >= 1000 && r.de % 1000 === 0 && r.ate % 1000 === 0 ? `R$\u00a0${num(r.de / 1000)} a ${num(r.ate / 1000)}\u00a0mil` : `${curto(r.de)} a ${curto(r.ate)}`);

function quadroComparar(lista, v) {
  if (!v) return ""; const c = comparar(lista, v), lado = (n, t) => `<li><b>${num(n)}</b> ${t}</li>`;
  return `<section class="bloco-casos"><h2>${cheio(v)} perto das outras</h2><ul class="tres-lados">${lado(c.menos, c.menos === 1 ? "fixou menos" : "fixaram menos")}${lado(c.igual, "no mesmo valor")}${lado(c.mais, c.mais === 1 ? "fixou mais" : "fixaram mais")}</ul></section>`;
}
function quadroLista(lista) {
  const na = lista.filter((c) => (faixa < 0 || faixaDe(c.valor) === faixa) && (!feito || c.feito === feito)), f = faixa >= 0 && porFaixa(lista).find((x) => x.i === faixa);
  const conta = (k) => lista.filter((c) => (faixa < 0 || faixaDe(c.valor) === faixa) && c.feito === k).length, OPCOES = { manteve: "Manteve o valor da sentença", aumentou: "Aumentou", reduziu: "Reduziu", fixou: "Fixou o valor" };
  return `<section class="bloco-casos" id="lista"><h2>${f ? `${decisoes(na.length)} ${naFrase(f)}` : "As decisões"}</h2>
    <label class="escolhe-camara">O que o tribunal fez com o valor <select id="feito"><option value="">Tudo</option>${Object.entries(OPCOES).map(([k, n]) => `<option value="${k}"${k === feito ? " selected" : ""}>${n} (${num(conta(k))})</option>`).join("")}</select></label>
    ${na.length ? `<ul class="decisoes">${na.slice(0, mostrar).map((c) => `<li><b>${FEZ[c.feito]}${c.feito === "manteve" ? ":" : ""} ${cheio(c.valor)}${c.cada ? " por pessoa" : ""}</b><span>${esc(c.orgao)}, ${dataBr(c.data)}</span><a href="${TJSC}${c.id}" target="_blank" rel="noopener" aria-label="Abrir no TJSC o processo ${c.processo}">${c.processo}</a></li>`).join("")}</ul>` : "<p>Nenhuma decisão com esses filtros.</p>"}
    ${na.length > mostrar ? `<button class="botao" type="button" id="maisCasos">Ver mais ${Math.min(10, na.length - mostrar)}</button>` : ""}</section>`;
}
function refazer() {
  const a = campo("assunto").value, [nome, nota, tema] = ASSUNTOS[a], camara = campo("camara").value, lista = doAssunto(a).filter((c) => !camara || c.orgao === camara), r = resumo(lista), f = porFaixa(lista), maior = Math.max(...f.map((x) => x.n)), v = lerValor(campo("valor").value), eu = v ? faixaDe(v) : -1, cada = lista.filter((c) => c.cada).length;
  if (!f.some((x) => x.i === faixa)) faixa = -1;
  const abertas = $("casosDano")?.open, limites = $("limitesDano")?.open;
  $("resultado").innerHTML = `<div class="total-geral"><h2>${esc(nome)}</h2><p class="valor-total">${entre(r)}</p>
      <p>${r.dentro === r.n ? `Foi assim em todas as ${decisoes(r.n)}.` : `É onde ${r.dentro === 1 ? "ficou" : "ficaram"} ${num(r.dentro)} de ${decisoes(r.n)}.`}${r.de === r.ate ? "" : ` O valor mais comum foi ${curto(r.comum)}, em ${num(r.repete)}.`}${cada / r.n > 0.15 ? ` Em ${num(cada)}, a ementa diz que é para cada pessoa.` : ""}</p></div>
    ${lista.length < 40 ? '<p class="aviso">São poucas decisões. Use como exemplo, não como padrão.</p>' : ""}${quadroComparar(lista, v)}
    <section class="bloco-casos"><h2>Quantas decisões em cada faixa</h2><p class="nota">Em reais. Toque numa faixa para ver as decisões. O número de cima entra na faixa.</p>
    <ul class="faixas-valor">${f.map((x) => `<li><button type="button" data-faixa="${x.i}" aria-pressed="${x.i === faixa}"${x.n ? "" : " disabled"}><span>${nomeFaixa(x)}${x.i === eu ? "<small>o seu valor</small>" : ""}</span><i aria-hidden="true"><b style="width:${(100 * x.n) / maior}%"></b></i><span class="n">${num(x.n)}<span class="so-leitor"> decisões</span></span></button></li>`).join("")}</ul></section>
    <details class="ajuste" id="casosDano"${abertas ? " open" : ""}><summary>Consultar decisões</summary>${quadroLista(lista)}</details>
    <p class="nota sem-impressao">Só entram decisões em que houve indenização e a ementa diz o valor. Confira a decisão antes de citar. <a href="${paginaTema(tema)}">Ver o tema</a>.</p>
    ${nota ? `<p class="nota">${nota}</p>` : ""}
    <details class="ajuste sem-impressao" id="limitesDano"${limites ? " open" : ""}><summary>Como os valores foram obtidos</summary><ul class="simples"><li>Quando a ementa não diz se o valor é por pessoa ou o total, vale o número escrito nela.</li><li>Um programa leu os valores nas ementas. Em 200 decisões sorteadas e conferidas, 5 estavam com o valor errado e foram corrigidas. Pode haver outras: abra a decisão antes de citar.</li><li>São decisões de 2024 a ${dataBr(ate)}, uma por processo. A base pode não ter todas.</li></ul></details>`;
  for (const b of document.querySelectorAll("[data-faixa]")) b.onclick = () => { const i = +b.dataset.faixa; faixa = faixa === i ? -1 : i; mostrar = 5; refazer(); document.querySelector(`[data-faixa="${i}"]`)?.focus({ preventScroll: true }); if (faixa >= 0) { $("casosDano").open = true; descer("casosDano"); } };
  $("feito").onchange = (e) => { feito = e.target.value; mostrar = 5; refazer(); $("feito").focus({ preventScroll: true }); }; if ($("maisCasos")) $("maisCasos").onclick = () => { const de = mostrar; mostrar += 10; refazer(); document.querySelectorAll(".decisoes a")[de]?.focus({ preventScroll: true }); };
}
const descer = (id) => $(id).scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
function quadroOutros() {
  $("outros").innerHTML = `<details class="ajuste"><summary>Comparar com outros assuntos</summary><ul class="lista-assuntos">${Object.keys(ASSUNTOS).filter((a) => a !== campo("assunto").value).map((a) => { const r = resumo(doAssunto(a)); return `<li><a href="?a=${a}" data-assunto="${a}"><b>${ASSUNTOS[a][0]}</b><span>${entre(r)}</span><small>${decisoes(r.n)}</small></a></li>`; }).join("")}</ul></details>`;
  for (const x of document.querySelectorAll("[data-assunto]")) x.onclick = (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); campo("assunto").value = x.dataset.assunto; trocar(); document.querySelector(".capa h1").scrollIntoView(); campo("assunto").focus({ preventScroll: true }); };
}
function trocar() { faixa = -1; feito = ""; mostrar = 5; camaras(); history.replaceState(null, "", `?a=${campo("assunto").value}`); refazer(); quadroOutros(); }

conta.addEventListener("submit", (e) => e.preventDefault());
campo("assunto").onchange = trocar; campo("camara").onchange = () => { faixa = -1; mostrar = 5; refazer(); };
campo("valor").oninput = () => { clearTimeout(refazer.espera); refazer.espera = setTimeout(refazer, 250); };
try {
  const r = await fetch("dano-moral-tjsc.json"); if (!r.ok) throw new Error(r.status); const d = await r.json(); casos = abrirCasos(d); ate = d.ate;
  campo("assunto").innerHTML = Object.entries(ASSUNTOS).map(([a, [n]]) => `<option value="${a}">${n}</option>`).join("");
  const pedido = new URLSearchParams(location.search).get("a"); if (pedido in ASSUNTOS) campo("assunto").value = pedido; camaras(); refazer(); quadroOutros();
} catch (e) { console.error(e); $("resultado").innerHTML = '<div class="aviso">As decisões não abriram. Confira a internet e recarregue a página.</div>'; }
