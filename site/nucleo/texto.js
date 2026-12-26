// Quebra e normalização de texto. O MESMO código roda no indexador e no navegador.
export const semAcento = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const INVARIAVEIS = new Set("habeas corpus onus virus apenas mais jamais demais antes depois atraves lapis bis simples campus status ibis iptu pis inss juris tribus pais gas mes tres deus sus loas ans".split(" "));

export function radical(p) {
  if (p.length < 4 || INVARIAVEIS.has(p) || /\d/.test(p)) return p;
  if (p.endsWith("s") && !p.endsWith("ss")) {
    if (/(oes|aes)$/.test(p)) p = p.slice(0, -3) + "ao";
    else if (/ns$/.test(p)) p = p.slice(0, -2) + "m";
    else if (/[aou]is$/.test(p)) p = p.slice(0, -2) + "l";
    else if (/eis$/.test(p) && p.length > 4) p = p.slice(0, -2) + "l";
    else if (/is$/.test(p) && p.length > 4) p = p.slice(0, -1) + "l";
    else if (/(r|z)es$/.test(p) && p.length > 4) p = p.slice(0, -2);
    else p = p.slice(0, -1);
  }
  // "segurado/segurada", "bancário/bancária": mesma raiz
  if (p.length >= 6 && /[aeo]$/.test(p) && !p.endsWith("ao")) p = p.slice(0, -1);
  return p;
}

export const VAZIAS = new Set(("a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para com sem sob sobre e ou que se ao aos " +
  "quando como qual quais quem onde porque pois meu minha meus minhas seu sua seus suas ele ela eles elas este esta esse essa isto isso aquele aquela " +
  "foi ser sao esta estao era tem ter ha posso pode podem poder deve devem ja nao sim muito mais menos tambem ate entre apos ante eu voce nem mesmo cujo cuja").split(" "));

const RE = /\d{1,3}(?:\.\d{3})+|[a-z0-9]+/g;

// Devolve [{t: raiz, p: posição, i, f: índices no texto, vazia}]
export function tokens(texto) {
  let base = semAcento(texto);
  if (base.length !== texto.length) { // alinhamento perdido: normaliza letra a letra
    base = Array.from(texto, (c) => c.length > 1 ? "  " : (semAcento(c)[0] ?? " ")).join("");
  }
  const saida = [];
  let p = 0, antes = "";
  for (const m of base.matchAll(RE)) {
    const bruto = m[0].includes(".") ? m[0].replaceAll(".", "") : m[0];
    const vazia = VAZIAS.has(bruto) || (bruto.length === 1 && !/\d/.test(bruto));
    saida.push({ t: vazia ? bruto : radical(bruto), p: p++, i: m.index, f: m.index + m[0].length, vazia });
    // "sem registro" e "não contratado" dizem o contrário da palavra sozinha
    if (!vazia && (antes === "sem" || antes === "nao")) saida.at(-1).neg = `${antes}_${saida.at(-1).t}`;
    antes = bruto;
  }
  return saida;
}

// Fim dos títulos da ementa (antes da primeira tese numerada)
export function fimDoTitulo(ementa) {
  const m = /\s(?:1\s?[.\-–)º]|[Ii]\s?[.\-–)]|CASO EM EXAME|Caso em exame)\s?/.exec(ementa.slice(0, 1500));
  return m && m.index > 25 ? m.index : Math.min(300, ementa.length);
}
