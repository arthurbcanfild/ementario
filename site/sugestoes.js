// Sugestões enquanto a pessoa digita: temas prontos e expressões jurídicas conhecidas. Tudo no navegador, nada é enviado.
import { semAcento, VAZIAS } from "./nucleo/texto.js";
import { GRUPOS } from "./nucleo/sinonimos.js";
import { esc, num } from "./formatar.js";

const palavras = (t) => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean);
const TERMOS = [...new Set(GRUPOS.flat().map((x) => x.trim()).filter((x) => x.includes(" ") || x.length > 8))].map((t) => [t, palavras(t)]);
// cada palavra escrita precisa abrir alguma palavra do alvo
const casa = (escritas, alvo) => escritas.length > 0 && escritas.every((x) => alvo.some((y) => y.startsWith(x)));

export function sugerir(texto, temas) {
  const ps = palavras(texto).filter((x) => !VAZIAS.has(x)); if (ps.join("").length < 3) return { temas: [], termos: [] };
  return {
    temas: temas.filter((t) => casa(ps, palavras(`${t.titulo} ${t.pergunta} ${t.pesquisa ?? ""} ${t.area}`))).slice(0, 3),
    termos: TERMOS.filter(([, alvo]) => casa(ps, alvo)).map(([t]) => t).filter((t) => semAcento(t) !== semAcento(texto.trim())).sort((a, b) => a.length - b.length).slice(0, 4),
  };
}
// Filtro da página de Entendimentos: por área e pelo que a pessoa digita. Acha pelo título, pela pergunta, pelos recortes e por outros nomes do assunto.
export function filtrarTemas(temas, { texto = "", area = "", dif = false } = {}) {
  const ps = palavras(texto).filter((x) => !VAZIAS.has(x)).map((x) => (x.length > 4 ? x.replace(/s$/, "") : x));
  return temas.filter((t) => (!area || t.area === area) && (!dif || ["parte", "diferente"].includes(t.relacao)) && (!ps.length || casa(ps, palavras(`${t.titulo} ${t.pergunta} ${t.pesquisa ?? ""} ${t.area} ${t.busca ?? ""}`))));
}
// Tema pronto sobre o que foi pesquisado, se houver. Todas as palavras precisam estar no tema; uma palavra só serve se apontar para um tema único.
export const temaDaPesquisa = (q, temas) => {
  const ps = palavras(q).filter((x) => !VAZIAS.has(x)).map((x) => x.slice(0, 7)); if (ps.join("").length < 5) return null;
  const l = temas.filter((t) => casa(ps, palavras(`${t.titulo} ${t.pesquisa ?? ""}`)));
  if (ps.length === 1) return l.length === 1 ? l[0] : null;
  return l.find((t) => casa(ps, palavras(t.titulo))) ?? l[0] ?? null;
};

export function ligarSugestoes(campo, caixa, temas, pesquisar) {
  let opcoes = [], n = -1;
  const fechar = () => { caixa.hidden = true; n = -1; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); };
  const marcar = (i) => {
    n = i; opcoes.forEach((o, j) => o.setAttribute("aria-selected", j === n));
    if (n >= 0) { campo.setAttribute("aria-activedescendant", opcoes[n].id); opcoes[n].scrollIntoView({ block: "nearest" }); } else campo.removeAttribute("aria-activedescendant");
  };
  const abrir = () => {
    const s = sugerir(campo.value, temas()); if (!s.temas.length && !s.termos.length) return fechar();
    let i = 0;
    caixa.innerHTML = s.termos.map((t) => `<a role="option" id="sug${i++}" href="?q=${encodeURIComponent(t)}" data-q="${esc(t)}">${esc(t)}</a>`).join("") +
      s.temas.map((t) => `<a role="option" id="sug${i++}" class="tema" data-area="${esc(t.area)}" href="tema.html?t=${esc(t.slug)}"><b>${esc(t.titulo)}</b><small>Tema pronto, ${num(t.total)} acórdãos</small></a>`).join("");
    opcoes = [...caixa.children]; caixa.hidden = false; campo.setAttribute("aria-expanded", "true"); marcar(-1);
  };
  campo.addEventListener("input", abrir);
  campo.addEventListener("keydown", (e) => {
    if (caixa.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); return fechar(); } // sem isto o navegador apagaria o que foi escrito
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const t = opcoes.length + 1; marcar(((n + 1 + (e.key === "ArrowDown" ? 1 : t - 1)) % t) - 1); }
    if (e.key === "Enter" && n >= 0) { e.preventDefault(); opcoes[n].click(); }
  });
  caixa.addEventListener("click", (e) => { const o = e.target.closest("[data-q]"); if (o && !e.ctrlKey && !e.metaKey) { e.preventDefault(); fechar(); pesquisar(o.dataset.q); } });
  document.addEventListener("click", (e) => { if (!caixa.contains(e.target) && e.target !== campo) fechar(); });
  return fechar;
}
