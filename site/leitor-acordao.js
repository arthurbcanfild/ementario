import { itemAcordao, atosDoAcordao, $ } from "./pecas.js";

// O painel usa os mesmos documentos e ações da lista; não faz outra busca.
export function ligarLeitor(documentos, marcasDe) {
  const janela = $("leitorAcordao"), corpo = $("corpoLeitor"), anterior = $("anteriorLeitor"), proximo = $("proximoLeitor");
  let indice = -1, origem = null;
  const vizinho = passo => {
    const docs = documentos();
    for (let i = indice + passo; i >= 0 && i < docs.length; i += passo) if (docs[i]) return i;
    return -1;
  };
  function desenhar() {
    const d = documentos()[indice]; if (!d) return;
    corpo.innerHTML = `<ol class="lista">${itemAcordao(d, marcasDe(d), indice, { completa: true })}</ol>`;
    corpo.querySelector(".detalhes").before(corpo.querySelector(".atos"));
    atualizarNavegacao();
    corpo.scrollTop = 0;
  }
  // A lista pode receber mais decisões enquanto a ementa está aberta.
  // Atualiza apenas a navegação para preservar a seleção e a posição de leitura.
  function atualizarNavegacao() {
    if (indice < 0) return;
    const docs = documentos(), carregados = docs.filter(Boolean).length;
    $("posicaoLeitor").textContent = `Acórdão ${indice + 1} de ${docs.length}` +
      (carregados < docs.length ? ` · ${carregados} disponíveis` : "");
    anterior.disabled = vizinho(-1) < 0; proximo.disabled = vizinho(1) < 0;
  }
  function navegar(passo) {
    const i = vizinho(passo); if (i < 0) return;
    indice = i; desenhar(); corpo.focus({ preventScroll: true });
  }
  anterior.onclick = () => navegar(-1); proximo.onclick = () => navegar(1);
  corpo.addEventListener("click", e => {
    const b = e.target.closest("button[data-a]"); if (b) atosDoAcordao(b, i => documentos()[i], marcasDe);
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
    origem = null; indice = -1; corpo.replaceChildren(); $("recadoLeitor").hidden = true;
  });
  return {
    atualizarNavegacao,
    abrir(botao) {
      const i = Number(botao.closest("li").dataset.i); if (!documentos()[i]) return;
      origem = botao; indice = i; desenhar(); origem.setAttribute("aria-expanded", "true"); janela.showModal(); corpo.focus({ preventScroll: true });
    },
    fechar() { if (janela.open) janela.close(); }
  };
}
