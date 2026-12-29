// Como decide cada vara: contagem das sentenças de primeiro grau do TJSC. O site só baixa os números; os links vêm quando a pessoa abre a lista.
import { abrir, filtrar, resumo, agrupar, argumentos, porcentos, procurar, assuntosCom, temasDoAssunto, CIVEL, CRIME, MINIMO } from "./nucleo/varas.js";
import { esc, dataBr, num } from "./formatar.js";
import { campoDeEscolha } from "./escolher.js";
import "./guardados.js";

const $ = (id) => document.getElementById(id), pasta = "varas/";
const TJSC = "https://eprocwebcon.tjsc.jus.br/consulta1g/externo_controlador.php?acao=jurisprudencia@jurisprudencia/download_inteiro_teor&id_jurisprudencia=";
const ESTADO = "(estado)", ESTADO_NOME = "Varas que atendem o estado todo"; // varas sem comarca
const LADOS = {
  civel: { nomes: CIVEL, titulo: "O pedido foi aceito?", decidiram: "decidiram o pedido", fez: "aceitou", sim: "Pedido aceito", nao: "Pedido negado", rotulos: ["Procedente", "Em parte", "Improcedente"],
    respostas: [["Sim, tudo", "procedente"], ["Sim, uma parte", "procedente em parte"], ["Não", "improcedente"]] },
  crime: { nomes: CRIME, titulo: "O juiz condenou?", decidiram: "decidiram a acusação", fez: "condenou", sim: "Condenação", nao: "Absolvição", rotulos: ["Condenou", "Em parte", "Absolveu"],
    respostas: [["Sim, por tudo", ""], ["Sim, por uma parte", ""], ["Não, absolveu", ""]] },
};
const OUTRAS = { "cobrança": "Cobrança de sentença ou de dívida", acordo: "Acordo", "extinto sem julgar": "Encerrado sem julgar o pedido", "prescrição ou decadência": "Prazo perdido (prescrição ou decadência)", "execução encerrada": "Dívida paga ou cobrança encerrada", "punibilidade extinta": "Punição extinta", pronunciou: "Mandou a júri", civel: "Julgadas em processos que não são de crime", crime: "Julgadas em processos de crime", "queixa ou denúncia rejeitada": "Queixa ou denúncia rejeitada", arquivado: "Arquivado", "homologação": "Homologação", "não identificado": "O programa não soube ler" };
const POUCAS_LINHAS = 8;
const e = { comarca: null, vara: null, assunto: null }; // o que está escolhido; comarca "" = varas do estado todo
let base, temas, campos, guia = "varas", abertas = new Set(), lista = { filtro: "", ate: 10 }, vez = 0;

const sentencas = (n) => `${num(n)} ${n === 1 ? "sentença" : "sentenças"}`;
const nomeComarca = (c) => c || ESTADO_NOME;
const aceitas = (r) => { const p = porcentos(r.partes); return p[0] + p[1]; }; // no todo ou em parte

/* ---------- o que aparece ao digitar */
const comarcas = () => { const n = new Map(); for (const l of filtrar(base, { assunto: e.assunto })) { const c = base.varas[l.vara].comarca; n.set(c, (n.get(c) ?? 0) + l.n); } return [...n].map(([c, conta]) => ({ valor: c || ESTADO, nome: nomeComarca(c), conta })).sort((a, b) => (a.valor === ESTADO) - (b.valor === ESTADO) || a.nome.localeCompare(b.nome, "pt-BR")); };
const varas = (filtro) => { const n = new Map(); for (const l of filtrar(base, filtro)) n.set(l.vara, (n.get(l.vara) ?? 0) + l.n); return base.varas.filter((v) => filtro.comarca == null || v.comarca === filtro.comarca).map((v) => ({ valor: v.id, nome: v.nome, detalhe: filtro.comarca == null ? nomeComarca(v.comarca) : "", conta: n.get(v.id) ?? 0 })).sort((a, b) => a.detalhe.localeCompare(b.detalhe, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true })); };
const onde = () => e.vara != null ? "nesta vara" : e.comarca ? `em ${e.comarca}` : "nestas varas";
function achar(texto, aqui, fora, titulo, nada) { // primeiro o que há no filtro atual; se não houver nada, o que há no estado
  const a = procurar(texto, aqui); if (a.length) return { grupos: [{ itens: a.slice(0, 40) }], recado: a.length > 40 ? `Mais ${num(a.length - 40)}. Continue digitando.` : "" };
  const f = fora ? procurar(texto, fora()).slice(0, 20).map((x) => ({ ...x, fora: true })) : []; return f.length ? { grupos: [{ nome: titulo, itens: f }] } : { grupos: [], recado: nada };
}
const OPCOES = {
  comarca: (t) => t ? achar(t, comarcas(), null, "", "Nenhuma comarca com esse nome.") : { grupos: [{ itens: comarcas() }] },
  vara: (t) => { const aqui = varas({ comarca: e.comarca, assunto: e.assunto }); return t ? achar(t, aqui, e.comarca == null ? null : () => varas({ assunto: e.assunto }), "Em outras comarcas", "Nenhuma vara com esse nome. Tente outra palavra.") : { grupos: [{ itens: aqui }] }; },
  assunto: (t) => { const aqui = assuntosCom(base, filtrar(base, { comarca: e.comarca, vara: e.vara })); if (t) return achar(t, aqui, e.comarca == null ? null : () => assuntosCom(base, base.linhas), `Não há ${onde()}, mas há no estado`, "Nenhum assunto com esse nome. Tente outra palavra.");
    const l = aqui.filter((x) => x.conta >= MINIMO), resto = l.slice(12).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")); return l.length ? { grupos: resto.length ? [{ nome: "Com mais sentenças", itens: l.slice(0, 12) }, { nome: "De A a Z", itens: resto }] : [{ itens: l }], recado: "" } : { grupos: [{ itens: aqui }] }; },
};
function escolher(campo, x) {
  if (campo === "comarca") { e.comarca = x ? (x.valor === ESTADO ? "" : x.valor) : null; e.vara = null; }
  if (campo === "vara") { e.vara = x?.valor ?? null; if (x) e.comarca = base.varas[x.valor].comarca; }
  if (campo === "assunto") { e.assunto = x?.valor ?? null; if (x?.fora) e.comarca = e.vara = null; }
  mudou();
}

/* ---------- desenhos: cada linha tem um nome, uma porcentagem, uma barra de uma cor só e a conta por escrito */
const linhaBarra = (lado, cor, nome, pct, conta) => `<b>${nome}</b><strong>${pct}%</strong><span class="enche ${lado}" aria-hidden="true"><i class="v${cor}" style="width:${pct}%"></i></span><small>${conta}</small>`;
const contaDe = (lado, partes) => `${LADOS[lado].sim} em ${num(partes[0] + partes[1])} de ${sentencas(partes[0] + partes[1] + partes[2])}`;
const linhaSoma = (lado, nome, x, mais = "") => linhaBarra(lado, 0, nome, aceitas(x), contaDe(lado, x.partes) + mais);
const leitura = (lado, partes) => { const p = porcentos(partes); return LADOS[lado].rotulos.map((r, i) => `${r.toLowerCase()} ${p[i]}%`).join(", "); };

function quadro(lado, r, estreito) {
  const d = LADOS[lado], x = r[lado]; if (!x.n) return "";
  const todo = estreito && resumo(filtrar(base, { assunto: e.assunto }))[lado], q = todo?.n >= MINIMO && porcentos(todo.partes), noAssunto = e.assunto == null ? "" : ", neste assunto";
  const respostas = (partes, estado) => { const p = porcentos(partes); return `<ul class="lista-barras respostas">${d.respostas.map(([nome, termo], i) => `<li>${linhaBarra(lado, i, termo ? `${nome} <small>${termo}</small>` : nome, p[i], `${sentencas(partes[i])}${estado ? `. No estado, ${estado[i]}%` : ""}`)}</li>`).join("")}</ul>`; };
  if (x.n < MINIMO) return `<section class="regua"><h3>${d.titulo}</h3><p>${x.n === 1 ? "Só uma sentença daqui decidiu" : `Só ${num(x.n)} sentenças daqui decidiram`} isso, e é pouco para dizer como se julga: o mínimo são ${MINIMO}.${q ? ` No estado todo${noAssunto}, foram ${num(todo.n)}:` : ""}</p>${q ? respostas(todo.partes) : ""}</section>`;
  return `<section class="regua"><h3>${d.titulo}</h3><p>Das ${sentencas(r.total)}, ${num(x.n)} ${d.decidiram}. Em ${aceitas(x)}% delas o juiz ${d.fez}, no todo ou em parte.</p>
    ${respostas(x.partes, q)}${x.n < 40 ? '<p class="aviso">São poucas sentenças. Use como exemplo, não como padrão.</p>' : ""}</section>`;
}
function quadroGrupos(lado, linhas, sozinho) {
  const por = e.vara == null ? "vara" : "assunto", g = agrupar(linhas, por, lado); if (!g.mostra.length) return "";
  const nome = (id) => (por === "assunto" ? esc(base.assuntos[id]) : `${esc(base.varas[id].nome)}${e.comarca == null && base.varas[id].comarca ? `<small>${esc(base.varas[id].comarca)}</small>` : ""}`), chave = `grupo-${lado}`, vistas = abertas.has(chave) ? g.mostra : g.mostra.slice(0, POUCAS_LINHAS);
  const doEstado = (assunto) => { const x = resumo(filtrar(base, { assunto }))[lado]; return x.n >= MINIMO ? x : null; }, geral = por === "vara" ? doEstado(e.assunto) : null, compara = (id) => { const x = por === "assunto" && doEstado(id); return x ? `. No&nbsp;estado,&nbsp;${aceitas(x)}%` : ""; };
  return `<section class="grupo-varas">${sozinho ? "" : `<h3>${lado === "crime" ? "Nos crimes" : "Nos outros processos"}</h3>`}
    ${geral ? `<div class="lista-barras referencia">${linhaSoma(lado, "Média do estado", geral)}</div>` : ""}<ul class="lista-barras lista-varas">${vistas.map((x) => `<li><a href="#" data-${por}="${x.id}">${linhaSoma(lado, nome(x.id), x, compara(x.id))}</a></li>`).join("")}</ul>
    ${g.mostra.length > vistas.length ? `<button class="botao" type="button" data-abre="${chave}">Ver ${por === "vara" ? "todas as" : "todos os"} ${num(g.mostra.length)}</button>` : ""}
    ${g.poucas ? `<p class="nota">${g.poucas === 1 ? `${por === "vara" ? "Outra vara" : "Outro assunto"} tem` : `${por === "vara" ? "Outras" : "Outros"} ${num(g.poucas)} ${por === "vara" ? "varas" : "assuntos"} têm`} menos de ${MINIMO} sentenças julgadas e não ${g.poucas === 1 ? "aparece" : "aparecem"} aqui.</p>` : ""}</section>`;
}
function quadroOutras(r) {
  if (!r.outras.length) return ""; const n = r.outras.reduce((s, [, q]) => s + q, 0);
  return `<details class="ajuste"><summary>${n === 1 ? "Outra sentença terminou" : `Outras ${sentencas(n)} terminaram`} de outro jeito</summary><ul class="outras-sentencas">${r.outras.map(([k, q]) => `<li><span>${OUTRAS[k] ?? esc(k)}</span><b>${num(q)}</b></li>`).join("")}</ul></details>`;
}

/* ---------- a página */
// O que os tribunais decidem sobre o mesmo assunto, quando há um tema pronto
function ligacaoTemas() {
  const l = e.assunto == null ? [] : temasDoAssunto(temas, base.assuntos[e.assunto]); if (!l.length) return "";
  return `<div class="dos-temas"><p>O que os tribunais decidem sobre isso:</p><ul>${l.map((x) => `<li><a href="tema-${x.slug}.html">${esc(x.titulo)}</a></li>`).join("")}</ul></div>`;
}
let linhas, r, lados;
function refazer() {
  linhas = filtrar(base, e); r = resumo(linhas); lados = (r.crime.n > r.civel.n ? ["crime", "civel"] : ["civel", "crime"]).filter((l) => r[l].n);
  if (lados.length > 1 && r[lados[0]].n >= MINIMO && r[lados[1]].n < MINIMO) r.outras.push([lados.pop(), Math.min(r.civel.n, r.crime.n)]); // meia dúzia do outro tipo só atrapalha: vai para a lista do fim
  const v = e.vara == null ? null : base.varas[e.vara], p = new URLSearchParams(), titulo = v ? v.nome : e.comarca == null ? "Santa Catarina" : nomeComarca(e.comarca);
  campos.comarca.definir(e.comarca == null ? "" : nomeComarca(e.comarca)); campos.vara.definir(v?.nome ?? ""); campos.assunto.definir(e.assunto == null ? "" : base.assuntos[e.assunto]);
  if (e.comarca != null) p.set("comarca", e.comarca || ESTADO); if (v) p.set("vara", v.nome); if (e.assunto != null) p.set("assunto", base.assuntos[e.assunto]); history.replaceState(null, "", p.size ? `?${p}` : location.pathname);
  $("resultado").innerHTML = `<header class="de-quem"><h2>${esc(titulo)}</h2><p>${v?.comarca ? `${esc(v.comarca)}. ` : ""}${e.assunto == null ? "Todos os assuntos" : esc(base.assuntos[e.assunto])}. ${sentencas(r.total)}, de ${dataBr(base.de)} a ${dataBr(base.ate)}.</p></header>
    ${lados.length ? lados.map((l) => quadro(l, r, e.comarca != null)).join("") : `<p>${r.total ? "Em nenhuma delas o juiz decidiu o pedido." : `Não há sentença deste assunto ${onde()} nesse período.`}</p>${!r.total && e.assunto != null ? '<p class="saidas"><button class="botao" type="button" id="semAssunto">Ver todos os assuntos</button><button class="botao" type="button" id="semLugar">Ver o estado todo</button></p>' : ""}`}
    ${ligacaoTemas()}${r.total ? '<div class="guias" role="tablist" aria-label="Ver por"></div><div id="painel" role="tabpanel" tabindex="-1"></div>' : ""}${quadroOutras(r)}
    <details class="ajuste sem-impressao"><summary>O que estes números dizem, e o que não dizem</summary><ul class="simples"><li>O TJSC publica as sentenças de primeiro grau desde 24/11/2026 e vai incluir as antigas aos poucos. Processos em segredo não aparecem, e por isso quase não há família.</li><li>A conta é por vara, não por juiz. Ela mostra o que já foi decidido e não prevê o seu caso: cada processo tem as suas provas.</li><li>“Pedido aceito” quer dizer que quem entrou com a ação ganhou, no todo ou em parte. O pedido feito pelo réu na mesma ação não entra.</li><li>Um programa leu o resultado no final de cada sentença e pode errar. O assunto é o que o próprio tribunal registrou.</li><li>Nos argumentos, um programa procura a frase em que o juiz concorda ou não com cada um. Numa amostra de 286 frases conferidas, acertou cerca de 97%. O juiz nem sempre escreve por que afastou um argumento, então a porcentagem pode parecer maior do que é. Ser acolhido não garante o resultado: o juiz pode concordar com um argumento e negar o pedido por outro motivo.</li><li>Com menos de ${MINIMO} sentenças julgadas, a proporção não aparece.</li></ul></details>`;
  $("lido").textContent = `${titulo}: ${sentencas(r.total)}. ${lados.filter((l) => r[l].n >= MINIMO).map((l) => leitura(l, r[l].partes)).join(". ")}`;
  if (r.total) abrirGuia();
  if ($("semAssunto")) { $("semAssunto").onclick = () => escolher("assunto", null); $("semLugar").onclick = () => escolher("comarca", null); }
}
function abrirGuia(foco) {
  const grupos = e.vara == null || e.assunto == null ? lados.map((l) => quadroGrupos(l, linhas, lados.length === 1)).join("") : ""; // sem nada para comparar, a guia não aparece
  const guias = [...(grupos ? [["varas", e.vara == null ? "Varas" : "Assuntos"]] : []), ["argumentos", "Argumentos"], ["sentencas", "Sentenças"]]; if (!guias.some(([k]) => k === guia)) guia = guias[0][0];
  const barra = $("resultado").querySelector(".guias"), painel = $("painel"); painel.setAttribute("aria-labelledby", `guia-${guia}`);
  barra.innerHTML = guias.map(([k, n]) => `<button type="button" role="tab" id="guia-${k}" aria-controls="painel" aria-selected="${k === guia}"${k === guia ? "" : ' tabindex="-1"'}>${n}</button>`).join("");
  for (const b of barra.children) b.onclick = () => { guia = b.id.slice(5); abrirGuia(true); };
  barra.onkeydown = (ev) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (!d) return; ev.preventDefault(); const i = guias.findIndex(([k]) => k === guia); guia = guias.at((i + d) % guias.length)[0]; abrirGuia(true); };
  if (foco) barra.querySelector("[aria-selected=true]").focus({ preventScroll: true });
  if (guia === "varas") painel.innerHTML = `<p>${e.vara == null ? "Da vara com mais sentenças para a que tem menos. A porcentagem soma o que foi aceito no todo e em parte. Toque na vara para ver só ela." : "Do assunto com mais sentenças para o que tem menos. A porcentagem soma o que foi aceito no todo e em parte. Toque no assunto para ver só ele."}</p>${grupos}`;
  if (guia === "argumentos") abrirArgumentos(); if (guia === "sentencas") abrirSentencas(); ligar(painel);
}
function ligar(painel) {
  for (const x of painel.querySelectorAll("[data-vara],[data-assunto]")) x.onclick = (ev) => { ev.preventDefault(); escolher(x.dataset.vara ? "vara" : "assunto", { valor: +(x.dataset.vara ?? x.dataset.assunto) }); $("resultado").scrollIntoView({ block: "start" }); };
  for (const b of painel.querySelectorAll("[data-abre]")) b.onclick = () => { abertas.add(b.dataset.abre); const y = scrollY; abrirGuia(); scrollTo(0, y); };
}

/* ---------- argumentos */
const DE_QUEM = [["quem", "Argumentos de quem processou"], ["defesa", "Argumentos de quem se defendeu"], ["reu", "Argumentos da defesa nos crimes"]], EXEMPLO = 3; let lidos = null;
const atalhos = (titulo, itens, dado) => `<p>${titulo}</p><ul class="escolhas-vara">${itens.map((x) => `<li><a href="#" data-${dado}="${x.valor}">${esc(x.nome)}<span>${num(x.total ?? x.conta)}<span class="so-leitor"> sentenças</span></span></a></li>`).join("")}</ul>`;
async function abrirArgumentos() {
  const painel = $("painel");
  if (!lidos) { painel.innerHTML = "<p>Abrindo os argumentos…</p>"; try { const x = await fetch(`${pasta}argumentos.json`); if (!x.ok) throw new Error(x.status); lidos = await x.json(); } catch (x) { console.error(x); if (painel.isConnected && guia === "argumentos") painel.innerHTML = '<p class="aviso">Os argumentos não abriram. Confira a internet e recarregue a página.</p>'; return; } }
  if (!painel.isConnected || guia !== "argumentos") return;
  const estado = argumentos(lidos, base, { assunto: e.assunto }), temLugar = e.comarca != null, todos = temLugar ? argumentos(lidos, base, e, EXEMPLO) : estado, daqui = todos.filter((x) => x.n >= MINIMO), poucos = todos.filter((x) => x.n < MINIMO).sort((a, b) => b.n - a.n), noEstado = new Map(estado.map((x) => [x.id, x.pct]));
  const lugar = e.vara != null ? `${base.varas[e.vara].nome}${e.comarca ? ` de ${e.comarca}` : ""}` : temLugar ? nomeComarca(e.comarca) : "Santa Catarina", sobre = e.assunto == null ? "todos os assuntos" : base.assuntos[e.assunto];
  const linha = (x, compara) => x.n < MINIMO ? `<li class="pouco"><b>${esc(x.nome)}</b><p>${x.sim === 0 ? `Rejeitado nas ${sentencas(x.n)}` : x.sim === x.n ? `Acolhido nas ${sentencas(x.n)}` : `Acolhido em ${num(x.sim)} de ${sentencas(x.n)}`}</p></li>` : `<li><b>${esc(x.nome)}</b><p><span>Acolhido em <strong>${x.pct}%</strong></span><small>${num(x.sim)} de ${sentencas(x.n)}${compara && noEstado.has(x.id) ? `. No&nbsp;estado,&nbsp;${noEstado.get(x.id)}%` : ""}</small></p><span class="enche civel" aria-hidden="true"><i class="v0" style="width:${x.pct}%"></i></span></li>`;
  const grupos = (itens, compara) => DE_QUEM.map(([k, titulo]) => { const xs = itens.filter((x) => x.lado === k), chave = `arg-${itens === poucos ? "p" : ""}${k}`, vistas = abertas.has(chave) ? xs : xs.slice(0, POUCAS_LINHAS); return xs.length ? `<h4>${titulo}</h4><ul class="lista-argumentos">${vistas.map((x) => linha(x, compara)).join("")}</ul>${xs.length > vistas.length ? `<button class="botao" type="button" data-abre="${chave}">Ver todos os ${num(xs.length)}</button>` : ""}` : ""; }).join("");
  const comoLer = `<p>Do mais acolhido para o menos. Acolher é o juiz concordar com o argumento, no todo ou em parte.</p>`, outraSaida = temLugar && e.assunto != null && argumentos(lidos, base, { ...e, assunto: null }, EXEMPLO).length > 0;
  const quem = `${esc(lugar)}, ${esc(sobre)}`, fim = `<p class="nota">Ficam de fora as sentenças em que não deu para ler se o juiz concordou.</p>`, noTodo = estado.length ? `<h3>No estado todo</h3>${comoLer}${grupos(estado)}${fim}` : "";
  const comarcaToda = e.vara != null && e.comarca && argumentos(lidos, base, { ...e, vara: null }, EXEMPLO).length > 0;
  const botao = comarcaToda || outraSaida ? `<p class="saidas">${comarcaToda ? `<button class="botao" type="button" id="comarcaToda">Ver todas as varas de ${esc(e.comarca)}</button>` : ""}${outraSaida ? `<button class="botao" type="button" id="todosAqui">Ver ${e.vara != null ? "esta vara" : "esta comarca"} em todos os assuntos</button>` : ""}</p>` : "";
  painel.innerHTML = `<h3>Qual argumento o juiz mais acolhe</h3>${
    daqui.length ? `<p>${quem}.${e.assunto == null ? " Para ver só os argumentos de um assunto, escolha no campo Assunto." : ""}</p>${comoLer}${grupos(daqui, temLugar)}${poucos.length ? `<details class="ajuste"><summary>Argumentos com menos de ${MINIMO} sentenças</summary>${grupos(poucos)}</details>` : ""}${fim}`
    : poucos.length ? `<p>${quem}.</p><p class="aviso">Aqui ainda são poucas sentenças, menos de ${MINIMO} por argumento. Use como exemplo, não como padrão.</p>${grupos(poucos)}${botao}${noTodo}`
    : temLugar ? `<p class="aviso">${quem}: ainda são poucas sentenças para dizer qual argumento é mais acolhido.${estado.length ? " Os números abaixo são do estado todo." : ""}</p>${botao}${noTodo}`
    : "<p>Este assunto ainda tem poucas sentenças para dizer qual argumento é mais acolhido.</p>"}`;
  for (const [id, campo] of [["comarcaToda", "vara"], ["todosAqui", "assunto"]]) if ($(id)) $(id).onclick = () => { escolher(campo, null); $("resultado").querySelector(".guias").scrollIntoView({ block: "start" }); };
  ligar(painel);
}

/* ---------- sentenças da vara */
const COR = { procedente: "aceitou", "procedente em parte": "parte", improcedente: "negou", condenou: "nc", "condenou em parte": "parte", absolveu: "outro" }, guardados = new Map(); // a mesma cor da faixa
const NOME = { ...Object.fromEntries(Object.keys(COR).map((k) => [k, k[0].toUpperCase() + k.slice(1)])) };
async function abrirSentencas() {
  const painel = $("painel"), v = e.vara, minha = ++vez, n = r.civel.n + r.crime.n;
  if (v == null) { const l = varas({ comarca: e.comarca, assunto: e.assunto }).filter((x) => x.conta >= MINIMO).sort((a, b) => b.conta - a.conta); if (e.comarca != null && l.length) painel.innerHTML = atalhos("Escolha a vara para ler as sentenças dela no site do TJSC.", l, "vara"); else { painel.innerHTML = '<p>Escolha uma vara para ler as sentenças dela no site do TJSC.</p><button class="botao" type="button" id="irVara">Escolher a vara</button>'; $("irVara").onclick = () => campos.vara.focar(); } return; }
  if (n < MINIMO) { painel.innerHTML = `<p>Com esses filtros, só ${n === 1 ? "uma sentença julgou" : `${num(n)} sentenças julgaram`} o pedido. A lista abre a partir de ${MINIMO}.</p>`; return; }
  if (!guardados.has(v)) { painel.innerHTML = "<p>Abrindo a lista…</p>"; try { const x = await fetch(`${pasta}${v}.json`); if (!x.ok) throw new Error(x.status); guardados.set(v, await x.json()); } catch (x) { console.error(x); if (minha === vez && guia === "sentencas") painel.innerHTML = '<p class="aviso">A lista não abriu. Confira a internet e recarregue a página.</p>'; return; } }
  if (minha !== vez || !painel.isConnected || guia !== "sentencas") return;
  const todas = guardados.get(v).map(([id, a, cobranca, dia, x]) => ({ id, a, cobranca, dia, tipo: base.resultados[x] })).filter((x) => (e.assunto == null || x.a === e.assunto) && !x.cobranca && COR[x.tipo]), quantas = (t) => todas.filter((x) => x.tipo === t).length, tipos = Object.keys(COR).filter(quantas);
  if (!tipos.includes(lista.filtro)) lista.filtro = ""; const na = todas.filter((x) => !lista.filtro || x.tipo === lista.filtro);
  painel.innerHTML = `<label class="escolhe-camara">Resultado <select id="tipo"><option value="">Todos (${num(todas.length)})</option>${tipos.map((t) => `<option value="${t}"${t === lista.filtro ? " selected" : ""}>${NOME[t]} (${num(quantas(t))})</option>`).join("")}</select></label>
    <ul class="decisoes">${na.slice(0, lista.ate).map((x) => `<li><b><i style="background:var(--r-${COR[x.tipo]})" aria-hidden="true"></i>${NOME[x.tipo]}</b><span>${esc(base.assuntos[x.a])}, ${dataBr(x.dia)}</span><a href="${TJSC}${x.id}" target="_blank" rel="noopener">Ler a sentença no TJSC</a></li>`).join("")}</ul>
    ${na.length > lista.ate ? `<button class="botao" type="button" id="maisLinks">Ver mais ${Math.min(10, na.length - lista.ate)}</button>` : ""}`;
  $("tipo").onchange = (ev) => { lista = { filtro: ev.target.value, ate: 10 }; abrirSentencas().then(() => $("tipo")?.focus({ preventScroll: true })); };
  if ($("maisLinks")) $("maisLinks").onclick = () => { const de = lista.ate; lista.ate += 10; abrirSentencas().then(() => painel.querySelectorAll(".decisoes a")[de]?.focus({ preventScroll: true })); };
}
function mudou() { abertas = new Set(); lista = { filtro: "", ate: 10 }; refazer(); }

$("conta").addEventListener("submit", (ev) => ev.preventDefault());
campos = Object.fromEntries(["Comarca", "Vara", "Assunto"].map((n) => { const k = n.toLowerCase(); return [k, campoDeEscolha($(`campo${n}`), { opcoes: (t) => (base ? OPCOES[k](t) : { grupos: [], recado: "Carregando…" }), aoEscolher: (x) => escolher(k, x) })]; }));
try {
  const [x, t] = await Promise.all([fetch(`${pasta}indice.json`), fetch(`${pasta}temas.json`).then((y) => (y.ok ? y.json() : null)).catch(() => null)]); temas = t; // sem os temas, a página segue sem o atalho
  if (!x.ok) throw new Error(x.status); base = abrir(await x.json());
  const p = new URLSearchParams(location.search), c = p.get("comarca"), a = base.assuntos.indexOf(p.get("assunto"));
  if (c === ESTADO) e.comarca = ""; else if (c && base.varas.some((v) => v.comarca === c)) e.comarca = c;
  e.vara = base.varas.find((v) => v.nome === p.get("vara") && v.comarca === e.comarca)?.id ?? null; if (a >= 0) e.assunto = a;
  refazer();
} catch (x) { console.error(x); $("resultado").innerHTML = '<div class="aviso">Os números não abriram. Confira a internet e recarregue a página.</div>'; }
