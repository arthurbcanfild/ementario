// Juros do contrato e a média do Banco Central: contas puras, sem tela.
const mesDe = (s) => { const [a, m] = s.split("-").map(Number); return a * 12 + m - 1; };

// taxas = { "25464": { de: "2011-03", taxas: [4.72, …] }, … }: média ao mês, em %. Devolve null se o Banco Central não tem aquele mês.
export function mediaDoMes(taxas, serie, mes) { const s = taxas[serie]; return s?.taxas[mesDe(mes) - mesDe(s.de)] ?? null; }
export function periodo(taxas, serie) { const s = taxas[serie], fim = mesDe(s.de) + s.taxas.length - 1; return { de: s.de, ate: `${Math.floor(fim / 12)}-${String((fim % 12) + 1).padStart(2, "0")}` }; }

export const aoAno = (mes) => ((1 + mes / 100) ** 12 - 1) * 100;
export const aoMes = (ano) => ((1 + ano / 100) ** (1 / 12) - 1) * 100;
// Parcela fixa (tabela Price), como nos empréstimos comuns. Não inclui imposto, tarifa nem seguro.
export const parcela = (valor, taxa, n) => { const i = taxa / 100; return i ? (valor * i) / (1 - (1 + i) ** -n) : valor / n; };

// Faixas de "quantas vezes a média". O limite de cima entra na faixa: 1,5 vez exata ainda não passou de uma vez e meia.
export const FAIXAS = [1, 1.25, 1.5, 1.75, 2, 3, Infinity];
export const faixaDe = (vezes) => FAIXAS.findIndex((ate) => vezes <= ate + 1e-9);

// dados.casos = [id, processo, nº do órgão, data, taxa do contrato, média, 1 se o tribunal baixou]
export const abrirCasos = (dados) => dados.casos.map(([id, processo, o, data, contrato, media, baixou]) => ({ id, processo, orgao: dados.orgaos[o], data, contrato, media, vezes: contrato / media, baixou: !!baixou }));
export function porFaixa(casos) { const f = FAIXAS.map(() => ({ manteve: 0, baixou: 0 })); for (const c of casos) f[faixaDe(c.vezes)][c.baixou ? "baixou" : "manteve"]++; return f; }
// Os de diferença mais parecida; no empate, o mais novo.
export const parecidos = (casos, vezes) => casos.map((c) => ({ c, d: Math.abs(Math.log(c.vezes / vezes)) })).sort((a, b) => Math.round((a.d - b.d) * 200) || b.c.data.localeCompare(a.c.data)).map((x) => x.c);
