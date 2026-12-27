// Valores de dano moral do TJSC: contas puras, sem tela.
export const FEITOS = ["manteve", "aumentou", "reduziu", "fixou"];
// dados.casos = [id, processo, nº do órgão, data, nº do assunto, valor, nº em FEITOS, 1 se a ementa diz que é para cada pessoa]
export const abrirCasos = (d) => d.casos.map(([id, processo, o, data, a, valor, f, cada]) => ({ id, processo, orgao: d.orgaos[o], data, assunto: d.assuntos[a], valor, feito: FEITOS[f], cada: !!cada }));

// Faixas de valor, em reais. O número de cima entra na faixa: R$ 5 mil fica em "3 a 5 mil".
export const FAIXAS = [2000, 3000, 5000, 8000, 10000, 15000, 20000, 30000, 50000, 100000, Infinity];
export const faixaDe = (v) => FAIXAS.findIndex((ate) => v <= ate);
// Só da primeira à última faixa com decisão, sem sobra vazia nas pontas
export function porFaixa(casos) {
  const f = FAIXAS.map((ate, i) => ({ i, de: i ? FAIXAS[i - 1] : 0, ate, n: 0 })); for (const c of casos) f[faixaDe(c.valor)].n++;
  const com = f.filter((x) => x.n).map((x) => x.i); return com.length ? f.slice(com[0], com.at(-1) + 1) : [];
}
// A metade do meio (do primeiro ao terceiro quarto da lista em ordem) e o valor que mais se repete
export function resumo(casos) {
  const v = casos.map((c) => c.valor).sort((a, b) => a - b), n = v.length; if (!n) return null;
  const de = v[Math.floor((n - 1) / 4)], ate = v[Math.ceil((3 * (n - 1)) / 4)], vezes = new Map(); for (const x of v) vezes.set(x, (vezes.get(x) ?? 0) + 1);
  const [comum, repete] = [...vezes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  return { n, de, ate, dentro: v.filter((x) => x >= de && x <= ate).length, comum, repete, menor: v[0], maior: v[n - 1] };
}
export function comparar(casos, valor) { const r = { menos: 0, igual: 0, mais: 0 }; for (const c of casos) r[c.valor < valor ? "menos" : c.valor > valor ? "mais" : "igual"]++; return r; }
