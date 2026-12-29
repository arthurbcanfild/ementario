// Como decide cada vara: contas puras, sem tela.
import { semAcento, radical, VAZIAS } from "./texto.js";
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
export function porcentos([todo, parte, nada]) { // o aceito (todo + parte) arredonda primeiro: assim a soma das linhas é sempre o número que aparece nas listas
  const n = todo + parte + nada; if (!n) return [0, 0, 0];
  const sim = Math.round((100 * (todo + parte)) / n), tudo = Math.min(sim, Math.round((100 * todo) / n)); return [tudo, sim - tudo, 100 - sim];
}
// Argumentos do lugar e do assunto escolhidos, do mais acolhido para o menos. d = { nomes: [[argumento, de quem é]], conta: [[nº do argumento, do assunto, da vara, acolheu, rejeitou]] }
export function argumentos(d, b, { comarca = null, vara = null, assunto = null } = {}, minimo = MINIMO) {
  const soma = new Map(); for (const [i, a, v, sim, nao] of d.conta) { if ((assunto != null && a !== assunto) || (vara != null ? v !== vara : comarca != null && b.varas[v].comarca !== comarca)) continue; const x = soma.get(i) ?? soma.set(i, { sim: 0, n: 0, varas: new Set() }).get(i); x.sim += sim; x.n += sim + nao; x.varas.add(v); }
  return [...soma].filter(([, x]) => x.n >= minimo && (comarca != null || vara != null || x.varas.size > 2)).map(([id, x]) => ({ id, nome: d.nomes[id][0], lado: d.nomes[id][1], sim: x.sim, n: x.n, pct: Math.round((100 * x.sim) / x.n) })).sort((x, y) => y.sim / y.n - x.sim / x.n || y.n - x.n); // no estado, texto repetido de uma vara só não vira linha
}

// O que o cartão da página do tema diz. x = uma linha de varas/temas.json; d = o arquivo todo, que tem o período. Com poucas sentenças, a conta vai sem porcentagem.
export const POUCAS = 40;
export function fraseDoTema(d, x) {
  const dia = (s) => s.split("-").reverse().join("/"), de = d.de.slice(0, 4) === d.ate.slice(0, 4) ? dia(d.de).slice(0, 5) : dia(d.de), poucas = x.n < POUCAS;
  const quanto = poucas ? (x.sim === x.n ? `nas ${x.n}` : `em ${x.sim} das ${x.n}`) : `em ${Math.round((100 * x.sim) / x.n)}% das ${x.n.toLocaleString("pt-BR")}`;
  return `De ${de} a ${dia(d.ate)}, ${x.crime ? "o juiz condenou" : "quem entrou com a ação ganhou"} ${quanto} sentenças que julgaram o caso, no todo ou em parte.${x.nota ? ` A conta junta ${x.nota}.` : ""}${poucas ? " São poucas: use como exemplo." : ""} Escolha a comarca e a vara.`;
}
export const temasDoAssunto = (d, assunto) => Object.entries(d?.temas ?? {}).filter(([, x]) => x.assunto === assunto).map(([slug, x]) => ({ slug, titulo: x.titulo }));

// Nome do assunto como o tribunal registra, às vezes pela metade ("Leve (Criminal)"). Aqui vai o que falta para entender. Conferido nas próprias sentenças.
const ESCLARECE = [[/^(Leve|Grave) \(Criminal\)$/, "Lesão corporal"], [/^(Oncológico|Padronizado|Não padronizado|Registrado na ANVISA)$/, "Medicamento"], [/^(Cirurgia|Urgência)$/, "Saúde"], [/^Urbano \(art\. 60\)$/, "Auxílio-doença"],
  [/^Comissão$/, "Corretagem"], [/^(Licenças|Pagamento em Pecúnia)$/, "Servidor público, licença-prêmio"], [/^Classificação e\/ou Preterição$/, "Concurso público"], [/^Destruição ou Degradação$/, "Dano ambiental"], [/^Imissão$/, "Imissão na posse"]];
export const esclarecer = (nome) => ESCLARECE.find(([r]) => r.test(nome))?.[1] ?? "";
// Palavras do dia a dia que levam ao nome oficial
const APELIDOS = [[/^Inclusão Indevida/, "nome sujo negativação negativado serasa spc"], [/v[ôo]o$|^Transporte Aéreo|^Overbooking|^Extravio de bagagem/i, "avião aérea companhia passagem aeroporto mala"], [/^Acidente de trânsito/i, "carro moto batida colisão atropelamento"],
  [/^Fornecimento de Energia/, "luz celesc"], [/^Fornecimento de Água/, "saneamento casan"], [/^(Auxílio-(Acidente|Doença)|Aposentadoria|Incapacidade|Pensão por Morte|Urbano|Rural)/, "inss benefício previdenciário"], [/^Benefício Assistencial/, "inss bpc loas"],
  [/^(Locação de imóvel|Despejo|Cobrança de Aluguéis)/, "aluguel inquilino locador"], [/^(Inventário|Administração de herança)/, "herança herdeiro espólio"], [/Medicamento|Oncológico|adronizado$|ANVISA|^Tratamento Médico|^Cirurgia|^Urgência/, "remédio sus saúde"], [/^Planos de Saúde/, "convênio unimed"],
  [/^CNH/, "carteira de motorista detran multa"], [/^Multas e demais/, "trânsito infração"], [/^(Dívida Ativa|IPTU|ITBI|ICMS|ISS|IPVA|ITCD|IRPF)/, "imposto tributo execução fiscal"], [/^(Empréstimo|Reserva de Margem|Cartão de Crédito|Contratos bancários|Descontos Indevidos)/, "banco rmc"],
  [/^Revisão de Juros/, "juros abusivos banco financiamento"], [/^Alienação fiduciária/, "busca e apreensão veículo financiamento"], [/^Telefonia/, "celular operadora internet"], [/^(Despesas Condominiais|Condomínio)/, "taxa de condomínio"], [/^Tráfico de Drogas/, "entorpecente maconha cocaína"], [/^Crimes de Trânsito/, "embriaguez dirigir bêbado"], [/^Crimes do Sistema Nacional de Armas/, "porte posse arma de fogo"]];

const palavras = (s) => semAcento(s.normalize("NFKD")).match(/[a-z0-9]+\.?/g) ?? [];
const casa = (t, p) => { const abrev = p.endsWith("."), x = abrev ? p.slice(0, -1) : p; return x.startsWith(t) || (abrev && x.length > 2 && t.startsWith(x)) || (t.length > 3 && radical(t) === radical(x)); };
// O que a pessoa digitou contra as opções, em qualquer ordem e sem acento. Primeiro as que começam igual; o "extra" (comarca, apelido) vale menos que o nome.
export function procurar(texto, itens) {
  const todas = palavras(texto).map((t) => t.replace(".", "")), uteis = todas.filter((t, i) => i === todas.length - 1 || !VAZIAS.has(t)), ts = uteis.length > 1 && VAZIAS.has(uteis.at(-1)) ? uteis.slice(0, -1) : uteis; if (!ts.length) return itens;
  const nota = (x) => { const n = palavras(x.nome), e = palavras(`${x.detalhe ?? ""} ${x.extra ?? ""}`); if (!ts.every((t) => n.some((p) => casa(t, p)) || e.some((p) => casa(t, p)))) return 9; if (!ts.every((t) => n.some((p) => casa(t, p)))) return 3; return n.join(" ").startsWith(todas.join(" ")) ? 0 : casa(ts[0], n[0]) ? 1 : 2; };
  return itens.map((x) => [nota(x), x]).filter(([n]) => n < 9).map(([n, x]) => [n + (x.conta < MINIMO ? 4 : 0), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}
// Assuntos com o número de sentenças julgadas, do que tem mais para o que tem menos
export function assuntosCom(b, linhas) {
  const n = new Map(), tudo = new Map(); for (const l of linhas) tudo.set(l.assunto, (tudo.get(l.assunto) ?? 0) + l.n); // conta: só as que julgaram, para o mínimo e a ordem; total: o número que aparece
  for (const l of linhas) if (!l.cobranca && (CIVEL.includes(l.resultado) || CRIME.includes(l.resultado))) n.set(l.assunto, (n.get(l.assunto) ?? 0) + l.n);
  return [...n].sort((x, y) => y[1] - x[1]).map(([id, conta]) => ({ valor: id, nome: b.assuntos[id], detalhe: esclarecer(b.assuntos[id]), extra: APELIDOS.filter(([r]) => r.test(b.assuntos[id])).map((a) => a[1]).join(" "), conta, total: tudo.get(id) }));
}
