// Modo claro ou escuro. Roda antes de a página aparecer, para ela não piscar. Segue o aparelho até a pessoa escolher; a escolha fica só neste navegador.
(() => {
  const CHAVE = "ementario.cor", raiz = document.documentElement, aparelho = matchMedia("(prefers-color-scheme: dark)");
  // o desenho mostra para onde o toque leva: sol no escuro, lua no claro
  const icone = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const DESENHO = { claro: icone('<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M19.100 4.900l-1.800 1.800M6.700 17.300l-1.800 1.800"/>'), escuro: icone('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>') };
  const escolhida = () => { try { const c = localStorage.getItem(CHAVE); return c === "claro" || c === "escuro" ? c : ""; } catch { return ""; } };
  const pintar = (cor = escolhida() || (aparelho.matches ? "escuro" : "claro")) => {
    raiz.dataset.cor = cor; const outra = cor === "escuro" ? "claro" : "escuro";
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", cor === "escuro" ? "#0f1b1d" : "#ffffff");
    const b = document.querySelector(".cor-topo"); if (b) { b.innerHTML = DESENHO[outra]; b.title = `Modo ${outra}`; b.setAttribute("aria-label", `Mudar para o modo ${outra}`); }
  };
  pintar(); aparelho.addEventListener?.("change", () => pintar()); addEventListener("storage", (e) => { if (e.key === CHAVE) pintar(); });
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.createElement("button"); b.type = "button"; b.className = "cor-topo";
    b.onclick = () => { const c = raiz.dataset.cor === "escuro" ? "claro" : "escuro"; try { localStorage.setItem(CHAVE, c); } catch { /* vale só até fechar a página */ } pintar(c); };
    document.querySelector(".abas")?.prepend(b); pintar();
  });
})();
