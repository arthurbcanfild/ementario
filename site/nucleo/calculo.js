// Conta do cumprimento de sentença cível. Só números: não conhece a página nem a internet, para poder ser testada.
// Segue o método da planilha da contadoria do TJSC (tjsc.jus.br/atualizacao-monetaria, versão de 12/2026). Datas em AAAA-MM-DD.
//
// Correção: índice mensal distribuído pelos dias do mês (composto). Juros: sempre simples, sobre o valor corrigido.
// Juros legais: 0,5% ao mês até 10/01/2003; Selic, que já traz a correção, até 29/08/2024 (Tema 1.368 do STJ);
// taxa legal, com correção pelo IPCA, desde 30/08/2024 (Lei 14.905/2024 e Resolução CMN 5.171/2024).
export const VIRADA = "2024-08-30"; // começo da Lei 14.905/2024
export const CC2002 = "2003-01-11"; // começo do Código Civil de 2002
const DIA = 864e5, num = (d) => Date.UTC(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (t) => new Date(t).toISOString().slice(0, 10), mesDe = (d) => +d.slice(0, 4) * 12 + (d.slice(5, 7) - 1);
const nomeMes = (m) => `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, "0")}`, diasNoMes = (m) => new Date(Date.UTC(Math.floor(m / 12), m % 12 + 1, 0)).getUTCDate();
export const dataValida = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? "") && iso(num(d)) === d;
export const somarMeses = (d, n) => { const m = mesDe(d) + n; return `${nomeMes(m)}-${String(Math.min(+d.slice(8), diasNoMes(m))).padStart(2, "0")}`; };
export const diaSeguinte = (d) => d && iso(num(d) + DIA);

// indices = { INPC: { de: "1995-07", taxas: [2.46, …] }, … }: uma taxa por mês, em %.
export function leitor(indices, faltas) {
  const taxa = (serie, m) => {
    const s = indices[serie], v = s && s.taxas[m - mesDe(s.de)];
    if (v == null) { faltas.add(`${serie} ${nomeMes(m)}`); return 0; }
    return v;
  };
  // soma ou multiplica mês a mês, na parte dos dias de cada mês que cai em [a, b)
  const porMes = (a, b, junta) => {
    for (let m = mesDe(a); m <= mesDe(b); m++) {
      const ini = Math.max(num(a), num(`${nomeMes(m)}-01`)), fim = Math.min(num(b), num(`${nomeMes(m + 1)}-01`));
      if (fim > ini) junta(m, (fim - ini) / DIA / diasNoMes(m));
    }
  };
  return {
    fator(serie, a, b) { let f = 1; porMes(a, b, (m, p) => { f *= (1 + taxa(serie, m) / 100) ** p; }); return f; },
    soma(serie, a, b) { let s = 0; porMes(a, b, (m, p) => { s += p * (typeof serie === "number" ? serie : taxa(serie, m)); }); return s / 100; },
    selicMenosIpca(a, b) { let s = 0; porMes(a, b, (m, p) => { s += p * Math.max(0, taxa("SELIC", m) - Math.max(0, taxa("IPCA", m))); }); return s / 100; },
  };
}

// Leva uma parcela de a até b (b não conta). p.B é o valor corrigido; p.J, os juros.
export function andar(p, a, b, regra, ler) {
  if (a >= b) return;
  const corrige = p.correcao && a >= p.correcao, rende = p.juros && a >= p.juros, legal = regra.tipo !== "titulo", nova = legal && a >= VIRADA;
  const anotar = (oque, valor, modo) => {
    const u = p.passos?.at(-1);
    if (u && u.oque === oque && u.ate === a) { u.ate = b; u.valor = modo === "x" ? u.valor * valor : u.valor + valor; } else p.passos?.push({ de: a, ate: b, oque, valor, modo });
  };
  if (regra.tipo === "stj" && rende && !nova && a >= CC2002) {
    const menos = !corrige && p.correcao && regra.antes === "menos", r = menos ? ler.selicMenosIpca(a, b) : ler.soma("SELIC", a, b);
    p.J += p.B * r; anotar(menos ? "Selic menos IPCA" : "Selic", r, "%"); return;
  }
  const serie = nova ? "IPCA" : regra.indice;
  if (corrige && serie) { const f = ler.fator(serie, a, b); p.B *= f; p.J *= f; anotar(serie, f, "x"); }
  if (rende) {
    const taxa = legal && a < CC2002 ? .5 : regra.taxa, r = nova ? ler.soma("LEGAL", a, b) : ler.soma(taxa, a, b);
    p.J += p.B * r; anotar(nova ? "Taxa legal" : `Juros de ${String(taxa).replace(".", ",")}% ao mês`, r, "%");
  }
}

function abater(vivas, valor) { // primeiro os juros, depois o principal (art. 354 do Código Civil)
  for (const k of ["J", "B"]) {
    const tudo = vivas.reduce((s, p) => s + p[k], 0); if (tudo <= 0) continue;
    const parte = Math.min(1, valor / tudo); valor -= tudo * parte; for (const p of vivas) p[k] *= 1 - parte;
  }
  return valor;
}

const comeco = (p) => [p.correcao, p.juros].filter(Boolean).sort()[0] ?? "";
function correr(parcelas, { data, regra, pagamentos = [], multa }, ler, comPassos) {
  const vivas = parcelas.map((p) => ({ ...p, B: p.valor, J: 0, passos: comPassos ? [] : null })); let sobra = 0, extras = [];
  const cortes = [...new Set([CC2002, VIRADA, data, multa?.fim, ...pagamentos.map((p) => p.data), ...parcelas.flatMap((p) => [p.correcao, p.juros])].filter((d) => d && d <= data))].sort();
  for (let i = 0; i < cortes.length; i++) {
    const hoje = cortes[i], existem = () => [...vivas, ...extras].filter((p) => comeco(p) <= hoje);
    for (const g of pagamentos) if (g.data === hoje) sobra += abater(existem(), g.valor);
    if (multa?.fim === hoje) for (const [grupo, sim] of [["multa", true], ["honorarios523", multa.honorarios]]) if (sim) for (const p of vivas) if (comeco(p) <= hoje) {
      extras.push({ ...p, grupo, B: p.B / 10, J: p.J / 10, passos: null });
    }
    if (cortes[i + 1]) for (const p of [...vivas, ...extras]) andar(p, hoje, cortes[i + 1], regra, ler);
  }
  return { parcelas: [...vivas, ...extras], sobra };
}

// Uma verba que se repete todo mês vira uma parcela por mês; os juros de cada uma nunca começam antes dela.
export function abrirVerba(v) {
  const valor = v.valor * (v.dobro ? 2 : 1);
  if (!v.ate) return [{ ...v, valor }];
  const saida = [];
  for (let i = 0, d = v.correcao; d <= v.ate && i < 600; d = somarMeses(v.correcao, ++i)) saida.push({ ...v, valor, correcao: d, juros: v.juros && (v.juros > d ? v.juros : d) });
  return saida;
}

export const centavos = (x) => Math.round(x * 100) / 100, somar = (l, f) => l.reduce((s, x) => centavos(s + f(x)), 0);
export function calcular(pedido, indices) {
  const { regra, verbas, honorarios: h, custas = [] } = pedido, faltas = new Set(), ler = leitor(indices, faltas), avisos = [];
  // o dia de partida não conta e o último conta, como na planilha do tribunal: por dentro, tudo anda um dia
  const data = diaSeguinte(pedido.data), pagamentos = (pedido.pagamentos ?? []).map((p) => ({ ...p, data: diaSeguinte(p.data) })), multa = pedido.multa?.fim && pedido.multa.fim <= pedido.data ? { ...pedido.multa, fim: diaSeguinte(pedido.multa.fim) } : null;
  const condenacao = verbas.flatMap((v, i) => abrirVerba(v).map((p) => ({ ...p, grupo: "condenacao", verba: i })));
  const parcelas = [...condenacao, ...custas.map((c, i) => ({ ...c, juros: "", grupo: "custas", verba: i }))];
  if (h?.pct && h.sobre !== "causa") parcelas.push(...condenacao.map((p) => ({ ...p, valor: p.valor * h.pct / 100, grupo: "honorarios", verba: 0 })));
  else if (h) parcelas.push({ valor: h.valor * (h.pct ? h.pct / 100 : 1), correcao: h.correcao, juros: h.juros, grupo: "honorarios", verba: 0 });
  for (const p of parcelas) { p.correcao = diaSeguinte(p.correcao); p.juros = diaSeguinte(p.juros); if (comeco(p) > data) avisos.push("futuro"); }
  const cheio = correr(parcelas, { data, regra }, ler, true), final = pagamentos.length || multa ? correr(parcelas, { data, regra, pagamentos, multa }, ler) : cheio;
  // a correção pode ter meses negativos, mas não deixa a dívida menor que o valor original
  cheio.parcelas.forEach((p, i) => { if (p.B < p.valor) { const k = p.valor / p.B; for (const l of final === cheio ? [cheio] : [cheio, final]) { l.parcelas[i].B *= k; l.parcelas[i].J *= k; } } });
  const linhas = [], voltar = (d) => d && iso(num(d) - DIA);
  for (const p of cheio.parcelas) {
    let l = linhas.find((x) => x.grupo === p.grupo && x.verba === p.verba); if (!l) linhas.push(l = { grupo: p.grupo, verba: p.verba, parcelas: [] });
    l.parcelas.push({ valor: centavos(p.valor), correcao: voltar(p.correcao), juros: voltar(p.juros), corrigido: centavos(p.B), acrescimo: centavos(p.J), total: centavos(centavos(p.B) + centavos(p.J)), passos: p.passos.map((x) => ({ ...x, ate: voltar(x.ate) })) });
  }
  for (const l of linhas) for (const k of ["valor", "corrigido", "acrescimo", "total"]) l[k] = somar(l.parcelas, (p) => p[k]);
  const bruto = somar(linhas, (l) => l.total), dos = (g) => centavos(final.parcelas.filter((p) => g(p.grupo)).reduce((s, p) => s + p.B + p.J, 0));
  const saldo = pagamentos.length ? dos((g) => g !== "multa" && g !== "honorarios523") : bruto, m = dos((g) => g === "multa"), h5 = dos((g) => g === "honorarios523");
  if (final.sobra > .005) avisos.push("sobra");
  return { linhas, bruto, pago: somar(pagamentos, (p) => p.valor), abatido: centavos(bruto - saldo), saldo, multa: m, honorarios523: h5, total: centavos(saldo + m + h5), sobra: centavos(final.sobra), faltas: [...faltas], avisos: [...new Set(avisos)] };
}
