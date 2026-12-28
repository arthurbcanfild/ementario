// Modo claro ou escuro e tamanho do texto. Roda antes de a página aparecer, para não piscar. A escolha fica só neste navegador.
(() => {
  const CHAVE = "ementario.cor", CHAVE_LEITURA = "ementario.leitura-v1", raiz = document.documentElement, aparelho = matchMedia("(prefers-color-scheme: dark)");
  const URL_LEITURA = new URL("preferencias-leitura.js", document.currentScript?.src || document.baseURI).href;
  // o desenho mostra para onde o toque leva: sol no escuro, lua no claro
  const icone = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const DESENHO = { claro: icone('<circle cx="12" cy="12" r="4.500" fill="currentColor"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M19.100 4.900l-1.800 1.800M6.700 17.300l-1.800 1.800"/>'), escuro: icone('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>') };
  const escolhida = () => { try { const c = localStorage.getItem(CHAVE); return c === "claro" || c === "escuro" ? c : ""; } catch { return ""; } };
  const pintar = (cor = escolhida() || (aparelho.matches ? "escuro" : "claro")) => {
    raiz.dataset.cor = cor; const outra = cor === "escuro" ? "claro" : "escuro";
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", cor === "escuro" ? "#0f1b1d" : "#ffffff");
    const b = document.querySelector(".cor-topo"); if (b) { b.innerHTML = DESENHO[outra]; b.title = `Modo ${outra}`; b.setAttribute("aria-label", `Mudar para o modo ${outra}`); }
  };
  const VALORES_LEITURA = { tamanho: ["menor", "normal", "grande", "extra"], espaco: ["compacto", "normal", "amplo"], largura: ["estreita", "normal", "ampla"] };
  const aplicarLeituraCedo = () => {
    let l = null; try { l = JSON.parse(localStorage.getItem(CHAVE_LEITURA)); } catch {}
    for (const [k, opcoes] of Object.entries(VALORES_LEITURA)) {
      const v = typeof l?.[k] === "string" && opcoes.includes(l[k]) ? l[k] : "normal";
      raiz.setAttribute("data-leitura-" + k, v);
    }
  };
  pintar(); aplicarLeituraCedo();
  aparelho.addEventListener?.("change", () => pintar());
  addEventListener("storage", (e) => { if (e.key === CHAVE) pintar(); if (e.key === CHAVE_LEITURA || e.key === null) aplicarLeituraCedo(); });
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.createElement("button"); b.type = "button"; b.className = "cor-topo";
    b.onclick = () => { const c = raiz.dataset.cor === "escuro" ? "claro" : "escuro"; try { localStorage.setItem(CHAVE, c); } catch { /* vale só até fechar a página */ } pintar(c); };
    document.querySelector(".abas")?.prepend(b); pintar();
    const aa = document.createElement("button"); aa.type = "button"; aa.className = "leitura-topo";
    aa.setAttribute("data-preferencias-leitura", ""); aa.setAttribute("aria-haspopup", "dialog");
    aa.setAttribute("aria-label", "Tamanho do texto e preferências de leitura"); aa.title = "Tamanho do texto e leitura";
    aa.textContent = "Aa";
    b.after(aa);
    document.addEventListener("click", (e) => {
      const alvo = e.target.closest("[data-preferencias-leitura]");
      if (!alvo || raiz.dataset.leituraPronta === "1") return;
      import(URL_LEITURA).then((m) => { m.iniciarPreferencias(); m.abrirPreferencias?.(alvo); }).catch(() => {});
    });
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
    // A mesma paleta em todas as páginas; nenhuma consulta é enviada para fora do navegador.
    const normalizar = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const atalhos = [
      ["Pesquisar jurisprudência", "assunto acórdãos processo", pesquisar],
      ["Buscar por lei e artigo", "legislação código parágrafo inciso", () => document.querySelector("#porLei")?.click(), "lei"],
      ["Súmulas, teses e enunciados", "fonaje fonajef cjf stf stj", "sumulas.html"],
      ["Explorar temas", "entendimentos áreas", "entendimentos.html"],
      ["Explorar por legislação", "catálogo diplomas artigos", "entendimentos.html?modo=legislacao"],
      ["Cálculos", "calculadoras juros pensão", "calculos.html"],
      ["Calcular prazos processuais", "dias úteis calendário", "prazos.html"],
      ["Minha pasta", "salvos caderno pesquisa acórdãos", "pasta.html"],
      ["Pesquisar por minuta", "colar documento conferir citações", () => { document.querySelector("#abrirTrecho")?.click(); }, "minuta"],
      ["Preferências de leitura", "fonte tamanho texto cores", () => aa.click()],
    ];
    const paleta = document.createElement("dialog");
    paleta.id = "paletaComandos";
    paleta.className = "paleta-comandos";
    paleta.setAttribute("aria-labelledby", "tituloPaleta");
    paleta.innerHTML = `<div class="folha"><header><h2 id="tituloPaleta">Acesso rápido</h2><button type="button" class="botao leve" data-fechar>Fechar</button></header><div class="paleta-corpo"><input type="search" class="campo" id="buscarComando" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="listaComandos" aria-label="Pesquisar atalhos" placeholder="O que você procura?" autocomplete="off"><div class="paleta-lista" id="listaComandos" role="listbox" aria-label="Atalhos"></div><p class="nota paleta-vazio" hidden>Nenhum atalho encontrado.</p></div><footer><small>↑ ↓ Navegar · Enter Abrir · Esc Fechar</small></footer></div>`;
    document.body.append(paleta);
    const campo = paleta.querySelector("input"), lista = paleta.querySelector(".paleta-lista");
    let visiveis = [], ativo = 0, origemFoco;
    function marcar(n) {
      ativo = n;
      for (const [i, btn] of [...lista.children].entries()) { btn.classList.toggle("comando-ativo", i === n); btn.setAttribute("aria-selected", String(i === n)); }
      if (n >= 0) campo.setAttribute("aria-activedescendant", "comando" + n);
      else campo.removeAttribute("aria-activedescendant");
      lista.children[n]?.scrollIntoView({ block: "nearest" });
    }
    function desenhar() {
      const termos = normalizar(campo.value).trim().split(/\s+/).filter(Boolean);
      visiveis = atalhos.filter(([nome, palavras]) => termos.every(t => normalizar(nome + " " + palavras).includes(t)));
      lista.replaceChildren(...visiveis.map(([nome], i) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = nome; btn.id = "comando" + i; btn.setAttribute("role", "option");
        btn.onclick = () => executar(i);
        btn.addEventListener("focus", () => marcar(i));
        return btn;
      }));
      paleta.querySelector(".paleta-vazio").hidden = !!visiveis.length;
      marcar(visiveis.length ? 0 : -1);
    }
    function executar(i) {
      const cmd = visiveis[i]; if (!cmd) return;
      const [, , acao, hash] = cmd;
      paleta.close();
      if (typeof acao === "string") return location.assign(new URL(acao, inicio.href));
      if (hash && !document.querySelector("#busca #q")) return location.assign(new URL("#" + hash, inicio.href));
      requestAnimationFrame(acao);
    }
    function abrirPaleta() {
      if (document.querySelector("dialog[open]")) return;
      origemFoco = document.activeElement;
      campo.value = "";
      paleta.showModal(); desenhar(); campo.focus();
    }
    const abrir = document.createElement("button");
    abrir.type = "button"; abrir.className = "comandos-topo";
    abrir.setAttribute("aria-label", "Acesso rápido (Ctrl ou Command + K)");
    abrir.setAttribute("aria-haspopup", "dialog");
    abrir.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
    abrir.title = "Acesso rápido (Ctrl ou ⌘ + K)";
    abrir.innerHTML = icone('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>');
    aa.after(abrir);
    abrir.onclick = abrirPaleta;
    campo.addEventListener("input", desenhar);
    paleta.addEventListener("click", e => { if (e.target === paleta || e.target.closest("[data-fechar]")) paleta.close(); });
    paleta.addEventListener("close", () => { if (!document.querySelector("dialog[open]")) origemFoco?.focus({ preventScroll: true }); });
    paleta.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); paleta.close(); return; }
      if (!visiveis.length) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        marcar((ativo + (e.key === "ArrowDown" ? 1 : -1) + visiveis.length) % visiveis.length);
        if (e.target !== campo) lista.children[ativo]?.focus();
      } else if (e.key === "Enter" && e.target === campo) { e.preventDefault(); executar(ativo); }
    });
    inicio.title = "Pesquisar jurisprudência";
    document.addEventListener("keydown", e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k" ||
          e.defaultPrevented || document.querySelector("dialog[open]")) return;
      e.preventDefault(); abrirPaleta();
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
