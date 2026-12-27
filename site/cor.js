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
    // A navegação principal pode ser pulada pelo teclado, sem poluir a tela.
    const principal = document.querySelector("main");
    if (principal) {
      if (!principal.id) principal.id = "conteudo-principal";
      principal.tabIndex = -1;
      const pular = document.createElement("a"); pular.className = "pular-conteudo"; pular.href = "#" + principal.id; pular.textContent = "Pular para o conteúdo";
      pular.addEventListener("click", e => { e.preventDefault(); principal.focus({preventScroll:true}); principal.scrollIntoView({block:"start"}); });
      document.body.prepend(pular);
    }

    const inicio = document.querySelector('.abas a[href="./"]');
    if (!inicio) return;
    const pesquisar = () => {
      const campo = document.querySelector("#busca #q");
      if (!campo) return location.assign(inicio.href + "#q");
      campo.focus();
      campo.select();
    };
    inicio.title = "Pesquisar (Ctrl ou ⌘ + K)";
    document.addEventListener("keydown", e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k" ||
          e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      pesquisar();
    });
    if (location.hash === "#q" && document.querySelector("#busca #q")) pesquisar();

    const voltar = document.createElement("button");
    voltar.className = "ao-topo";
    voltar.type = "button";
    voltar.textContent = "Voltar ao topo";
    const atualizar = () => { voltar.hidden = scrollY < innerHeight; };
    voltar.onclick = () => {
      document.querySelector(".nome")?.focus({ preventScroll: true });
      scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    };
    atualizar();
    const rodape = document.querySelector("footer");
    document.body.insertBefore(voltar, rodape?.parentElement === document.body ? rodape : null);
    addEventListener("scroll", atualizar, { passive: true });
  });
})();
