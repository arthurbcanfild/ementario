// Lê o texto de uma sentença ou acórdão e sugere o que preencher na calculadora. Só regras, sem IA: reconhece frases comuns e mostra de onde tirou.
// Nada daqui é usado sem a pessoa marcar.
const TIPOS = [["Dano moral", /danos? mora(?:l|is)|extrapatrimonia/gi], ["Dano estético", /danos? est[ée]ticos?/gi], ["Dano material", /danos? materia(?:l|is)|danos? emergentes?|ressarc\w+|reembols\w+/gi], ["Lucros cessantes", /lucros? cessantes?/gi],
  ["Restituição", /restitu\w+|repeti[çc][ãa]o d|devolu[çc]\w+|devolver/gi], ["Aluguéis", /alugu[ée]\w*|loca[tç][íi]ci\w+/gi], ["Multa", /multa|astreintes?/gi], ["honorarios", /honor[áa]rios?/gi], ["fora", /valor (?:atualizado )?da causa|alçada|sal[áa]rios? m[íi]nimos?|limitad\w+ a|at[ée] o limite/gi], ["Cobrança", /pagamento d[aeo]|pagar|quantia de|import[âa]ncia de|valor de/gi]];
const MARCOS = [["citação", /cita[çc][ãa]o/i], ["evento danoso", /evento danoso|ato il[íi]cito|acidente|sinistro|S[úu]mula (?:n[.º°]* *)?54/i], ["sentença ou acórdão que fixou o valor", /arbitramento|fixa[çc][ãa]o|presente (?:data|decis|senten|ac[óo]rd)|desta (?:data|decis|senten)|deste (?:julgamento|ac[óo]rd)|prola[çc]|publica[çc][ãa]o d|S[úu]mula (?:n[.º°]* *)?362/i], ["cada pagamento", /cada (?:desembolso|pagamento|desconto|parcela)|respectivos? (?:desembolso|pagamento)/i], ["desembolso", /desembolso|efetivo preju[íi]zo|pagamento|S[úu]mula (?:n[.º°]* *)?43/i], ["vencimento", /vencimento/i], ["contratação", /contrata[çc][ãa]o|assinatura do contrato/i], ["ajuizamento", /ajuizamento|propositura|S[úu]mula (?:n[.º°]* *)?14\b/i], ["trânsito em julgado", /tr[âa]nsito em julgado/i]];
const MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
const DATA = /(\d{1,2})\s?[/.]\s?(\d{1,2})\s?[/.]\s?(\d{4})|(\d{1,2})[º°o]? de ([a-zç]+) de (\d{4})/i;
export function lerData(t) {
  const m = DATA.exec(t); if (!m) return "";
  const d = +(m[1] ?? m[4]), mes = m[2] ? +m[2] : MESES.indexOf(m[5].toLowerCase().replace("marco", "março")) + 1, a = +(m[3] ?? m[6]), s = `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return mes >= 1 && mes <= 12 && a > 1994 && a < 2100 && new Date(`${s}T00:00Z`).getUTCDate() === d ? s : "";
}
export const lerValor = (t) => { const s = String(t ?? "").replace(/[^\d.,-]/g, ""), v = /,\d{0,2}$/.test(s) ? +s.replace(/\./g, "").replace(",", ".") : /\.\d{1,2}$/.test(s) && !/\.\d{3}/.test(s) ? +s.replace(/,/g, "") : +s.replace(/[.,]/g, ""); return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0; };
const trechoDe = (t, i, f) => `${i > 0 ? "…" : ""}${t.slice(Math.max(0, i), f).trim()}${f < t.length ? "…" : ""}`;

// "desde 10/03/2022", "a partir da citação", "a contar do evento danoso (20/06/2024)"
function inicioDe(t) {
  const m = /(?:desde|a partir|a contar|contad[oa]s?|incidentes?|a fluir)\s+(?:d[aeo]s?|em)?\s*([^;]{3,110})/i.exec(t); if (!m) return null;
  const fim = m[1].search(/,? (?:acrescid|e (?:com|de|acrescid|juros|corre)|com juros|com corre|al[ée]m d|mais juros|bem como|pel[ao] (?:INPC|IPCA|IGP|Selic|[íi]ndice))/i), parte = fim > 0 ? m[1].slice(0, fim) : m[1];
  const data = lerData(parte), marco = MARCOS.find(([, r]) => r.test(parte))?.[0] ?? ""; return data || marco ? { data, marco } : null;
}

export function lerSentenca(texto) {
  let t = String(texto ?? "").replace(/-\s*\n\s*(?=[a-zà-ú])/g, "").replace(/\s+/g, " ").replace(/\bR[S5]\s?(?=\d)/g, "R$ ").trim(); if (!t) return null;
  // o que vale é a parte final, do "ante o exposto" em diante; sem ela, lê tudo
  let corte = -1; for (const m of t.matchAll(/(?:ante|diante|isso|face|exposto)[^.]{0,30}(?:exposto|posto)|d\s?i\s?s\s?p\s?o\s?s\s?i\s?t\s?i\s?v\s?o\b|julgo (?:parcialmente |totalmente )?procedente/gi)) if (/R\$|%/.test(t.slice(m.index))) { if (corte < 0 || m.index - corte > 1500) corte = m.index; }
  const inteiro = t; if (corte > 0) t = t.slice(corte);
  const achado = { verbas: [], honorarios: null, regra: null, datas: [], juizado: /juizados? especia/i.test(inteiro), parteFinal: corte > 0 };
  const valores = [...t.matchAll(/R\$ ?(\d[\d.]*(?:,\d{1,2})?)/g)];
  valores.forEach((m, i) => {
    const valor = lerValor(m[1]); if (valor < 1) return;
    const antes = Math.max(i ? valores[i - 1].index + valores[i - 1][0].length : 0, m.index - 220), depois = Math.min(valores[i + 1]?.index ?? t.length, m.index + 420), a = t.slice(antes, m.index), d = t.slice(m.index + m[0].length, depois);
    // o nome mais perto do valor manda; depois do valor, só vale colado ("R$ 5.000,00 a título de danos morais")
    let melhor = null; for (const [tipo, r] of TIPOS) {
      for (const x of a.matchAll(r)) { const dist = a.length - x.index + (tipo === "Cobrança" ? 400 : 0); if (!melhor || dist < melhor.dist) melhor = { tipo, dist }; }
      const p = d.slice(0, 90).search(new RegExp(r.source, "i")); if (p >= 0 && /^[^.;]{0,45}(?:t[íi]tulo|pel[ao]s?|referente|a? ?t[íi]tulo|de|por)\b/i.test(d.slice(0, p + 1)) && tipo !== "Cobrança" && (!melhor || p < melhor.dist)) melhor = { tipo, dist: p };
    }
    if (!melhor || melhor.tipo === "fora") return;
    const trecho = trechoDe(t, Math.max(antes, m.index - 110), Math.min(depois, m.index + 190));
    if (melhor.tipo === "honorarios") { achado.honorarios ??= { valor, trecho }; return; }
    const iJ = d.search(/juros|mora\b/i), iC = d.search(/corre[çc][ãa]o|corrigid|atualiza/i), parte = (x, y) => x < 0 ? "" : d.slice(x, y > x ? y : undefined);
    const correcao = inicioDe(parte(iC, iJ)), juros = inicioDe(parte(iJ, iC)), nova = { nome: melhor.tipo, valor, dobro: /em dobro|dobrad/i.test(a.slice(-120) + d.slice(0, 80)) && melhor.tipo === "Restituição", correcao: correcao?.data ?? "", correcaoMarco: correcao?.marco ?? "", juros: juros?.data ?? "", jurosMarco: juros?.marco ?? "", cada: /^[^;.]{0,60}(?:para|a) cada (?:um|uma|autor|r[ée]u)/i.test(d), trecho };
    const igual = achado.verbas.findIndex((v) => v.nome === nova.nome && v.valor === valor); if (igual < 0) achado.verbas.push(nova);
  });
  const h = /honor[áa]rios?[^%;]{0,260}?(\d{1,2}(?:,\d{1,2})?) ?%/i.exec(t);
  if (h && lerValor(h[1]) <= 30) achado.honorarios = { pct: lerValor(h[1]), sobre: /valor (?:atualizado |corrigido )?(?:atribu[íi]do [àa] |da )causa/i.test(t.slice(h.index + h[0].length, h.index + h[0].length + 90)) ? "causa" : "condenacao", trecho: trechoDe(t, h.index, h.index + h[0].length + 90) };
  const indice = /IPCA ?-? ?E\b/.exec(t) ?? /IGP ?-? ?M\b/i.exec(t) ?? /INPC|iCGJ|[íi]ndice(?:s)? (?:oficia(?:l|is) )?(?:divulgados? )?(?:pel|d)a Corregedoria/i.exec(t) ?? /IPCA/.exec(t), sigla = !indice ? "" : /E$/.test(indice[0]) && /IPCA/.test(indice[0]) ? "IPCAE" : /IGP/i.test(indice[0]) ? "IGPM" : /IPCA/.test(indice[0]) ? "IPCA" : "INPC";
  const taxa = [...t.matchAll(/(\d{1,2}(?:,\d{1,2})?) ?% ?(?:\([^)]{2,30}\) ?)?(?:ao|por) m[êe]s/gi)][0], selic = /selic|taxa legal|juros (?:de mora )?legais|art(?:igo|\.)? ?406|1\.?368/i.exec(t), nova = /14\.?905|(?:29|30)[/.]0?8[/.]2024/.test(t), onde = taxa ?? selic ?? indice;
  if (onde) achado.regra = { tipo: taxa ? "mista" : "stj", indice: sigla === "IPCA" && nova && /INPC/.test(t) ? "INPC" : sigla || "INPC", taxa: taxa ? lerValor(taxa[1]) || 1 : 1, trecho: trechoDe(t, Math.max(0, onde.index - 90), onde.index + 150) };
  const vistas = new Set(); for (const m of inteiro.matchAll(new RegExp(DATA.source, "gi"))) { const data = lerData(m[0]), perto = inteiro.slice(Math.max(0, m.index - 70), m.index), marco = MARCOS.map(([n, r]) => [n, perto.search(r)]).filter((x) => x[1] >= 0).sort((x, y) => y[1] - x[1])[0]?.[0]; if (data && marco && !vistas.has(marco + data)) { vistas.add(marco + data); achado.datas.push({ data, marco }); } }
  return achado.verbas.length || achado.honorarios || achado.regra ? achado : null;
}
