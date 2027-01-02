// Resultado da minuta colada: uma pasta por tópico, com os assuntos achados, os números e os acórdãos.
// A minuta fica só na memória desta página: não é enviada, não entra no endereço e some ao recarregar.
import { destaques } from "./nucleo/busca.js";
import { esconderDados } from "./peca.js";
import { extrairJulgadosCitados, conferirJulgados } from "./conferir-citacoes.js";
import { $, copiar, recado, itemAcordao, atosDoAcordao, faixa, chavesDe, porCento } from "./pecas.js";
import { esc, num, paginaTema, perguntaMinuta } from "./formatar.js";
import { RESULTADOS } from "./config.js";
import { LADOS } from "./relacionados.js";

const POUCOS = 30, VEZ = 3, NA_IA = 4; // com menos que POUCOS acórdãos, não soma outro assunto sozinho

export function ligarMinuta({ buscar, buscador, cobertura, tribunaisSelecionados = () => [], pesquisar, aoSair }) {
  const tela = $("minuta");
  let minuta = "", topicos = [], citadosDocs = [], rodada = 0, soParecidas = false; // citadosDocs: os acórdãos dos cartões que não são de tópico
  const opcoes = (t) => [...t.assuntos.map((x) => ({ rotulo: x, q: x })), ...t.citacoes];
  const consulta = (t) => opcoes(t).filter((o) => t.usa.has(o.q)).map((o) => o.q).join(" ");

  // começa pelo assunto principal e soma os seguintes enquanto ainda houver acórdãos bastantes
  async function escolher(t) {
    t.usa = new Set(); t.r = null;
    for (const o of opcoes(t).slice(0, 4)) {
      if (t.usa.size === 3) break;
      t.usa.add(o.q); const r = await buscar(consulta(t));
      if (r.total && (!t.r || (r.total >= POUCOS && !r.ampliada))) t.r = r; else t.usa.delete(o.q);
    }
  }
  async function encher(t, quantos = VEZ) {
    const novos = t.r?.total ? await t.r.pagina(t.docs.length, quantos) : []; t.docs.push(...novos); return novos;
  }
  const itens = (t, docs, de) => docs.map((d, i) => itemAcordao(d, destaques(d.ementa, t.r.consulta), de + i, { tam: 240, consulta: t.r.consulta })).join("");
  const resumo = (t) => { if (!t.r) return "Procurando…"; const { total, placar } = t.r; if (!total) return "Nenhum acórdão com tudo isso"; const [k] = chavesDe(placar).sort((a, b) => placar[b] - placar[a]);
    return `${num(total)} ${total === 1 ? "acórdão" : "acórdãos"}${total === 1 ? `, que ${RESULTADOS[k].placar[0]}` : `, ${porCento(placar[k], total)} ${RESULTADOS[k].placar[1]}`}`; };
  function dentro(t, i) {
    const q = consulta(t);
    return `<p class="rotulo" id="rot${i}">Assuntos usados na pesquisa</p><div class="assuntos" role="group" aria-labelledby="rot${i}">${opcoes(t).map((o) => `<button type="button" data-q="${esc(o.q)}" aria-pressed="${t.usa.has(o.q)}">${esc(o.rotulo)}</button>`).join("")}</div>` +
      t.prontos.map((p) => `<a class="tema-pronto" target="_blank" href="${paginaTema(esc(p.slug))}"><b>${esc(p.titulo)}</b><span>Já há um tema pronto, com resumo e súmulas. <u>Ver o tema</u></span></a>`).join("") +
      (t.r?.total ? `${faixa(t.r.placar)}<ol class="lista">${itens(t, t.docs, 0)}</ol><div class="linha-botoes">${t.docs.length < t.r.total ? `<button class="botao" type="button" data-mais>Mostrar mais ${VEZ}</button>` : ""}<button class="botao leve" type="button" data-pesquisar>Filtrar na pesquisa</button></div>` :
        `<p>${q ? "Nenhum acórdão da base trata de tudo isso junto. Desmarque um dos assuntos." : "Marque ao menos um assunto."}</p>`);
  }
  function pintar(i) {
    const t = topicos[i], caixa = tela.querySelector(`[data-topico="${i}"]`); if (!caixa) return;
    caixa.querySelector("summary small").textContent = resumo(t); caixa.querySelector(".dentro").innerHTML = t.r ? dentro(t, i) : "";
  }
  const rotuloSituacao = {
    encontrado: ["Encontrado na base", "citacao-ok"],
    fora_da_base: ["Tribunal fora da base", "citacao-fora"],
    nao_encontrado: ["Não encontrado na base", "citacao-alerta"],
    erro: ["Falha ao consultar", "citacao-fora"],
  };
  function htmlResultadoCitacoes(lista) {
    citadosDocs = [];
    const encontrados = lista.filter((x) => x.situacao === "encontrado").length;
    const naoAchados = lista.filter((x) => x.situacao === "nao_encontrado").length;
    const fora = lista.filter((x) => x.situacao === "fora_da_base").length;
    const resumoLinha = [
      `${encontrados} ${encontrados === 1 ? "encontrado" : "encontrados"}`,
      `${naoAchados} ${naoAchados === 1 ? "não encontrado" : "não encontrados"}`,
      ...(fora ? [`${fora} de ${fora === 1 ? "tribunal fora" : "tribunais fora"} da base`] : [])
    ].join(" · ");
    const cartoes = lista.map((item) => {
      const [textoSit, classe] = rotuloSituacao[item.situacao] ?? ["Não conferido", "citacao-fora"];
      let detalhe = "";
      if (item.situacao === "encontrado") {
        const inicio = citadosDocs.length;
        citadosDocs.push(...item.docs);
        detalhe = `<ol class="lista">${item.docs.map((d, j) => itemAcordao(d, [], inicio + j, { tam: 260 })).join("")}</ol>`;
      } else if (item.situacao === "fora_da_base") {
        detalhe = `<p class="nota">O número indica um tribunal que ainda não está na base do Ementário. Confira diretamente no site desse tribunal.</p>`;
      } else if (item.situacao === "nao_encontrado") {
        detalhe = `<p class="nota">Não apareceu nos acórdãos da base. Pode ser anterior aos últimos 5 anos, decisão monocrática, processo em segredo, outro tribunal ou citação incorreta — confira no site oficial.</p>`;
      } else {
        detalhe = `<p class="nota">A consulta falhou por instabilidade na conexão. Tente novamente.</p>`;
      }
      return `<article class="citacao-verificada ${classe}" data-citacao-box>
        <div class="citacao-topo"><h3>${esc(item.rotulo)}</h3><span class="selo-citacao">${esc(textoSit)}</span></div>
        ${item.trecho ? `<p class="nota citacao-trecho">“…${esc(item.trecho)}…”</p>` : ""}
        ${detalhe}
      </article>`;
    }).join("");
    return `<p class="citacao-resumo"><b>${esc(resumoLinha)}</b></p><div class="lista-citacoes">${cartoes}</div>`;
  }
  async function rodarConferencia(destino, listaCitados, n) {
    destino.innerHTML = `<p class="nota" role="status">Conferindo 0 de ${listaCitados.length}…</p>`;
    const resultados = await conferirJulgados(listaCitados, {
      buscador,
      cobertura: cobertura?.(),
      tribunaisSelecionados: tribunaisSelecionados(),
      aoAvancar: (feito, total) => {
        if (n !== rodada) return;
        const p = destino.querySelector("p[role=status]");
        if (p) p.textContent = `Conferindo ${feito} de ${total} julgados…`;
      },
    });
    if (n !== rodada) return;
    destino.innerHTML = htmlResultadoCitacoes(resultados);
  }
  // Decisões parecidas com o texto colado: a comparação é feita aqui no aparelho, com o índice público
  async function abrirParecidas(texto) {
    const n = ++rodada; minuta = texto; topicos = []; citadosDocs = []; soParecidas = true;
    tela.innerHTML = `<div class="linha-titulo"><h2 class="secao">Decisões parecidas com o seu texto</h2><button class="botao leve" type="button" data-sair>Fechar</button></div>
      <div class="aviso"><p><b>O site compara palavras, artigos e súmulas. Ele não entende a sua tese.</b> O resultado é o do recurso, não de quem ganhou a causa. Leia cada decisão antes de citar.</p><p>O texto continua só no seu aparelho e some quando você fecha ou recarrega a página.</p></div>
      <div id="corpoParecidas"><p class="nota" role="status">Procurando decisões parecidas…</p></div>`;
    mostrar(true);
    try {
      const { decisoesParecidas } = await import("./nucleo/recomendacoes.js"), r = await decisoesParecidas({ ementa: texto }, buscador, { limite: 5, tribunais: tribunaisSelecionados() });
      if (n !== rodada) return;
      citadosDocs = LADOS.flatMap(([k]) => r[k].map((x) => x.doc)); let i = 0;
      $("corpoParecidas").innerHTML = !citadosDocs.length ? '<p class="nota">Nada parecido o bastante. Cole um trecho maior, com os fatos e o pedido, ou escolha outros tribunais.</p>' :
        LADOS.filter(([k]) => k !== "outros" || r[k].length).map(([k, nome]) => `<section data-citacao-box><h3>${nome}</h3>${r[k].length ? `<ol class="lista">${r[k].map((x) => itemAcordao(x.doc, [], i++, { tam: 260, nota: x.motivos.length ? `<p class="jur-rel-motivos">Em comum: ${esc(x.motivos.join(" · "))}</p>` : "" })).join("")}</ol>` : '<p class="nota">Nenhuma parecida o bastante deste lado.</p>'}</section>`).join("");
    } catch (e) { if (n !== rodada) return; console.error(e); $("corpoParecidas").innerHTML = '<p class="nota">Não carregou agora. Confira a conexão e tente de novo.</p>'; }
  }
  async function abrirCitacoes(texto, listaCitados) {
    const n = ++rodada; soParecidas = false; minuta = texto; topicos = []; citadosDocs = [];
    const cob = cobertura?.();
    const citados = listaCitados?.length ? listaCitados : extrairJulgadosCitados(texto, (cob?.tribunais ?? []).map((t) => t.sigla));
    tela.innerHTML = `<div class="linha-titulo"><h2 class="secao">Conferência de julgados citados</h2><button class="botao leve" type="button" data-sair>Fechar</button></div>
      <div class="aviso"><p><b>Conferência contra a base do Ementário.</b> A base reúne acórdãos públicos dos últimos 5 anos nos tribunais cobertos. Não encontrar aqui não prova por si só que o processo não existe: confira sempre no portal oficial do tribunal.</p></div>
      <div id="corpoConferencia">${citados.length ? "" : '<p class="nota">Nenhum número de processo ou recurso foi reconhecido no texto.</p>'}</div>`;
    mostrar(true);
    if (!citados.length) return;
    await rodarConferencia($("corpoConferencia"), citados, n);
  }
  async function abrir(texto, escolhidos) {
    const n = ++rodada; soParecidas = false; minuta = texto; topicos = escolhidos.map((t) => ({ ...t, usa: new Set(), docs: [], r: null, vez: 0 })); citadosDocs = [];
    const cob = cobertura?.(), citados = extrairJulgadosCitados(texto, (cob?.tribunais ?? []).map((t) => t.sigla));
    const blocoCitados = citados.length ? `<details class="topico" data-conferir-bloco><summary><b>Conferir ${citados.length} ${citados.length === 1 ? "julgado citado" : "julgados citados"} na minuta</b><small>Verifique na base</small></summary><div class="dentro" id="corpoConferenciaInline"><button class="botao cheio" type="button" data-rodar-conferencia>Conferir agora</button></div></details>` : "";
    tela.innerHTML = `<div class="linha-titulo"><h2 class="secao">${topicos.length === 1 ? "1 tópico da sua minuta" : `${topicos.length} tópicos da sua minuta`}</h2><button class="botao leve" type="button" data-sair>Fechar a minuta</button></div>
      <div class="aviso"><p><b>O site acha por palavras. Ele não entende a sua tese.</b> Os números mostram se o recurso foi aceito ou negado, não se a decisão ajuda o seu lado. Leia cada decisão antes de citar.</p><p>A minuta continua só no seu aparelho e some quando você fecha ou recarrega a página.</p></div>
      ${blocoCitados}
      ${topicos.map((t, i) => `<details class="topico" data-topico="${i}" ${i ? "" : "open"}><summary><b>${esc(t.titulo)}</b><small>Procurando…</small></summary><div class="dentro"></div></details>`).join("")}
      <div class="levar"><h3>Levar para a minha IA</h3><p>Junta a minuta e os acórdãos de cada tópico em um texto só, para você colar na IA que usa.</p><button class="botao cheio" type="button" data-ia>Preparar o texto</button></div>`;
    mostrar(true);
    try { for (const [i, t] of topicos.entries()) { await escolher(t); if (n !== rodada) return; await encher(t); if (n !== rodada) return; t.r ??= { total: 0, placar: {} }; pintar(i); } }
    catch (e) { if (n !== rodada) return; console.error(e); recado("Não carregou os acórdãos. Confira a conexão e tente de novo."); }
  }
  function mostrar(sim) { tela.hidden = !sim; document.body.classList.toggle("com-minuta", sim); }

  tela.addEventListener("click", async (e) => {
    if (e.target.closest("[data-sair]")) return aoSair();
    if (e.target.closest("[data-ia]")) return levar();
    if (e.target.closest("[data-rodar-conferencia]")) {
      const cob = cobertura?.(), citados = extrairJulgadosCitados(minuta, (cob?.tribunais ?? []).map((t) => t.sigla));
      const dest = $("corpoConferenciaInline");
      if (dest && citados.length) await rodarConferencia(dest, citados, rodada);
      return;
    }
    const citBox = e.target.closest("[data-citacao-box]");
    if (citBox) {
      const b = e.target.closest("button[data-a]");
      if (b) return atosDoAcordao(b, (i) => citadosDocs[i], () => []);
      return;
    }
    const caixa = e.target.closest("[data-topico]"); if (!caixa) return;
    const i = +caixa.dataset.topico, t = topicos[i], b = e.target.closest("button"); if (!b) return;
    if ("pesquisar" in b.dataset) return pesquisar(consulta(t)); // na mesma página: o botão Voltar traz a minuta de novo
    if (b.dataset.a) return atosDoAcordao(b, (i) => t.docs[i], (d) => destaques(d.ementa, t.r.consulta));
    try {
      if ("mais" in b.dataset) { b.disabled = true; const de = t.docs.length, novos = await encher(t); caixa.querySelector(".lista").insertAdjacentHTML("beforeend", itens(t, novos, de)); b.disabled = false; if (t.docs.length >= t.r.total) b.remove(); return; }
      if (b.dataset.q) {
        const q = b.dataset.q, n = ++t.vez; if (t.usa.has(q)) t.usa.delete(q); else t.usa.add(q); b.setAttribute("aria-pressed", t.usa.has(q));
        const c = consulta(t), r = c ? await buscar(c) : { total: 0, placar: {} }; if (n !== t.vez) return;
        t.r = r; t.docs = []; await encher(t); if (n !== t.vez) return;
        pintar(i); [...caixa.querySelectorAll("[data-q]")].find((x) => x.dataset.q === q)?.focus({ preventScroll: true });
      }
    } catch { b.disabled = false; recado("Não carregou. Toque de novo."); }
  });

  // ---------- IA da própria pessoa: ela vê e corrige a minuta antes de copiar
  async function levar() {
    const { texto, n } = esconderDados(minuta), lista = topicos.filter((t) => t.docs.length);
    if (!lista.length) return recado("Espere aparecerem os acórdãos.");
    $("corpoIa").innerHTML = `<div class="aviso atencao"><p><b>Antes de copiar, tire nomes e dados do processo.</b> ${n ? `Já trocamos ${n === 1 ? "1 dado" : `${num(n)} dados`} com número, como CPF, telefone e processo.` : "Procuramos CPF, telefone e número de processo e não achamos."} Nomes e endereços você precisa apagar.</p></div>
      <label class="rotulo" for="minutaIa">Sua minuta, que você pode corrigir aqui</label><textarea id="minutaIa" class="campo" rows="9" autocomplete="off" spellcheck="false">${esc(texto)}</textarea>
      <label class="confere"><input type="checkbox" id="confereIa"><span>Conferi: não há nomes nem dados do processo</span></label>
      <p><button class="botao cheio" type="button" id="copiarIa" disabled>Copiar minuta e acórdãos</button></p>
      <p class="nota">Este site não envia nada. Ao colar, o texto vai para a empresa da IA que você usa. A IA pode errar: confira cada decisão no link oficial.</p>
      <div class="linha-botoes"><a class="botao leve" href="https://chatgpt.com/" target="_blank" rel="noopener">Abrir ChatGPT</a><a class="botao leve" href="https://claude.ai/new" target="_blank" rel="noopener">Abrir Claude</a><a class="botao leve" href="https://gemini.google.com/app" target="_blank" rel="noopener">Abrir Gemini</a></div>`;
    $("confereIa").onchange = () => ($("copiarIa").disabled = !$("confereIa").checked);
    $("minutaIa").oninput = () => { $("confereIa").checked = false; $("copiarIa").disabled = true; };
    $("copiarIa").onclick = () => copiar(perguntaMinuta($("minutaIa").value, lista.map((t) => ({ titulo: t.titulo, assuntos: opcoes(t).filter((o) => t.usa.has(o.q)).map((o) => o.rotulo), total: t.r.total, placar: t.r.placar, docs: t.docs.slice(0, NA_IA) }))), "Copiado. Agora cole na sua IA.");
    $("folhaIa").showModal();
  }
  return { abrir, abrirCitacoes, abrirParecidas, mostrar, aberta: () => !tela.hidden, refazer: () => (soParecidas ? abrirParecidas(minuta) : topicos.length ? abrir(minuta, topicos) : abrirCitacoes(minuta)), tem: () => !!topicos.length || !!minuta, esquecer: () => { rodada++; soParecidas = false; minuta = ""; topicos = []; citadosDocs = []; tela.replaceChildren(); mostrar(false); } };
}
