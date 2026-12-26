// Modo claro ou escuro. Roda antes de a página aparecer, para ela não piscar. Segue o aparelho até a pessoa escolher; a escolha fica só neste navegador.
(() => {
  const CHAVE = "ementario.cor", raiz = document.documentElement, aparelho = matchMedia("(prefers-color-scheme: dark)");
  const escolhida = () => { try { const c = localStorage.getItem(CHAVE); return c === "claro" || c === "escuro" ? c : ""; } catch { return ""; } };
  const pintar = (cor = escolhida() || (aparelho.matches ? "escuro" : "claro")) => {
    raiz.dataset.cor = cor; const outra = cor === "escuro" ? "claro" : "escuro";
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", cor === "escuro" ? "#0f1b1d" : "#ffffff");
    for (const b of document.querySelectorAll("[data-trocar-cor]")) { if (b.classList.contains("cor-topo")) { b.title = `Modo ${outra}`; b.setAttribute("aria-label", `Mudar para o modo ${outra}`); } else b.textContent = `Mudar para o modo ${outra}`; }
  };
  pintar(); aparelho.addEventListener?.("change", () => pintar()); addEventListener("storage", (e) => { if (e.key === CHAVE) pintar(); });
  document.addEventListener("DOMContentLoaded", () => {
    const botao = (classe) => { const b = document.createElement("button"); b.type = "button"; b.className = classe; b.dataset.trocarCor = ""; b.onclick = () => { const c = raiz.dataset.cor === "escuro" ? "claro" : "escuro"; try { localStorage.setItem(CHAVE, c); } catch { /* vale só até fechar a página */ } pintar(c); }; return b; };
    const topo = botao("cor-topo"); topo.innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="10" cy="10" r="7.500" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 2.500a7.500 7.500 0 0 1 0 15z" fill="currentColor"/></svg>';
    document.querySelector(".abas")?.prepend(topo); document.querySelector(".pe p:last-child")?.append(botao("cor-pe")); pintar();
  });
})();
