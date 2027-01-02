import { atosDoAcordao, recado, $ } from "./pecas.js";
import { decisaoAberta, htmlResumo } from "./decisao.js"; import { resumosDaDecisao } from "./resumo-decisao.js";
import { htmlSecaoRelacionadaVazia, carregarJurisprudenciaRelacionada, trocarLado } from "./relacionados.js";

// O painel usa os mesmos documentos e ações da lista; carrega jurisprudência relacionada sob demanda.
export function ligarLeitor(documentos, marcasDe, { buscador = null, tribunais = () => [], compararDe = () => "", aoComparar = () => {}, consultaDe = () => ({}) } = {}) {
  const janela = $("leitorAcordao"), corpo = $("corpoLeitor"), anterior = $("anteriorLeitor"), proximo = $("proximoLeitor");
  let indice = -1, origem = null, pilha = [], docExtra = null, recAtuais = [], cargaVez = 0;

  const docAtual = () => docExtra ?? documentos()[indice];
  const vizinho = passo => {
    const docs = documentos();
    for (let i = indice + passo; i >= 0 && i < docs.length; i += passo) if (docs[i]) return i;
    return -1;
  };
  function desenhar() {
    const d = docAtual(); if (!d) return;
    recAtuais = [];
    const voltar = pilha.length ? `<div class="leitor-voltar"><button type="button" class="botao leve" data-voltar-leitor>← Voltar ao acórdão anterior</button></div>` : "";
    const marcas = docExtra ? [] : marcasDe(d);
    const idItem = docExtra ? "extra" : indice;
    corpo.innerHTML = `${voltar}${decisaoAberta(d, marcas, idItem, { comparar: compararDe(d), depois: htmlSecaoRelacionadaVazia(), ...(docExtra ? {} : consultaDe()) })}`;
    const resumo = corpo.querySelector(".decisao-resumo");
    resumosDaDecisao(d.uid).then((l) => { if (resumo.isConnected && l.length) { resumo.innerHTML = htmlResumo(l); resumo.hidden = false; } });
    atualizarNavegacao();
    corpo.scrollTop = 0;
  }
  // A lista pode receber mais decisões enquanto a ementa está aberta.
  // Atualiza apenas a navegação para preservar a seleção e a posição de leitura.
  function atualizarNavegacao() {
    if (indice < 0 && !docExtra) return;
    if (docExtra) {
      $("posicaoLeitor").textContent = "Decisão relacionada";
      anterior.disabled = true; proximo.disabled = true;
      return;
    }
    const docs = documentos(), carregados = docs.filter(Boolean).length;
    $("posicaoLeitor").textContent = `Acórdão ${indice + 1} de ${docs.length}` +
      (carregados < docs.length ? ` · ${carregados} disponíveis` : "");
    anterior.disabled = vizinho(-1) < 0; proximo.disabled = vizinho(1) < 0;
  }
  function navegar(passo) {
    if (docExtra) return;
    const i = vizinho(passo); if (i < 0) return;
    indice = i; pilha = []; desenhar(); corpo.focus({ preventScroll: true });
  }
  function abrirRelacionado(novoDoc) {
    if (!novoDoc) return;
    const atual = docAtual();
    if (atual) pilha.push({ indice, docExtra });
    docExtra = novoDoc;
    desenhar();
    corpo.focus({ preventScroll: true });
  }
  anterior.onclick = () => navegar(-1); proximo.onclick = () => navegar(1);
  corpo.addEventListener("toggle", async (e) => {
    const box = e.target;
    if (!box.matches?.("[data-jur-relacionada]") || !box.open || box.dataset.carregado) return;
    const d = docAtual();
    if (!d) return;
    const alvo = box.querySelector("[data-jur-rel-corpo]");
    if (!alvo) return;
    const vez = ++cargaVez;
    box.dataset.carregado = "1";
    alvo.innerHTML = '<p class="nota">Procurando decisões parecidas e citadas…</p>';
    try {
      const res = await carregarJurisprudenciaRelacionada(d, buscador, { tribunais: tribunais() });
      if (vez !== cargaVez || !alvo.isConnected) return;
      recAtuais = res.recomendadas;
      alvo.innerHTML = res.html;
    } catch {
      if (vez === cargaVez && alvo.isConnected) {
        delete box.dataset.carregado;
        alvo.innerHTML = '<p class="nota">Não foi possível carregar agora. Feche e abra novamente.</p>';
      }
    }
  }, true);
  corpo.addEventListener("click", async (e) => {
    if (trocarLado(e)) return;
    if (e.target.closest("[data-voltar-leitor]")) {
      const ant = pilha.pop();
      if (!ant) return;
      indice = ant.indice; docExtra = ant.docExtra;
      desenhar(); corpo.focus({ preventScroll: true });
      return;
    }
    const btnRec = e.target.closest("[data-abrir-rec]");
    if (btnRec) {
      const item = recAtuais[Number(btnRec.dataset.abrirRec)];
      if (item?.doc) abrirRelacionado(item.doc);
      return;
    }
    const btnRel = e.target.closest("[data-abrir-rel]");
    if (btnRel && buscador) {
      const [parte, dStr] = btnRel.dataset.abrirRel.split(":");
      btnRel.disabled = true;
      try {
        const novo = await buscador.abrirDecisao(parte, Number(dStr), btnRel.dataset.uidRel);
        if (!btnRel.isConnected || !janela.open) return;
        if (novo) abrirRelacionado(novo);
        else recado("Não foi possível abrir esta decisão.");
      } catch {
        recado("Não foi possível carregar a decisão agora.");
      } finally {
        if (btnRel.isConnected) btnRel.disabled = false;
      }
      return;
    }
    const bComparar = e.target.closest("[data-comparar]");
    if (bComparar) { aoComparar(docAtual()); return; }
    const b = e.target.closest("button[data-a]");
    if (b) atosDoAcordao(b, (i) => (i === "extra" ? docExtra : documentos()[i]), (d) => (docExtra ? [] : marcasDe(d)));
  });
  janela.addEventListener("keydown", (e) => {
    if (!janela.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const alvo = e.target;
    if (alvo?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); navegar(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); navegar(1); }
    else if (e.key === "g" || e.key === "G") {
      const b = corpo.querySelector('button[data-a="guardar"]');
      if (b) { e.preventDefault(); b.click(); }
    } else if (e.key === "c" || e.key === "C") {
      if (globalThis.getSelection?.()?.toString()) return;
      const b = corpo.querySelector('button[data-a="citar"]');
      if (b) { e.preventDefault(); b.click(); }
    }
  });
  janela.addEventListener("close", () => {
    if (origem?.isConnected) { origem.setAttribute("aria-expanded", "false"); origem.focus({ preventScroll: true }); }
    origem = null; indice = -1; pilha = []; docExtra = null; recAtuais = []; corpo.replaceChildren(); $("recadoLeitor").hidden = true;
  });
  return {
    atualizarNavegacao,
    abrir(botao) {
      const i = Number(botao.closest("li").dataset.i); if (!documentos()[i]) return;
      origem = botao; indice = i; pilha = []; docExtra = null; desenhar(); origem.setAttribute("aria-expanded", "true"); janela.showModal(); corpo.focus({ preventScroll: true });
    },
    fechar() { if (janela.open) janela.close(); }
  };
}
