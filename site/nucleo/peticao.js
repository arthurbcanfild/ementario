// Montagem da petição: junta o modelo do tema, o que a pessoa escreveu e as decisões escolhidas. Sem tela, sem rede e sem IA.
import { referenciaAbnt, citacao } from "./citar.js"; import { CORTE } from "../config.js";

const MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
export const dataPorExtenso = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso ?? ""); return m && MESES[m[2] - 1] ? `${Number(m[3])}${m[3] === "01" ? "º" : ""} de ${MESES[m[2] - 1]} de ${m[1]}` : ""; };
// "1.234,56", "1234,5" e "1234" viram número; o que não for valor vira null
export function lerValor(s) {
  const t = String(s ?? "").replace(/[R$\s\u00a0]/g, ""); if (!/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(t)) return null;
  const n = Number(/^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : null;
}
export const emReais = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");

export const PRIORIDADES = {
  idoso: ["60 anos ou mais", "pessoa com 60 anos ou mais (art. 1.048, I, do Código de Processo Civil)"],
  doenca: ["Doença grave", "pessoa com doença grave (art. 1.048, I, do Código de Processo Civil)"],
  deficiencia: ["Pessoa com deficiência", "pessoa com deficiência (art. 9º, VII, da Lei 13.146/2015)"],
};
// Leis que toda petição daqui pode citar: entram na conferência do texto oficial junto com as de cada tema
export const FONTES_COMUNS = ["CPC 98", "CPC 99 §3", "CPC 1048 I", "CPC 344", "CPC 85", "CPC 319 VII", "CPC 292", "JEC 20", "STJ S481"];

// ---------- campos que toda petição tem
const pessoa = (l) => [{ id: `${l}_nome`, nome: "Nome completo" }, { id: `${l}_civil`, nome: "Estado civil", ex: "solteira" }, { id: `${l}_profissao`, nome: "Profissão" }, { id: `${l}_doc`, nome: "CPF", teclado: "numeric" }, { id: `${l}_endereco`, nome: "Endereço com CEP" }, { id: `${l}_contato`, nome: "Telefone e e-mail" }];
const empresa = (l) => [{ id: `${l}_nome`, nome: "Nome da empresa", falta: `nome da empresa ${l === "autor" ? "autora" : "ré"}` }, { id: `${l}_doc`, nome: "CNPJ", teclado: "numeric" }, { id: `${l}_endereco`, nome: "Endereço com CEP" }, { id: `${l}_contato`, nome: "E-mail ou telefone" }];
const donos = (l, campos) => campos.map((c) => ({ tipo: "texto", parte: l, falta: `${c.nome.toLowerCase().replace("cpf", "CPF").replace("cnpj", "CNPJ").replace("cep", "CEP")} da parte ${l === "autor" ? "autora" : "ré"}`, ...c }));
export function camposDasPartes(op, lado) {
  const de = (l) => donos(l, op.empresa[l] ? empresa(l) : pessoa(l));
  return lado === "autor" ? { autor: de("autor"), reu: de("reu") } : { reu: de("reu"), autor: donos("autor", [{ id: "autor_nome", nome: "Nome" }]) };
}
export const camposDoJuizo = (op, lado) => [
  { id: "comarca", nome: "Cidade (comarca)", tipo: "texto", ex: "Lages/SC", falta: "cidade" },
  ...(op.juizo === "vara" ? [{ id: "vara", nome: "Número da vara, se já souber", tipo: "texto", ex: "2ª", falta: "nº da" }] : []),
  ...(lado === "reu" ? [{ id: "processo", nome: "Número do processo", tipo: "texto", teclado: "numeric", falta: "número do processo" }] : []),
  ...(op.advogado ? [{ id: "advogado", nome: "Nome e OAB de quem assina", tipo: "texto", ex: "Nome completo, OAB/SC 00.000", falta: "nome e OAB" }] : []),
];

// ---------- argumentos
export const contagem = (a) => { const sim = a.aceitou.length, nao = a.recusou.length; return { sim, nao, total: sim + nao }; };
export function fraseDaContagem(a) {
  const { sim, nao, total } = contagem(a), d = (n) => (n === 1 ? "decisão lida" : "decisões lidas");
  if (total < 4) return `${total === 1 ? "Só 1" : `Só ${total}`} ${d(total)} sobre este ponto: ${nao ? `${sim} ${sim === 1 ? "aceitou" : "aceitaram"} e ${nao} ${nao === 1 ? "recusou" : "recusaram"}` : sim === 1 ? "aceitou" : "todas aceitaram"}`;
  return nao ? `Aceito em ${sim} de ${total} decisões lidas sobre este ponto` : `Aceito nas ${total} decisões lidas sobre este ponto`;
}
export const marcadosDeInicio = (L) => new Set(L.argumentos.filter((a) => a.marcado).map((a) => a.id));
const vale = (x, marcados) => !x.se || marcados.has(x.se), textoDe = (x) => (typeof x === "string" ? x : x.texto);
// os textos que entram na peça com os argumentos marcados: dizem quais campos aparecem no formulário
function textosAtivos(L, marcados, semResposta = new Set()) {
  return [...L.fatos.filter((x) => vale(x, marcados)).map(textoDe), ...L.argumentos.filter((a) => marcados.has(a.id)).flatMap((a) => [...a.texto, ...a.caso, ...(semResposta.has(a.id) ? [] : a.rebate ?? [])]), ...L.pedidos.filter((x) => vale(x, marcados)).map(textoDe)];
}
export const usados = (textos) => new Set(textos.flatMap((t) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1])));
export const camposAtivos = (L, marcados, semResposta) => { const u = usados(textosAtivos(L, marcados, semResposta)); return L.campos.filter((c) => u.has(c.id)); };
export function valorDaCausa(L, marcados, v, semResposta) {
  if (lerValor(v.valor_causa) !== null) return lerValor(v.valor_causa);
  const l = camposAtivos(L, marcados, semResposta).filter((c) => c.soma).map((c) => lerValor(v[c.id])).filter((n) => n !== null);
  return l.length ? l.reduce((s, n) => s + n, 0) : null;
}

// ---------- texto com lacunas: cada pedaço é { t } fixo ou { t, campo, vazio } preenchido pela pessoa
function pedacos(texto, campos, v) {
  return texto.split(/(\{\w+\})/).filter(Boolean).map((x) => {
    const id = /^\{(\w+)\}$/.exec(x)?.[1]; if (!id) return { t: x };
    const c = campos.get(id) ?? { nome: id }, bruto = String(v[id] ?? "").trim();
    const n = c.tipo === "valor" ? lerValor(bruto) : null, t = c.tipo === "data" ? dataPorExtenso(bruto) : c.tipo === "valor" ? (n === null ? "" : emReais(n)) : bruto.replace(/\s*\n+\s*/g, "; ").replace(/[\s.;,]+$/, "");
    return t ? { t, campo: id } : { t: `[${c.falta ?? c.nome.charAt(0).toLowerCase() + c.nome.slice(1)}]`, campo: id, vazio: true };
  });
}
// ---------- jurisprudência: o trecho da ementa que decide o ponto, copiado como o tribunal escreveu
const corte = (d) => (d.tribunal === "TRSC" ? "a Turma Recursal de Santa Catarina" : `o ${CORTE[d.tribunal]?.[1] ?? d.tribunal}`), unir = (t) => t.replace(/\s+/g, " ").trim(), TRECHO = 900;
// Quando ninguém escolheu o trecho: a tese de julgamento; se não houver, a ementa até onde couber, sempre com o corte marcado
export function trechoAutomatico(ementa) {
  const e = unir(ementa), tese = /Teses? de julgamento:?\s*["“]?\s*(.+?)["”]?\s*(?=Dispositivos? relevantes? citad|Jurisprudência relevante|$)/i.exec(e)?.[1];
  const base = tese && tese.length > 40 ? tese : e; if (base.length <= TRECHO) return base;
  const corta = base.slice(0, TRECHO), ponto = Math.max(corta.lastIndexOf(". "), corta.lastIndexOf("; ")); return `${corta.slice(0, ponto > 200 ? ponto + 1 : corta.lastIndexOf(" "))} [...]`;
}
// O trecho do modelo só vale se cada parte dele estiver na ementa publicada: nada de citação que o tribunal não escreveu
export function trechoDaEmenta(d, escolhido) {
  const e = unir(d.ementa ?? ""); return escolhido && unir(escolhido).split("[...]").every((x) => e.includes(x.trim())) ? unir(escolhido) : trechoAutomatico(e);
}
// Como o trecho aparece na peça: sem o número do item, que solto não diz nada (se o trecho traz a sequência, ela fica), e com o corte marcado quando começa ou para no meio da frase
const ITEM = String.raw`(?:\d+(?:\.\d+)*[.)]?|\((?:[ivxlc]+|\d+|[a-z])\)|[IVXLC]+[.)])\s+`;
export function emCitacao(t) {
  const partes = t.split(/\s*\[\.\.\.\]\s*/), comSequencia = partes.some((p) => new RegExp(String.raw`[.;]\s+(?:\d+(?:\.\d+)*[.)]|\((?:[ivxlc]+|\d+)\))\s`).test(p));
  const x = (comSequencia ? partes : partes.map((p) => p.replace(new RegExp(`^${ITEM}`), ""))).join(" [...] ").trim();
  return `${/^[a-zà-ú]/.test(x) ? "[...] " : ""}${/[.!?\])"”]$/.test(x) ? x : `${x.replace(/[\s,;:]+$/, "")} [...]`}`;
}
const CASO = ["No caso concreto,", "No presente caso,", "Na hipótese dos autos,", "No caso em análise,"]; // o modelo escreve o primeiro; a peça alterna
const ORDEM = (d) => { const o = ["STF", "STJ", "TST", "TJSC", "TRSC"].indexOf(d.tribunal); return o < 0 ? 9 : o; }; // de cima para baixo, com Santa Catarina antes dos outros estados
const ABERTURAS = [(d) => `Nesse sentido, colhe-se da jurisprudência d${corte(d)}:`, (d) => `Sobre o tema, decidiu ${corte(d)}:`, (d) => `A propósito, é o entendimento d${corte(d)}:`];
const OUTRA = (d, antes, i) => (antes.tribunal === d.tribunal ? ["E ainda:", "Do mesmo modo:"][i % 2] : `No mesmo sentido, decidiu ${corte(d)}:`);

const ROMANO = ["", "I", "II", "III", "IV", "V"];
const comAte = (l) => l.map((x, i) => (i === l.length - 1 ? `${x}.` : i === l.length - 2 ? `${x}; e` : `${x};`));

// Devolve os blocos da peça: { tipo, pedacos } e, nas decisões, o `uid`.
export function montarPeca({ modelo, lado, valores = {}, marcados, citar = new Map(), semResposta = new Set(), docs = new Map(), fontes = {}, op, hoje = new Date() }) {
  const L = modelo[lado], v = { ...valores }, B = [], partes = camposDasPartes(op, lado), autora = lado === "autor", vara = op.juizo === "vara";
  const total = valorDaCausa(L, marcados, v, semResposta); v.valor_causa = total === null ? "" : emReais(total).replace("R$ ", "");
  const campos = new Map([...L.campos, ...camposDoJuizo(op, lado), ...partes.autor, ...partes.reu, { id: "valor_causa", nome: "Valor da causa", tipo: "valor", falta: "valor da causa" }].map((c) => [c.id, c]));
  const add = (tipo, texto, mais = {}) => B.push({ tipo, pedacos: pedacos(texto, campos, v), ...mais });
  const quem = (l) => (op.empresa[l] ? `{${l}_nome}, com CNPJ nº {${l}_doc} e sede em {${l}_endereco}, {${l}_contato}` : `{${l}_nome}, {${l}_civil}, {${l}_profissao}, com CPF nº {${l}_doc} e residência em {${l}_endereco}, {${l}_contato}`);
  const defesa = op.advogado ? ", com advogado(a) constituído(a) na procuração anexa," : ",";
  add("enderecamento", vara ? "Ao Juízo da {vara} Vara Cível da Comarca de {comarca}" : "Ao Juizado Especial Cível da Comarca de {comarca}");
  if (!autora) add("p", "Processo nº {processo}", { solto: true });
  if (PRIORIDADES[op.prioridade]) add("p", `Prioridade na tramitação: ${PRIORIDADES[op.prioridade][1]}`, { solto: true, forte: true });
  if (autora) {
    add("p", `${quem("autor")}${defesa} vem propor a presente`); add("acao", L.acao); add("p", `contra ${quem("reu")}, pelos fatos e fundamentos a seguir.`);
  } else {
    add("p", `${quem("reu")}${defesa} vem, na ação proposta por {autor_nome}, apresentar sua`); add("acao", L.acao); add("p", "pelos fatos e fundamentos a seguir.");
  }
  let n = 1; const transcritas = new Map(), citadas = new Map(), limpo = (x) => x.replace(/[{}]/g, "");
  add("h2", `${ROMANO[n++]}. ${autora ? "Dos fatos" : "Da síntese do pedido e dos fatos"}`);
  for (const x of L.fatos) if (vale(x, marcados)) add("p", textoDe(x));
  const marcou = L.argumentos.filter((a) => marcados.has(a.id)), previas = marcou.filter((a) => a.preliminar), args = [...previas, ...marcou.filter((a) => !a.preliminar)]; // na defesa, a falha do processo vem antes do mérito
  args.forEach((a, i) => {
    if (previas.length && i === 0) add("h2", `${ROMANO[n++]}. ${previas.length > 1 ? "Das preliminares" : "Da preliminar"}`);
    if (i === previas.length) add("h2", `${ROMANO[n++]}. ${autora ? "Do direito" : "Do mérito"}`);
    add("h3", `${i + 1}. ${a.topico}`, { arg: a.id });
    for (const t of a.texto) add("p", t);
    for (const k of a.transcreva ?? []) if (fontes[k]) add("cita", `“${fontes[k].texto.replace(/^["“]|["”]$/g, "")}” (${fontes[k].nome})`);
    const l = (citar.get(a.id) ?? a.cite).map((u) => docs.get(u)).filter(Boolean).sort((x, y) => ORDEM(x) - ORDEM(y)); for (const d of l) citadas.set(d.uid, d);
    if (op.citacao === "referencia") { if (l.length) add("p", `Nesse sentido: ${l.map((d) => limpo(citacao(d).slice(1, -1))).join("; ")}.`); }
    else {
      const velhas = []; let antes, iguais = 0;
      for (const d of l) {
        const t = limpo(op.citacao === "ementa" ? unir(d.ementa) : trechoDaEmenta(d, a.trechos?.[d.uid])), ja = transcritas.get(d.uid + t);
        if (ja) { velhas.push(`${limpo(citacao(d).slice(1, -1))} (item ${ja})`); continue; } // o mesmo trecho não se repete na peça
        transcritas.set(d.uid + t, i + 1); add("p", antes ? OUTRA(d, antes, iguais++) : ABERTURAS[i % ABERTURAS.length](d)); antes = d;
        B.push({ tipo: "cita", uid: d.uid, pedacos: [{ t: op.citacao === "ementa" ? t : emCitacao(t), italico: true }, { t: ` ${limpo(citacao(d))}` }] });
      }
      if (velhas.length) add("p", `${antes ? "Aplica-se ao ponto, ainda," : "Aplica-se ao ponto"} ${velhas.length > 1 ? "o que foi decidido nos julgados já transcritos" : "o que foi decidido no julgado já transcrito"}: ${velhas.join("; ")}.`);
    }
    for (const t of a.caso) add("p", t.replace(/^No caso concreto,/, CASO[i % CASO.length]));
    if (!semResposta.has(a.id)) for (const t of a.rebate ?? []) add("p", t);
  });
  add("h2", `${ROMANO[n]}. Dos pedidos`);
  add("p", `Diante do exposto, a parte ${autora ? "autora" : "ré"} requer:`);
  const meus = L.pedidos.filter((x) => vale(x, marcados)), itens = [];
  if (op.gratuidade) itens.push(op.empresa[lado] ? "a gratuidade da justiça, nos termos do art. 98 do Código de Processo Civil e da Súmula 481 do Superior Tribunal de Justiça, conforme os documentos anexos" : "a gratuidade da justiça, nos termos dos arts. 98 e 99, § 3º, do Código de Processo Civil, por não ter condições de pagar as despesas do processo sem prejuízo do próprio sustento");
  if (PRIORIDADES[op.prioridade]) itens.push("a prioridade na tramitação do processo");
  itens.push(...meus.filter((x) => x.antes).map(textoDe));
  if (autora) itens.push(vara ? "a citação da parte ré para apresentar contestação, sob pena de revelia, nos termos do art. 344 do Código de Processo Civil" : "a citação da parte ré para comparecer à audiência de conciliação, sob pena de serem reputados verdadeiros os fatos alegados, nos termos do art. 20 da Lei 9.099/1995");
  itens.push(...meus.filter((x) => !x.antes).map(textoDe));
  if (vara) itens.push(`a condenação da parte ${autora ? "ré" : "autora"} ao pagamento das custas processuais e dos honorários advocatícios, nos termos do art. 85 do Código de Processo Civil`);
  itens.push("a produção de provas por todos os meios admitidos, em especial documentos, depoimento pessoal e testemunhas");
  comAte(itens).forEach((t, i) => add("item", `${String.fromCharCode(97 + i)}) ${t}`));
  if (autora && vara) add("p", `Nos termos do art. 319, VII, do Código de Processo Civil, a parte autora informa que ${op.conciliacao ? "tem" : "não tem"} interesse na audiência de conciliação.`);
  if (autora) add("p", "Dá-se à causa o valor de {valor_causa}.");
  add("p", "Nesses termos, pede deferimento.");
  add("centro", `{comarca}, ${dataPorExtenso(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`)}.`);
  add("centro", op.advogado ? "{advogado}" : `{${lado}_nome}`, { assina: true });
  // no fim, a lista em ABNT com o endereço oficial: serve para o juízo e para quem revisa conferir cada decisão
  if (op.lista !== false && citadas.size) {
    add("h2", "Decisões citadas", { quebra: true });
    for (const d of [...citadas.values()].map((d) => [referenciaAbnt(d, hoje), d.uid]).sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))) B.push({ tipo: "julgado", uid: d[1], pedacos: [{ t: d[0] }] });
  }
  return B;
}
export const textoDoBloco = (b) => b.pedacos.map((x) => x.t).join("");
export const textoDaPeca = (blocos) => blocos.map((b) => (b.tipo === "enderecamento" || b.tipo === "acao" ? textoDoBloco(b).toUpperCase() : textoDoBloco(b))).join("\n\n");
export const lacunas = (blocos) => new Set(blocos.flatMap((b) => b.pedacos.filter((x) => x.vazio).map((x) => x.campo)));
