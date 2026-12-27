// Preferências da leitura integral, compartilhadas pelo leitor, comparação e listas.
export const CHAVE_LEITURA = "ementario.leitura-v1";
export const PADRAO_LEITURA = Object.freeze({ tamanho: "normal", espaco: "normal", largura: "normal" });
const OPCOES = {
  tamanho: { menor: "Menor", normal: "Normal", grande: "Grande", extra: "Extra" },
  espaco: { compacto: "Compacto", normal: "Normal", amplo: "Espaçado" },
  largura: { estreita: "Estreita", normal: "Normal", ampla: "Ampla" }
};
export function normalizarLeitura(valor) {
  return Object.fromEntries(Object.keys(PADRAO_LEITURA).map(k => [k, typeof valor?.[k] === "string" && Object.hasOwn(OPCOES[k],valor[k]) ? valor[k] : PADRAO_LEITURA[k]]));
}
export function lerPreferencias(armazenamento) {
  try { return normalizarLeitura(JSON.parse(armazenamento.getItem(CHAVE_LEITURA))); }
  catch { return {...PADRAO_LEITURA}; }
}
export function salvarPreferencias(armazenamento, valor) {
  try { armazenamento.setItem(CHAVE_LEITURA,JSON.stringify(normalizarLeitura(valor))); return true; }
  catch { return false; }
}
export function aplicarLeitura(raiz, valor) {
  for (const [k,v] of Object.entries(normalizarLeitura(valor))) raiz.setAttribute("data-leitura-"+k,v);
}
export function iniciarPreferencias() {
  let armazenamento; try { armazenamento = localStorage; } catch {}
  let preferencias = lerPreferencias(armazenamento);
  const raiz = document.documentElement;
  aplicarLeitura(raiz,preferencias);
  let janela = null, origem = null;
  function sincronizar() {
    aplicarLeitura(raiz,preferencias);
    if (!janela) return;
    for (const i of janela.querySelectorAll("input[type=radio]")) i.checked = preferencias[i.name] === i.value;
  }
  function gravar() {
    sincronizar();
    janela.querySelector("[data-leitura-status]").textContent = salvarPreferencias(armazenamento,preferencias) ? "Preferências salvas neste navegador." : "Preferências aplicadas nesta página. Seu navegador não permitiu salvá-las.";
  }
  function criar() {
    janela = document.createElement("dialog"); janela.id = "preferenciasLeitura";
    janela.setAttribute("aria-labelledby","tituloPreferenciasLeitura");
    const grupos = { tamanho:"Tamanho da fonte", espaco:"Espaçamento entre linhas", largura:"Largura da coluna" };
    janela.innerHTML = `<div class="folha"><header><h2 id="tituloPreferenciasLeitura">Preferências de leitura</h2><button type="button" class="botao leve" data-fechar-leitura>Fechar</button></header>
      <div class="corpo leitura-config">${Object.entries(grupos).map(([k,nome]) => `<fieldset><legend>${nome}</legend><div class="leitura-opcoes">${Object.entries(OPCOES[k]).map(([v,n]) => `<label><input type="radio" name="${k}" value="${v}"><span>${n}</span></label>`).join("")}</div></fieldset>`).join("")}
      <div class="leitura-amostra"><h3>Prévia</h3><div class="ementa amostra-leitura"><p>A leitura de uma decisão judicial exige atenção ao contexto, aos fundamentos e ao resultado do recurso.</p><p>Consulte a fonte oficial para conferir a íntegra do julgamento.</p></div></div>
      <p class="nota" data-leitura-status role="status">As preferências afetam as ementas integrais neste aparelho.</p></div>
      <footer><button type="button" class="botao texto" data-restaurar-leitura>Restaurar padrão</button><button type="button" class="botao cheio" data-fechar-leitura>Concluir</button></footer></div>`;
    document.body.append(janela);
    janela.addEventListener("change",e => {
      const i = e.target.closest("input[type=radio]"); if (!i) return;
      preferencias = normalizarLeitura({...preferencias,[i.name]:i.value}); gravar();
    });
    janela.addEventListener("click",e => {
      if (e.target.closest("[data-restaurar-leitura]")) { preferencias = {...PADRAO_LEITURA}; gravar(); }
      if (e.target === janela || e.target.closest("[data-fechar-leitura]")) janela.close();
    });
    janela.addEventListener("close",() => { if (origem?.isConnected) origem.focus({preventScroll:true}); origem = null; });
  }
  document.addEventListener("click",e => {
    const b = e.target.closest("[data-preferencias-leitura]"); if (!b) return;
    if (!janela) criar(); if (janela.open) return;
    origem = b; sincronizar(); janela.showModal();
  });
  addEventListener("storage",e => { if (e.key === CHAVE_LEITURA || e.key === null) { preferencias = lerPreferencias(armazenamento); sincronizar(); } });
}
