// Campo em que a pessoa digita e escolhe numa lista. A página diz as opções e o que fazer com a escolha; aqui ficam a tela e o teclado.
import { esc } from "./formatar.js";

const toque = matchMedia("(pointer: coarse)");

// opcoes(texto) devolve { grupos: [{ nome, itens: [{ valor, nome, detalhe, conta, total }] }], recado }. aoEscolher recebe o item, ou null quando a pessoa limpa.
export function campoDeEscolha(raiz, { opcoes, aoEscolher }) {
  const campo = raiz.querySelector("input"), limpa = raiz.querySelector("button"), caixa = raiz.querySelector(".digita-lista"), lista = caixa.querySelector("[role=listbox]"), recado = caixa.querySelector("p");
  let itens = [], ativo = -1, nome = "", digitou = false;

  function medir() { // a lista cabe entre o campo e o teclado do celular
    const v = window.visualViewport, fim = v ? v.offsetTop + v.height : innerHeight;
    caixa.style.setProperty("--alto", `${Math.round(Math.max(170, Math.min(fim - campo.getBoundingClientRect().bottom - 14, 400)))}px`);
  }
  function marcar(i) {
    lista.querySelector("[aria-selected=true]")?.setAttribute("aria-selected", "false"); ativo = i; const el = i < 0 ? null : lista.querySelector(`[data-i="${i}"]`);
    if (!el) { campo.removeAttribute("aria-activedescendant"); return; }
    el.setAttribute("aria-selected", "true"); campo.setAttribute("aria-activedescendant", el.id); el.scrollIntoView({ block: "nearest" });
  }
  function desenhar() {
    const r = opcoes(digitou ? campo.value.trim() : ""); itens = r.grupos.flatMap((g) => g.itens); let i = 0;
    lista.innerHTML = r.grupos.filter((g) => g.itens.length).map((g, n) => `<div role="group"${g.nome ? ` aria-labelledby="${lista.id}g${n}"><p id="${lista.id}g${n}">${esc(g.nome)}</p>` : ">"}${g.itens.map((x) => `<div role="option" id="${lista.id}${i}" data-i="${i++}" aria-selected="false"${x.nome === nome ? ' class="atual"' : ""}><b>${esc(x.nome)}</b>${x.detalhe ? `<small>${esc(x.detalhe)}</small>` : ""}${x.conta == null ? "" : `<span>${(x.total ?? x.conta).toLocaleString("pt-BR")}<span class="so-leitor"> sentenças</span></span>`}</div>`).join("")}</div>`).join("");
    recado.textContent = r.recado ?? ""; recado.hidden = !r.recado; lista.hidden = !itens.length; lista.scrollTop = 0; marcar(digitou && itens.length ? 0 : -1);
  }
  function abrir() {
    if (!caixa.hidden) return; caixa.hidden = false; campo.setAttribute("aria-expanded", "true"); desenhar();
    if (toque.matches) raiz.scrollIntoView({ block: "start" }); medir();
  }
  function fechar() { caixa.hidden = true; digitou = false; ativo = -1; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); campo.value = nome; }
  function escolher(x) { fechar(); if (toque.matches) campo.blur(); aoEscolher(x); }

  campo.addEventListener("focus", () => { campo.select(); abrir(); });
  campo.addEventListener("click", abrir);
  campo.addEventListener("input", () => { digitou = true; if (caixa.hidden) abrir(); else desenhar(); });
  campo.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !caixa.hidden) { e.preventDefault(); fechar(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (caixa.hidden) abrir(); if (itens.length) marcar(e.key === "ArrowDown" ? (ativo + 1) % itens.length : (ativo <= 0 ? itens.length : ativo) - 1); return; }
    if (e.key === "Enter") { e.preventDefault(); if (caixa.hidden) return; if (digitou && !campo.value.trim()) escolher(null); else if (ativo >= 0) escolher(itens[ativo]); }
  });
  raiz.addEventListener("focusout", (e) => { if (raiz.contains(e.relatedTarget) || caixa.hidden) return; const limpou = digitou && !campo.value.trim() && nome; fechar(); if (limpou) aoEscolher(null); });
  caixa.addEventListener("mousedown", (e) => e.preventDefault()); // tocar na lista não tira o foco do campo
  lista.addEventListener("click", (e) => { const el = e.target.closest("[data-i]"); if (el) escolher(itens[el.dataset.i]); });
  limpa.addEventListener("click", () => { fechar(); aoEscolher(null); if (!toque.matches) campo.focus(); });
  window.visualViewport?.addEventListener("resize", () => { if (!caixa.hidden) medir(); }); window.visualViewport?.addEventListener("scroll", () => { if (!caixa.hidden) medir(); });

  return { definir(texto) { nome = texto; campo.value = texto; limpa.hidden = !texto; campo.title = texto; }, focar() { campo.focus(); } };
}
