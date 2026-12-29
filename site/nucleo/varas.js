// Como decide cada vara: contas puras, sem tela.
// conta = [nº da vara, nº do assunto, 1 se é fase de cobrança, nº do resultado, quantas]
export const MINIMO = 10; // com menos sentenças julgadas que isso, não se mostra proporção
export const CIVEL = ["procedente", "procedente em parte", "improcedente"], CRIME = ["condenou", "condenou em parte", "absolveu"];

export function abrir(d) {
  const linhas = d.conta.map(([vara, assunto, cobranca, r, n]) => ({ vara, assunto, cobranca: !!cobranca, resultado: d.resultados[r], n }));
  return { ...d, linhas, varas: d.varas.map(([nome, comarca], id) => ({ id, nome, comarca })) };
}
export const filtrar = (b, { comarca = null, vara = null, assunto = null } = {}) => b.linhas.filter((l) =>
  (vara == null || l.vara === vara) && (comarca == null || b.varas[l.vara].comarca === comarca) && (assunto == null || l.assunto === assunto));

const somar = (linhas, nomes) => nomes.map((r) => linhas.reduce((s, l) => s + (l.resultado === r ? l.n : 0), 0));
// julgadas: só as sentenças em que o juiz decidiu o pedido. O resto (acordo, extinção, cobrança paga) aparece à parte.
export function resumo(linhas) {
  const acoes = linhas.filter((l) => !l.cobranca), civel = somar(acoes, CIVEL), crime = somar(acoes, CRIME), total = linhas.reduce((s, l) => s + l.n, 0), soma = (v) => v.reduce((a, b) => a + b, 0);
  const outras = new Map(); for (const l of linhas) if (l.cobranca || ![...CIVEL, ...CRIME].includes(l.resultado)) { const k = l.cobranca ? "cobrança" : l.resultado; outras.set(k, (outras.get(k) ?? 0) + l.n); }
  return { total, civel: { n: soma(civel), partes: civel }, crime: { n: soma(crime), partes: crime }, outras: [...outras].sort((a, b) => b[1] - a[1]) };
}
// Lista por vara ou por assunto, da que tem mais sentenças julgadas para a que tem menos. Nunca pela proporção: não é ranking.
export function agrupar(linhas, campo, lado) {
  const g = new Map(); for (const l of linhas) { if (!g.has(l[campo])) g.set(l[campo], []); g.get(l[campo]).push(l); }
  const todos = [...g].map(([id, ls]) => ({ id, ...resumo(ls)[lado] })).filter((x) => x.n);
  return { mostra: todos.filter((x) => x.n >= MINIMO).sort((a, b) => b.n - a.n), poucas: todos.filter((x) => x.n < MINIMO).length };
}
// Porcentagens inteiras que somam 100
export function porcentos(partes) {
  const n = partes.reduce((a, b) => a + b, 0); if (!n) return partes.map(() => 0);
  const x = partes.map((p) => (100 * p) / n), base = x.map(Math.floor); let falta = 100 - base.reduce((a, b) => a + b, 0);
  for (const i of x.map((v, i) => i).sort((a, b) => (x[b] - base[b]) - (x[a] - base[a]))) if (falta-- > 0) base[i]++;
  return base;
}
// Argumentos de um assunto. lista = [nome, 1 se é crime, [[nº da vara, aceito, em parte, negado], ...], o que diz (se houver)]
// "Aceito" soma o que foi aceito por inteiro e em parte. O argumento aparecer na sentença não quer dizer que foi ele que decidiu.
export function argumentos(lista, crime, ordem = "aceitos", varas = null) {
  const soma = (vs) => [1, 2, 3].map((i) => vs.reduce((s, v) => s + v[i], 0));
  const l = lista.filter((x) => !!x[1] === crime).map(([nome, , vs, diz = ""]) => {
    const partes = soma(vs), n = partes[0] + partes[1] + partes[2], aqui = varas ? soma(vs.filter((v) => varas.has(v[0]))) : null;
    return { nome, diz, n, partes, varas: vs.length, aceito: (partes[0] + partes[1]) / n, aqui, nAqui: aqui ? aqui[0] + aqui[1] + aqui[2] : 0 };
  });
  const por = { aceitos: (a, b) => b.aceito - a.aceito || b.n - a.n, negados: (a, b) => a.aceito - b.aceito || b.n - a.n, usados: (a, b) => b.n - a.n };
  return l.sort(por[ordem] ?? por.usados);
}
