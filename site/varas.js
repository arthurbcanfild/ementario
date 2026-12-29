// Como decide cada vara: contagem das sentenças de primeiro grau do TJSC. O site só baixa os números; os links vêm quando a pessoa abre a lista.
import { abrir, filtrar, resumo, agrupar, argumentos, porcentos, CIVEL, CRIME, MINIMO } from "./nucleo/varas.js";
import { esc, dataBr, num } from "./formatar.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), conta = $("conta"), campo = (n) => conta.elements[n], pasta = "varas/";
const TJSC = "https://eprocwebcon.tjsc.jus.br/consulta1g/externo_controlador.php?acao=jurisprudencia@jurisprudencia/download_inteiro_teor&id_jurisprudencia=";
const ESTADO = "(estado)"; // varas que atendem Santa Catarina inteira
const LADOS = {
  civel: { nomes: CIVEL, rotulos: ["Procedente", "Em parte", "Improcedente"], titulo: "Quando o juiz julgou o pedido", frase: (n) => `Em ${n} ${n === "1" ? "sentença" : "sentenças"} o juiz decidiu se quem entrou com a ação tinha razão.` },
  crime: { nomes: CRIME, rotulos: ["Condenou", "Em parte", "Absolveu"], titulo: "Quando o juiz julgou o crime", frase: (n) => `Em ${n} ${n === "1" ? "sentença" : "sentenças"} o juiz condenou ou absolveu.` },
};
const OUTRAS = { "cobrança": "Cobrança de sentença ou de dívida", acordo: "Acordo", "extinto sem julgar": "Encerrado sem julgar o pedido", "prescrição ou decadência": "Prazo perdido (prescrição ou decadência)", "execução encerrada": "Dívida paga ou cobrança encerrada", "punibilidade extinta": "Punição extinta", pronunciou: "Mandou a júri", "queixa ou denúncia rejeitada": "Queixa ou denúncia rejeitada", arquivado: "Arquivado", "homologação": "Homologação", "não identificado": "O programa não soube ler" };
const POUCAS_LINHAS = 8;
let base, abertas = { civel: false, crime: false }, lista = { filtro: "", ate: 10 }, vez = 0, ordem = "aceitos", todosArg = false;

const escolhido = () => ({ comarca: campo("comarca").value === "" ? null : campo("comarca").value === ESTADO ? "" : campo("comarca").value, vara: campo("vara").value === "" ? null : +campo("vara").value, assunto: campo("assunto").value === "" ? null : +campo("assunto").value });
const sentencas = (n) => `${num(n)} ${n === 1 ? "sentença" : "sentenças"}`;
const julgadas = (ls) => { const r = resumo(ls); return r.civel.n + r.crime.n; };

function opcoesVara(e) {
  const c = campo("vara"), antes = c.value; if (e.comarca == null) { c.innerHTML = '<option value="">Escolha a comarca antes</option>'; c.disabled = true; return; }
  const vs = base.varas.filter((v) => v.comarca === e.comarca); c.disabled = false;
  c.innerHTML = `<option value="">Todas (${num(vs.length)})</option>${vs.map((v) => `<option value="${v.id}">${esc(v.nome)}</option>`).join("")}`; if (vs.some((v) => String(v.id) === antes)) c.value = antes;
}
function opcoesAssunto(e) {
  const c = campo("assunto"), antes = c.value, n = new Map(); for (const l of filtrar(base, { comarca: e.comarca, vara: e.vara })) if (!l.cobranca && [...CIVEL, ...CRIME].includes(l.resultado)) n.set(l.assunto, (n.get(l.assunto) ?? 0) + l.n);
  const l = [...n].filter(([a, q]) => q >= MINIMO || String(a) === antes).sort((a, b) => b[1] - a[1]), linha = ([a, q]) => `<option value="${a}">${esc(base.assuntos[a])} (${num(q)})</option>`, resto = l.slice(12).sort((a, b) => base.assuntos[a[0]].localeCompare(base.assuntos[b[0]], "pt-BR"));
  c.innerHTML = `<option value="">Todos</option>${resto.length ? `<optgroup label="Com mais sentenças">${l.slice(0, 12).map(linha).join("")}</optgroup><optgroup label="De A a Z">${resto.map(linha).join("")}</optgroup>` : l.map(linha).join("")}`;
  if (antes && n.has(+antes)) c.value = antes; else if (antes) { c.insertAdjacentHTML("beforeend", `<option value="${antes}">${esc(base.assuntos[antes])} (0)</option>`); c.value = antes; }
}
const faixa = (lado, partes) => `<span class="faixa faixa-vara ${lado}" aria-hidden="true">${partes.map((p, i) => (p ? `<i class="v${i}" style="flex:${p}"></i>` : "")).join("")}</span>`;
const legenda = (lado) => `<ul class="legenda-vara ${lado}">${LADOS[lado].rotulos.map((r, i) => `<li><i class="v${i}" aria-hidden="true"></i>${r}</li>`).join("")}</ul>`;
const leitura = (lado, p) => LADOS[lado].rotulos.map((r, i) => `${r.toLowerCase()} ${p[i]}%`).join(", ");

function quadro(lado, r, e) {
  const d = LADOS[lado]; if (!r[lado].n) return "";
  if (r[lado].n < MINIMO) return `<section class="bloco-casos"><h2>${d.titulo}</h2><p>${r[lado].n === 1 ? "Só uma sentença julgou" : `Só ${num(r[lado].n)} sentenças julgaram`} ${lado === "civel" ? "o pedido" : "o crime"}. É pouco para dizer como a vara decide: o mínimo aqui são ${MINIMO}.</p></section>`;
  const p = porcentos(r[lado].partes), estreito = e.comarca != null || e.vara != null, todo = estreito && resumo(filtrar(base, { assunto: e.assunto }))[lado], q = todo && porcentos(todo.partes);
  return `<section class="bloco-casos"><h2>${d.titulo}</h2><p>${d.frase(num(r[lado].n))}</p>
    ${faixa(lado, r[lado].partes)}<ul class="tres-lados ${lado}">${d.rotulos.map((n, i) => `<li><i class="v${i}" aria-hidden="true"></i><b>${p[i]}%</b>${n}<small>${num(r[lado].partes[i])}</small></li>`).join("")}</ul>
    ${todo && todo.n >= MINIMO ? `<p class="estado-todo"><b>No estado todo${e.assunto == null ? "" : ", neste assunto"}</b> ${faixa(lado, todo.partes)}<span>${d.rotulos.map((n, i) => `${n} ${q[i]}%`).join(", ")}, em ${sentencas(todo.n)}.</span></p>` : ""}
    ${r[lado].n < 40 ? '<p class="aviso">São poucas sentenças. Use como exemplo, não como padrão.</p>' : ""}</section>`;
}
function quadroGrupos(lado, linhas, e) {
  const por = e.vara == null ? "vara" : "assunto"; if (por === "assunto" && e.assunto != null) return "";
  const g = agrupar(linhas, por, lado); if (!g.mostra.length) return "";
  const nome = (id) => (por === "assunto" ? esc(base.assuntos[id]) : `${esc(base.varas[id].nome)}${e.comarca == null && base.varas[id].comarca ? `<small>${esc(base.varas[id].comarca)}</small>` : ""}`), vistas = abertas[lado] ? g.mostra : g.mostra.slice(0, POUCAS_LINHAS);
  return `<section class="bloco-casos"><h2>${por === "vara" ? "Vara por vara" : "Assunto por assunto"}${lado === "crime" ? ", nos crimes" : ""}</h2><p class="nota">Primeiro a que tem mais sentenças. Toque para ver só ela.</p>${legenda(lado)}
    <ul class="lista-varas">${vistas.map((x) => { const p = porcentos(x.partes); return `<li><a href="#" data-${por}="${x.id}"><b>${nome(x.id)}</b><span>${sentencas(x.n)}</span>${faixa(lado, x.partes)}<span class="so-leitor">${leitura(lado, p)}</span><em aria-hidden="true">${p.map((v) => `${v}%`).join(" / ")}</em></a></li>`; }).join("")}</ul>
    ${g.mostra.length > vistas.length ? `<button class="botao" type="button" data-todas="${lado}">Ver todas (${num(g.mostra.length)})</button>` : ""}
    ${g.poucas ? `<p class="nota">${g.poucas === 1 ? `${por === "vara" ? "Outra vara" : "Outro assunto"} tem` : `${por === "vara" ? "Outras" : "Outros"} ${num(g.poucas)} ${por === "vara" ? "varas" : "assuntos"} têm`} menos de ${MINIMO} sentenças julgadas e não ${g.poucas === 1 ? "aparece" : "aparecem"} aqui.</p>` : ""}</section>`;
}
function quadroOutras(r) {
  if (!r.outras.length) return ""; const n = r.outras.reduce((s, [, q]) => s + q, 0);
  return `<details class="ajuste"><summary>Outras ${sentencas(n)}, sem julgar o pedido</summary><ul class="outras-sentencas">${r.outras.map(([k, q]) => `<li><span>${OUTRAS[k] ?? esc(k)}</span><b>${num(q)}</b></li>`).join("")}</ul></details>`;
}
function refazer() {
  const e = escolhido(), linhas = filtrar(base, e), r = resumo(linhas), v = e.vara == null ? null : base.varas[e.vara], onde = v ? `${v.nome}${v.comarca ? `, ${v.comarca}` : ""}` : e.comarca == null ? "Santa Catarina" : e.comarca || "Varas que atendem o estado todo", lados = r.crime.n > r.civel.n ? ["crime", "civel"] : ["civel", "crime"];
  const p = new URLSearchParams(); if (e.comarca != null) p.set("comarca", e.comarca || ESTADO); if (v) p.set("vara", v.nome); if (e.assunto != null) p.set("assunto", base.assuntos[e.assunto]); history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
  $("resultado").innerHTML = `<div class="total-geral"><h2>${esc(onde)}</h2><p class="valor-total">${sentencas(r.total)}</p><p>${e.assunto == null ? "Todos os assuntos" : esc(base.assuntos[e.assunto])}, de ${dataBr(base.de)} a ${dataBr(base.ate)}.</p></div>
    ${r.total ? lados.map((l) => quadro(l, r, e)).join("") : "<p>Nenhuma sentença com esses filtros.</p>"}
    ${v && julgadas(linhas) >= MINIMO ? '<details class="ajuste" id="links"><summary>Consultar as sentenças</summary><div></div></details>' : ""}
    ${quadroArgumentos(e)}${lados.map((l) => quadroGrupos(l, linhas, e)).join("")}${quadroOutras(r)}
    <details class="ajuste sem-impressao"><summary>O que estes números dizem, e o que não dizem</summary><ul class="simples"><li>O TJSC publica as sentenças de primeiro grau desde 24/11/2026 e vai incluir as antigas aos poucos. Processos em segredo não aparecem, e por isso quase não há família.</li><li>A conta é por vara, não por juiz. Ela mostra o que já foi decidido e não prevê o seu caso: cada processo tem as suas provas.</li><li>“Procedente” quer dizer que quem entrou com a ação ganhou. O pedido feito pelo réu na mesma ação não entra.</li><li>Um programa leu o resultado no final de cada sentença e pode errar. O assunto é o que o próprio tribunal registrou.</li><li>O argumento aparecer na sentença não prova que foi ele que decidiu: o juiz também cita o que rejeita. Só entram argumentos vistos em pelo menos 15 sentenças de 3 varas, lidos por um programa na parte em que o juiz fundamenta.</li><li>Com menos de ${MINIMO} sentenças julgadas, a proporção não aparece.</li></ul></details>`;
  for (const x of document.querySelectorAll("[data-vara],[data-assunto]")) x.onclick = (ev) => { ev.preventDefault(); if (x.dataset.vara) { const y = base.varas[x.dataset.vara]; campo("comarca").value = y.comarca || ESTADO; opcoesVara(escolhido()); campo("vara").value = x.dataset.vara; } else campo("assunto").value = x.dataset.assunto; mudou(); $("resultado").scrollIntoView({ block: "start" }); };
  for (const b of document.querySelectorAll("[data-todas]")) b.onclick = () => { abertas[b.dataset.todas] = true; const y = scrollY; refazer(); scrollTo(0, y); };
  if ($("argumentos")) abrirArgumentos(e);
  if ($("links")) $("links").ontoggle = () => { if ($("links").open) abrirLinks(e); };
}
const ORDENS = { aceitos: "Mais aceitos", negados: "Mais negados", usados: "Mais usados" }, porAssunto = new Map();
function quadroArgumentos(e) {
  if (e.assunto == null) return '<section class="bloco-casos"><h2>Argumentos</h2><p>Escolha um assunto para ver quais argumentos aparecem mais quando o pedido é aceito e quando é negado.</p></section>';
  return base.argumentos?.includes(e.assunto) ? `<section class="bloco-casos" id="argumentos"><h2>Argumentos e resultado</h2><div aria-live="polite"><p>Abrindo os argumentos…</p></div></section>` : '<section class="bloco-casos"><h2>Argumentos</h2><p>Este assunto ainda tem poucas sentenças para comparar argumentos.</p></section>';
}
async function abrirArgumentos(e) {
  const caixa = $("argumentos").querySelector("div"); if (!porAssunto.has(e.assunto)) { try { const r = await fetch(`${pasta}argumentos/${e.assunto}.json`); if (!r.ok) throw new Error(r.status); porAssunto.set(e.assunto, await r.json()); } catch (x) { console.error(x); caixa.innerHTML = '<p class="aviso">Os argumentos não abriram. Confira a internet e recarregue a página.</p>'; return; } }
  if (!caixa.isConnected) return; const lista = porAssunto.get(e.assunto), estado = resumo(filtrar(base, { assunto: e.assunto })), aqui = e.vara != null ? new Set([e.vara]) : e.comarca != null ? new Set(base.varas.filter((v) => v.comarca === e.comarca).map((v) => v.id)) : null, onde = e.vara != null ? "Nesta vara" : e.comarca ? "Nesta comarca" : "Nestas varas";
  const lado = (l) => { const crime = l === "crime", a = argumentos(lista, crime, ordem, aqui); if (!a.length) return ""; const g = estado[l], media = Math.round((100 * (g.partes[0] + g.partes[1])) / g.n), sim = crime ? "terminaram em condenação" : "aceitaram o pedido";
    const linha = (x) => `<li><b>${esc(x.diz || x.nome)}</b>${x.diz ? `<small>${esc(x.nome)}</small>` : ""}<span>${Math.round(100 * x.aceito)}% ${sim}</span>${faixa(l, x.partes)}<em>${sentencas(x.n)}, em ${num(x.varas)} varas${x.nAqui >= MINIMO ? `. ${onde}: ${num(x.aqui[0] + x.aqui[1])} de ${num(x.nAqui)}` : ""}</em></li>`;
    const bloco = (titulo, itens) => itens.length ? `<h3>${titulo}</h3><ul class="lista-varas lista-argumentos">${(todosArg ? itens : itens.slice(0, POUCAS_LINHAS)).map(linha).join("")}</ul>` : "";
    const lei = (x) => /^(?:Art\.|Súmula|Tema) /.test(x.nome), teses = a.filter((x) => !lei(x)), leis = a.filter(lei), mais = Math.max(teses.length, leis.length) > POUCAS_LINHAS;
    return `<p>No estado todo, ${media}% das ${num(g.n)} sentenças ${crime ? "condenaram" : "aceitaram o pedido"}, por inteiro ou em parte. Veja como fica quando cada argumento aparece.</p>${bloco("O que o juiz discutiu", teses)}${bloco("Leis, súmulas e temas citados", leis)}${mais && !todosArg ? `<button class="botao" type="button" id="maisArg">Ver todos (${num(a.length)})</button>` : ""}`; };
  caixa.innerHTML = `<div class="ordem-arg" role="group" aria-label="Ordem dos argumentos">${Object.entries(ORDENS).map(([k, n]) => `<button type="button" data-ordem="${k}" aria-pressed="${k === ordem}">${n}</button>`).join("")}</div>${estado.crime.n > estado.civel.n ? lado("crime") + lado("civel") : lado("civel") + lado("crime")}`;
  for (const b of caixa.querySelectorAll("[data-ordem]")) b.onclick = () => { ordem = b.dataset.ordem; todosArg = false; abrirArgumentos(e).then(() => $("argumentos").querySelector(`[data-ordem=${ordem}]`).focus({ preventScroll: true })); };
  if ($("maisArg")) $("maisArg").onclick = () => { todosArg = true; abrirArgumentos(e); };
}
const guardados = new Map(), COR = { procedente: "aceitou", "procedente em parte": "parte", improcedente: "negou", condenou: "nc", "condenou em parte": "parte", absolveu: "outro" }; // a mesma cor da faixa
async function abrirLinks(e) {
  const minha = ++vez, caixa = $("links").querySelector("div"); if (!guardados.has(e.vara)) { caixa.innerHTML = "<p>Abrindo a lista…</p>"; try { const r = await fetch(`${pasta}${e.vara}.json`); if (!r.ok) throw new Error(r.status); guardados.set(e.vara, await r.json()); } catch (x) { console.error(x); caixa.innerHTML = '<p class="aviso">A lista não abriu. Confira a internet e abra de novo.</p>'; return; } }
  if (minha !== vez || !$("links")) return;
  const todas = guardados.get(e.vara).filter(([, a, cobranca, , r]) => (e.assunto == null || a === e.assunto) && !cobranca && [...CIVEL, ...CRIME].includes(base.resultados[r])), n = (r) => todas.filter((x) => base.resultados[x[4]] === r).length, tipos = [...CIVEL, ...CRIME].filter(n), nome = (r) => { const l = CIVEL.includes(r) ? "civel" : "crime"; return LADOS[l].rotulos[LADOS[l].nomes.indexOf(r)]; };
  if (!tipos.includes(lista.filtro)) lista.filtro = ""; const na = todas.filter((x) => !lista.filtro || base.resultados[x[4]] === lista.filtro);
  caixa.innerHTML = `<label class="escolhe-camara">Resultado <select id="tipo"><option value="">Todos (${num(todas.length)})</option>${tipos.map((t) => `<option value="${t}"${t === lista.filtro ? " selected" : ""}>${t[0].toUpperCase()}${t.slice(1)} (${num(n(t))})</option>`).join("")}</select></label>
    <ul class="decisoes">${na.slice(0, lista.ate).map(([id, a, , dia, r]) => `<li style="border-left-color:var(--r-${COR[base.resultados[r]]})"><b>${base.resultados[r] === "condenou em parte" ? "Condenou em parte" : base.resultados[r] === "procedente em parte" ? "Procedente em parte" : nome(base.resultados[r])}</b><span>${esc(base.assuntos[a])}, ${dataBr(dia)}</span><a href="${TJSC}${id}" target="_blank" rel="noopener">Ler a sentença no TJSC</a></li>`).join("")}</ul>
    ${na.length > lista.ate ? `<button class="botao" type="button" id="maisLinks">Ver mais ${Math.min(10, na.length - lista.ate)}</button>` : ""}`;
  $("tipo").onchange = (ev) => { lista = { filtro: ev.target.value, ate: 10 }; abrirLinks(e); };
  if ($("maisLinks")) $("maisLinks").onclick = () => { const de = lista.ate; lista.ate += 10; abrirLinks(e).then(() => caixa.querySelectorAll(".decisoes a")[de]?.focus({ preventScroll: true })); };
}
function mudou() { todosArg = false; abertas = { civel: false, crime: false }; lista = { filtro: "", ate: 10 }; const e = escolhido(); opcoesVara(e); opcoesAssunto(escolhido()); refazer(); }

conta.addEventListener("submit", (e) => e.preventDefault());
campo("comarca").onchange = () => { campo("vara").value = ""; mudou(); }; campo("vara").onchange = mudou; campo("assunto").onchange = mudou;
try {
  const r = await fetch(`${pasta}indice.json`); if (!r.ok) throw new Error(r.status); base = abrir(await r.json());
  const comarcas = [...new Set(base.varas.map((v) => v.comarca))].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  campo("comarca").innerHTML = `<option value="">Todas</option>${comarcas.map((c) => `<option>${esc(c)}</option>`).join("")}${base.varas.some((v) => !v.comarca) ? `<option value="${ESTADO}">Varas que atendem o estado todo</option>` : ""}`;
  const p = new URLSearchParams(location.search), c = p.get("comarca"), a = base.assuntos.indexOf(p.get("assunto"));
  if (c) campo("comarca").value = c; if (campo("comarca").selectedIndex < 0) campo("comarca").value = ""; opcoesVara(escolhido());
  const v = base.varas.find((x) => x.nome === p.get("vara") && x.comarca === escolhido().comarca); if (v) campo("vara").value = v.id; opcoesAssunto(escolhido()); if (a >= 0) { campo("assunto").value = a; if (campo("assunto").selectedIndex < 0) campo("assunto").value = ""; }
  refazer();
} catch (e) { console.error(e); $("resultado").innerHTML = '<div class="aviso">Os números não abriram. Confira a internet e recarregue a página.</div>'; }
