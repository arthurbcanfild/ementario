// Página de um tema: lê um arquivo pronto (dados/entendimentos/<tema>.bin, compactado), sem baixar o índice da pesquisa.
import { fonteWeb } from "./fonte_web.js";
import { CONFIG, RESULTADOS } from "./config.js";
import { resumoDoTema, citasDe, escRS } from "./resumo.js";
import { num, dataBr, esc, assuntos, processoBr, frasePlacar, siglaBr } from "./formatar.js";
import { $, recado, copiar, barraPlacar, graficoAnos, itemAcordao, atosDoAcordao, porCento, botoesOrdem, aDecidir, cortar, NOMES_QUEM } from "./pecas.js";
import { quadroTribunais, botoesTribunais, padraoDe, emOrdem } from "./comparar.js";
import { lerEstado, guardarEstado } from "./guardados.js";
import { destaques } from "./nucleo/busca.js";
import { desfechoDoCubo, resumirDesfechos } from "./nucleo/desfecho.js";
import { fraseDoTema } from "./nucleo/varas.js";

const PAGINA = 5, SUMULAS = 4, PENDENTES = 2; // o que aparece antes do "ver mais"
const p0 = new URLSearchParams(location.search), slug = (p0.get("t") ?? document.documentElement.dataset.tema ?? /\/tema-([a-z0-9-]+)\.html$/.exec(location.pathname)?.[1] ?? "").replace(/[^a-z0-9-]/g, "");
let T, porId, visiveis = [], mostrados = 0;
// `comparar`: os tribunais marcados, que valem para a página toda. `tribunal`: um só, pelo botão "Ver os acórdãos do…"
const est = { comparar: [], tribunal: "", orgao: "", doOrgao: false, quem: null, ano: "", resultado: "", recortes: new Set(), ordem: "relevancia" };

const nomeQuem = (q) => T.nomes?.[q] ?? NOMES_QUEM[q];
const aceitos = (p) => (p.aceitou ?? 0) + (p.em_parte ?? 0);

const vale = (sigla) => (est.tribunal ? sigla === est.tribunal : est.comparar.includes(sigla)), padrao = () => padraoDe(T.dim.tribunal);
const daEleicao = () => T.dim.tribunal.some((t) => t === "TSE" || t === "TRESC");
// decisões do Tribunal de Ética da OAB: não há recurso, e sim representação contra o advogado
const daOAB = () => T.dim.tribunal[0] === "OABSC";
// tema trabalhista: o TST e, quando houver, o TRT de Santa Catarina. A página também mostra as turmas de cada um.
const doTrabalho = () => T.dim.tribunal.includes("TST"), TURMA_MINIMO = 30;
// "1ª Turma" existe nos dois tribunais: escolher o órgão escolhe também o tribunal, e tirar um tira o outro
function escolherOrgao(tribunal, orgao) {
  if (est.doOrgao) est.tribunal = ""; est.doOrgao = false; est.orgao = orgao;
  if (tribunal && orgao && est.tribunal !== tribunal && est.comparar.length > 1) { est.tribunal = tribunal; est.doOrgao = true; }
}

// ---------- contas sobre o cubo: [tribunal, órgão, ano, resultado, quem, recortes, quantidade]
function somar({ quem = est.quem, recortes = est.recortes, ano: soAno = est.ano, resultado = est.resultado } = {}) {
  const { dim } = T, dentro = dim.tribunal.map(vale), org = est.orgao ? dim.orgao.indexOf(est.orgao) : -1, q = quem === null ? -1 : dim.quem.indexOf(quem);
  const masc = [...recortes].reduce((m, i) => m | (1 << i), 0), r = { total: 0, placar: {}, anos: {} };
  if (quem !== null && q < 0) return r;
  for (const [t, o, a, x, k, m, n] of T.cubo) {
    if (!dentro[t] || (org >= 0 && o !== org) || (q >= 0 && k !== q) || (m & masc) !== masc) continue;
    const res = dim.resultado[x], ano = dim.ano[a]; if ((soAno && ano !== soAno) || (resultado && res !== resultado)) continue;
    r.total += n; r.placar[res] = (r.placar[res] ?? 0) + n; (r.anos[ano] ??= {})[res] = (r.anos[ano][res] ?? 0) + n;
  }
  return r;
}

// ---------- resumo
let cita, comCitas;
const pontos = () => [...$("resumo").querySelectorAll(".ponto")], todosAbertos = () => pontos().every((d) => d.open);
const nomearAbrir = () => { if ($("abrirPontos")) $("abrirPontos").textContent = todosAbertos() ? "Fechar os tópicos" : "Abrir todos os tópicos"; };
$("resumo").addEventListener("click", (e) => { if (e.target.id !== "abrirPontos") return; const abre = !todosAbertos(); for (const d of pontos()) d.open = abre; });
$("resumo").addEventListener("toggle", nomearAbrir, true); // "toggle" não sobe: só chega aqui na captura
addEventListener("beforeprint", () => { for (const d of pontos()) d.open = true; }); // fechado, o tópico não sai no papel
function desenharResumo() {
  const abertos = pontos().map((d) => d.open); // o que a pessoa abriu antes de os dados chegarem continua aberto
  ({ cita, comCitas } = citasDe(T)); $("resumo").innerHTML = resumoDoTema(T); pontos().forEach((d, i) => { d.open = !!abertos[i]; }); nomearAbrir(); const R = T.texto; if (!R) return;
  const lado = (k) => (R[k].length ? `<div><h3>${esc(T.lados[k])}</h3><ul class="exemplos-lado">${R[k].map((id) => { const d = porId.get(id); return d ? `<li>${escRS(d.nota.texto)} <span class="junto">${cita(id)}</span></li>` : ""; }).join("")}</ul></div>` : `<div><h3>${esc(T.lados[k])}</h3><p>Nenhum entre os acórdãos lidos.</p></div>`);
  $("lados").innerHTML = `<details><summary><h2>Decisões dos dois lados</h2></summary><div class="dois-lados">${lado("favor")}${lado("contra")}</div></details>`; $("lados").hidden = false;
}

// ---------- comparação entre tribunais
function desenharTribunais() {
  const h = quadroTribunais(T, comCitas, est.comparar);
  $("tribunais").hidden = $("irTribunais").hidden = !h;
  $("tribunais").innerHTML = h;
  $("marcar").innerHTML = botoesTribunais(T.dim.tribunal, est.comparar);
}
// Os mesmos botões aparecem nos números e na comparação. Marcar um muda os dois, a lista e o endereço, para o link abrir igual.
function marcar(e) {
  const s = e.target.closest("[data-comparar]")?.dataset.comparar; if (!s) return;
  const l = est.comparar.includes(s) ? est.comparar.filter((x) => x !== s) : emOrdem([...est.comparar, s]);
  if (!l.length) return recado("Deixe pelo menos um tribunal marcado.");
  est.comparar = l; est.tribunal = est.orgao = ""; est.doOrgao = false; const u = new URL(location.href);
  l.join() === padrao().join() ? u.searchParams.delete("comparar") : u.searchParams.set("comparar", l.join("-")); history.replaceState(null, "", u);
  // com um estado só na tela, ele vale também para os outros temas
  const estados = l.filter((x) => x.startsWith("TJ")), meu = estados[0] === CONFIG.estado ? "" : estados[0];
  if (estados.length === 1 && l.length > 1 && meu !== lerEstado()) { guardarEstado(meu); recado(`Os outros temas também vão abrir com o ${estados[0]}.`); }
  desenharTribunais(); desenharFiltros(); refazer(); const b = $(e.currentTarget.id).querySelector(`[data-comparar="${s}"]`), lista = b.closest("details"); (lista ? lista.querySelector("summary") : b).focus({ preventScroll: true });
}
for (const x of ["marcar", "tribunais"]) $(x).addEventListener("click", marcar);
// a lista de estados fecha ao tocar fora dela ou com Esc
const fecharEstados = (menos) => { for (const d of document.querySelectorAll(".mais-estados[open]")) if (d !== menos) d.open = false; };
document.addEventListener("click", (e) => fecharEstados(e.target.closest?.(".mais-estados")));
document.addEventListener("keydown", (e) => { const d = e.key === "Escape" && document.querySelector(".mais-estados[open]"); if (d) { d.open = false; d.querySelector("summary").focus(); } });
$("tribunais").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tribunal]"); if (!b) return;
  est.tribunal = b.dataset.tribunal; est.orgao = ""; est.doOrgao = false; desenharFiltros(); refazer(); location.hash = "acordaos";
});

// ---------- números
const linha = (attr, nome, r, ativo) => `<button type="button" ${attr} aria-pressed="${ativo}" ${r.total ? "" : "disabled"}><span>${esc(nome)}</span><b>${num(r.total)}</b><small>${r.total && !est.resultado ? porCento(aceitos(r.placar), r.total) : "–"}</small></button>`;
const cabeca = (a) => `<div class="linhas-cab" aria-hidden="true"><span>${a}</span><span>Acórdãos</span><span>Aceitos</span></div>`;
function desenharNumeros() {
  const r = somar(), f = frasePlacar(r.total, r.placar), geral = somar({ resultado: "" }), anos = somar({ ano: "" }).anos;
  $("total").textContent = r.total ? f.total : "";
  $("placar").innerHTML = geral.total ? `${barraPlacar(geral.placar, geral.total, { filtrar: true, escolhidos: est.resultado ? [est.resultado] : [] })}` : `<p>Nenhum acórdão com esses filtros.</p>`;
  $("notaPlacar").textContent = geral.total ? `Toque em um resultado ou ano para ver só esses. ${daOAB() ? "“Aceitou” quer dizer que a representação contra o advogado foi julgada procedente." : "Negar o recurso de um lado pode ser vitória do outro."}${vale("TRT12") ? " No TRT-12, o resultado é o do recurso inteiro, não só o deste assunto." : ""}${!est.tribunal && est.comparar.length > 2 ? " Aqui os tribunais marcados estão somados; o percentual de cada um está na comparação." : ""}${daEleicao() && /^contas-de-/.test(T.slug) ? " Contas julgadas direto no tribunal não são recurso: ali, “aceitou” quer dizer contas aprovadas; “em parte”, com ressalvas; “negou”, desaprovadas." : ""}` : "";
  $("grafico").innerHTML = $("tabela").innerHTML = ""; if (Object.keys(anos).length) graficoAnos($("grafico"), $("tabela"), anos, { ano: est.ano, aoEscolher: (a) => { est.ano = a; refazer(); } });
  $("recortes").innerHTML = `<div class="linhas">${cabeca("A ementa fala de")}${T.recortes.map((n, i) => linha(`data-r="${i}"`, n, somar({ recortes: new Set([...est.recortes, i]) }), est.recortes.has(i))).join("")}</div>`;
  desenharTurmas();
  const todos = ["defesa", "mp", "autor", "reu", ""].filter((q) => T.dim.quem.includes(q)).map((q) => [q, somar({ quem: q })]), ni = todos.find(([q]) => q === "")?.[1].total ?? 0, soma = todos.reduce((s, [, x]) => s + x.total, 0);
  // com poucos identificados, uma tabela enganaria: fica só a frase
  const poucos = T.quemPoucos || (T.dim.tribunal.filter(vale).join() === "TRT12" && soma - ni < soma / 3); $("notaQuem").textContent = poucos ? `Neste assunto, a ementa só deixa claro quem recorreu em ${num(soma - ni)} de ${num(soma)} acórdãos. É pouco para um placar por quem recorreu; quando dá para saber, está escrito em cada acórdão abaixo.` : `A ementa permitiu identificar em ${num(soma - ni)} de ${num(soma)} acórdãos. O percentual de cada lado vale só para esses.`;
  $("quem").innerHTML = poucos ? "" : `<div class="linhas">${cabeca("Quem recorreu ou pediu")}${todos.map(([q, x]) => linha(`data-q="${q}"`, nomeQuem(q), x, est.quem === q)).join("")}</div>`;
  const boxDesfecho = $("desfechoTema");
  if (boxDesfecho) {
    const porQuemGeral = Object.fromEntries(["defesa", "mp", "autor", "reu"].filter((q) => T.dim.quem.includes(q)).map((q) => [q, somar({ quem: q, resultado: "" })]));
    const desf = !poucos ? desfechoDoCubo(porQuemGeral, nomeQuem) : null;
    if (desf) {
      const ajuda = "Cruzamento automático entre quem recorreu e o resultado nos acórdãos onde a ementa identifica o recorrente (ex.: recurso do réu negado conta como desfecho favorável ao autor). Não substitui a leitura das decisões.";
      boxDesfecho.innerHTML = `<h3>Desfecho no recurso por lado <button class="ajuda-icone" type="button" data-ajuda="${esc(ajuda)}" aria-label="Sobre o desfecho no recurso por lado">?</button></h3>
        <ul class="desfecho-lista">${desf.linhas.map((l) => `<li><span>${esc(l.rotulo)}</span><b>${num(l.n)} (${porCento(l.n, desf.total)})</b></li>`).join("")}</ul>
        <p class="nota">Calculado em ${num(desf.total)} de ${num(geral.total)} acórdãos deste recorte em que a ementa identifica quem recorreu.</p>`;
      boxDesfecho.hidden = false;
    } else {
      boxDesfecho.hidden = true;
      boxDesfecho.replaceChildren();
    }
  }
  const boxObices = $("obicesTema");
  if (boxObices) {
    const masc = [...est.recortes].reduce((m, i) => m | (1 << i), 0);
    const amostra = T.docs.filter((d) => vale(d.tribunal) && (!est.orgao || d.orgao === est.orgao) && (est.quem === null || d.quem === est.quem) && (!est.ano || d.julgado.startsWith(est.ano)) && (!est.resultado || d.resultado === est.resultado) && (d.m & masc) === masc);
    const obices = resumirDesfechos(amostra).motivos.filter((m) => m.cat === "processual");
    if (obices.length) {
      boxObices.innerHTML = `<h3>Óbices processuais frequentes (na amostra)</h3><ul class="desfecho-lista">${obices.map((m) => `<li><span>${esc(m.nome)}</span><b>${num(m.n)}</b></li>`).join("")}</ul><p class="nota">Contagem automática nos ${num(amostra.length)} acórdãos selecionados desta página.</p>`;
      boxObices.hidden = false;
    } else {
      boxObices.hidden = true;
      boxObices.replaceChildren();
    }
  }
  $("ativos").innerHTML = [...est.recortes].map((i) => [`data-r="${i}"`, T.recortes[i]]).concat(est.tribunal ? [[`data-t="${est.tribunal}"`, siglaBr(est.tribunal)]] : [], doTrabalho() && est.orgao ? [[`data-orgao="${esc(est.orgao)}" data-de="${est.tribunal}"`, est.orgao]] : [], est.quem === null ? [] : [[`data-q="${est.quem}"`, nomeQuem(est.quem)]], est.ano ? [[`data-ano="${est.ano}"`, est.ano]] : [], est.resultado ? [[`data-resultado="${est.resultado}"`, RESULTADOS[est.resultado].nome]] : []).map(([a, n]) => `<button type="button" ${a} aria-label="Retirar filtro ${esc(n)}">${esc(n)} ✕</button>`).join("");
}
function desenharTurmas() {
  const caixa = $("turmas"); caixa.hidden = !doTrabalho(); if (caixa.hidden) return;
  const { orgao, tribunal } = est, cont = new Map(), siglas = T.dim.tribunal.filter((s) => est.comparar.includes(s));
  for (const [t, o, , , , , n] of T.cubo) { const k = `${T.dim.tribunal[t]}|${T.dim.orgao[o]}`; cont.set(k, (cont.get(k) ?? 0) + n); }
  const doTribunalSo = (s) => {
    const l = [...cont].map(([k, n]) => [...k.split("|"), n]).filter(([t, , n]) => t === s && n >= TURMA_MINIMO).map(([, o]) => o).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })); est.tribunal = s;
    return l.length ? `${siglas.length > 1 ? `<h4>${esc(siglaBr(s))}</h4>` : ""}<div class="linhas">${cabeca("Órgão julgador")}${l.map((o) => { est.orgao = o; return linha(`data-orgao="${esc(o)}" data-de="${s}"`, SECOES[o] ?? o, somar(), orgao === o && (!tribunal || tribunal === s)); }).join("")}</div>` : "";
  };
  const h = siglas.map(doTribunalSo).join(""); Object.assign(est, { orgao, tribunal }); $("porTurma").innerHTML = h;
}
const SECOES = { "Subseção I Especializada em Dissídios Individuais": "SDI-1 (resolve divergência entre turmas)", "Subseção II Especializada em Dissídios Individuais": "SDI-2 (ações rescisórias e mandados de segurança)", "Seção Especializada em Dissídios Coletivos": "SDC (dissídios coletivos)" };
function desenharFiltros() {
  // o mesmo nome em mais de um tribunal ("1ª Turma") vira uma opção para cada
  const cont = new Map(), { dim } = T, dentro = dim.tribunal.map((s) => (est.doOrgao ? est.comparar.includes(s) : vale(s))), donos = new Map();
  for (const [t, o, , , , , n] of T.cubo) if (dentro[t]) { const k = `${t}|${o}`; cont.set(k, (cont.get(k) ?? 0) + n); donos.set(o, (donos.get(o) ?? new Set()).add(t)); }
  const l = new Map(); for (const [k, n] of cont) { const [t, o] = k.split("|").map(Number), nome = dim.orgao[o], dele = donos.get(o).size > 1 ? dim.tribunal[t] : "", v = `${dele}|${nome}`; l.set(v, { n, texto: dele ? `${nome}, ${siglaBr(dele)}` : nome }); }
  $("orgao").innerHTML = `<option value="">Todos</option>` + [...l].sort((a, b) => b[1].n - a[1].n).map(([v, x]) => `<option value="${esc(v)}">${esc(x.texto)} (${num(x.n)})</option>`).join("");
  $("orgao").value = !est.orgao ? "" : [`${est.tribunal}|${est.orgao}`, `|${est.orgao}`].find((v) => l.has(v)) ?? "";
}

// ---------- compartilhar: o endereço próprio do tema mostra título e assuntos no cartão do link
$("compartilhar").onclick = async () => {
  const url = `${CONFIG.endereco}tema-${T.slug}.html${est.comparar.join() === padrao().join() ? "" : `?comparar=${est.comparar.join("-")}`}`;
  if (navigator.share) try { await navigator.share({ title: T.titulo, text: `${T.titulo}: ${assuntos(T.assuntos)}.`, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  copiar(url, "Link copiado.");
};

// ---------- acórdãos
function marcasDe(d) {
  if (d.nota?.trecho) { const m = new RegExp(d.nota.trecho.trim().split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+")).exec(d.ementa); if (m) return [[m.index, m.index + m[0].length]]; }
  return destaques(d.ementa, T.consulta);
}
const notaDe = (d) => (d.nota ? `<p class="anota"><b>Nota:</b> ${escRS(d.nota.texto)}${d.quem ? ` <span class="junto">Quem recorreu: ${esc(d.quem === "mp" || /^INSS/.test(nomeQuem(d.quem)) ? nomeQuem(d.quem) : nomeQuem(d.quem).toLowerCase())}.</span>` : ""}</p>` : "");
const item = (d) => itemAcordao(d, marcasDe(d), d.uid, { nota: notaDe(d) });
function desenharLista(zerar = true) {
  if (zerar) {
    const masc = [...est.recortes].reduce((m, i) => m | (1 << i), 0);
    visiveis = T.docs.filter((d) => vale(d.tribunal) && (!est.orgao || d.orgao === est.orgao) && (est.quem === null || d.quem === est.quem) && (!est.ano || d.julgado.startsWith(est.ano)) && (!est.resultado || d.resultado === est.resultado) && (d.m & masc) === masc);
    if (est.ordem === "recentes") visiveis = [...visiveis].sort((a, b) => (a.julgado < b.julgado ? 1 : -1));
    mostrados = 0; $("lista").replaceChildren();
    const u = new URLSearchParams({ q: T.pesquisa }); for (const [k, v] of Object.entries(T.filtros)) for (const x of v) u.append(k, x);
    // a pesquisa diz os tribunais do tema: sozinha, ela abriria também com o TRF4, que não entra nestes números
    for (const t of est.tribunal ? [est.tribunal] : est.comparar.join() === `STJ,${CONFIG.estado}` ? ["STF", ...est.comparar] : est.comparar) u.append("t", t); if (est.orgao) u.append("orgao", est.orgao); if (est.resultado && !vale("TST")) u.append("resultado", est.resultado); if (est.ano) { u.set("de", `${est.ano}-01-01`); u.set("ate", `${est.ano}-12-31`); } if (est.ordem === "recentes") u.set("ordem", "recentes");
    $("naPesquisa").href = "./?" + u;
    $("reverFiltros").hidden = !(est.tribunal || est.orgao || est.ano || est.resultado || est.recortes.size || est.quem !== null || est.comparar.join() !== padrao().join());
    const total = somar().total;
    $("notaLista").textContent = visiveis.length ? `Aqui estão ${num(visiveis.length)} dos ${num(total)} acórdãos com esses filtros: os lidos para o resumo, os mais novos e exemplos de cada recorte.` : `Nenhum dos acórdãos separados para esta página tem esses filtros. Veja todos na pesquisa.`;
  }
  const l = visiveis.slice(mostrados, mostrados + PAGINA); mostrados += l.length;
  $("lista").insertAdjacentHTML("beforeend", l.map(item).join("")); $("mais").hidden = mostrados >= visiveis.length;
}

// Páginas de cálculo que servem a um tema
// temas em que há lista de valores de dano moral: o assunto de site/dano-moral.js
const DANO_MORAL = { "nome-negativado": "nome-negativado", "atraso-de-voo": "voo", "emprestimo-nao-contratado": "desconto", "acidente-de-transito": "acidente", "erro-medico": "erro-medico", "plano-de-saude-cobertura": "plano-de-saude", "vicios-de-construcao": "imovel", "atraso-na-entrega-de-imovel": "imovel", "ofensa-na-internet-e-na-imprensa": "ofensa", "carro-usado-com-defeito": "veiculo", "falta-de-energia": "luz-agua", "indenizacao-na-sentenca-criminal": "violencia-domestica" };
const FERRAMENTAS = {
  "prisao-civil-alimentos": ["pensao.html", "Calcule a pensão atrasada", "A conta sai com correção e juros, separada entre a cobrança com prisão e a penhora."],
  "juros-abusivos": ["juros.html", "Compare os juros do contrato com a média", "Diga o mês e a taxa. O site traz a média do Banco Central e as decisões do TJSC com diferença parecida."],
};
const ferramentaDe = (slug) => FERRAMENTAS[slug] ?? (DANO_MORAL[slug] && [`dano-moral.html?a=${DANO_MORAL[slug]}`, "Veja quanto o TJSC fixa de dano moral", "Os valores desde 2024, por câmara, com o link de cada decisão."]);
function ligarFerramenta() { const f = ferramentaDe(T.slug); if (f) $("resumo").insertAdjacentHTML("afterend", `<a class="chamada-ia" href="${f[0]}"><b>${f[1]}</b><span>${f[2]}</span></a>`); }

// Tema que já tem modelo de petição ganha o atalho; a lista vem do índice publicado
async function ligarPeticao() {
  try {
    const r = await fetch("peticoes/indice.json"), m = r.ok && (await r.json()).find((x) => (x.tema ?? x.slug) === T.slug); if (!m) return;
    porCartao($("resumo"), "afterend", `peticoes.html?t=${m.slug}`, "Monte a petição deste tema", "Inicial ou contestação com a lei, as súmulas e as decisões. Você completa os fatos e baixa em Word.");
  } catch { /* sem a lista, a página segue sem o atalho */ }
}
// Os cartões que chegam depois acompanham o Resumo: se a pessoa já abriu outra parte, entram escondidos
function porCartao(perto, onde, link, nome, texto) {
  perto.insertAdjacentHTML(onde, `<a class="chamada-ia${$("resumo").classList.contains("fora-da-leitura") ? " fora-da-leitura" : ""}" href="${esc(link)}"><b>${nome}</b><span>${esc(texto)}</span></a>`);
}
// Tema com assunto próprio nas sentenças de primeiro grau do TJSC (indexador/temas-varas.mjs)
async function ligarVaras() {
  try {
    const r = await fetch("varas/temas.json"), d = r.ok && (await r.json()), x = d && Object.hasOwn(d.temas, T.slug) && d.temas[T.slug]; if (!x) return;
    porCartao($("oficial"), "beforebegin", `varas.html?assunto=${encodeURIComponent(x.assunto)}`, "Veja como decidem as varas de SC", fraseDoTema(d, x));
  } catch { /* sem a lista, a página segue sem o atalho */ }
}

function desenharOficial() {
  const li = (x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.nome)}</a>${x.situacao ? ` <small>${esc(x.situacao)}</small>` : ""}<div>${x.falta ? "Questão: " : ""}${cortar(x.texto)}</div></li>`;
  const [pendentes, l] = [T.precedentes.filter((x) => x.semTese && !x.falta).sort((a, b) => ((a.desde ?? "") < (b.desde ?? "") ? 1 : -1)), T.precedentes.filter((x) => !x.semTese || x.falta)], casa = doTrabalho() ? "TST" : "STJ";
  $("oficial").innerHTML = (pendentes.length ? `<h2>O que ainda vai ser decidido</h2><p class="nota">${pendentes.length === 1 ? "Esta questão já foi escolhida e a resposta" : "Estas questões já foram escolhidas e a resposta de cada uma"} vai valer para os casos iguais em todo o país. <a href="a-decidir.html">Ver a lista completa</a></p><ul class="oficiais">${pendentes.slice(0, PENDENTES).map(aDecidir).join("")}</ul>${pendentes.length > PENDENTES ? `<details class="dobra"><summary>Ver mais ${pendentes.length - PENDENTES}</summary><ul class="oficiais">${pendentes.slice(PENDENTES).map(aDecidir).join("")}</ul></details>` : ""}` : "") +
    `<h2>${doTrabalho() ? "Súmulas, orientações e temas do STF e do TST" : daEleicao() || daOAB() ? "Temas do STF" : "Súmulas e temas do STF e do STJ"}</h2>` + (l.length ? `<ul class="oficiais">${l.slice(0, SUMULAS).map(li).join("")}</ul>${l.length > SUMULAS ? `<details class="dobra"><summary>Ver mais ${l.length - SUMULAS}</summary><ul class="oficiais">${l.slice(SUMULAS).map(li).join("")}</ul></details>` : ""}` : daEleicao() ? `<p>Não encontramos tema já decidido do STF sobre este assunto. As súmulas do TSE ainda não estão nesta lista: quando a ementa cita uma, ela aparece no resumo.</p>` : `<p>Não encontramos súmula ou tema já decidido do STF ou do ${casa} sobre este assunto.</p>`) +
    (T.precedentes.length ? `<p class="nota">Fontes: ${doTrabalho() ? "pesquisa de jurisprudência do TST (súmulas e orientações) e Banco Nacional de Precedentes do CNJ (temas do STF e do TST)" : "Superior Tribunal de Justiça e Banco Nacional de Precedentes do CNJ (textos do STF)"}, listas de ${dataBr(T.precedentesEm)}.</p>` : "");
}

// O que não é decisão de tribunal fica à parte e dobrado: ajuda a argumentar, mas não obriga o juiz.
async function carregarOrientacoesForuns() {
  try {
    const r = await fetch("orientacoes-foruns.json");
    if (!r.ok) return;
    const indice = await r.json();
    const extras = Object.hasOwn(indice, T.slug) ? indice[T.slug] : [];
    if (!extras?.length) return;
    const existentes = T.orientacoes ?? [];
    const nomes = new Set(existentes.map(x => x.nome));
    T.orientacoes = existentes.concat(extras.filter(x => !nomes.has(x.nome)));
    T.fontesForuns = [...new Map(extras.map(x => [x.origem, x.consultado]))];
    desenharOrientacoes();
  } catch { /* uma lista complementar indisponível não interrompe a página */ }
}
function desenharOrientacoes() {
  const l = T.orientacoes ?? []; $("orientacoes").hidden = !l.length; if (!l.length) return;
  const aberto = $("orientacoes").querySelector("details")?.open ?? false;
  const listas = T.orientacoesDe ?? [], foruns = T.fontesForuns ?? [];
  const nomes = [...new Set([...listas, ...foruns].map(([n]) => n))];
  $("orientacoes").innerHTML = `<h2>Outras orientações</h2><p class="nota"><b>Não são decisões de tribunal.</b> São orientações de órgãos públicos e de encontros de juristas (${nomes.map(n => esc(n)).join(", ").replace(/, ([^,]*)$/, " e $1")}). Ajudam a argumentar, mas o juiz não é obrigado a seguir. Alguns são antigos: confira se a lei citada mudou.</p>
    <details class="dobra"${aberto ? " open" : ""}><summary>${l.length === 1 ? "Ver a orientação" : `Ver as ${l.length} orientações`}</summary><ul class="oficiais">${l.map((x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.nome)}</a><div>${x.editorial ? "<b>Síntese editorial:</b> " : ""}${esc(x.texto)}</div></li>`).join("")}</ul></details>
    <p><a href="sumulas.html?tipo=enunciado">Pesquisar outros enunciados</a></p>
    <p class="nota">${nomes.length > 1 ? "Fontes" : "Fonte"}: ${[...listas.map(([n, d]) => `${esc(n)}, lista de ${dataBr(d)}`), ...foruns.map(([n,d]) => `${esc(n)}, consulta em ${dataBr(d)}`)].join("; ")}.</p>`;
}

const refazer = () => { desenharNumeros(); desenharLista(); };
const alternar = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const x = b.dataset, sel = x.r !== undefined ? `#recortes [data-r="${x.r}"]` : x.resultado ? `#placar [data-resultado="${x.resultado}"]` : x.orgao ? `#porTurma [data-orgao="${x.orgao}"][data-de="${x.de}"]` : `#quem [data-q="${x.q}"]`;
  if (b.dataset.r !== undefined) { const i = +b.dataset.r; est.recortes.has(i) ? est.recortes.delete(i) : est.recortes.add(i); }
  else if (b.dataset.q !== undefined) est.quem = est.quem === b.dataset.q ? null : b.dataset.q;
  else if (x.resultado) est.resultado = est.resultado === x.resultado ? "" : x.resultado;
  else if (x.orgao) { escolherOrgao(x.de, est.orgao === x.orgao && (est.tribunal || x.de) === x.de ? "" : x.orgao); desenharFiltros(); }
  else if (x.ano) est.ano = "";
  else if (x.t) { est.tribunal = est.orgao = ""; est.doOrgao = false; desenharFiltros(); }
  refazer(); if (e.currentTarget.id !== "ativos") document.querySelector(sel)?.focus({ preventScroll: true });
};
for (const x of ["recortes", "quem", "ativos", "placar", "porTurma"]) $(x).addEventListener("click", alternar);
$("orgao").onchange = () => { const [t, o = ""] = $("orgao").value.split("|"); escolherOrgao(t, o); refazer(); };
const desenharOrdem = () => { $("ordem").innerHTML = botoesOrdem(est.ordem); }; desenharOrdem();
$("ordem").onclick = (e) => { const o = e.target.closest("[data-ordem]")?.dataset.ordem; if (!o || o === est.ordem) return; est.ordem = o; desenharOrdem(); desenharLista(); $("ordem").querySelector(`[data-ordem="${o}"]`).focus({ preventScroll: true }); };
$("mais").onclick = () => desenharLista(false);
document.addEventListener("click", (e) => {
  const c = e.target.closest("a.cita");
  if (c && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); $("citado").innerHTML = item(porId.get(c.dataset.uid)); $("folha").showModal(); $("folha").querySelector(".corpo").scrollTop = 0; return; }
  const b = e.target.closest(".lista button[data-a]"); if (!b) return;
  atosDoAcordao(b, (uid) => porId.get(uid), marcasDe);
});
$("folha").addEventListener("click", (e) => { if (e.target === $("folha") || e.target.closest("[data-fechar]")) $("folha").close(); });

// Uma seção de cada vez. Mantém os endereços antigos e a navegação pelo histórico.
// As orientações acompanham as súmulas e os exemplos acompanham o resumo.
function mostrarParte(rolar = false) {
  const id = location.hash.slice(1), alvo = id && $(id);
  const grupo = alvo?.closest?.("#tudo > section")?.id;
  const pedido = ({ orientacoes: "oficial", lados: "resumo" })[grupo] || grupo;
  const links = [...$("partes").querySelectorAll("a:not([hidden])")];
  const atual = links.find(a => a.hash === "#" + pedido) ?? links[0];
  const chave = atual.hash.slice(1);
  for (const link of links) {
    if (link === atual) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  for (const bloco of $("tudo").children) {
    const parte = bloco.id === "orientacoes" ? "oficial" : !bloco.id || bloco.id === "lados" ? "resumo" : bloco.id;
    bloco.classList.toggle("fora-da-leitura", parte !== chave);
  }
  if (chave === "numeros") desenharNumeros(); // o gráfico precisa da largura do painel visível
  if (id === "lados") {
    const caixa = $(id)?.querySelector("details");
    if (caixa) caixa.open = true;
  }
  if (rolar) {
    const destino = grupo && !alvo.closest("[hidden], .fora-da-leitura") ? alvo : $(chave);
    destino.scrollIntoView({ block: "start" });
  }
}

try {
  T = slug ? await fonteWeb(CONFIG.dados).tema(slug).catch((e) => { throw e.status === 404 ? Object.assign(new Error("tema"), { semTema: true }) : e; }) : null;
  if (!T) throw Object.assign(new Error("tema"), { semTema: true });
  porId = new Map(T.docs.map((d) => [d.uid, d]));
  // o link pode trazer os tribunais; sem isso, vale o estado escolhido antes ou o padrão
  const doLink = emOrdem(T.dim.tribunal.filter((s) => (p0.get("comparar") ?? "").split("-").includes(s))); est.comparar = doLink.length ? doLink : padraoDe(T.dim.tribunal, lerEstado());
  document.title = `${T.titulo}: jurisprudência | ${CONFIG.nome}`; $("area").hidden = false; $("titulo").textContent = T.titulo; $("assuntos").textContent = `Assuntos: ${assuntos(T.assuntos)}.`; $("compartilhar").hidden = false;
  $("area").href = `entendimentos.html?area=${encodeURIComponent(T.area)}`;
  $("area").textContent = `Temas · ${T.area}`;
  $("tudo").hidden = $("partes").hidden = false; $("tudo").classList.remove("so-resumo"); $("carregando").hidden = true;
  $("limites").innerHTML = `<p class="nota">São ${num(T.total)} acórdãos de ${dataBr(T.de)} a ${dataBr(T.ate)}, encontrados por uma pesquisa pronta. A base pode não ter todos os julgados. Recortes e quem recorreu saem de regras automáticas sobre a ementa e podem ter erro.</p>${doTrabalho() ? `<p class="nota">No TST, o mesmo acórdão costuma tratar de vários assuntos. Aqui o resultado é o deste assunto, tirado do trecho da ementa que fala dele; na pesquisa, aparece o do recurso inteiro. Boa parte é agravo contra a decisão que barrou o recurso: quando ele é negado, em geral o TST não chegou a examinar o assunto.</p>` : ""}${T.dim.tribunal.includes("TRT12") ? `<p class="nota">No TRT-12 (Santa Catarina), as ementas são curtas e o resultado é o do recurso inteiro, que pode tratar de outros assuntos. Os acórdãos dele começam em 2024.</p>` : ""}${T.avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}`;
  desenharResumo(); desenharTribunais(); desenharFiltros(); desenharNumeros(); desenharOficial(); ligarFerramenta(); ligarPeticao(); ligarVaras(); desenharOrientacoes(); desenharLista();
  mostrarParte(!!location.hash);
  carregarOrientacoesForuns();
  window.addEventListener("hashchange", () => mostrarParte(true));
} catch (e) {
  if (!e.semTema) console.error(e);
  $("carregando").hidden = true; $("titulo").textContent = "Temas"; $("aviso").hidden = false; $("aviso").classList.add("erro");
  $("aviso").innerHTML = e.semTema ? `<p>Esse tema não existe. <a href="entendimentos.html">Ver todos os temas</a></p>` : `<p>Não foi possível carregar o tema. Confira sua conexão e recarregue a página.</p>`;
}
