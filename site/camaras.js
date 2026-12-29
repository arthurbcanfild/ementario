// Comparação de câmaras/turmas e relatores na página de pesquisa, usando as mesmas facetas da busca.
import { semAcento } from "./nucleo/texto.js";
import { esc, num } from "./formatar.js";
import { porCento } from "./pecas.js";

const ORDINAIS = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8, nona: 9, decima: 10, vigesima: 20 };
const SOBRA = new Set("de do da dos das e des desa desembargador desembargadora min ministro ministra juiz juiza dr dra relator relatora".split(" "));
const MINIMO_PCT = 5;

export function palavrasNome(nome) {
  const l = [];
  for (const p of semAcento(String(nome ?? "")).replace(/(\d+)\s?[ªº°ao]\.?(?![a-z])/g, "$1 ").split(/[^a-z0-9]+/).filter((x) => x && !SOBRA.has(x))) {
    const n = ORDINAIS[p];
    if (n < 10 && l.at(-1) >= 10 && typeof l.at(-1) === "number") l.push(l.pop() + n);
    else l.push(n ?? (/^\d+$/.test(p) ? +p : p === "civel" ? "civil" : p));
  }
  return l;
}

// Casa um texto digitado pelo usuário com o nome de um órgão, relator ou classe.
export function combinarFiltro(nome, termo) {
  const q = semAcento(String(termo ?? "")).trim();
  if (!q) return true;
  if (semAcento(String(nome ?? "")).includes(q)) return true;
  const tem = palavrasNome(nome).map(String), quer = palavrasNome(termo).map(String);
  return quer.length > 0 && quer.every((p) => tem.some((t) => t === p || (p.length >= 2 && t.startsWith(p))));
}

export function agruparCamaras(facetasGeral, facetasPorResultado, campo = "orgao") {
  const mapa = new Map();
  for (const [nome, n] of Object.entries(facetasGeral?.[campo] ?? {})) {
    if (!n) continue;
    const k = palavrasNome(nome).join(" ") || semAcento(nome).trim();
    const item = mapa.get(k) ?? { nome, nomes: [], n: 0, aceitou: 0, em_parte: 0, negou: 0 };
    item.n += n;
    if (!item.nomes.includes(nome)) item.nomes.push(nome);
    if (/^\d/.test(nome) && !/^\d/.test(item.nome)) item.nome = nome;
    mapa.set(k, item);
  }
  for (const res of ["aceitou", "em_parte", "negou"]) {
    for (const [nome, n] of Object.entries(facetasPorResultado?.[res]?.[campo] ?? {})) {
      const k = palavrasNome(nome).join(" ") || semAcento(nome).trim();
      const item = mapa.get(k);
      if (item) item[res] += n;
    }
  }
  return [...mapa.values()]
    .map((x) => ({ ...x, favoraveis: x.aceitou + x.em_parte, taxa: x.n ? (x.aceitou + x.em_parte) / x.n : 0 }))
    .sort((a, b) => b.n - a.n || b.taxa - a.taxa || a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function calcularComparacaoCamaras(buscador, estado, tribunal, por = "orgao") {
  const { resultado, [por]: _ignorar, ...baseFiltros } = estado.filtros ?? {};
  const geral = await buscador.buscar(estado.q, { tribunais: [tribunal], filtros: baseFiltros });
  const porRes = {};
  const chaves = ["aceitou", "em_parte", "negou"].filter((k) => geral.placar[k]);
  await Promise.all(chaves.map(async (k) => {
    const r = await buscador.buscar(estado.q, { tribunais: [tribunal], filtros: { ...baseFiltros, resultado: [k] } });
    porRes[k] = r.facetas;
  }));
  return { tribunal, por, total: geral.total, linhas: agruparCamaras(geral.facetas, porRes, por) };
}

export function htmlComparacaoCamaras(linhas, { por = "orgao", tribunal = "", ativos = [], limite = 15 } = {}) {
  const rotulo = por === "relator" ? "relator" : "câmara ou turma";
  if (!linhas.length) return `<p class="nota">Não há dados de ${rotulo} disponíveis para esta pesquisa em ${esc(tribunal)}.</p>`;
  const mostrar = linhas.slice(0, limite);
  const barra = (x) => {
    const pA = x.n ? (100 * x.aceitou) / x.n : 0;
    const pP = x.n ? (100 * x.em_parte) / x.n : 0;
    const pN = x.n ? (100 * x.negou) / x.n : 0;
    const resto = Math.max(0, 100 - pA - pP - pN);
    return `<span class="barra-camara" aria-hidden="true">${pA ? `<i class="seg-aceitou" style="width:${pA.toFixed(1)}%"></i>` : ""}${pP ? `<i class="seg-parte" style="width:${pP.toFixed(1)}%"></i>` : ""}${pN ? `<i class="seg-negou" style="width:${pN.toFixed(1)}%"></i>` : ""}${resto > 0.5 ? `<i class="seg-outro" style="width:${resto.toFixed(1)}%"></i>` : ""}</span>`;
  };
  const resumo = (x) => x.n < MINIMO_PCT
    ? `${num(x.favoraveis)} de ${num(x.n)} aceitos`
    : `${porCento(x.favoraveis, x.n)} aceitos · ${num(x.n)}`;
  const lista = mostrar.map((x) => {
    const marcado = x.nomes.some((n) => ativos.includes(n));
    return `<li data-nome="${esc(x.nome)}">
      <button type="button" class="linha-camara" data-camara-campo="${esc(por)}" data-camara-nomes="${esc(JSON.stringify(x.nomes))}" aria-pressed="${marcado}">
        <span class="camara-topo"><b>${esc(x.nome)}</b><small>${esc(resumo(x))}</small></span>
        ${barra(x)}
        <span class="camara-detalhe">Aceitou ${num(x.aceitou)} · Em parte ${num(x.em_parte)} · Negou ${num(x.negou)}</span>
      </button>
    </li>`;
  }).join("");
  const extra = linhas.length > limite ? `<p class="nota">Mostrando os ${limite} com mais acórdãos de ${num(linhas.length)}.</p>` : "";
  return `<ul class="lista-camaras">${lista}</ul>${extra}<p class="nota">Toque em um item para filtrar a lista. O percentual soma recursos aceitos no todo ou em parte e não indica quem ganhou a causa.</p>`;
}
