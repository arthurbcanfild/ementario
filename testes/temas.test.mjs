import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fimDoTitulo } from "../site/nucleo/texto.js";
import { quemCriminal, quemCivel, donoDoRecurso } from "../site/nucleo/quem.js";
import { classeBr } from "../indexador/classes.mjs";
import { doAssunto, secoes } from "../indexador/tst.mjs";
import { orientacoesDoTema, fontesDoQuadro, mudancas, vigiados, retrato, escolherLeitura, doTema, tituloServe, contarParte, juntarPartes, partesDeFora, incompleto, textoDaPagina, regraDoTema, acharTema, semAguardando, precedentesDoTema, novidades, poucoDeQuem } from "../indexador/temas.mjs";

const temas = JSON.parse(fs.readFileSync("temas/temas.json"));

test("quem recorreu no criminal: só com sinal claro", () => {
  assert.equal(quemCriminal("HC", "HABEAS CORPUS. FURTO."), "defesa");
  assert.equal(quemCriminal("REsp", "RECURSO ESPECIAL. FURTO. Recurso especial interposto pelo Ministério Público contra acórdão que absolveu."), "mp");
  assert.equal(quemCriminal("REsp", "RECURSO ESPECIAL. FURTO. RECURSO NÃO PROVIDO."), null);
});
test("quem recorreu fora do criminal usa os nomes do tema", () => {
  const { partes } = temas.find((t) => t.slug === "aposentadoria-rural");
  assert.equal(quemCivel("REsp", "PREVIDENCIÁRIO. RECURSO ESPECIAL DO INSS NÃO PROVIDO.", partes), "reu");
  assert.equal(quemCivel("REsp", "PREVIDENCIÁRIO. RECURSO ESPECIAL NÃO PROVIDO.", partes), null);
});
test("temas: endereço único, regras válidas e até 30 recortes", () => {
  assert.equal(new Set(temas.map((t) => t.slug)).size, temas.length);
  for (const t of temas) {
    assert.match(t.slug, /^[a-z0-9-]+$/); assert.ok(t.recortes.length <= 30 && t.lados.favor && t.lados.contra && t.pergunta.endsWith("?"));
    for (const r of [t.noTitulo, t.noTexto, t.foraDoTitulo, t.vigiar, ...t.recortes.map((x) => x.regra)]) if (r) { new RegExp(r); assert.doesNotMatch(r.replace(/\\[A-Z]/g, ""), /[À-ÿ]/, `${t.slug}: regra com acento nunca casa`); }
  }
});
test("aviso de lei nova: nome, data, texto curto e texto oficial", () => {
  assert.ok(!temas.some((t) => "lei" in t), "o campo é leis, em lista");
  for (const { slug, leis } of temas.filter((t) => t.leis)) {
    assert.ok(leis.length && new Set(leis.map((l) => l.nome)).size === leis.length, slug);
    for (const lei of leis) {
      const doSTF = /^(ADC \d+|ADIs? [\d.]+((, [\d.]+)* e [\d.]+)?) do STF$/.test(lei.nome);
      if (!doSTF) assert.match(lei.nome, /^(Lei (Complementar )?|Emenda Constitucional |Decreto )[\d.]+\/20\d{2}$/, slug); assert.match(lei.desde, /^20\d{2}-\d{2}-\d{2}$/, slug); assert.ok(lei.desde <= new Date().toISOString().slice(0, 10), `${slug}: ainda não vale`);
      assert.ok(lei.texto.length > 60 && lei.texto.length <= 420, `${slug}: ${lei.texto.length}`); assert.match(lei.link, doSTF ? /^https:\/\/noticias\.stf\.jus\.br\// : /^https:\/\/(www2\.camara\.leg\.br|www\.planalto\.gov\.br)\//, slug);
      if (doSTF) continue;
      const [, n] = lei.nome.match(/([\d.]+)\//); assert.match(lei.link, new RegExp(`(-${n.replace(".", "")}-|/(emc|D)${n.replace(".", "")}\\.htm$)`), `${slug}: link de outra lei`);
    }
  }
});
test("tema só pede para refazer com súmula, repetitivo ou mudança clara", () => {
  const tema = { sumulas: [], temas: [], vigiar: "furto" }, prec = { sumulas: [{ numero: 1, texto: "Furto simples", cancelada: false }], temas: [] };
  const d = (n, tribunal, resultado, julgado = "2024-01-01") => Array.from({ length: n }, () => ({ julgado, tribunal, resultado })), novo = "2025-01-01";
  const antigos = [...d(90, "STJ", "negou"), ...d(10, "STJ", "aceitou"), ...d(50, "TJSC", "negou"), ...d(50, "TJSC", "aceitou")], antes = retrato(antigos, tema, prec), ver = (...mais) => mudancas(antes, [...antigos, ...mais.flat()], tema, prec);
  assert.deepEqual(ver(), []); assert.deepEqual(ver(d(20, "STJ", "aceitou", novo)), [], "20 novos é pouco");
  assert.deepEqual(ver(d(60, "STJ", "aceitou", novo)), ["no STJ, os recursos aceitos passaram de 10% para 100% nos 60 acórdãos julgados depois de 01/01/2024"]);
  assert.deepEqual(ver(d(300, "STJ", "aceitou")), [], "acórdão antigo que entrou depois não é mudança do tribunal");
  assert.deepEqual(ver(d(500, "TJSC", "negou", novo), d(500, "TJSC", "aceitou", novo), d(90, "TRF2", "aceitou", novo)), [], "mais acórdãos de um tribunal, com a mesma média dele, não é mudança");
  const internos = (n, julgado) => d(n, "TJSC", "negou", julgado).map((x) => ({ ...x, processo: "Apelação 1", ementa: "AGRAVO INTERNO EM APELAÇÃO. FURTO." }));
  assert.deepEqual(ver(internos(90, novo)), [], "agravo interno não entra na média dos recursos");
  const deInternos = [...internos(200), ...d(50, "TJSC", "negou")], subiram = internos(60, novo).map((x) => ({ ...x, resultado: "aceitou" }));
  assert.deepEqual(mudancas(retrato(deInternos, tema, prec), [...deInternos, ...subiram, ...d(60, "TJSC", "aceitou", novo)], tema, prec), ["no TJSC, os agravos internos e embargos aceitos passaram de 0% para 100% nos 60 acórdãos julgados depois de 01/01/2024"]);
  assert.equal(mudancas(antes, antigos, tema, { ...prec, sumulas: [...prec.sumulas, { numero: 2, texto: "Furto noturno", cancelada: false }] }).length, 1);
});
test("página do tema só avisa de súmula ou tema novo, em palavras, e nunca de percentual", () => {
  const tema = { sumulas: [], temas: [], vigiar: "furto", stf: { RG: [9] } }, T = (numero, tese, porPublicar) => ({ tipo: "Tema", numero, questao: "Furto", tese, julgado: "2026-01-01", porPublicar });
  const era = { sumulas: [{ numero: 1, texto: "Furto simples" }], temas: [T(5, "")], stf: [{ tipo: "RG", numero: 9, questao: "Furto", tese: "" }] }, antes = retrato([], tema, era);
  assert.deepEqual(novidades(null, tema, era), []); assert.deepEqual(novidades(antes, tema, era), []);
  assert.deepEqual(novidades(antes, tema, { sumulas: [{ numero: 1, texto: "Furto simples", cancelada: true }, { numero: 2, texto: "Furto noturno" }], temas: [T(5, "Tese."), T(6, ""), T(7, "", true)], stf: [{ tipo: "RG", numero: 9, questao: "Furto", tese: "Tese." }] }),
    ["o Tema 9 do STF (repercussão geral) foi decidido", "a Súmula 1 do STJ foi cancelada", "nova Súmula 2 do STJ", "o Tema 5 do STJ foi decidido", "novo Tema 6 do STJ, ainda sem decisão", "novo Tema 7 do STJ, já julgado, com a tese por publicar"]);
});
test("tema julgado sem a tese na lista: não conta como tese e avisa quando ela sair", () => {
  const tema = { recortes: [], sumulas: [], temas: [7], stf: { RG: [8] } }, stj = (tese) => semAguardando([{ tipo: "Tema", numero: 7, tese, questao: "Q7", situacao: "Mérito Julgado", julgado: "2026-12-09" }]);
  const prec = (t7, t8) => ({ sumulas: [], temas: stj(t7), stf: [{ tipo: "RG", numero: 8, tese: t8, questao: "Q8", situacao: "Há repercussão geral. Leading case: mérito julgado" }] }), antes = prec("*Aguardando a publicação do acórdão do julgamento de mérito.", "");
  assert.deepEqual(precedentesDoTema(tema, antes).map((x) => [x.texto, x.semTese, x.falta]), [["Q8", true, true], ["Q7", true, true]]);
  assert.deepEqual(precedentesDoTema(tema, prec("T7", "T8")).map((x) => [x.texto, x.semTese, x.falta]), [["T8", false, false], ["T7", false, false]]);
  const r = retrato([], { ...tema, vigiar: "q7" }, antes); assert.deepEqual(mudancas(r, [], { ...tema, vigiar: "q7" }, antes), []); assert.equal(mudancas(r, [], { ...tema, vigiar: "q7" }, prec("Q7 sim", "T8")).length, 2);
});
test("leitura mistura relevantes, aceitos e recentes, sem repetir", () => {
  const docs = Array.from({ length: 200 }, (_, i) => ({ uid: "u" + i, julgado: `20${20 + (i % 5)}-01-01`, resultado: i > 150 ? "aceitou" : "negou" })), l = escolherLeitura(docs, 50);
  assert.equal(new Set(l.map((x) => x.uid)).size, 50); assert.ok(l.filter((x) => x.resultado === "aceitou").length >= 5);
});
test("leitura eleitoral: quem julgou a questão vem antes do recurso barrado", () => {
  const d = (i, ementa) => ({ uid: "TSE-" + i, tribunal: "TSE", processo: "AgR-REspEl " + i, julgado: "2026-01-01", resultado: "negou", ementa });
  const docs = [...Array.from({ length: 30 }, (_, i) => d(i, "ELEIÇÕES 2024. AGRAVO INTERNO. AUSÊNCIA DE IMPUGNAÇÃO DOS FUNDAMENTOS. SÚMULA Nº 26/TSE.")), ...Array.from({ length: 10 }, (_, i) => d(30 + i, "ELEIÇÕES 2024. OUTDOOR. PEDIDO DE VOTO. MULTA MANTIDA."))];
  const l = escolherLeitura(docs, 12); assert.equal(l.length, 12); assert.equal(l.filter((x) => /OUTDOOR/.test(x.ementa)).length, 10);
});
test("agravo regimental e embargos do TSE são internos: ficam fora da média dos recursos", () => {
  const r = retrato(["AgR-REspEl 1", "ED-AREspE 2", "REspEl 3"].map((processo) => ({ tribunal: "TSE", processo, resultado: "negou", julgado: "2026-01-01", ementa: "PROPAGANDA." })), { slug: "x" }, { sumulas: [], temas: [], stf: [], tst: [] });
  assert.equal(r.internos.TSE.total, 2); assert.equal(r.tribunais.TSE.total, 1);
});
test("tribunais do tema: STJ e estaduais se nada for dito, e TRF vale por todos os TRFs", () => {
  const todos = ["STF", "STJ", "TJSC", "TJDFT", "TRF2", "TRF4", "TRF6", "TST"];
  assert.deepEqual(doTema({}, todos), ["STJ", "TJSC", "TJDFT"]); assert.deepEqual(doTema({ tribunais: ["STJ", "TRF"] }, todos), ["STJ", "TRF2", "TRF4", "TRF6"]);
});
test("partes do tema: juntar dá as mesmas contas de fazer tudo no mesmo lugar", () => {
  const tema = { recortes: [{ nome: "a", regra: "a" }] }, quem = ["autor", "reu", null], res = ["negou", "aceitou", "em_parte"];
  const docs = ["STJ", "TRF2", "TRF6"].flatMap((t, k) => Array.from({ length: 60 + 20 * k }, (_, i) => ({ uid: `${t}-${i}`, tribunal: t, orgao: "o" + (i % 3), julgado: `202${2 + (i % 4)}-01-0${1 + (i % 9)}`, resultado: res[i % 3], quem: quem[(i + k) % 3], mascara: i % 2, ementa: "x" })));
  const n = { notas: { "TRF6-50": { quem: "reu", lado: "favor", nota: "n", trecho: "t" } } }, copia = () => docs.map((d) => ({ ...d })), de = (t) => copia().filter((d) => d.tribunal === t);
  const junto = juntarPartes([contarParte(copia(), tema, n)]), partes = juntarPartes([contarParte(de("STJ"), tema, n), contarParte([], tema, n), ...["TRF2", "TRF6"].map((t) => JSON.parse(JSON.stringify(contarParte(de(t), tema, n, { recentes: 6, porRecorte: 2 }))))]);
  const linhas = (J) => J.cubo.map(([t, o, a, x, q, m, c]) => [J.dim.tribunal[t], J.dim.orgao[o], J.dim.ano[a], J.dim.resultado[x], J.dim.quem[q], m, c].join("|")).sort();
  assert.deepEqual(linhas(partes), linhas(junto)); assert.deepEqual([partes.total, partes.de, partes.ate, partes.placar, partes.contas], [junto.total, junto.de, junto.ate, junto.placar, junto.contas]);
  assert.equal(partes.docs.find((d) => d.uid === "TRF6-50").nota.lado, "favor"); assert.deepEqual(partes.docs.slice(0, 3).map((d) => d.tribunal), ["STJ", "TRF2", "TRF6"]);
});
test("outros estados: ficam no cubo e na lista, mas não mudam total, datas nem placar do tema", () => {
  const tema = { recortes: [] }, d = (t, i, r, j) => ({ uid: `${t}-${i}`, tribunal: t, orgao: "o", julgado: j, resultado: r, quem: "autor", mascara: 0, ementa: "x" });
  const base = () => [d("STJ", 1, "negou", "2024-02-01"), d("TJSC", 1, "aceitou", "2025-03-01")], fora = () => [d("TJDFT", 1, "aceitou", "2021-01-01"), d("TJDFT", 2, "aceitou", "2026-12-01")];
  const so = juntarPartes([contarParte(base(), tema, null)]), longe = juntarPartes([contarParte(base(), tema, null), contarParte(fora(), tema, null)]), perto = juntarPartes([contarParte([...fora(), ...base()], tema, null)]);
  for (const J of [longe, perto]) {
    assert.deepEqual([J.total, J.de, J.ate, J.placar, J.contas], [so.total, so.de, so.ate, so.placar, so.contas]);
    assert.equal(J.cubo.filter((c) => J.dim.tribunal[c[0]] === "TJDFT").reduce((s, c) => s + c[6], 0), 2); assert.equal(J.docs.filter((x) => x.tribunal === "TJDFT").length, 2);
  }
});
test("texto da página: a leitura do alto conta só STJ e TJSC, e outro estado só aparece se os números dele também vierem", () => {
  const n = { feito: "2026-12-26", notas: { "STJ-1": {}, "TJSC-1": {}, "TJSC-2": {}, "TJDFT-1": {}, "TJDFT-2": {}, "TJPR-1": {} }, resumo: { frase: "f", estados: { TJDFT: { texto: "a [TJDFT-1]", relacao: "igual" }, TJPR: { texto: "b", relacao: null } } } };
  const t = textoDaPagina(n, ["STJ", "TJSC", "TJDFT"]);
  assert.deepEqual([t.frase, t.lidos, t.de], ["f", 3, ["STJ", "TJSC"]]); assert.deepEqual(t.estados, { TJDFT: { texto: "a [TJDFT-1]", relacao: "igual", lidos: 2 } });
  assert.deepEqual(textoDaPagina({ feito: "", notas: { "STJ-1": {} }, resumo: {} }, ["STJ"]).estados, {});
});
test("mudança em outro estado não aparece como mudança do resumo do alto", () => {
  const prec = { stf: [], sumulas: [], temas: [] }, d = (n, r) => Array.from({ length: n }, () => ({ tribunal: "TJDFT", processo: "Apelação 1", ementa: "x", resultado: r, julgado: "2026-01-01" }));
  assert.deepEqual(mudancas({ precedentes: {}, tribunais: { TJDFT: { total: 100, placar: { negou: 100 } } } }, d(300, "aceitou"), { recortes: [] }, prec), []);
});
test("outro estado que falte não tira o tema do site; faltando todos os TRFs do BPC, tira", () => {
  assert.equal(incompleto(["TJDFT", "TJPR"], []), false); assert.equal(incompleto(["TRF2", "TRF6"], []), true); assert.equal(incompleto(["TRF2"], [{}]), false); assert.equal(incompleto([], []), false);
});
test("partes do tema: sem a parte, ou com a regra antiga, o tribunal fica de fora e o site segue", async () => {
  const tema = { slug: "x", tribunais: ["STJ", "TRF"], recortes: [] }, cob = { tribunais: [{ sigla: "STJ", partes: [{}] }, { sigla: "TRF2", partes: [{ onde: "a/" }] }, { sigla: "TRF4", partes: [{ onde: "b/" }, { onde: "c/" }] }] }, pedidos = [];
  const boa = { regra: regraDoTema(tema), total: 1, linhas: [["TRF2", "", "", "", "", 0, 1]], docs: [], lidos: [] }, resposta = { "a/entendimentos/x.json": boa, "b/entendimentos/x.json": { ...boa, regra: "velha" } };
  const { partes, faltou } = await partesDeFora(cob, tema, async (u) => (pedidos.push(u), { ok: u in resposta, json: async () => resposta[u] }));
  assert.deepEqual(partes, [boa]); assert.deepEqual(faltou, ["TRF4"]); assert.equal(pedidos.length, 3);
});
test("acórdão já lido que caiu abaixo do corte da busca volta pelo trecho citado, se ainda couber no tema", async () => {
  const doc = (uid, titulo) => ({ uid, tribunal: "STJ", processo: `REsp ${uid.slice(4)}`, ementa: `${titulo}. O preso trabalhou fora e provou a jornada.`, resultado: "negou" });
  const base = [doc("STJ-1", "REMIÇÃO DE PENA"), doc("STJ-2", "REMIÇÃO POR TRABALHO"), doc("STJ-3", "LIVRAMENTO CONDICIONAL")], pedidos = [];
  const lista = (l) => ({ total: l.length, ampliada: false, consulta: {}, pagina: async (i, n) => l.slice(i, i + n) });
  const b = { cobertura: async () => ({ tribunais: [{ sigla: "STJ", partes: [{}] }] }), buscar: async (q, o) => (pedidos.push([q, o.tribunais]), lista(q === "remição" ? base.slice(0, 1) : base)) };
  const tema = { pesquisa: "remição", noTitulo: "remic", recortes: [] }, x = { trecho: "trabalhou fora e provou a JORNADA." }, uids = async (n) => (await acharTema(b, tema, n)).docs.map((d) => d.uid);
  assert.deepEqual(await uids(), ["STJ-1"]); assert.deepEqual(await uids({ "STJ-1": x }), ["STJ-1"]);
  assert.deepEqual(await uids({ "STJ-1": x, "STJ-2": x, "STJ-3": x, "TRF2-9": x }), ["STJ-1", "STJ-2"]); assert.deepEqual(pedidos.at(-1), ["trabalhou fora e provou a jornada", ["STJ"]]);
});
test("dono do recurso: em agravo interno, vale quem entrou com ele, e não o recurso anterior", () => {
  const f = (ementa, processo = "Apelação 1") => donoDoRecurso({ processo, materia: "Civil", ementa });
  assert.equal(f("AGRAVO INTERNO EM APELAÇÃO. DECISÃO MONOCRÁTICA QUE DEU PROVIMENTO À APELAÇÃO DA COMPANHIA AÉREA."), "");
  assert.equal(f("AGRAVO INTERNO EM APELAÇÃO. DECISÃO QUE NEGOU PROVIMENTO AO RECURSO DA RÉ. Agravo interno interposto pelo autor."), "do autor");
  assert.equal(f("APELAÇÃO CÍVEL. RECURSO DA RÉ. RECURSO ADESIVO DO AUTOR."), "");
});
test("teses fixadas: ficam de fora as sem tese, as canceladas e as repetidas", async () => {
  const { tesesFixadas } = await import("../indexador/temas.mjs"), x = (nome, m = {}) => ({ nome, texto: "Texto.", link: "https://x", ...m });
  assert.deepEqual(tesesFixadas([{ slug: "a", precedentes: [x("S1"), x("S2", { semTese: true }), x("S3", { situacao: "Cancelada" })] }, { slug: "b", precedentes: [x("S1"), x("S4")] }]).map((t) => [t.nome, t.slug]), [["S1", "b"], ["S4", "b"]]);
});
// ---------- temas do TST: um acórdão, vários assuntos (textos de exemplo, no formato das ementas de lá)
const DO_TST = "I - AGRAVO DE INSTRUMENTO EM RECURSO DE REVISTA DA RECLAMADA. INTERVALO INTRAJORNADA. SÚMULA Nº 437 DO TST. Mantida a decisão. Agravo de instrumento conhecido e não provido. II - RECURSO DE REVISTA DO RECLAMANTE. 1. DANO MORAL. JUSTA CAUSA. O empregador não provou a falta. Recurso de revista conhecido e provido. 2. HORAS EXTRAS. ÔNUS DA PROVA. Falta a transcrição do trecho. Recurso de revista não conhecido.";
test("TST: cada assunto da ementa tem o seu resultado e o seu recurso", () => {
  const partes = temas.find((t) => t.slug === "justa-causa").partes, ver = (regra, fora) => { const x = doAssunto("RRAg", DO_TST, new RegExp(regra), fora ? new RegExp(fora) : null, partes); return x && [x.resultado, x.quem]; };
  assert.deepEqual(ver("intervalo"), ["negou", "reu"]); assert.deepEqual(ver("justa causa"), ["aceitou", "autor"]); assert.deepEqual(ver("horas extras"), ["nao_conheceu", "autor"]);
  assert.equal(ver("gestante"), null, "assunto que não está em nenhum título"); assert.equal(ver("justa causa", "dano moral"), null, "título com assunto de fora do tema");
  const { texto } = doAssunto("RRAg", DO_TST, /horas extras/, null, partes); assert.match(texto, /^II - RECURSO DE REVISTA DO RECLAMANTE.*\[\.\.\.\] 2\. HORAS EXTRAS/); assert.doesNotMatch(texto, /intervalo|falta\./i);
  assert.equal(secoes(DO_TST).length, 3, "Nº e número de súmula não cortam o título");
  assert.equal(secoes("RECURSO DE REVISTA. INTERVALO INTRAJORNADA. NORMA COLETIVA (1º.1.2020 a 31.12.2021). VALIDADE DA REDUÇÃO. A turma decidiu.").length, 1);
});
test("TST: aberto o caminho pelo agravo, vale o resultado do recurso de revista", () => {
  const e = (fim) => `AGRAVO DE INSTRUMENTO. GRUPO ECONÔMICO. Agravo de instrumento provido. RECURSO DE REVISTA. GRUPO ECONÔMICO. EXECUÇÃO. A empresa não participou do processo. ${fim}`, r = (x) => doAssunto("RR", x, /grupo economico/).resultado;
  assert.equal(r(e("Recurso de revista de que não se conhece.")), "nao_conheceu"); assert.equal(r(e("Recurso de revista a que se dá parcial provimento.")), "em_parte"); assert.equal(r(e("Juízo de retratação não exercido.")), "negou");
  assert.equal(r("EMBARGOS DE DECLARAÇÃO. GRUPO ECONÔMICO. A turma deu provimento ao recurso da empresa e não há omissão. Embargos de declaração conhecidos e não acolhidos."), "negou");
  assert.equal(r("RECURSO DE REVISTA. GRUPO ECONÔMICO. O STJ não conheceu do conflito de competência entre os juízos. Recurso de revista conhecido e provido."), "aceitou");
  // modelo de ementa do CNJ: o que "negou provimento" no relato do caso não é a conclusão
  assert.equal(r("DIREITO DO TRABALHO. GRUPO ECONÔMICO. I. CASO EM EXAME 1. Agravo contra decisão que negou provimento ao recurso. III. RAZÕES DE DECIDIR 2. Há prova. IV. DISPOSITIVO E TESE 3. Recurso de revista conhecido e provido. Tese de julgamento: não provido o pedido."), "aceitou");
  assert.equal(r("RECURSO DE REVISTA. GRUPO ECONÔMICO. Prejudicado o exame. HORAS EXTRAS. ÔNUS DA PROVA. Recurso de revista conhecido e provido."), null, "não toma a conclusão do assunto seguinte");
  assert.equal(r("AGRAVO DE INSTRUMENTO. GRUPO ECONÔMICO. Fica prejudicado o exame da transcendência. HORAS EXTRAS. ÔNUS DA PROVA. Agravo de instrumento não provido."), "negou");
  assert.equal(r("RECURSO DE EMBARGOS. JUÍZO DE RETRATAÇÃO NÃO EXERCIDO. GRUPO ECONÔMICO. Mantém-se a decisão que deu provimento aos embargos do reclamante."), "negou");
});
test("temas do TST: súmulas e teses de lá existem na lista, canceladas por último e com o motivo", () => {
  const lista = JSON.parse(fs.readFileSync("coleta/sumulas_tst.json")).itens, tem = new Set(lista.map((x) => `${x.tipo} ${x.numero}`)), doTST = temas.filter((t) => t.tribunais?.includes("TST"));
  assert.ok(lista.length > 1100 && lista.every((x) => (x.tese || x.cancelada) && !/<|&#/.test(x.tese) && (!x.cancelada || x.situacao)));
  for (const t of doTST) { assert.deepEqual([t.area, t.sumulas, t.temas], ["Trabalhista", [], []], t.slug); for (const [k, l] of Object.entries(t.tst)) if (k !== "IRR") for (const n of l) assert.ok(tem.has(`${k} ${n}`), `${t.slug}: ${k} ${n}`); }
  const prec = { sumulas: [{ numero: 9, texto: "gestante" }], temas: [], stf: [], tst: [...lista, { tipo: "IRR", numero: 55, titulo: "", questao: "Gestante", tese: "T55", situacao: "Transitado em julgado" }] }, tema = { tribunais: ["TST"], tst: { SUM: [437, 338], IRR: [55] }, vigiar: "gestante" };
  assert.deepEqual(precedentesDoTema(tema, prec).map((x) => [x.nome, !!x.situacao]), [["Súmula 338 do TST", false], ["Tema 55 do TST (recurso repetitivo)", false], ["Súmula 437 do TST", true]]);
  const v = vigiados(tema, prec); assert.equal(v["Súmula 437 do TST"], "cancelada"); assert.equal(v["Súmula 244 do TST"], "com tese"); assert.ok(!("Súmula 9" in v), "tema do TST não vigia a lista do STJ");
  assert.deepEqual(doTema(tema, ["STJ", "TJSC", "TST"]), ["TST"]);
});

test("outras orientações: nome, texto e link; o cancelado não entra calado", () => {
  const cjf = { fonte: "https://x/", itens: { 5: { jornada: "I Jornada de Direito Civil", numero: "37", texto: "Texto." }, 6: { jornada: "J", numero: "1", texto: "Cancelado pelo En. 2." }, 7: { jornada: "J", numero: "2", texto: "", antiga: "Velho." } } };
  assert.deepEqual(orientacoesDoTema({ slug: "a", enunciados: [5] }, cjf), [{ nome: "Enunciado 37 da I Jornada de Direito Civil do CJF", texto: "Texto.", link: "https://x/5" }]);
  assert.deepEqual(orientacoesDoTema({ slug: "a" }, cjf), []);
  const outras = { p: { nome: "Súmula {} do Procon", de: "Procon", link: "https://p/", atualizado: "2026-12-26", itens: { 3: { texto: "Juros." }, 4: { texto: "" } } } };
  assert.deepEqual(orientacoesDoTema({ slug: "a", orientacoes: { p: [3] } }, cjf, outras), [{ nome: "Súmula 3 do Procon", texto: "Juros.", link: "https://p/" }]);
  assert.deepEqual(fontesDoQuadro({ enunciados: [5], orientacoes: { p: [3] } }, { ...cjf, atualizado: "2026-12-25" }, outras), [["Conselho da Justiça Federal", "2026-12-25"], ["Procon", "2026-12-26"]]);
  for (const o of [{ p: [4] }, { p: [9] }, { z: [1] }]) assert.throws(() => orientacoesDoTema({ slug: "a", orientacoes: o }, cjf, outras), /não vale mais/);
  for (const id of [6, 7, 8]) assert.throws(() => orientacoesDoTema({ slug: "a", enunciados: [id] }, cjf), /cadastro/);
});

test("classe em maiúsculas fica numa forma só, e o site reconhece de quem é o recurso", () => {
  for (const [de, para] of [["PROCEDIMENTO DO JUIZADO ESPECIAL CÍVEL", "Procedimento do Juizado Especial Cível"], ["APELAÇÃO CRIMINAL", "Apelação Criminal"], ["MANDADO DE SEGURANÇA TR", "Mandado de Segurança TR"],
    ["HC TR - Habeas Corpus Criminal TR", "HC TR - Habeas Corpus Criminal TR"], ["AREsp", "AREsp"], ["ADPF", "ADPF"]]) assert.equal(classeBr(de), para);
  const f = (ementa) => donoDoRecurso({ tribunal: "TRSC", processo: "Procedimento do Juizado Especial Cível 5000000-00.2025.8.24.0000", materia: "Consumidor", ementa });
  assert.equal(f("RECURSO INOMINADO. SENTENÇA DE PROCEDÊNCIA. RECURSO DA RÉ. RECURSO DESPROVIDO."), "da ré");
  assert.equal(f("RECURSO INOMINADO. VALOR MANTIDO SEM RECURSO DA AUTORA. 1. Recurso inominado da operadora contra a sentença."), "da operadora");
});

test("título do acórdão: número de artigo ou de tema com milhar não é o item 1, e nada do que já entrava sai", () => {
  const stj = "PROCESSUAL CIVIL. AGRAVO INTERNO. VIOLAÇÃO DOS ARTS. 489 E 1.022 DO CPC. AUSÊNCIA. PLANO DE SAÚDE. REEMBOLSO. SÚMULA 7/STJ. 1. Não há omissão. 2. Agravo desprovido.";
  assert.equal(stj.slice(0, fimDoTitulo(stj)), stj.slice(0, stj.indexOf(" 1. Não")));
  const item = "CIVIL. LOCAÇÃO DE IMÓVEL URBANO. DESPEJO. 1.O contrato venceu."; assert.equal(item.slice(0, fimDoTitulo(item)), "CIVIL. LOCAÇÃO DE IMÓVEL URBANO. DESPEJO.");
  const paragrafo = "PENAL. ORDEM TRIBUTÁRIA (ART. 1º, I, DA LEI 8.137/90). VIOLAÇÃO DO ART. 489, § 1º, DO CPC. DOLO GENÉRICO. 1. É crime."; assert.ok(paragrafo.slice(0, fimDoTitulo(paragrafo)).endsWith("DOLO GENÉRICO."));
  const soArtigo = `AGRAVO INTERNO (ART. 1.021 DO CPC). ${"PENHORA DE SALÁRIO. ".repeat(30)}`; assert.equal(fimDoTitulo(soArtigo), 300);
  assert.ok(tituloServe(stj, /plano de saude/, null)); assert.ok(!tituloServe(stj, /usucapiao/, null));
  assert.ok(tituloServe(stj, /489 e$/, /sumula 7/), "o corte antigo continua valendo para o que já entrava");
  assert.ok(!tituloServe(stj, /plano de saude/, /sumula 7/));
});

test("quem recorreu: recurso dos dois lados não vai para um só, e recurso já julgado antes não conta", () => {
  // no crime
  assert.equal(quemCriminal("Apelação Criminal", "TRÁFICO. RECURSOS DOS RÉUS E DO MINISTÉRIO PÚBLICO. Pena mantida."), null);
  assert.equal(quemCriminal("Apelação Criminal", "I. Caso em exame. Apelações criminais interpostas pelo Ministério Público e por dois acusados contra sentença condenatória."), null);
  assert.equal(quemCriminal("Embargos de Declaração Criminal", "DIREITO PENAL. EMBARGOS DE DECLARAÇÃO. Embargos de declaração opostos pelo Ministério Público contra acórdão que deu parcial provimento à apelação interposta pelo réu."), "mp");
  assert.equal(quemCriminal("AgRg no HC", "Agravo regimental interposto contra decisão que deu provimento ao agravo ministerial. A defesa sustenta falta de provas."), "defesa");
  assert.equal(quemCriminal("HC", "A ordem anterior caiu no recurso interposto pelo Ministério Público. Habeas corpus denegado."), "defesa");
  assert.equal(quemCriminal("Apelação Criminal", "Ausência de recurso ministerial quanto à pena. Recurso da defesa provido."), "defesa");
  // fora do crime
  const banco = { autor: "consumidor(?:a|es)?|autor(?:a)?", reu: "banco|instituicao financeira", invertido: "acao de cobranca" };
  assert.equal(quemCivel("Apelação", "INDENIZAÇÃO. RECURSOS DA AUTORA, DO BANCO E DA CONSTRUTORA. Dano moral.", banco), null);
  assert.equal(quemCivel("Apelação", "Apelações cíveis interpostas pela parte ré e pela parte autora contra sentença.", banco), null);
  assert.equal(quemCivel("Apelação", "RECURSO DA AUTORA DESPROVIDO. RECURSO DA CEDENTE PROVIDO.", banco), null);
  assert.equal(quemCivel("Apelação", "INDENIZAÇÃO. INSURGÊNCIA DA AUTORA. RECURSO DA AUTORA PROVIDO.", banco), "autor");
  assert.equal(quemCivel("Apelação", "AÇÃO DE COBRANÇA. INSURGÊNCIA DA RÉ. Juros mantidos.", banco), "autor", "na cobrança, a ré é a consumidora");
  assert.equal(quemCivel("Apelação", "AÇÃO DE COBRANÇA. INSURGÊNCIA DA PARTE AUTORA. Juros mantidos.", banco), "reu", "na cobrança, quem entrou com a ação é o banco");
  const penhora = { autor: "executad[oa]|devedor(?:a)?", reu: "exequente|credor(?:a)?" };
  assert.equal(quemCivel("Agravo de Instrumento", "PENHORA. INSURGÊNCIA DO EXECUTADO. Valor liberado.", penhora), "autor");
  assert.equal(quemCivel("Agravo de Instrumento", "PENHORA. RECURSO DA PARTE EXEQUENTE. Bloqueio mantido.", penhora), "reu");
});

test("TST: recurso dos dois lados e sindicato das empresas", () => {
  const p = JSON.parse(fs.readFileSync("temas/temas.json", "utf8")).find((t) => t.slug === "escala-de-trabalho").partes, ver = (e) => doAssunto("RR", e, /escala/, null, p).quem;
  assert.equal(ver("RECURSOS DE REVISTA DO RECLAMANTE E DA RECLAMADA. MATÉRIA COMUM. ESCALA 12X36. Vale a norma coletiva. Recurso de revista não conhecido."), null);
  assert.equal(ver("RECURSO ORDINÁRIO DO SINDICATO PATRONAL. ESCALA 4X2. A cláusula passa dos limites. Recurso ordinário desprovido."), "reu");
  assert.equal(ver("RECURSO DE REVISTA DO SINDICATO AUTOR. ESCALA 4X2. A cláusula passa dos limites. Recurso de revista provido."), "autor");
});

test("quem recorreu: as ementas do TRT-12, que quase nunca dizem, não escondem o quadro do TST", () => {
  const dim = { tribunal: ["TST", "TRT12"], quem: ["", "autor"] }, l = (t, q, n) => [t, 0, 0, 0, q, 0, n];
  assert.equal(poucoDeQuem({ dim, cubo: [l(0, 1, 40), l(0, 0, 60), l(1, 0, 900)] }), false);
  assert.equal(poucoDeQuem({ dim, cubo: [l(0, 1, 10), l(0, 0, 90), l(1, 1, 900)] }), true);
  assert.equal(poucoDeQuem({ dim, cubo: [l(1, 1, 5), l(1, 0, 95)] }), true);
});
