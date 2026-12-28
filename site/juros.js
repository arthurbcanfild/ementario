// Juros do contrato e a média do Banco Central. Tudo acontece no aparelho: o site só baixa as taxas e a lista de decisões.
import { mediaDoMes, periodo, aoAno, aoMes, parcela, faixaDe, abrirCasos, porFaixa, parecidos } from "./nucleo/juros.js";
import { lerValor } from "./leitura.js";
import { esc, dataBr, num } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n];
const pct = (v) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`, reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const vez = (x) => `${x.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${x < 2 ? "vez" : "vezes"}`;
const MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" "), mesPor = (m) => `${MESES[m.slice(5) - 1]} de ${m.slice(0, 4)}`;
const TJSC = "https://eprocwebcon.tjsc.jus.br/consulta2g/externo_controlador.php?acao=jurisprudencia@jurisprudencia/download_inteiro_teor&id_jurisprudencia=";
// Tipos de crédito com o número da série do Banco Central (indexador/indices.py)
const TIPOS = {
  "Para pessoa física": {
    25464: ["Empréstimo pessoal", "Sem desconto em folha. Vale também para o que é debitado da conta bancária."], 29976: ["Empréstimo pessoal com garantia", "Com veículo ou outro bem em garantia. Taxa separada só desde novembro de 2025."], 29977: ["Empréstimo pessoal sem garantia", "Taxa separada só desde novembro de 2025."],
    25471: ["Financiamento de veículo"], 25468: ["Consignado do INSS", "Descontado da aposentadoria ou da pensão."], 25467: ["Consignado de servidor público"], 25466: ["Consignado de empresa privada"], 25465: ["Renegociação de dívidas", "Contrato novo para juntar ou pagar dívidas antigas."],
    25477: ["Cartão de crédito, rotativo", "Quando a fatura não é paga inteira."], 25478: ["Cartão de crédito, parcelado"], 25463: ["Cheque especial"], 25472: ["Compra de outros bens", "Móveis, eletrônicos e outros bens comprados a prazo."], 25497: ["Imóvel, taxas de mercado"], 25498: ["Imóvel, taxas reguladas"],
  },
  "Para empresa": { 25441: ["Capital de giro até 365 dias"], 25442: ["Capital de giro por mais de 365 dias"], 25445: ["Conta garantida"], 25446: ["Cheque especial da empresa"], 25447: ["Financiamento de veículo da empresa"], 25438: ["Desconto de duplicatas"], 25439: ["Desconto de cheques"] },
};
const ROTULOS = ["Até a média", "Até 1,25 vez", "De 1,25 a 1,5", "De 1,5 a 1,75", "De 1,75 a 2", "De 2 a 3 vezes", "Mais de 3 vezes"];
const NA_FRASE = ["até a média", "acima da média, até 1,25 vez", "de 1,25 a 1,5 vez a média", "de 1,5 a 1,75 vez a média", "de 1,75 a 2 vezes a média", "de 2 a 3 vezes a média", "acima de 3 vezes a média"];
let taxas = null, casos = [], mostrar = 3, camara = "";

const lerTaxa = (t) => { const s = t.replace(/[^\d.,]/g, ""), v = +(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s); return Number.isFinite(v) && v > 0 ? v : 0; };
const INSS = "25468", daEmpresa = (s) => s in TIPOS["Para empresa"];

function montarCampos() {
  campo("serie").innerHTML = Object.entries(TIPOS).map(([g, x]) => `<optgroup label="${g}">${Object.entries(x).sort((a, b) => ORDEM.indexOf(a[0]) - ORDEM.indexOf(b[0])).map(([s, [n]]) => `<option value="${s}">${n}</option>`).join("")}</optgroup>`).join("");
  campo("serie").value = "25464"; campo("mes").innerHTML = `<option value="">Escolha</option>${MESES.map((m, i) => `<option value="${String(i + 1).padStart(2, "0")}">${m}</option>`).join("")}`;
}
const ORDEM = ["25464", "29976", "29977", "25471", "25468", "25467", "25466", "25465", "25477", "25478", "25463", "25472", "25497", "25498", "25441", "25442", "25445", "25446", "25447", "25438", "25439"];
function anos() {
  const p = periodo(taxas, campo("serie").value), de = +p.de.slice(0, 4), ate = new Date().getFullYear(), antes = campo("ano").value;
  campo("ano").innerHTML = `<option value="">Escolha</option>${Array.from({ length: ate - de + 1 }, (_, i) => `<option>${ate - i}</option>`).join("")}`; if (antes >= de) campo("ano").value = antes;
  const [, ajuda = ""] = Object.values(TIPOS).find((g) => campo("serie").value in g)[campo("serie").value]; $("ajudaSerie").textContent = ajuda;
}

/* ---------- o que o TJSC decidiu */
function quadroCasos(x) {
  const lista = camara ? casos.filter((c) => c.orgao === camara) : casos, f = porFaixa(lista), k = faixaDe(x), eu = f[k], n = eu.baixou + eu.manteve, perto = parecidos(lista, x);
  const orgaos = [...new Set(casos.map((c) => c.orgao))].filter((o) => casos.filter((c) => c.orgao === o).length >= 15);
  return `<section class="bloco-casos">
    <p>${n ? `Com a taxa <b>${NA_FRASE[k]}</b>, o tribunal ${eu.baixou === n ? `baixou os juros ${n === 1 ? "na única decisão" : `nas ${num(n)} decisões`}` : eu.baixou ? `baixou os juros em <b>${num(eu.baixou)} de ${num(n)}</b> decisões` : `manteve os juros ${n === 1 ? "na única decisão" : `nas ${num(n)} decisões`}`}${camara ? " desta câmara" : ""}.` : `Nenhuma decisão desta câmara com a taxa ${NA_FRASE[k]}.`}</p>
    <label class="escolhe-camara">Câmara <select id="camara"><option value="">Todas</option>${orgaos.map((o) => `<option${o === camara ? " selected" : ""}>${esc(o)}</option>`).join("")}</select></label>
    <table class="faixas"><caption>Em quantas o tribunal baixou os juros</caption><tbody>${f.map((y, i) => { const t = y.baixou + y.manteve; return `<tr${i === k ? ' class="aqui"' : ""}><th scope="row">${ROTULOS[i]}${i === k ? '<span class="so-leitor"> (o seu contrato)</span>' : ""}</th><td><i aria-hidden="true"><b style="width:${t ? (100 * y.baixou) / t : 0}%"></b></i></td><td class="n">${t ? `${num(y.baixou)} de ${num(t)}` : "nenhuma"}</td></tr>`; }).join("")}</tbody></table>
    ${perto.length ? `<h3>As mais parecidas</h3><ul class="decisoes">${perto.slice(0, mostrar).map((c) => `<li><b>${c.baixou ? "Baixou os juros" : "Manteve os juros"}</b><p>Contrato de ${pct(c.contrato)} ao mês, média de ${pct(c.media)}: ${vez(c.vezes)} a média.</p><span>${esc(c.orgao)}, ${dataBr(c.data)}</span><a href="${TJSC}${c.id}" target="_blank" rel="noopener" aria-label="Abrir no TJSC o processo ${c.processo}">${c.processo}</a></li>`).join("")}</ul>${perto.length > mostrar ? `<button class="botao" type="button" id="maisCasos">Ver mais ${Math.min(5, perto.length - mostrar)}</button>` : ""}` : ""}
    <p class="nota">São ${num(casos.length)} decisões de 2025 e 2026, uma por processo, em que a ementa traz as duas taxas. Misturam empréstimo pessoal, veículo e outros créditos. Há muitas outras em que a ementa não traz as taxas.</p></section>`;
}
const quadroRegra = (serie, x) => `<section class="bloco-casos"><ul class="simples">
  <li>Para o STJ, passar da média não basta. É preciso mostrar, no caso, que o cliente ficou em desvantagem exagerada (Tema 27).</li>
  <li>Os juros caíram quando o banco não explicou o custo, o risco ou as garantias daquele empréstimo. Quando o risco foi provado, ficaram como estavam, até com ${`<a href="${TJSC}${casos.find((c) => !c.baixou && c.vezes > 2.4)?.id ?? ""}" target="_blank" rel="noopener">quase duas vezes e meia a média</a>`}.</li>
  ${daEmpresa(serie) ? "<li>Empresa que usa o crédito no próprio negócio pode não ter a proteção do Código de Defesa do Consumidor.</li>" : ""}
  ${x > 1 ? "<li>Quando baixa, a 2ª Câmara de Direito Comercial costuma parar em uma vez e meia a média. Nas outras, o mais comum foi ir até a própria média.</li>" : ""}
  <li>O STJ ainda vai decidir se comparar com a média basta. <a href="a-decidir.html?f=1378">Ver o Tema 1.378</a></li></ul>
  <p><a class="botao" href="tema-juros-abusivos.html">Ver o tema Juros abusivos</a></p></section>`;
function quadroReais(contrato, media) {
  const v = lerValor(campo("valor").value), n = Math.round(+campo("n").value.replace(/\D/g, "")); if (!v || !n || n > 600) return "";
  const linha = (nome, t) => { const p = parcela(v, t, n); return `<tr><th scope="row">${nome}<small>${pct(t)} ao mês</small></th><td class="n">${reais(p)}</td><td class="n">${reais(p * n)}</td></tr>`; }, dif = (parcela(v, contrato, n) - parcela(v, media, n)) * n;
  return `<section class="bloco-casos"><h2>${dif > 0 ? `Diferença de ${reais(dif)} no total` : "Na parcela"}</h2><table><thead><tr><th></th><th scope="col" class="n">Parcela</th><th scope="col" class="n">${n} parcelas</th></tr></thead><tbody>${linha("Contrato", contrato)}${contrato > media * 1.5 ? linha("Uma vez e meia a média", media * 1.5) : ""}${linha("Média", media)}</tbody></table>
    <p class="nota">Conta de parcelas fixas, a primeira um mês depois. Não inclui imposto, tarifa nem seguro.</p></section>`;
}

const quadroInss = () => `<section class="bloco-casos"><h2>Aqui a média não é a régua</h2>
  <p>O consignado do INSS tem limite próprio, fixado por norma do INSS (Instrução Normativa 28/2008) e alterado várias vezes. As seis câmaras de direito comercial do TJSC comparam a taxa com <b>o limite que valia na data do contrato</b>, e não com a média.</p>
  <p>Se a taxa está dentro do limite, o tribunal costuma manter. Se passou, costuma baixar para o limite.</p>
  <p><a class="botao" href="./?q=${encodeURIComponent("consignado INSS juros remuneratórios limite instrução normativa")}&t=TJSC">Ver as decisões do TJSC</a></p></section>`;

/* ---------- resultado */
function refazer() {
  if (!taxas) return; const caixa = $("resultado"), serie = campo("serie").value, mes = campo("mes").value, ano = campo("ano").value, bruta = lerTaxa(campo("taxa").value), p = periodo(taxas, serie);
  const avisar = (t) => { caixa.innerHTML = `<div class="vazio"><h2>Comparação</h2><p>${t}</p></div>`; barra(""); };
  if (!mes || !ano) return avisar("Escolha o mês e o ano do contrato para ver a média do Banco Central.");
  const quando = `${ano}-${mes}`, media = mediaDoMes(taxas, serie, quando);
  if (media === null || !media) return avisar(quando > p.ate ? `O Banco Central ainda não publicou a média de ${mesPor(quando)}. A mais recente é a de ${mesPor(p.ate)}.` : quando < p.de ? `Para este tipo de crédito, a média começa em ${mesPor(p.de)}.${/^2997/.test(serie) ? " Antes disso, use “Empréstimo pessoal”." : ""}` : "O Banco Central não tem a média deste mês.");
  const fonte = `<p class="nota">Taxa média do Banco Central, série ${serie}. Atualizada em ${dataBr(taxas.atualizado)}.<span class="sem-impressao"> O que você preenche não sai do seu aparelho.</span></p>`, emAno = `${pct(aoAno(media))} ao ano`;
  if (!bruta) { caixa.innerHTML = `<div class="total-geral"><h2>Média em ${mesPor(quando)}</h2><p class="valor-total">${pct(media)} ao mês</p><p>São ${emAno}. Escreva a taxa do contrato para comparar.</p></div>${fonte}`; return barra(`${pct(media)} ao mês`, "Média do mês"); }
  const contrato = campo("por").value === "ano" ? aoMes(bruta) : bruta, x = contrato / media, maior = Math.max(contrato, media), grande = x <= 0.995 ? "Abaixo da média" : x < 1.005 ? "Igual à média" : `${vez(x)} a média`;
  const casosAbertos = $("casosJuros")?.open, regraAberta = $("regraJuros")?.open;
  caixa.innerHTML = `<div class="total-geral"><h2>Os juros do contrato${x < 1.005 ? " estão" : " são"}</h2><p class="valor-total">${x < 1.005 ? grande.toLowerCase() : grande}</p>
    <ul class="compara">${[["Contrato", contrato], [`Média em ${mesPor(quando)}`, media]].map(([n, v]) => `<li><span>${n}</span><b>${pct(v)} ao mês</b><i aria-hidden="true" style="width:${(100 * v) / maior}%"></i></li>`).join("")}</ul>
    <p class="nota">Por ano, ${pct(aoAno(contrato))} no contrato e ${pct(aoAno(media))} na média.</p></div>
    ${bruta > 40 && campo("por").value === "mes" ? '<p class="aviso">Essa taxa ao mês é muito alta. Confira se não é a taxa ao ano.</p>' : ""}${quadroReais(contrato, media)}
    ${serie === INSS ? quadroInss() : `
      <details class="ajuste" id="casosJuros"${casosAbertos ? " open" : ""}><summary>Decisões semelhantes no TJSC</summary>${quadroCasos(x)}</details>
      <details class="ajuste" id="regraJuros"${regraAberta ? " open" : ""}><summary>Por que a média sozinha não decide?</summary>${quadroRegra(serie, x)}</details>`}
    ${fonte}`;
  if ($("camara")) $("camara").onchange = (e) => { camara = e.target.value; refazer(); $("camara").focus(); }; if ($("maisCasos")) $("maisCasos").onclick = () => { mostrar += 5; refazer(); };
  barra(grande, "Juros do contrato");
}
function barra(valor, rotulo = "") { $("barraTotal").hidden = !valor; document.body.classList.toggle("com-total", !!valor); $("barraRotulo").textContent = rotulo; $("barraValor").textContent = valor; }

montarCampos();
const mudou = (e) => { if (e.target.name === "serie" && taxas) anos(); mostrar = 3; clearTimeout(mudou.espera); mudou.espera = setTimeout(refazer, 120); };
conta.addEventListener("input", mudou); conta.addEventListener("submit", (e) => e.preventDefault());
$("verConta").onclick = () => $("resultado").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
new IntersectionObserver(([x]) => $("barraTotal").classList.toggle("escondida", x.isIntersecting), { rootMargin: "0px 0px -80px" }).observe($("resultado"));
try {
  const [t, c] = await Promise.all(["taxas.json", "juros-tjsc.json"].map(async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(r.status); return r.json(); }));
  taxas = t; casos = abrirCasos(c); anos(); refazer();
} catch (e) { console.error(e); $("resultado").innerHTML = '<div class="aviso">As taxas não abriram. Confira a internet e recarregue a página.</div>'; }
