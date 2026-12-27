// Pensão alimentícia atrasada: uma parcela por mês, separada entre o que cabe na cobrança com prisão e o que cabe só na penhora.
// Correção e juros de cada parcela correm desde o vencimento dela, com o mesmo método da calculadora de sentença (calculo.js).
import { andar, leitor, centavos, diaSeguinte, dataValida, somarMeses, CC2002, VIRADA } from "./calculo.js";

const mesDe = (s) => +s.slice(0, 4) * 12 + (s.slice(5, 7) - 1), diaAntes = (d) => new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10), somar = (l, f) => l.reduce((s, x) => centavos(s + f(x)), 0);
// O salário mínimo do mês; depois do último publicado, vale o último (a tela avisa).
export function salarioDe(s, mes) { const i = mesDe(mes) - mesDe(s.de); return i < 0 ? 0 : s.taxas[Math.min(i, s.taxas.length - 1)]; }
export const faltaSalario = (s, mes) => mesDe(mes) - mesDe(s.de) >= s.taxas.length;

// de, ate: "AAAA-MM". O vencimento cai no dia pedido ou no último dia do mês.
export function meses(de, ate, dia) {
  const l = []; for (let i = 0; i < 600 && mesDe(de) + i <= mesDe(ate); i++) { const mes = somarMeses(`${de}-01`, i).slice(0, 7), fim = +somarMeses(`${mes}-31`, 0).slice(8); l.push({ mes, vencimento: `${mes}-${String(Math.min(dia, fim)).padStart(2, "0")}` }); }
  return l;
}

// Súmula 309 do STJ e art. 528, § 7º, do CPC: as três que venceram antes do pedido e as que vencerem depois.
// A parcela que já foi paga também conta entre as três: a regra olha para o vencimento.
export function separar(parcelas, pedido) {
  const antes = parcelas.map((p) => p.vencimento).filter((d) => d < pedido).sort(), corte = antes.at(-3) ?? antes[0] ?? pedido;
  return parcelas.map((p) => (p.vencimento >= corte ? "prisao" : "penhora"));
}

// parcelas: [{vencimento, valor, pago}] (pago: o que entrou no próprio mês). pagamentos: [{data, valor, onde: "" | "prisao" | "penhora"}], feitos depois.
export function pensao({ data, pedido, regra, parcelas, pagamentos = [], multa = false }, indices) {
  const faltas = new Set(), ler = leitor(indices, faltas), fim = diaSeguinte(data), avisos = [], grupos = separar(parcelas, pedido || data);
  const l = parcelas.map((p, i) => ({ ...p, grupo: grupos[i], saldo: centavos(Math.max(0, p.valor - (p.pago || 0))) })).filter((p) => p.vencimento <= data);
  if (parcelas.some((p) => (p.pago || 0) > p.valor + .005)) avisos.push("mais no mês");
  const vivas = l.map((p) => ({ correcao: diaSeguinte(p.vencimento), juros: diaSeguinte(p.vencimento), grupo: p.grupo, B: p.saldo, J: 0 }));
  // a parcela sem descontos, só com as datas dela: é o que a memória de cálculo mostra
  const cheias = vivas.map((v) => { const p = { ...v, passos: [] }, c = [p.correcao, ...[CC2002, VIRADA, fim].filter((d) => d > p.correcao && d <= fim)]; c.slice(1).forEach((ate, i) => andar(p, c[i], ate, regra, ler)); return p; });
  const pagos = pagamentos.filter((g) => g.data <= data).map((g) => ({ ...g, data: diaSeguinte(g.data) })), cortes = [...new Set([CC2002, VIRADA, fim, ...pagos.map((g) => g.data), ...vivas.map((p) => p.correcao)])].filter((d) => d <= fim).sort();
  let sobra = 0; const abatido = l.map(() => 0);
  cortes.forEach((hoje, i) => {
    // da mais antiga para a mais nova (art. 355 do Código Civil) e, em cada uma, primeiro os juros (art. 354)
    for (const g of pagos) if (g.data === hoje) {
      let v = g.valor;
      vivas.map((p, n) => [p, n]).filter(([p]) => p.correcao <= hoje && (!g.onde || p.grupo === g.onde)).sort((a, b) => (a[0].correcao < b[0].correcao ? -1 : 1)).forEach(([p, n]) => { for (const k of ["J", "B"]) { const x = Math.min(v, p[k]); p[k] -= x; v -= x; abatido[n] += x; } });
      sobra += v;
    }
    if (cortes[i + 1]) for (const p of vivas) if (p.correcao <= hoje) andar(p, hoje, cortes[i + 1], regra, ler);
  });
  const linhas = l.map((p, i) => {
    const c = cheias[i], k = c.B < p.saldo && c.B > 0 ? p.saldo / c.B : 1; // meses negativos não deixam a dívida menor que o valor original
    return { ...p, corrigido: centavos(c.B * k), juros: centavos(c.J * k), abatido: centavos(abatido[i]), total: centavos(centavos(vivas[i].B * k) + centavos(vivas[i].J * k)), passos: c.passos.map((x) => ({ ...x, ate: diaAntes(x.ate) })) };
  });
  const de = (g) => linhas.filter((p) => p.grupo === g), prisao = somar(de("prisao"), (p) => p.total), penhora = somar(de("penhora"), (p) => p.total), extra = multa ? centavos(penhora / 10) : 0;
  if (sobra > .005) avisos.push("sobra");
  return { linhas, prisao, penhora, multa: extra, honorarios523: extra, total: centavos(prisao + penhora + extra * 2), sobra: centavos(sobra), faltas: [...faltas], avisos };
}
export { dataValida, somarMeses };
