import { destaques, numeroDoProcesso } from "./nucleo/busca.js";
import { resumirDesfechos } from "./nucleo/desfecho.js";
import { DIPLOMAS, interpretarConsultaLegislacao, montarIdLegislacao, normalizarArtigo, normalizarParagrafo, incisoDaConsulta, artigoSemDiploma, formatarLegislacao } from "./nucleo/legislacao.js";
import { buscador, fonte } from "./base.js";
import { CONFIG } from "./config.js";
import { num, dataBr, esc, paginaTema, perguntaIa, tribunalDoNumero, comJuizados, siglaBr } from "./formatar.js";
import { $, recado, barraPlacar, faixa, aceitosEm, graficoAnos, itemAcordao, atosDoAcordao, abrirIa, listaTribunais, nomeDaEscolha, padroes, ondeProcurou, quantosAcordaos, botoesCorte, NOTA_PLACAR } from "./pecas.js";
import { ligarSugestoes, temaDaPesquisa, tesesDaPesquisa, corrigir, palavrasConhecidas, assuntoDeTrabalho, assuntoEleitoral, buscarDiplomas, rotuloDiploma, diplomaExato } from "./sugestoes.js";
import { ligarTrecho, ehTrecho } from "./colar.js";
import { ligarMinuta } from "./minuta.js";
import { CAMPOS, nomeDe, htmlFiltros, lerFiltros, ligarBuscaFiltros } from "./filtros.js";
import { calcularComparacaoCamaras, htmlComparacaoCamaras } from "./camaras.js";
import { ligarComparacao } from "./comparacao-acordaos.js";
import { ligarLeitor } from "./leitor-acordao.js";
import { ligarGuia } from "./guia.js";
import { htmlInicio, htmlNumeros } from "./inicio.js";
import { pesquisasRelacionadas } from "./pesquisa-inteligente.js";
import { lerColecoes, salvarColecao, salvarPesquisa, retratoPesquisa, enderecoPesquisa, tituloPesquisa } from "./colecoes.js";
import { lerHistorico, lembrarPesquisa, esquecerRecentes } from "./guardados.js";
import { lerAcompanhados, acompanhado, acompanhar, largar, conferir, incluirTribunais, atualizar, retratoDaBase, idDaPesquisa, desdeQuando } from "./acompanhar.js";

const PAGINA = 10, NA_IA = 15;
let pesquisaAtual = null, falhouCobertura = false;
let estado = { q: "", t: [], filtros: {}, ordem: "relevancia" }, atual = null, mostrados = [], vez = 0, cobertura = null, temas = [], catalogoLeg = null, naTela = "", fecharSugestoes = () => {};

const umaVez = (f) => { let p; return () => (p ??= f().catch((e) => { p = null; throw e; })); }; // baixa só quando precisa, e uma vez
const lerJson = (n) => fonte.json(n, true);
const assuntos = umaVez(() => lerJson("assuntos.json")), teses = umaVez(() => lerJson("entendimentos/teses.json").then((x) => x.teses));
const carregarCatalogoLeg = umaVez(() => lerJson("legislacao.json").then((x) => (catalogoLeg = x)).catch(() => null));
const comparacao = ligarComparacao(() => mostrados);
const leitor = ligarLeitor(() => mostrados, d => destaques(d.ementa, atual.consulta), {
  consultaDe: () => ({ consulta: atual?.consulta, filtrosLeg: estado.filtros }),
  buscador,
  tribunais: () => (cobertura ? ondeBuscar() : []),
  compararDe: (d) => comparacao.botao(d),
  aoComparar: (d) => comparacao.alternar(d),
});
const atualizarGuia = ligarGuia(irPara);
const temBuscaAtiva = (e = estado) => Boolean(e.q || e.filtros.legislacao?.length);
atualizarGuia(!new URLSearchParams(location.search).get("q") && !new URLSearchParams(location.search).get("leg"));

// ---------- endereço: a pesquisa inteira cabe no link
function lerEndereco() {
  const p = new URLSearchParams(location.search), f = {};
  for (const k of Object.keys(CAMPOS)) if (p.has(k)) f[k] = p.getAll(k);
  const legs = [...p.getAll("leg"), ...p.getAll("legislacao")].map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (legs.length) f.legislacao = [...new Set(legs)];
  if (f.legislacao?.length > 1 && p.get("legModo") === "qualquer") f.legModo = "qualquer";
  if (/^[A-Z]{2,5}\d{0,2}$/.test(p.get("tribunal") ?? "")) f.tribunal = [p.get("tribunal")];
  for (const k of ["de", "ate"]) if (/^\d{4}-\d\d-\d\d$/.test(p.get(k) ?? "")) f[k] = p.get(k);
  const ord = p.get("ordem");
  return { q: p.get("q") ?? "", t: p.getAll("t"), filtros: f, ordem: ord === "recentes" || ord === "citacoes" ? ord : "relevancia" };
}
function gravarEndereco() {
  const p = new URLSearchParams();
  if (estado.q) p.set("q", estado.q);
  for (const t of estado.t) p.append("t", t);
  for (const [k, v] of Object.entries(estado.filtros)) for (const x of [v].flat()) if (x) p.append(k === "legislacao" ? "leg" : k, x);
  if (estado.ordem !== "relevancia") p.set("ordem", estado.ordem);
  const url = p.size ? "?" + p : location.pathname;
  if (url !== (location.search || location.pathname)) {
    guardarPosicaoPesquisa();
    history.pushState(null, "", url);
  }
}

// ---------- pesquisa
function guardarPosicaoPesquisa() {
  if (!document.body.classList.contains("com-busca") || !naTela) return;
  history.replaceState({ ...history.state, posPesquisa: { y: scrollY, quantidade: mostrados.length, panorama: $("placar").open, relacionados: $("relacionadosPainel").open } }, "");
}
addEventListener("pagehide", guardarPosicaoPesquisa);
let pausaPosicao;
addEventListener("scroll", () => {
  const n = vez;
  clearTimeout(pausaPosicao);
  pausaPosicao = setTimeout(() => { if (n === vez && pesquisaAtual && $("carregando").hidden && !document.body.classList.contains("atualizando")) guardarPosicaoPesquisa(); }, 200);
}, { passive: true });
async function pesquisar(gravar = true, restaurar = null) {
  const n = ++vez; pesquisaAtual = null; $("guardarPesquisa").hidden = true; leitor.fechar(); minuta.mostrar(false);
  const ativa = temBuscaAtiva();
  atualizarGuia(!ativa && !minuta.aberta());
  if (gravar) gravarEndereco();
  $("q").value = estado.q;
  desenharEscopoLegislativo();
  const tituloBusca = tituloPesquisa(estado);
  document.title = tituloBusca ? `${tituloBusca} | ${CONFIG.nome}` : `${CONFIG.nome}: pesquisa gratuita de jurisprudência`;
  document.body.classList.toggle("com-busca", ativa); $("inicio").hidden = ativa; desenharAcompanhados(); desenharRecentes();
  const limparTela = () => { $("filtrosLaterais").hidden = true; for (const x of ["aviso", "placar", "acoes", "maisAcoes", "relacionadosPainel", "cortes", "ordem", "mais", "ia", "acompanhar"]) $(x).hidden = true; for (const x of ["lista", "ativos", "temaPronto", "pesquisasRelacionadas"]) $(x).replaceChildren(); mostrados = []; };
  // ao só mexer em filtro, a tela antiga fica até a nova chegar: nada pula
  const chaveTela = `${estado.q}|${(estado.filtros.legislacao ?? []).join(",")}`;
  const mesma = ativa && chaveTela === naTela; if (!mesma) { limparTela(); $("maisAcoes").open = false; $("placar").open = false; $("relacionadosPainel").open = false; }
  if (!ativa) { document.body.classList.remove("atualizando"); $("carregando").hidden = true; naTela = ""; return; }
  // A busca enviada antes da chegada da cobertura será executada pela inicialização.
  if (!cobertura) { $("carregando").hidden = falhouCobertura; if (falhouCobertura) aviso("<p>Recarregue a página para tentar carregar a base novamente.</p>",true); return; }
  $("carregando").hidden = mesma; document.body.classList.toggle("atualizando", mesma);
  try {
    const r = await buscador.buscar(estado.q, { tribunais: ondeBuscar(), filtros: estado.filtros, ordem: estado.ordem });
    if (n !== vez) return;
    atual = r; naTela = chaveTela; if (mesma) limparTela();
    pesquisaAtual = temBuscaAtiva() ? retratoPesquisa(estado,r.total,ondeBuscar().length ? ondeBuscar() : cobertura.tribunais.filter(t=>t.padrao!==false).map(t=>t.sigla)) : null;
    $("guardarPesquisa").hidden = !pesquisaAtual; desenharRelacionadas();
    const a = temBuscaAtiva() ? acompanhado(estado) : null, novos = a?.novos ? r.novosNaFrente(a.desde, a.antes) : 0; if (a?.novos && !a.visto) atualizar(a.id, (x) => ({ ...x, visto: true }));
    desenharAvisos(r, novos); desenharAtivos(); $("acompanhar").hidden = !a && !(temBuscaAtiva() && (r.total || (!estado.q && estado.filtros.legislacao?.length)) && !r.ampliada && !r.legislacaoAproximada && !r.semTermo.length && !numeroDoProcesso(estado.q)); marcarAcompanhado(!!a); const fixado = desenharTema(r, n);
    const filtrou = Object.keys(estado.filtros).filter(k => k !== "legModo").length; $("total").textContent = quantosAcordaos(r.total);
    $("acoes").hidden = false; $("abrirFiltros").hidden = false; $("maisAcoes").hidden = false;
    $("abrirFiltros").textContent = filtrou ? `Filtros (${filtrou})` : "Filtros";
    desenharFiltrosLaterais();
    if (gravar && pesquisaAtual) lembrarPesquisa(pesquisaAtual);
    $("cortes").innerHTML = botoesCorte(r.facetas.tribunal, estado.filtros.tribunal?.[0]); $("cortes").hidden = !$("cortes").innerHTML;
    if (r.total > 1 || (r.total && filtrou)) desenharPlacar(r);
    const ordemExibida = estado.ordem === "citacoes" && !r.citacoesDisponiveis ? "relevancia" : estado.ordem;
    $("ordemSelect").querySelector('option[value="citacoes"]').hidden = !r.citacoesDisponiveis;
    $("ordemSelect").querySelector('option[value="citacoes"]').disabled = !r.citacoesDisponiveis;
    $("ordemSelect").value = ordemExibida; $("ordem").hidden = r.total < 2;
    if (r.total) await maisResultados(n);
    while (restaurar && n === vez && mostrados.length < Math.min(r.total, restaurar.quantidade)) await maisResultados(n);
    if (n === vez) {
      fixado();
      if (restaurar) {
        $("placar").open = !!restaurar.panorama;
        $("relacionadosPainel").open = !!restaurar.relacionados;
        requestAnimationFrame(() => { if (n === vez) scrollTo(0, restaurar.y); });
      }
    } // a lista vem antes da súmula, que é um arquivo à parte
    if (n !== vez) return;
    $("ia").hidden = !r.total;

    atualizarPainelRelacionado();
  } catch (e) {
    if (n !== vez) return;
    console.error(e); limparTela(); naTela = ""; pesquisaAtual=null; $("guardarPesquisa").hidden=true;
    aviso(`<p>Não foi possível carregar a base. Confira sua conexão e toque em Buscar de novo.</p>`, true);
  } finally { if (n === vez) { $("carregando").hidden = true; document.body.classList.remove("atualizando"); } }
}
function aviso(html, erro) { $("aviso").innerHTML = html; $("aviso").classList.toggle("erro", !!erro); $("aviso").hidden = !html; }

// O número do processo já diz o tribunal: procura lá, mesmo que ele não abra sozinho.
const doNumero = () => { const n = numeroDoProcesso(estado.q); return n && !estado.t.length ? { n, sigla: tribunalDoNumero(n, cobertura.tribunais.map((t) => t.sigla)) } : null; };
const ondeBuscar = () => { const s = doNumero()?.sigla; return s ? comJuizados(s, cobertura.tribunais) : estado.t; };

function desenharAvisos(r, novos = 0) {
  const p = [], numero = numeroDoProcesso(estado.q), x = doNumero(), ts = cobertura.tribunais, tst = ts.find((t) => t.sigla === "TST" && t.padrao === false);
  const temLeg = Boolean(r.consulta.legislacao?.length || estado.filtros.legislacao?.length);
  if (!r.consulta.grupos.length && !temLeg) p.push("Escreva o assunto com palavras mais específicas, por exemplo: guarda compartilhada.");
  else if (!r.total && Object.keys(estado.filtros).length) p.push("Nenhum acórdão com esses filtros. Retire algum filtro.");
  else if (!r.total && numero) p.push(x?.sigla === "" ? "Este número é de um tribunal que ainda não está na base." : `Nenhum acórdão com este número${x?.sigla ? ` no ${esc(siglaBr(x.sigla))}` : ""}. A base tem só acórdãos, de ${ts.map((t) => t.de).sort()[0].slice(0, 4)} em diante: sentença e decisão de um juiz só não aparecem.`);
  else if (!r.total) p.push("Nenhum acórdão encontrado. Tente menos palavras ou outra forma de dizer o mesmo assunto.");
  if (r.legislacaoAproximada) p.push("Parte dos índices ainda não foi reprocessada; as referências legislativas nesses resultados são aproximadas.");
  if (estado.ordem === "citacoes" && !r.citacoesDisponiveis) p.push("A ordenação por citações ainda não está disponível para todos os tribunais selecionados. Exibindo por relevância.");
  else if (estado.ordem === "citacoes" && r.citacoesParciais) p.push("A contagem considera apenas as partes da base já processadas.");
  if (r.semTermo.length && !numero) p.push(`${r.total ? "A pesquisa seguiu sem" : "Não está na base:"} ${r.semTermo.map((x) => `<b>${esc(x)}</b>`).join(", ")}${r.total ? `, que não ${r.semTermo.length > 1 ? "estão" : "está"} na base` : ""}.`);
  if (novos) p.push(novos === 1 ? "1 acórdão novo neste assunto. Ele vem primeiro." : `${num(novos)} acórdãos novos neste assunto. Eles vêm primeiro.`);
  if (r.ampliada && r.total) p.push("Nenhum acórdão tinha todas as palavras. Estes têm a maior parte delas.");
  const trabalho = tst && !estado.t.includes("TST") && !numero && (assuntoDeTrabalho(estado.q) || temaDaPesquisa(estado.q, temas)?.area === "Trabalhista");
  if (trabalho) { const trt = ts.some((t) => t.sigla === "TRT12") && !estado.t.includes("TRT12"); p.push(`Assunto de trabalho? Quem mais julga é a Justiça do Trabalho. <button class="ler" type="button" data-incluir="TST${trt ? " TRT12" : ""}">Incluir o TST${trt ? " e o TRT-12" : ""}</button>`); }
  const deEleicao = ["TSE", "TRESC"].filter((s) => ts.some((t) => t.sigla === s)), eleitoral = deEleicao.length && !deEleicao.some((s) => estado.t.includes(s)) && !numero && (assuntoEleitoral(estado.q) || temaDaPesquisa(estado.q, temas)?.area === "Eleitoral");
  if (eleitoral) p.push(`Assunto de eleição? Quem mais julga é a Justiça Eleitoral. <button class="ler" type="button" data-incluir="${deEleicao.join(" ")}">Incluir o TSE${deEleicao.length > 1 ? " e o TRE-SC" : ""}</button>`);
  aviso(p.map((x) => `<p>${x}</p>`).join("") + (r.total || trabalho || eleitoral || numero || !r.consulta.grupos.length ? "" : ondeProcurou(ts, estado.t)));
  if (!r.total) $("aviso").insertAdjacentHTML("beforeend", '<button type="button" class="ler" data-revisar>Editar pesquisa</button>');
  if (r.semTermo.length && !numero) sugerirEscrita(r.semTermo, vez);
}
// "compartilada": oferece a palavra certa quando a escrita não existe na base
async function sugerirEscrita(erradas, n) {
  const conhecidas = palavrasConhecidas(await assuntos().catch(() => [])); if (n !== vez) return;
  let q = estado.q; for (const e of erradas) { const certa = corrigir(e, conhecidas); if (certa) q = q.replace(e, () => certa); }
  if (q !== estado.q) $("aviso").insertAdjacentHTML("afterbegin", `<p class="quis-dizer">Você quis dizer <a href="?q=${encodeURIComponent(q)}" data-pesquisar="${esc(q)}">${esc(q)}</a>?</p>`);
}
$("aviso").addEventListener("click", (e) => {
  if (e.target.closest("[data-revisar]")) { if (estado.filtros.legislacao?.length) return abrirLei(); $("q").focus(); $("q").select(); return; }
  const a = e.target.closest("[data-pesquisar]");
  if (a && !e.ctrlKey && !e.metaKey) { e.preventDefault(); irPara(a.dataset.pesquisar); }
});

// Uma faixa e uma frase; o gráfico, a legenda que filtra e as explicações abrem ao toque.
function tribunalUnico(r) {
  if (estado.filtros.tribunal?.length === 1) return estado.filtros.tribunal[0];
  const comDados = Object.entries(r.facetas.tribunal ?? {}).filter(([, n]) => n > 0).map(([s]) => s);
  return comDados.length === 1 ? comDados[0] : "";
}
let camarasModo = "orgao", camarasCache = new Map(), desfechoCache = null;
function desenharPlacar(r) {
  const avisos = cobertura.tribunais.filter((t) => t.aviso && r.facetas.tribunal[t.sigla]).map((t) => `${siglaBr(t.sigla)}: ${t.aviso}`);
  const nomes = r.consulta.grupos.filter((g) => g.sinonimos?.length > 1).flatMap((g) => g.sinonimos.filter((s) => s.toLowerCase() !== g.rotulo.toLowerCase()).slice(0, 4)).slice(0, 7);
  const todos = r.facetas.resultado, soma = Object.values(todos).reduce((s, x) => s + x, 0), ano = anoEscolhido(); // a legenda conta todos os resultados, mesmo com um escolhido
  const unico = tribunalUnico(r);
  camarasCache = new Map();
  desfechoCache = null;
  const blocoCamaras = unico ? `<details class="placar-camaras" data-camaras data-tribunal="${esc(unico)}"><summary>Comparar câmaras e relatores (${esc(unico)})</summary>
    <div class="camaras-controle" role="group" aria-label="Agrupar comparação">
      <button type="button" class="botao leve" data-camara-por="orgao" aria-pressed="${camarasModo === "orgao"}">Por câmara ou turma</button>
      <button type="button" class="botao leve" data-camara-por="relator" aria-pressed="${camarasModo === "relator"}">Por relator</button>
    </div>
    <div data-camaras-corpo><p class="nota">Abra para calcular a comparação…</p></div>
  </details>` : "";
  const blocoDesfecho = r.total ? `<details class="placar-desfecho" data-desfecho><summary>Efeitos do julgamento e fundamentos</summary>
    <div data-desfecho-corpo><p class="nota">Abra para analisar os principais resultados desta busca…</p></div>
  </details>` : "";
  $("placar").innerHTML = `<summary class="resumo-pesquisa"><span>Panorama<span class="resto"> dos resultados</span></span></summary>
    <p class="nota">${num(soma)} ${soma === 1 ? "acórdão considerado" : "acórdãos considerados"}${estado.filtros.resultado?.length ? " · Sem o filtro de resultado" : ""}. Classificação automática dos resultados dos recursos.</p>
    ${faixa(todos)}
    <p class="nota">${aceitosEm(todos)}</p>
    <div class="painel"><div class="grafico"></div>${barraPlacar(todos, soma, { filtrar: Object.keys(todos).length > 1, escolhidos: estado.filtros.resultado })}</div>
    <p class="nota">${Object.keys(todos).length > 1 ? "Toque em um resultado ou ano para filtrar. " : ""}${NOTA_PLACAR}</p>
    ${blocoDesfecho}
    ${blocoCamaras}
    <details><summary>Entenda estes números</summary><div class="rolagem"></div>
      <p class="nota">“Não conheceu” quer dizer que o recurso nem chegou a ser analisado.</p>
      ${nomes.length ? `<p class="nota">Também procuramos: ${nomes.map(esc).join(", ")}. Para buscar só o que você escreveu, use aspas.</p>` : ""}${avisos.map((a) => `<p class="nota">${esc(a)}</p>`).join("")}</details>`;
  $("placar").hidden = false;
  pintarGrafico = () => graficoAnos($("placar").querySelector(".grafico"), $("placar").querySelector(".rolagem"), ano ? r.todosAnos : r.anos, { ano, aoEscolher: Object.keys(r.todosAnos).length > 1 && escolherAno });
  if ($("placar").open) pintarGrafico();
}
async function carregarResumoDesfechos(box) {
  const corpo = box.querySelector("[data-desfecho-corpo]");
  if (!corpo || !atual) return;
  const n = vez;
  if (!desfechoCache) {
    corpo.innerHTML = '<p class="nota">Analisando ementas desta busca…</p>';
    try {
      const alvo = Math.min(40, atual.total);
      const amostra = mostrados.length >= alvo && mostrados.slice(0, alvo).every(Boolean) ? mostrados.slice(0, alvo) : await atual.pagina(0, alvo);
      if (n !== vez || !box.isConnected) return;
      desfechoCache = resumirDesfechos(amostra);
    } catch {
      if (n === vez && box.isConnected) corpo.innerHTML = '<p class="nota">Não foi possível analisar agora. Tente novamente.</p>';
      return;
    }
  }
  if (n !== vez || !box.isConnected) return;
  const { analisados, comVencedor, lados, motivos, efeitos } = desfechoCache;
  if (!lados.length && !motivos.length && !efeitos.length) {
    corpo.innerHTML = `<p class="nota">Nas primeiras ${num(analisados)} ementas desta busca não houve sinais suficientes de efeitos ou fundamentos recorrentes.</p>`;
    return;
  }
  const blocoLados = lados.length
    ? `<h3>Lado favorecido no recurso (estimativa)</h3><p class="nota">Identificado automaticamente em ${num(comVencedor)} de ${num(analisados)} acórdãos da amostra.</p><ul class="desfecho-lista">${lados.map((l) => `<li><span>${esc(l.rotulo)}</span><b>${num(l.n)} (${Math.round((100 * l.n) / comVencedor)}%)</b></li>`).join("")}</ul>`
    : "";
  const blocoMotivos = motivos.length
    ? `<h3>Fundamentos mencionados nas ementas</h3><ul class="desfecho-lista">${motivos.map((m) => `<li><span>${esc(m.nome)}</span><b>${num(m.n)}</b></li>`).join("")}</ul>`
    : "";
  const blocoEfeitos = efeitos.length ? `<h3>Efeitos expressos</h3><ul class="desfecho-lista">${efeitos.map(e => `<li><span>${esc(e.nome)}</span><b>${num(e.n)}</b></li>`).join("")}</ul>` : "";
  corpo.innerHTML = `${blocoEfeitos}${blocoLados}${blocoMotivos}<p class="nota">Leitura automática dos sinais explícitos na ementa nos primeiros ${num(analisados)} acórdãos desta busca; não mede a procedência dos pedidos nem substitui a leitura das decisões.</p>`;
}
async function carregarCamaras(box, por = camarasModo) {
  const tribunal = box.dataset.tribunal, corpo = box.querySelector("[data-camaras-corpo]");
  if (!tribunal || !corpo) return;
  camarasModo = por;
  for (const b of box.querySelectorAll("[data-camara-por]")) b.setAttribute("aria-pressed", b.dataset.camaraPor === por);
  const chave = `${tribunal}:${por}`, n = vez;
  if (!camarasCache.has(chave)) {
    corpo.innerHTML = '<p class="nota">Calculando comparação…</p>';
    try { camarasCache.set(chave, await calcularComparacaoCamaras(buscador, estado, tribunal, por)); }
    catch { if (n === vez) corpo.innerHTML = '<p class="nota">Não foi possível calcular agora. Tente novamente.</p>'; return; }
  }
  if (n !== vez || !box.isConnected) return;
  const dados = camarasCache.get(chave);
  corpo.innerHTML = htmlComparacaoCamaras(dados.linhas, { por, tribunal, ativos: estado.filtros[por] ?? [] });
}
let pintarGrafico = () => {}; $("placar").addEventListener("toggle", (e) => {
  if (e.target === $("placar") && e.target.open) pintarGrafico();
  if (e.target.matches?.("[data-desfecho]") && e.target.open) carregarResumoDesfechos(e.target);
  if (e.target.matches?.("[data-camaras]") && e.target.open) carregarCamaras(e.target);
}, true); // fechado, o gráfico não tem largura para medir
// Um ano inteiro escolhido no gráfico vira o filtro de data de 1º de janeiro a 31 de dezembro.
function anoEscolhido() { const { de, ate } = estado.filtros, a = de?.slice(0, 4); return de === `${a}-01-01` && ate === `${a}-12-31` ? a : ""; }
function escolherAno(a) { const { de, ate, ...f } = estado.filtros; estado.filtros = a ? { ...f, de: `${a}-01-01`, ate: `${a}-12-31` } : f; pesquisar(); }
// Primeiro o que o STF ou o STJ já fixou sobre isso, com as palavras oficiais; depois a porta para o tema pronto.
// O texto das teses abre ao toque: aberto, ele empurrava o primeiro acórdão para fora da tela do celular.
function desenharTema(r, n) {
  const t = temaDaPesquisa(estado.q, temas), resumo = (x) => (x.length > 260 ? x.slice(0, 240).replace(/\s+\S*$/, "") + "\u00a0…" : x);
  const caixa = (l) => { const slug = t?.slug ?? l[0]?.slug, tema = t ?? temas.find((x) => x.slug === slug);
    if (!tema) return $("temaPronto").replaceChildren();
    const url = paginaTema(esc(slug));
    if (!l.length) {
      $("temaPronto").innerHTML = `<a class="relacionado" href="${url}">Tema relacionado · ${esc(tema.titulo)}</a>`;
      return;
    }
    $("temaPronto").innerHTML = `<section class="tema-pronto"><details><summary><b>Súmulas e teses sobre isso</b><span>${esc(l.map((x) => x.nome).join(" e "))}</span></summary>${l.map((x) => `<h2>${esc(x.nome)}</h2><p>${esc(resumo(x.texto))}</p>`).join("")}</details><a href="${url}">Ver o tema completo</a></section>`;
  };
  caixa([]); return () => r.total && teses().then((l) => { const achou = tesesDaPesquisa(r.consulta.grupos, l); if (n === vez && achou.length) caixa(achou); }).catch(() => {}); // sem a lista de teses, fica só o tema
}
$("placar").addEventListener("click", (e) => {
  const modo = e.target.closest("[data-camara-por]");
  if (modo) { const box = modo.closest("[data-camaras]"); if (box) carregarCamaras(box, modo.dataset.camaraPor); return; }
  const item = e.target.closest("[data-camara-campo]");
  if (item) {
    const campo = item.dataset.camaraCampo;
    let nomes = []; try { nomes = JSON.parse(item.dataset.camaraNomes); } catch {}
    if (!nomes.length) return;
    const atuais = estado.filtros[campo] ?? [], ja = nomes.some((x) => atuais.includes(x));
    const { [campo]: _, ...resto } = estado.filtros;
    estado.filtros = ja ? resto : { ...resto, [campo]: nomes };
    pesquisar().then(() => $("total").focus({ preventScroll: true }));
    return;
  }
  const b = e.target.closest("[data-resultado]"); if (!b) return;
  const { resultado = [], ...f } = estado.filtros, k = b.dataset.resultado, novo = resultado.includes(k) ? resultado.filter((x) => x !== k) : [...resultado, k];
  estado.filtros = novo.length ? { ...f, resultado: novo } : f; pesquisar().then(() => $("placar").querySelector(`[data-resultado="${k}"]`)?.focus({ preventScroll: true }));
});

function desenharRelacionadas() {
  const l=pesquisasRelacionadas(estado.q,temas), caixa=$("pesquisasRelacionadas");
  caixa.innerHTML=l.length ? `<details><summary>Pesquisar também</summary><div class="refinos">${l.map(x=>`<button type="button" class="botao" data-refinar="${esc(x.q)}" title="${esc(x.q)}">${esc(x.titulo)}</button>`).join("")}</div><p class="nota">As sugestões iniciam outra pesquisa nos tribunais escolhidos, mantendo os filtros aplicados.</p></details>` : "";
}
$("pesquisasRelacionadas").addEventListener("click",e=>{
  const b=e.target.closest("[data-refinar]"); if(!b)return;
  fecharSugestoes(); estado.q=b.dataset.refinar; pesquisar(); $("q").focus({preventScroll:true});
});

const dialogPesquisa=$("dialogPesquisa"), seletorCaderno=$("pesquisaCaderno"), nomeCaderno=$("pesquisaNome");
function opcoesCaderno() {
  const cs=lerColecoes();
  seletorCaderno.innerHTML=cs.map(c=>`<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("")+'<option value="">+ Novo caderno</option>';
  seletorCaderno.value=cs[0]?.id ?? ""; mostrarNomeCaderno();
}
function mostrarNomeCaderno(){ $("pesquisaNovo").hidden=!!seletorCaderno.value; nomeCaderno.required=!seletorCaderno.value; }
seletorCaderno.onchange=mostrarNomeCaderno;
$("guardarPesquisa").onclick=()=>{
  if(!pesquisaAtual)return;
  $("pesquisaResumo").textContent=`${tituloPesquisa(pesquisaAtual)} · ${quantosAcordaos(pesquisaAtual.total)}`;
  $("pesquisaErro").hidden=true; nomeCaderno.value=""; opcoesCaderno(); dialogPesquisa.showModal();
};
$("formPesquisa").onsubmit=e=>{
  e.preventDefault(); if(!pesquisaAtual)return dialogPesquisa.close();
  let id=seletorCaderno.value;
  const erro=t=>{$("pesquisaErro").textContent=t;$("pesquisaErro").hidden=false;};
  if(!id){const r=salvarColecao(nomeCaderno.value); if(r.erro)return erro(r.erro); id=r.colecao.id; opcoesCaderno(); seletorCaderno.value=id; mostrarNomeCaderno();}
  const r=salvarPesquisa(id,pesquisaAtual); if(r.erro)return erro(r.erro);
  dialogPesquisa.close(); recado("Pesquisa guardada no caderno.");
};
dialogPesquisa.addEventListener("click",e=>{if(e.target===dialogPesquisa||e.target.closest("[data-fechar]"))dialogPesquisa.close();});

// ---------- lista
async function maisResultados(n = vez) {
  // Mostra o primeiro bloco pronto, sem esperar os demais; conserva a ordem das vagas.
  const r = atual, base = mostrados.length, docs = Array(Math.min(PAGINA, r.total - base)).fill(undefined);
  if (!docs.length) return;
  const pedidos = docs.map((_, i) => r.pagina(base + i, 1).then(([d]) => (docs[i] = d)));
  // Não deixar um bloco lento ou com erro segurar os demais. Mantém a ordem das vagas.
  await Promise.race([Promise.any(pedidos).catch(() => {}), new Promise(ok=>setTimeout(ok,350))]);
  if (n !== vez) return;
  const item = (d, i) => itemAcordao(d, destaques(d.ementa, r.consulta), i, { painel: true, comparar: comparacao.botao(d), consulta: r.consulta, filtrosLeg: estado.filtros }), trocar = (i, html) => { if (n !== vez) return; const vaga = $("lista").querySelector(`[data-vaga="${i}"]`); if (vaga) vaga.outerHTML = html; };
  docs.forEach((d, i) => { mostrados.push(d); if (!d) pedidos[i].then((x) => { if (n !== vez || !x) return; mostrados[base + i] = x; trocar(base + i, item(x, base + i)); leitor.atualizarNavegacao(); }, () => trocar(base + i, `<li class="vaga">Uma decisão não carregou. Atualize a página para tentar de novo.</li>`)); });
  $("lista").insertAdjacentHTML("beforeend", docs.map((d, i) => (d ? item(d, base + i) : `<li class="vaga" data-vaga="${base + i}">Uma decisão está demorando para chegar. Ela aparece aqui em instantes.</li>`)).join(""));
  $("mais").hidden = mostrados.length >= atual.total;
}
$("lista").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  if (b.dataset.a === "inteira") return leitor.abrir(b);
  atosDoAcordao(b, (i) => mostrados[i], (d) => destaques(d.ementa, atual.consulta));
});
$("mais").onclick = async () => { $("mais").disabled = true; try { await maisResultados(); } catch { recado("Não carregou. Toque de novo."); } $("mais").disabled = false; };

$("cortes").onclick = (e) => { const s = e.target.closest("[data-corte]")?.dataset.corte; if (s === undefined || s === (estado.filtros.tribunal?.[0] ?? "")) return;
  const { tribunal, ...f } = estado.filtros; estado.filtros = s ? { ...f, tribunal: [s] } : f; pesquisar().then(() => $("cortes").querySelector(`[data-corte="${s}"]`)?.focus({ preventScroll: true })); };
$("ordemSelect").onchange = () => {
  estado.ordem = $("ordemSelect").value; pesquisar().then(() => $("ordemSelect").focus({ preventScroll: true }));
};
function atualizarPainelRelacionado() {
  $("relacionadosPainel").hidden = !$("temaPronto").childElementCount && !$("pesquisasRelacionadas").childElementCount && $("cortes").hidden;
}
const obsRelacionados = new MutationObserver(atualizarPainelRelacionado);
obsRelacionados.observe($("temaPronto"), { childList: true });
obsRelacionados.observe($("pesquisasRelacionadas"), { childList: true });
obsRelacionados.observe($("cortes"), { attributes: true, attributeFilter: ["hidden"] });

// ---------- filtros
function desenharEscopoLegislativo() {
  const ids = estado.filtros.legislacao ?? [], temLei = ids.length > 0;
  $("escopoLegislativo").hidden = !temLei;
  $("rotuloEscopoLeg").textContent = ids.length > 1 ? (estado.filtros.legModo === "qualquer" ? "Qualquer dos dispositivos" : "Todos os dispositivos") : "Legislação selecionada";
  $("artigosAtivos").innerHTML = ids.map(id => botaoFiltro("legislacao", id, nomeDe("legislacao", id))).join("");
  $("q").placeholder = temLei ? "Refinar por assunto" : "Assunto, lei ou processo";
  $("q").setAttribute("aria-label", temLei ? "Refinar por assunto dentro da legislação selecionada" : "Assunto, lei, artigo ou número do processo");
  $("enviarBusca").querySelector("span").textContent = temLei ? "Filtrar" : "Buscar";
  $("enviarBusca").setAttribute("aria-label", temLei ? "Filtrar acórdãos por assunto" : "Buscar");
  $("porLei").textContent = temLei ? "Editar lei e artigo" : "Lei e artigo";
}
function botaoFiltro(k, x, t) {
  return `<button type="button" data-k="${esc(k)}" data-v="${esc(x)}" aria-label="Retirar filtro ${esc(t)}">${esc(t)} <span aria-hidden="true">✕</span></button>`;
}
function desenharAtivos() {
  const itens = [];
  const ano = anoEscolhido(); if (ano) itens.push(["ano", ano, ano]);
  for (const [k, v] of Object.entries(estado.filtros)) if (k !== "legModo" && k !== "legislacao" && (!ano || (k !== "de" && k !== "ate"))) for (const x of [v].flat()) itens.push([k, x, k === "de" ? `desde ${dataBr(x)}` : k === "ate" ? `até ${dataBr(x)}` : k === "tribunal" ? `Só ${x}` : nomeDe(k, x)]);
  $("ativos").innerHTML = itens.map(([k, x, t]) => botaoFiltro(k, x, t)).join("");
}
function retirarFiltroAtivo(e) {
  const b = e.target.closest("button[data-k]"); if (!b) return;
  if (b.dataset.k === "ano") return escolherAno("");
  const { k, v } = b.dataset, f = structuredClone(estado.filtros);
  if (Array.isArray(f[k])) { f[k] = f[k].filter((x) => x !== v); if (!f[k].length) delete f[k]; } else delete f[k];
  if ((f.legislacao?.length ?? 0) < 2) delete f.legModo;
  estado.filtros = f; pesquisar();
  if (k === "legislacao") $("q").focus({ preventScroll: true });
}
$("ativos").onclick = retirarFiltroAtivo;
$("artigosAtivos").onclick = retirarFiltroAtivo;
const renderFiltros = () => htmlFiltros(estado, atual.facetas, cobertura.tribunais, catalogoLeg);
function desenharFiltrosLaterais() {
  $("corpoFiltrosLaterais").innerHTML = renderFiltros();
  $("erroFiltrosLaterais").hidden = true;
  $("filtrosLaterais").hidden = false;
}
function aplicarFiltros(caixa, erro, modal = false) {
  const dados = lerFiltros($(caixa), estado, cobertura.tribunais);
  if (dados.erro) { $(erro).textContent = dados.erro; $(erro).hidden = false; return; }
  $(erro).hidden = true; estado.t = dados.t; estado.filtros = dados.filtros;
  desenharTribunais(); if (modal) $("filtros").close(); pesquisar().then(() => $("total").focus({ preventScroll: true }));
}
$("abrirFiltros").onclick = () => {
  carregarCatalogoLeg();
  $("corpoFiltros").innerHTML = renderFiltros(); $("erroFiltros").hidden = true; $("filtros").showModal();
};
$("aplicar").onclick = () => aplicarFiltros("corpoFiltros", "erroFiltros", true);
$("formFiltrosLaterais").onsubmit = e => { e.preventDefault(); aplicarFiltros("corpoFiltrosLaterais", "erroFiltrosLaterais"); };
function limparFiltros(modal = false) {
  estado.filtros = {}; if (modal) $("filtros").close(); pesquisar().then(() => $("total").focus({ preventScroll: true }));
}
$("limpar").onclick = () => limparFiltros(true);
$("limparLaterais").onclick = () => limparFiltros();
ligarBuscaFiltros($("corpoFiltrosLaterais"), () => catalogoLeg);
ligarBuscaFiltros($("corpoFiltros"), () => catalogoLeg);
document.addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  $("q").focus();
  $("q").select();
});
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });

// ---------- IA da própria pessoa
$("ia").onclick = async () => {
  const n = vez, b = $("ia"), nome = b.textContent; b.disabled = true; b.textContent = "Preparando…";
  try {
    const docs = await atual.pagina(0, NA_IA);
    if (n !== vez) return;
    const f = [estado.t.join(", "), ...Object.entries(estado.filtros).map(([k, v]) => (k === "legModo" ? "qualquer dos artigos selecionados" : k === "de" ? `desde ${dataBr(v)}` : k === "ate" ? `até ${dataBr(v)}` : [v].flat().map((x) => nomeDe(k, x)).join(", ")))].filter(Boolean).join("; ");
    $("maisAcoes").open = false;
    abrirIa(perguntaIa(tituloPesquisa(estado), f, docs, atual.total, atual.placar), `O texto pronto leva os primeiros ${docs.length} acórdãos da lista e uma pergunta que pede decisões a favor e contra e proíbe citar julgado fora da lista.`);
  } catch { if (n === vez) recado("Não carregou os acórdãos. Tente de novo."); }
  finally { b.disabled = false; b.textContent = nome; }
};

// ---------- assuntos acompanhados: a comparação roda aqui mesmo, quando a base muda
const onde = (t) => (t.length ? t : padroes(cobertura.tribunais));
const marcarAcompanhado = (sim) => { $("acompanhar").textContent = sim ? "Acompanhando" : "Acompanhar"; $("acompanhar").setAttribute("aria-pressed", sim); };
$("acompanhar").onclick = () => {
  if (acompanhado(estado)) { if (!largar(idDaPesquisa(estado))) return recado("Não foi possível salvar a alteração."); marcarAcompanhado(false); return recado("Você não acompanha mais este assunto."); }
  const t = onde(ondeBuscar()), desde = desdeQuando(), foi = acompanhar(estado, t, atual.marcas(desde), retratoDaBase(cobertura.tribunais, t), desde);
  if (foi === "ok") marcarAcompanhado(true);
  recado({ ok: "Pronto. Quando houver acórdão novo, ele aparece no início do site.", cheio: "Você já acompanha 10 assuntos. Pare um deles no início do site.", nao: "Seu navegador não deixou guardar." }[foi]);
};
function desenharAcompanhados() {
  const l = lerAcompanhados(); $("acompanhados").hidden = temBuscaAtiva() || !l.length;
  const detalhe = (a) => [a.t.join(", "), Object.keys(a.filtros).length ? "com filtros" : ""].filter(Boolean).join(", ");
  $("acompanhados").innerHTML = `<h2 class="secao">Você acompanha</h2><ul>${l.map((a, i) => `<li><a href="${esc(enderecoPesquisa(a))}" data-ver="${i}">${esc(tituloPesquisa(a))}</a>${detalhe(a) ? `<small>${esc(detalhe(a))}</small>` : ""}${a.novos && !a.visto ? `<span class="novo">${num(a.novos)} ${a.novos === 1 ? "novo" : "novos"}</span>` : `<small>Nada novo</small>`}<button class="ler" type="button" data-largar="${i}" aria-label="Parar de acompanhar ${esc(tituloPesquisa(a))}">Parar</button></li>`).join("")}</ul>`;
}
$("acompanhados").addEventListener("click", (e) => {
  const v = e.target.closest("[data-ver]"), p = e.target.closest("[data-largar]"), a = lerAcompanhados()[(v ?? p)?.dataset.ver ?? p?.dataset.largar]; if (!a) return;
  if (p) { if (!largar(a.id)) return recado("Não foi possível salvar a alteração."); desenharAcompanhados(); return recado("Você não acompanha mais este assunto."); }
  if (e.ctrlKey || e.metaKey) return; e.preventDefault();
  estado = { q: a.q, t: a.t, filtros: a.filtros, ordem: "relevancia" }; desenharTribunais(); pesquisar(); scrollTo(0, 0);
});
async function conferirAcompanhados() {
  for (const { id } of lerAcompanhados()) {
    const a = lerAcompanhados().find((x) => x.id === id); if (!a) continue;
    const mais = a.t.length ? [] : onde([]).filter((s) => !a.onde.includes(s)), todos = [...a.onde, ...mais], base = retratoDaBase(cobertura.tribunais, todos); if (a.base === base) continue;
    try { // sem todas as palavras, a pesquisa traz acórdãos parecidos: não contam como novos
      const r = await buscador.buscar(a.q, { tribunais: todos, filtros: a.filtros }), certo = !r.ampliada && !r.semTermo.length && !r.legislacaoAproximada;
      const deles = mais.length && certo ? (await buscador.buscar(a.q, { tribunais: mais, filtros: a.filtros })).marcas(a.desde) : [];
      atualizar(id, (x) => (certo ? conferir(mais.length ? incluirTribunais(x, mais, deles) : x, r.marcas(x.desde), base) : { ...x, base })); desenharAcompanhados();
    } catch { /* sem conexão: confere na próxima visita */ }
  }
}
// Últimas pesquisas: só na página inicial, sem as que já estão em "Você acompanha"
function desenharRecentes() {
  const tem = new Set(lerAcompanhados().map(idDaPesquisa)), l = lerHistorico().filter(p => !tem.has(idDaPesquisa(p)));
  $("recentes").hidden = temBuscaAtiva() || !l.length;
  $("recentes").innerHTML = `<details><summary>Pesquisas recentes</summary><div class="historico-lista">${l.map(p => `<a href="${esc(enderecoPesquisa(p))}"><b>${esc(tituloPesquisa(p))}</b><small>${esc([p.t.length ? p.t.join(", ") : p.escopo?.join(", "), p.filtros.de ? "desde " + dataBr(p.filtros.de) : "", p.filtros.ate ? "até " + dataBr(p.filtros.ate) : "", p.ordem === "citacoes" ? "Mais citados" : p.ordem === "recentes" ? "Mais recentes" : ""].filter(Boolean).join(" · "))}</small></a>`).join("")}<button class="botao texto" type="button">Apagar</button></div></details>`;
}
$("recentes").addEventListener("click", (e) => { if (e.target.closest("button")) { esquecerRecentes(); desenharRecentes(); recado("Últimas pesquisas apagadas."); } });
window.addEventListener("storage", desenharAcompanhados); // mudou em outra aba

// ---------- início
function irPara(q) { fecharSugestoes(); $("q").blur(); if (!q) { estado.filtros = {}; estado.ordem = "relevancia"; } estado.q = q; pesquisar(); }
// A minuta tem um lugar no histórico, sem nada escrito no endereço: o botão Voltar do celular funciona.
const minuta = ligarMinuta({ buscar: (q) => buscador.buscar(q, { tribunais: estado.t }), buscador, cobertura: () => cobertura, tribunaisSelecionados: () => estado.t, pesquisar: (q) => { irPara(q); scrollTo(0, 0); }, aoSair: () => { minuta.esquecer(); estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; pesquisar(); scrollTo(0, 0); } });
function verMinuta(texto, topicos) {
  estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; vez++; naTela = "";
  if (!history.state?.minuta) history.pushState({ minuta: true }, "", location.pathname);
  pesquisar(false); $("inicio").hidden = $("acompanhados").hidden = $("recentes").hidden = true; document.body.classList.add("com-busca"); minuta.abrir(texto, topicos); atualizarGuia(false); scrollTo(0, 0);
}
function verCitacoes(texto, citados) {
  estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; vez++; naTela = "";
  if (!history.state?.minuta) history.pushState({ minuta: true }, "", location.pathname);
  pesquisar(false); $("inicio").hidden = $("acompanhados").hidden = $("recentes").hidden = true; document.body.classList.add("com-busca"); minuta.abrirCitacoes(texto, citados); atualizarGuia(false); scrollTo(0, 0);
}
function verParecidas(texto) {
  estado = { q: "", t: estado.t, filtros: {}, ordem: "relevancia" }; vez++; naTela = "";
  if (!history.state?.minuta) history.pushState({ minuta: true }, "", location.pathname);
  pesquisar(false); $("inicio").hidden = $("acompanhados").hidden = $("recentes").hidden = true; document.body.classList.add("com-busca"); minuta.abrirParecidas(texto); atualizarGuia(false); scrollTo(0, 0);
}
const abrirTrecho = ligarTrecho({ temas: () => temas, verMinuta, verCitacoes, verParecidas, siglas: () => (cobertura?.tribunais ?? []).map((t) => t.sigla), pesquisar: (q) => irPara(q),
  carregar: assuntos,
  contar: (q) => buscador.buscar(q, { tribunais: estado.t }).then((r) => r.total) });
$("busca").addEventListener("submit", (e) => {
  e.preventDefault(); const q = $("q").value.trim();
  if (q.length <= 120 && artigoSemDiploma(q)) return abrirLei();
  if (!q && estado.filtros.legislacao?.length) { fecharSugestoes(); $("q").blur(); estado.q = ""; return pesquisar(); }
  if (ehTrecho(q)) { $("q").value = estado.q; fecharSugestoes(); abrirTrecho(q); } else irPara(q);
});
const dialogLei = $("dialogLei"), formLei = $("formLei");
const codigo = $("leiCodigo"), artigo = $("leiArtigo"), paragrafo = $("leiParagrafo"), inciso = $("leiInciso"), assunto = $("leiAssunto");
const leiLista = $("leiLista"), leiSugestoes = $("leiSugestoes");
let codigoEscolhido = "", opcoesLei = [], ativaLei = -1;
function fecharListaLei() {
  leiLista.hidden = true;
  codigo.setAttribute("aria-expanded", "false");
  codigo.removeAttribute("aria-activedescendant");
  ativaLei = -1;
}
function marcarLei(i) {
  ativaLei = i;
  for (const [n, el] of [...leiSugestoes.children].entries()) el.setAttribute("aria-selected", String(n === i));
  const el = leiSugestoes.children[i];
  if (el) {
    codigo.setAttribute("aria-activedescendant", el.id);
    el.scrollIntoView({ block: "nearest" });
  } else codigo.removeAttribute("aria-activedescendant");
}
function abrirListaLei() {
  opcoesLei = buscarDiplomas(codigoEscolhido ? "" : codigo.value);
  leiSugestoes.innerHTML = opcoesLei.map((d,i) => `<div role="option" id="leiOpcao${i}" data-lei-opcao="${i}" aria-selected="false"><b>${esc(rotuloDiploma(d))}</b>${d.lei && d.lei !== d.nome ? `<small>${esc(d.lei)}</small>` : ""}</div>`).join("");
  $("leiSemSugestoes").hidden = !!opcoesLei.length;
  leiLista.hidden = false;
  codigo.setAttribute("aria-expanded", "true");
  ativaLei = -1;
  codigo.removeAttribute("aria-activedescendant");
  leiSugestoes.scrollTop = 0;
}
function selecionarLei(d, avancar = false) {
  codigoEscolhido = d?.codigo ?? "";
  codigo.value = d ? rotuloDiploma(d) : "";
  fecharListaLei();
  atualizarLei();
  if (avancar) artigo.focus();
}
codigo.addEventListener("input", () => { codigoEscolhido = ""; abrirListaLei(); });
codigo.addEventListener("click", () => {
  if (codigoEscolhido) codigo.select();
  if (leiLista.hidden) abrirListaLei();
});
codigo.addEventListener("focus", () => { if (codigoEscolhido) codigo.select(); });
codigo.addEventListener("blur", () => {
  if (!codigoEscolhido) {
    const d = diplomaExato(codigo.value);
    if (d) return selecionarLei(d);
  }
  fecharListaLei(); atualizarLei();
});
codigo.addEventListener("keydown", e => {
  if (e.key === "Escape" && !leiLista.hidden) { e.preventDefault(); e.stopPropagation(); fecharListaLei(); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (leiLista.hidden) abrirListaLei();
    if (!opcoesLei.length) return;
    marcarLei(ativaLei < 0 ? (e.key === "ArrowDown" ? 0 : opcoesLei.length - 1) :
      (ativaLei + (e.key === "ArrowDown" ? 1 : opcoesLei.length - 1)) % opcoesLei.length);
  } else if (e.key === "Enter" && !leiLista.hidden) {
    e.preventDefault();
    const d = opcoesLei[ativaLei < 0 ? 0 : ativaLei];
    if (d) selecionarLei(d, true);
  }
});
leiSugestoes.addEventListener("mousedown", e => { if (e.target.closest("[data-lei-opcao]")) e.preventDefault(); });
leiSugestoes.addEventListener("click", e => {
  const el = e.target.closest("[data-lei-opcao]");
  if (el) selecionarLei(opcoesLei[Number(el.dataset.leiOpcao)], true);
});
dialogLei.addEventListener("close", fecharListaLei);
let escolhidasLei = [];
const modoLei = $("leiModo");
function atualizarLei() {
  const a = normalizarArtigo(artigo.value), p = normalizarParagrafo(paragrafo.value), i = incisoDaConsulta(inciso.value);
  const preenchido = Boolean(artigo.value.trim() || paragrafo.value.trim() || inciso.value.trim());
  const diploma = codigoEscolhido || diplomaExato(codigo.value)?.codigo;
  codigo.setCustomValidity((preenchido || codigo.value.trim()) && !diploma ? "Selecione uma legislação nas sugestões." : "");
  artigo.setCustomValidity(preenchido && !a ? "Informe um artigo, como 155 ou 24-A." : "");
  paragrafo.setCustomValidity(paragrafo.value.trim() && !p ? "Use o número do parágrafo ou a palavra único." : "");
  inciso.setCustomValidity(inciso.value.trim() && !i ? "Use um número, como 2, ou um algarismo romano, como II." : "");
  const erro = [codigo, artigo, paragrafo, inciso].find(c => c.validity.customError);
  const id = !erro && diploma && a ? montarIdLegislacao({ diploma, artigo: a, paragrafo: p, inciso: i }) : "";
  $("leiPrevia").textContent = erro ? erro.validationMessage : id ? formatarLegislacao(id) : escolhidasLei.length ? "Adicione outro artigo, se quiser." : "Escolha a lei e informe o artigo.";
  $("leiPrevia").classList.toggle("previa-valida", !!id);
  $("leiAdicionar").disabled = !id || escolhidasLei.includes(id);
  $("leiCombinar").hidden = new Set([...escolhidasLei, ...(id ? [id] : [])]).size < 2;
  $("leisEscolhidas").hidden = !escolhidasLei.length;
  $("leisEscolhidas").innerHTML = escolhidasLei.map(id => `<button type="button" data-retirar-lei="${esc(id)}" aria-label="Retirar ${esc(nomeDe("legislacao", id))}">${esc(nomeDe("legislacao", id))} ✕</button>`).join("");
  return { id, erro };
}
function abrirLei() {
  fecharSugestoes();
  const texto = $("q").value.trim(), { refs, textoRestante } = interpretarConsultaLegislacao(texto);
  const avulso = texto.length <= 120 && artigoSemDiploma(texto) || null;
  escolhidasLei = [...new Set([...(estado.filtros.legislacao ?? []), ...refs.map(r => r.id)])];
  selecionarLei(DIPLOMAS.find(d => d.codigo === avulso?.diploma));
  artigo.value = avulso?.artigo ?? "";
  paragrafo.value = avulso?.paragrafo === "PU" ? "único" : (avulso?.paragrafo ?? "").slice(1);
  inciso.value = avulso?.inciso ?? "";
  assunto.value = avulso ? "" : refs.length ? textoRestante : texto;
  modoLei.value = estado.filtros.legModo === "qualquer" ? "qualquer" : "todos";
  atualizarLei();
  dialogLei.showModal();
  (codigoEscolhido ? artigo : codigo).focus();
}
$("porLei").onclick = abrirLei;
formLei.oninput = atualizarLei;
$("leiAdicionar").onclick = () => {
  const { id } = atualizarLei();
  if (!id) return;
  escolhidasLei = [...new Set([...escolhidasLei, id])];
  artigo.value = paragrafo.value = inciso.value = "";
  atualizarLei();
  artigo.focus();
};
$("leisEscolhidas").onclick = e => {
  const b = e.target.closest("[data-retirar-lei]");
  if (!b) return;
  escolhidasLei = escolhidasLei.filter(id => id !== b.dataset.retirarLei);
  atualizarLei(); codigo.focus();
};
formLei.onsubmit = e => {
  e.preventDefault();
  const { id, erro } = atualizarLei();
  if (erro || !formLei.reportValidity()) return;
  const ids = [...new Set([...escolhidasLei, ...(id ? [id] : [])])];
  if (!ids.length) return artigo.focus();
  estado.q = assunto.value.trim();
  estado.filtros = { ...estado.filtros, legislacao: ids };
  if (ids.length > 1 && modoLei.value === "qualquer") estado.filtros.legModo = "qualquer";
  else delete estado.filtros.legModo;
  dialogLei.close();
  pesquisar();
};
$("q").addEventListener("input", () => {
  if (!catalogoLeg && /^(?:cp|cc|cf|cdc|clt|eca|art|lei)|(?:inciso|§|\b[a-z]{2,5}\s+\d)/i.test($("q").value.trim()))
    carregarCatalogoLeg().then(() => fecharSugestoes.atualizar?.());
});
$("corpoFiltrosLaterais").addEventListener("focusin", e => {
  if (e.target.matches("[data-leg-busca]")) carregarCatalogoLeg();
});
// Onde pesquisar: a escolha só vale quando a janela fecha, para não pesquisar a cada toque.
let antesDaEscolha = "";
const mudouOnde = () => { $("ondeTexto").textContent = nomeDaEscolha(cobertura.tribunais, estado.t); };
$("onde").addEventListener("toggle", () => {
  if ($("onde").open) { antesDaEscolha = estado.t.join(); return; }
  desenharTribunais(); if (estado.t.join() === antesDaEscolha) return;
  delete estado.filtros.tribunal; // mudou onde procurar: volta a mostrar todos
  if (temBuscaAtiva()) pesquisar(); else if (minuta.aberta()) minuta.refazer();
});
$("tribunais").addEventListener("change", () => {
  const l = [...$("tribunais").querySelectorAll("input:checked")].map((c) => c.value), p = padroes(cobertura.tribunais);
  estado.t = l.join() === p.join() ? [] : l; mudouOnde();
});
$("ondePronto").onclick = () => { $("onde").open = false; $("onde").firstElementChild.focus(); };
document.addEventListener("click", (e) => { if ($("onde").open && !$("onde").contains(e.target)) $("onde").open = false; });
$("onde").addEventListener("keydown", (e) => { if (e.key === "Escape" && $("onde").open) { e.preventDefault(); $("ondePronto").click(); } });
document.addEventListener("click", (e) => { const t = e.target.closest("[data-incluir]")?.dataset.incluir; if (!t) return;
  estado.t = [...(estado.t.length ? estado.t : padroes(cobertura.tribunais)), ...t.split(" ")]; desenharTribunais(); pesquisar(); });
function desenharTribunais() { $("tribunais").innerHTML = listaTribunais(cobertura.tribunais, estado.t); mudouOnde(); }
window.addEventListener("popstate", (e) => {
  estado = lerEndereco(); if (cobertura) desenharTribunais(); pesquisar(false, e.state?.posPesquisa);
  if (e.state?.minuta && minuta.tem()) { minuta.mostrar(true); $("inicio").hidden = $("acompanhados").hidden = $("recentes").hidden = true; document.body.classList.add("com-busca"); atualizarGuia(false); }
});

(async () => {
  estado = lerEndereco(); $("inicio").hidden = temBuscaAtiva();
  const lendoTemas = lerJson("entendimentos/indice.json").then((x) => Array.isArray(x.temas) ? x.temas : []).catch(() => []);
  try {
    cobertura = await buscador.cobertura();
  } catch { falhouCobertura = true; $("carregando").hidden = true; aviso("<p>Não foi possível carregar a base. Confira sua conexão e recarregue a página.</p>", true); return; }
  desenharTribunais(); $("onde").hidden = cobertura.tribunais.length < 2;
  if (!minuta.aberta()) {
    if (temBuscaAtiva()) pesquisar(false, history.state?.posPesquisa);
    else conferirAcompanhados();
  }
  // Falhas ou lentidão no catálogo não devem bloquear as consultas.
  temas = await lendoTemas;
  fecharSugestoes = ligarSugestoes($("q"), $("sugestoes"), () => temas, irPara, {
    catalogoLeg: () => catalogoLeg,
    aoEscolherLeg: (id) => {
      $("q").blur();
      estado.filtros = { ...estado.filtros, legislacao: [...new Set([...(estado.filtros.legislacao ?? []), id])] };
      estado.q = "";
      pesquisar();
    },
  });
  const ts = cobertura.tribunais;
  $("numerosBase").innerHTML = htmlNumeros(ts);
  if (temas.length || !$("inicio").childElementCount) $("inicio").innerHTML = htmlInicio(temas);
  if (!minuta.aberta()) {
    desenharAcompanhados(); desenharRecentes(); atualizarGuia(!temBuscaAtiva());
    if (temas.length && pesquisaAtual && atual) { desenharRelacionadas(); desenharTema(atual, vez)(); }
  }
})();

const maisAcoes = $("maisAcoes");
maisAcoes.addEventListener("click", e => {
  if (e.target.closest("button:not(.ajuda-icone):not(#ia)")) maisAcoes.open = false;
});
document.addEventListener("click", e => { if (maisAcoes.open && !maisAcoes.contains(e.target)) maisAcoes.open = false; });
maisAcoes.addEventListener("keydown", e => { if (e.key === "Escape" && maisAcoes.open) { e.preventDefault(); maisAcoes.open = false; maisAcoes.querySelector("summary").focus(); } });

if (location.hash === "#lei" || location.hash === "#minuta") {
  const alvo = location.hash === "#lei" ? "porLei" : "abrirTrecho";
  history.replaceState(history.state, "", location.pathname + location.search);
  $(alvo).click();
}
