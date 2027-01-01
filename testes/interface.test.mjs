// Peças da interface que decidem o que a pessoa lê. Textos inventados para teste.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path";
import { listaTemas, empilhar, fimDoVerbete, itensDaEmenta, ementaInteira, barraPlacar, aceitosEm, tarjaDe, teseDaEmenta, listaTribunais, nomeDaEscolha, ondeProcurou } from "../site/pecas.js";
import { sugerir, temaDaPesquisa, tesesDaPesquisa, corrigir, assuntoDeTrabalho, assuntoEleitoral, filtrarTemas } from "../site/sugestoes.js";
import { interpretar } from "../site/nucleo/busca.js";
import { porTribunal, quemComparar, quadroTribunais, padraoDe, emOrdem, botoesTribunais } from "../site/comparar.js";
import { prepararAssuntos, assuntosDoTrecho, temasDoTrecho } from "../site/trecho.js";
import { separarTopicos, ehTitulo, citacoesDoTexto, esconderDados } from "../site/peca.js";
import { assuntos, perguntaMinuta, tribunalDoNumero, comJuizados, citacao, referenciaAbnt, doTribunal } from "../site/formatar.js";

const semHtml = (h) => h.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, x) => String.fromCharCode(x));

test("pilhas: a soma das folhas acompanha o ano, e nenhum ano com acórdão fica vazio", () => {
  const { vale, pilhas } = empilhar({ 2023: { negou: 1 }, 2024: { negou: 900, aceitou: 100 }, 2025: { negou: 250, aceitou: 250 } });
  assert.ok(vale * 14 >= 1000); assert.ok(pilhas[2024].length <= 14); assert.equal(pilhas[2023].length, 1);
  assert.equal(pilhas[2025].filter((x) => x === "negou").length, Math.round(pilhas[2025].length / 2));
  assert.deepEqual(empilhar({ 2024: { negou: 2, aceitou: 1 } }), { vale: 1, pilhas: { 2024: ["aceitou", "negou", "negou"] } });
});

test("ementa inteira: só ganha quebras, sem perder nem trocar letra", () => {
  const t = 'DIREITO CIVIL. AGRAVO "INTERNO". ART. 5º. 1. Primeiro ponto & outro <x>. 2. Segundo, na forma da Lei 1. 2 vezes. 3. Terceiro. 7. Não é item.';
  const h = ementaInteira(t, [[t.indexOf("Segundo"), t.indexOf("Segundo") + 7]]);
  assert.equal(semHtml(h), t); assert.match(h, /<mark>Segundo<\/mark>/);
  assert.equal(itensDaEmenta(t).length, 3); assert.equal(t.slice(fimDoVerbete(t)).startsWith("1. Primeiro"), true);
  assert.equal(fimDoVerbete("Recurso em sentido estrito. Texto comum."), 0);
});

test("legenda: o resultado escolhido fica marcado e não some quando zera", () => {
  const h = barraPlacar({ negou: 3 }, 3, { filtrar: true, escolhidos: ["aceitou"] });
  assert.match(h, /data-resultado="aceitou" aria-pressed="true"/); assert.match(h, /data-resultado="negou" aria-pressed="false"/); assert.doesNotMatch(h, /0,1/);
});

const TEMAS = [
  { slug: "a", titulo: "Partilha de bens no divórcio", pergunta: "O que divide?", pesquisa: "partilha de bens divórcio união estável", area: "Família" },
  { slug: "b", titulo: "Reconhecimento de união estável", pergunta: "O que prova?", pesquisa: "reconhecimento de união estável", area: "Família" },
  { slug: "c", titulo: "Furto e princípio da insignificância", pergunta: "É crime?", pesquisa: "furto", area: "Criminal" },
];
test("sugestões: acham sem acento e pela metade da palavra", () => {
  assert.deepEqual(sugerir("insignif", TEMAS).temas.map((t) => t.slug), ["c"]);
  assert.ok(sugerir("pensao al", TEMAS).termos.includes("pensão alimentícia"));
  assert.deepEqual(sugerir("de", TEMAS), { temas: [], termos: [] });
});
test("tema pronto: prefere o título e não chuta com palavra solta", () => {
  assert.equal(temaDaPesquisa("união estável", TEMAS).slug, "b"); assert.equal(temaDaPesquisa("furto", TEMAS).slug, "c");
  assert.equal(temaDaPesquisa("estável", TEMAS), null); assert.equal(temaDaPesquisa("guarda compartilhada", TEMAS), null);
});
test("filtro de temas: por outro nome do assunto, plural, área e sem achar nada", () => {
  const T = TEMAS.map((t) => ({ ...t, busca: t.slug === "c" ? "bagatela, art. 155, Repouso noturno" : "" })), f = (x) => filtrarTemas(T, x).map((t) => t.slug);
  assert.deepEqual(f({}), ["a", "b", "c"]); assert.deepEqual(f({ texto: "Bagatelas" }), ["c"]); assert.deepEqual(f({ texto: "art. 155" }), ["c"]);
  assert.deepEqual(f({ texto: "família" }), ["a", "b"]); assert.deepEqual(f({ texto: "divorcio" }), ["a"]);
});
test("quantos foram aceitos: com poucos casos, a conta no lugar do percentual", () => {
  assert.equal(aceitosEm({ negou: 74, aceitou: 20, em_parte: 6 }), "26% dos recursos ou pedidos aceitos, no todo ou em parte");
  assert.equal(aceitosEm({ negou: 9, aceitou: 3 }), "3 de 12 aceitos, no todo ou em parte"); assert.match(aceitosEm({ negou: 40 }), /^Nenhum dos recursos ou pedidos aceito,/); assert.equal(aceitosEm({}), "");
});
test("tarja: diz de quem é o recurso só quando a ementa deixa claro", () => {
  const d = (resultado, processo, ementa, materia = "Civil") => ({ resultado, processo, ementa, materia });
  assert.equal(tarjaDe(d("negou", "Apelação 1", "APELAÇÃO CÍVEL. RECURSO DA RÉ. DANO MORAL.")), "Negou o recurso da ré");
  assert.equal(tarjaDe(d("nao_conheceu", "Apelação 1", "APELAÇÃO CÍVEL. RECURSO DA RÉ.")), "Não conheceu do recurso da ré");
  assert.equal(tarjaDe(d("negou", "Apelação 1", "APELAÇÃO CÍVEL. DANO MORAL.")), "Negou");
  assert.equal(tarjaDe({ resultado: "negou", processo: "HC 1" }, "da defesa"), "Negou o pedido da defesa"); assert.equal(tarjaDe({ resultado: "aceitou", processo: "RHC 1" }, "da defesa"), "Aceitou o recurso da defesa");
  assert.equal(tarjaDe({ resultado: "outro", processo: "REsp 1" }, "da ré"), "Outro desfecho");
});
test("tese da ementa: mostra o item que fala do assunto, sem o número nem o que vem depois", () => {
  const t = 'APELAÇÃO. Tese de julgamento: "1. A posse exige prova do tempo e da intenção de dono. 2. O usucapião não corre contra bem público, nem com posse longa." Dispositivos relevantes citados: CC, art. 1.238.';
  const i = t.indexOf("usucapião"), [a, b] = teseDaEmenta(t, [[i, i + 9]]); assert.equal(t.slice(a, b), "O usucapião não corre contra bem público, nem com posse longa.");
  const [c, d] = teseDaEmenta(t, []); assert.match(t.slice(c, d), /^A posse exige/);
  assert.equal(teseDaEmenta(t, [[0, 8]]), null); assert.equal(teseDaEmenta("EMENTA SEM TESE.", []), null);
});
test("frase do dia a dia: aponta o tema quando cobre o que foi escrito, e se cala na dúvida", () => {
  const T = [...TEMAS, { slug: "v", titulo: "Voo atrasado ou cancelado", pergunta: "Atraso dá indenização?", pesquisa: "atraso de voo", busca: "companhia aérea", area: "Consumidor" }, { slug: "e", titulo: "Falta de energia elétrica", pergunta: "Dá indenização?", pesquisa: "energia elétrica", area: "Consumidor" }, { slug: "i", titulo: "ICMS na conta", pergunta: "Paga?", pesquisa: "ICMS", area: "Tributário" }];
  assert.equal(temaDaPesquisa("meu voo atrasou quero indenização", T)?.slug, "v");
  assert.equal(temaDaPesquisa("ICMS energia elétrica", T), null); assert.equal(temaDaPesquisa("vizinho barulho", T), null);
});
test("tese fixada: só a que fala de tudo o que foi pesquisado, e não em pesquisa vaga", () => {
  const L = ["É obrigatória a cobertura de cirurgia plástica após cirurgia bariátrica pelo plano de saúde.", "O plano de saúde pode cobrar coparticipação.", "O plano de saúde não pode limitar internação."].map((texto, i) => ({ nome: `Tese ${i}`, texto })), f = (q) => tesesDaPesquisa(interpretar(q).grupos, L).map((x) => x.nome);
  assert.deepEqual(f("plano de saúde cirurgia bariátrica"), ["Tese 0"]); assert.deepEqual(f("plano de saúde"), []); assert.deepEqual(f("cirurgia"), []);
});
test("escrita errada: sugere a palavra parecida, e nada quando não há", () => {
  const c = new Map([["compartilhada", 90], ["usucapião", 50], ["negativa", 10]]);
  assert.equal(corrigir("compartilada", c), "compartilhada"); assert.equal(corrigir("usocapiao", c), "usucapião"); assert.equal(corrigir("xilofone", c), ""); assert.equal(corrigir("123456", c), "");
});
test("assunto de trabalho e tribunal pelo número do processo", () => {
  assert.ok(assuntoDeTrabalho("horas extras") && assuntoDeTrabalho("demissão por justa causa")); assert.ok(!assuntoDeTrabalho("guarda compartilhada"));
  const S = ["STF", "STJ", "TJSC", "TST", "TRF2"], n = (r) => "0000000002021" + r + "0001";
  assert.deepEqual([n("824"), n("502"), n("402"), n("826")].map((x) => tribunalDoNumero(x, S)), ["TJSC", "TST", "TRF2", ""]); assert.equal(tribunalDoNumero("2160810", S), null);
  for (const q of ["propaganda eleitoral antecipada", "fraude à cota de gênero", "prestação de contas de campanha", "registro de candidatura", "compra de votos"]) assert.ok(assuntoEleitoral(q), q);
  for (const q of ["prestação de contas do curador", "abuso de poder familiar", "concurso público candidato", "propaganda enganosa"]) assert.ok(!assuntoEleitoral(q), q);
  const E = [...S, "TSE", "TRESC"]; assert.deepEqual([n("624"), n("600"), n("626")].map((x) => tribunalDoNumero(x, E)), ["TRESC", "TSE", "TSE"]);
  assert.deepEqual(comJuizados("TRESC", E.map((sigla) => ({ sigla }))), ["TRESC", "TSE"]); assert.deepEqual(comJuizados("TJSC", [{ sigla: "TJSC" }, { sigla: "TRSC" }]), ["TJSC", "TRSC"]);
});
test("TRT de Santa Catarina: número, citação e referência", () => {
  const n = "00000010220255120007", T = ["TST", "TRT12", "TJSC"], d = { tribunal: "TRT12", processo: "Recurso Ordinário Trabalhista 0000001-02.2025.5.12.0007", relator: "Fulano de Tal", orgao: "3ª Turma", julgado: "2025-03-05", ementa: "HORAS EXTRAS. Prova.", link: "https://x" };
  assert.equal(tribunalDoNumero(n, T), "TRT12"); assert.equal(tribunalDoNumero(n, ["TST"]), "TST"); assert.equal(tribunalDoNumero("00000010220255020007", T), "TST");
  assert.deepEqual(comJuizados("TRT12", T.map((sigla) => ({ sigla }))), ["TRT12", "TST"]);
  assert.match(citacao(d), /TRT-12, .*Rel\. Des\. Fulano de Tal/); assert.match(referenciaAbnt(d), /^BRASIL\. Tribunal Regional do Trabalho \(12\. Região, 3\. Turma\)/);
});
test("Justiça Eleitoral: citação e referência com a sigla e a classe por extenso", () => {
  const d = (tribunal, processo) => ({ tribunal, processo, relator: "Fulano de Tal", orgao: "Plenário", julgado: "2026-12-10", ementa: "Eleições 2024. Propaganda antecipada. Multa.", link: "https://x" });
  assert.match(citacao(d("TRESC", "Recurso Eleitoral 0600001-02.2024.6.24.0001")), /TRE-SC, /); assert.match(citacao(d("TSE", "AgR-REspEl 0600001-02.2024.6.26.0001")), /TSE, AgR-REspEl .*Rel\. Min\. Fulano/);
  assert.match(referenciaAbnt(d("TSE", "ED-AgR-AREspE 0600001-02.2024.6.26.0001")), /^BRASIL\. Tribunal Superior Eleitoral.*Embargos de Declaração no Agravo Regimental no Agravo em Recurso Especial Eleitoral 0600001/);
  assert.match(referenciaAbnt(d("TSE", "Ref-Rp 0600001-02.2024.6.00.0000")), /Referendo na Representação/); assert.match(referenciaAbnt(d("TSE", "ED-PC-PP 0600001-02.2024.6.00.0000")), /Embargos de Declaração na Prestação de Contas Anual 0600001/); assert.match(referenciaAbnt(d("TSE", "AgR-RO-El 0600001-02.2024.6.26.0001")), /Agravo Regimental no Recurso Ordinário Eleitoral/);
  assert.match(referenciaAbnt(d("TRESC", "Recurso Eleitoral 0600001-02.2024.6.24.0001")), /^SANTA CATARINA\. Tribunal Regional Eleitoral de Santa Catarina/);
  assert.match(citacao(d("OABSC", "Representação 12/2024")), /^\(OAB\/SC, Representação 12\/2024, Rel\. Fulano/); assert.match(referenciaAbnt(d("OABSC", "Representação 12/2024")), /^ORDEM DOS ADVOGADOS DO BRASIL\. Tribunal de Ética e Disciplina de Santa Catarina/);
  assert.deepEqual(["OABSC", "TJSC", "TRT12"].map(doTribunal), ["da OAB/SC", "do TJSC", "do TRT-12"]);
  const m = d("STM", "Apelação Criminal 7000001-02.2024.7.10.0010"); assert.match(citacao(m), /STM, Apelação Criminal .*Rel\. Min\. Fulano/); assert.match(referenciaAbnt(m), /^BRASIL\. Superior Tribunal Militar/); assert.equal(tribunalDoNumero("70000010220247100010", ["STM", "TSE"]), "STM");
});

test("trecho colado: acha os assuntos escritos nele, sem repetir a mesma ideia, e aponta o tema pronto", () => {
  const por = prepararAssuntos([["tráfico de drogas", 18000], ["tráfico privilegiado", 1500], ["reconhecimento do tráfico privilegiado", 85], ["violação de domicílio", 640], ["danos morais", 8000], ["busca domiciliar", 580], ["nulidade absoluta", 90]]);
  const t = "Os policiais entraram na casa sem mandado, em clara violação do domicílio. Pede-se, ainda, o reconhecimento do tráfico privilegiado.", l = assuntosDoTrecho(t, por).map((a) => a.texto);
  assert.ok(l.includes("violação de domicílio")); assert.equal(l.filter((x) => /privilegiado/.test(x)).length, 1);
  assert.ok(!l.includes("danos morais") && !l.includes("busca domiciliar"));
  assert.deepEqual(assuntosDoTrecho("Fui ao mercado comprar pão e café.", por), []);
  assert.deepEqual(assuntosDoTrecho("violação " + "outra coisa qualquer aqui ".repeat(5) + "domicílio", por).map((a) => a.texto), []);
  const temas = [{ titulo: "Tráfico privilegiado", pesquisa: "tráfico privilegiado" }, { titulo: "Partilha de bens no divórcio", pesquisa: "partilha de bens divórcio" }];
  assert.deepEqual(temasDoTrecho(t, temas, por).map((x) => x.titulo), ["Tráfico privilegiado"]);
});

// cubo: [tribunal, órgão, ano, resultado, quem, recortes, quantidade]
const CUBO = { dim: { tribunal: ["TJSC", "STJ"], orgao: ["x"], ano: ["2023", "2025"], resultado: ["negou", "aceitou"], quem: ["defesa", "mp", ""] },
  cubo: [[0, 0, 0, 0, 0, 0, 60], [0, 0, 1, 1, 0, 1, 40], [0, 0, 1, 1, 1, 0, 50], [1, 0, 1, 0, 0, 0, 90], [1, 0, 1, 1, 0, 0, 10], [1, 0, 1, 1, 1, 0, 5]] };
test("comparação entre tribunais: soma certo e só compara quem recorreu com casos que bastem", () => {
  const c = porTribunal(CUBO); assert.deepEqual([c.TJSC.total, c.TJSC.de, c.TJSC.ate, c.STJ.total, c.STJ.de], [150, "2023", "2025", 105, "2025"]);
  assert.deepEqual(c.TJSC.placar, { negou: 60, aceitou: 90 }); assert.deepEqual(quemComparar(c), ["defesa"]);
  const h = semHtml(quadroTribunais({ ...CUBO, texto: { tribunais: { STJ: "Diz isto.", TJSC: "Diz <b>aquilo</b>.", relacao: "parte", comparacao: "Diferem no prazo." } } }, (t) => t.replaceAll("<", "&#60;")));
  assert.ok(h.indexOf("STJ e TJSC lado a lado") === 0 && h.includes("Diferem em um ponto") && h.includes("60% dos recursos") && h.includes("Defesa40%de 100") && h.includes("Defesa10%de 100"));
  assert.ok(!/feitos? por IA/.test(h)); assert.ok(!h.includes("Ministério Público"));
});
test("comparação na Justiça Eleitoral: TSE primeiro, com o nome TRE-SC e o aviso de que o TSE não reexamina provas", () => {
  const h = semHtml(quadroTribunais({ ...CUBO, dim: { ...CUBO.dim, tribunal: ["TRESC", "TSE"] }, texto: { tribunais: { TSE: "Diz isto.", TRESC: "Diz aquilo.", relacao: "igual", comparacao: "Seguem a mesma regra." } } }, String));
  assert.equal(h.indexOf("TSE e TRE-SC lado a lado"), 0); assert.ok(!h.includes("TRESC") && h.includes("o TSE recebe casos do país inteiro") && !h.includes("STJ"));
});
test("TST e TRT-12: o TST vem primeiro, com o aviso de que o resultado do TRT-12 é do recurso inteiro", () => {
  assert.deepEqual(emOrdem(["TRT12", "TST"]), ["TST", "TRT12"]); assert.deepEqual(padraoDe(["TRT12", "TST"], "TJPR"), ["TST", "TRT12"]);
  const T = { ...CUBO, dim: { ...CUBO.dim, tribunal: ["TRT12", "TST"] }, texto: { tribunais: { TST: "Diz isto.", TRT12: "Diz aquilo.", relacao: "parte", comparacao: "Diferem na prova." } } }, h = semHtml(quadroTribunais(T, String));
  assert.ok(h.startsWith("TST e TRT-12 lado a lado") && h.includes("Diferem em um ponto") && h.includes("o TST recebe casos do país inteiro") && h.includes("No TRT-12, o resultado é o do recurso inteiro"));
  assert.ok(!semHtml(quadroTribunais(T, String, ["TST"])).includes("No TRT-12, o resultado"));
  const t = { slug: "a", titulo: "A", assuntos: ["x"], relacao: "parte" };
  assert.ok(listaTemas([{ ...t, area: "Trabalhista" }], true).includes("TST e TRT-12 diferem em um ponto") && listaTemas([{ ...t, area: "Civil" }], true).includes("STJ e TJSC diferem em um ponto"));
});
test("comparação entre tribunais: não aparece com um tribunal só e avisa quando a base é pequena", () => {
  assert.equal(quadroTribunais({ dim: { ...CUBO.dim, tribunal: ["STJ"] }, cubo: [[0, 0, 0, 0, 0, 0, 50]] }, String), "");
  const p = semHtml(quadroTribunais({ dim: CUBO.dim, cubo: [[0, 0, 0, 0, 0, 0, 4], [1, 0, 0, 0, 0, 0, 500]] }, String));
  assert.ok(p.includes("só 4 acórdãos do TJSC") && !p.includes("%"));
  assert.ok(semHtml(quadroTribunais({ ...CUBO, semComparacao: "É da Justiça Federal." }, String)).endsWith("É da Justiça Federal. Por isso não há comparação."));
});
const semBotoes = (h) => h.replace(/<div class="marcar".*?<\/div>/, "");
test("comparação com três tribunais ou mais: uma linha para cada, STJ primeiro, sem percentual quando há poucos casos", () => {
  const T = { dim: { ...CUBO.dim, tribunal: ["TRF6", "STJ", "TRF2"] }, cubo: [[0, 0, 0, 0, 0, 0, 60], [0, 0, 0, 1, 0, 0, 40], [1, 0, 0, 0, 0, 0, 9], [2, 0, 0, 1, 0, 0, 50]], texto: { tribunais: { STJ: "Diz isto.", TRF6: "Diz aquilo.", relacao: "igual", comparacao: "Iguais." } } };
  const bruto = semBotoes(quadroTribunais(T, String)), h = semHtml(bruto); assert.equal(bruto.split('<details class="linha-tribunal">').length, 4);
  assert.ok(h.startsWith("O que cada tribunal decide") && h.includes("Aplicam a mesma regra") && h.indexOf("Diz isto.") < h.indexOf("TRF2") && h.indexOf("TRF2") < h.indexOf("Diz aquilo."));
  assert.ok(h.includes("poucos casos") && h.includes("40% aceitos") && h.includes("Ainda sem resumo deste tribunal") && h.includes("Ver os 9 acórdãos do STJ"));
});
test("outros estados: STJ e TJSC seguem lado a lado, e os demais ficam guardados, cada um com os seus números", () => {
  const linhas = [...CUBO.cubo, [2, 0, 0, 0, 0, 0, 30], [2, 0, 0, 1, 0, 0, 70]], dim = { ...CUBO.dim, tribunal: [...CUBO.dim.tribunal, "TJDFT"] };
  const h = semBotoes(quadroTribunais({ dim, cubo: linhas }, String)), t = semHtml(h), sem = semHtml(semBotoes(quadroTribunais(CUBO, String))), guardado = h.indexOf("outros-estados");
  assert.ok(t.startsWith("STJ e TJSC lado a lado") && t.includes("Ver outros estados: TJDFT") && t.includes("70% aceitos") && t.includes("Ainda sem resumo deste tribunal"));
  assert.ok(guardado > h.lastIndexOf('class="tribunal"') && h.indexOf("Tribunal de Justiça do Distrito Federal") > guardado); assert.ok(t.startsWith(sem.slice(0, sem.indexOf("O percentual mostra")).trimEnd()));
  assert.ok(semHtml(quadroTribunais({ dim, cubo: linhas, semComparacao: "É da Justiça Federal." }, String)).includes("Por isso não há comparação.Ver outros estados: TJDFT"));
});
test("outros estados com resumo: mostra se a regra é a do TJSC, o texto e quantos foram lidos", () => {
  const dim = { ...CUBO.dim, tribunal: [...CUBO.dim.tribunal, "TJDFT"] }, cubo = [...CUBO.cubo, [2, 0, 0, 0, 0, 0, 100]], ver = (e) => semHtml(quadroTribunais({ dim, cubo, texto: { estados: { TJDFT: e } } }, String));
  const p = ver({ texto: "Decide assim.", relacao: "parte", comparacao: "Exige mais prova.", lidos: 14 });
  assert.ok(p.includes("Ver outros estados: TJDFT TJDFT: difere em um ponto do TJSC. Exige mais prova.") && p.includes("Difere em um ponto do TJSC. Exige mais prova.") && p.includes("Decide assim.") && p.includes("Leitura de 14 acórdãos do TJDFT.") && !p.includes("IA"));
  const i = ver({ texto: "Decide assim.", relacao: "igual", lidos: 14 }); assert.ok(i.includes("Mesma regra do TJSC.") && !i.includes("ifere") && !i.includes("Ainda sem resumo"));
  // a diferença aparece sem abrir a linha do tribunal; com mais de dois estados diferentes, o aviso fechado só diz quais
  const E = { texto: "Decide.", relacao: "parte", comparacao: "Exige prova.", lidos: 9 }, D = { ...dim, tribunal: [...dim.tribunal, "TJPR", "TJBA"] }, c3 = [...cubo, [3, 0, 0, 0, 0, 0, 100], [4, 0, 0, 0, 0, 0, 100]];
  const h = quadroTribunais({ dim: D, cubo: c3, texto: { estados: { TJDFT: E, TJPR: E, TJBA: E } } }, String); assert.ok(semHtml(h).includes("diferem do TJSC. Abra para ver em quê.")); assert.equal(h.match(/<span class="relacao"><b>Difere em um ponto do TJSC\.<\/b> Exige prova\.<\/span><\/summary>/g).length, 3);
});
test("tribunais à escolha: cada combinação mostra só o que foi escrito sobre ela", () => {
  const dim = { ...CUBO.dim, tribunal: [...CUBO.dim.tribunal, "TJDFT", "TJPR"] }, cubo = [...CUBO.cubo, [2, 0, 0, 0, 0, 0, 100], [3, 0, 0, 1, 0, 0, 200]];
  const texto = { tribunais: { STJ: "Diz isto.", TJSC: "Diz aquilo.", relacao: "parte", comparacao: "Diferem no prazo." }, estados: { TJDFT: { texto: "Decide assim.", relacao: "diferente", comparacao: "Exige mais prova.", lidos: 14 } } };
  const ver = (...l) => semHtml(semBotoes(quadroTribunais({ dim, cubo, texto }, String, l))), antesDosOutros = (t) => t.split("Ver outros estados")[0];
  const pr = ver("STJ", "TJPR"); assert.ok(pr.startsWith("STJ e TJPR lado a lado") && antesDosOutros(pr).includes("Ainda sem resumo deste tribunal") && !antesDosOutros(pr).includes("Diferem no prazo") && pr.includes("Ver outros estados: TJSC, TJDFT") && pr.includes("Diz aquilo."));
  const df = ver("STJ", "TJDFT"); assert.ok(df.includes("Ainda não há texto comparando STJ e TJDFT") && antesDosOutros(df).includes("Decide assim.") && antesDosOutros(df).includes("Leitura de 14 acórdãos do TJDFT."));
  const sc = ver("TJSC", "TJDFT"); assert.ok(sc.startsWith("TJSC e TJDFT lado a lado") && sc.includes("Decidem de forma diferente") && sc.includes("Exige mais prova.") && !sc.includes("o STJ recebe casos"));
  const tres = ver("STJ", "TJSC", "TJPR"); assert.ok(tres.startsWith("O que cada tribunal decide") && tres.includes("STJ e TJSC: diferem em um ponto") && tres.includes("Diferem no prazo.") && tres.includes("Ver outros estados: TJDFT"));
  const um = ver("TJPR"); assert.ok(um.startsWith("Comparar tribunais") && um.includes("Marque mais um tribunal") && um.includes("Defesa100%de 200"));
  assert.deepEqual([padraoDe(dim.tribunal), padraoDe(dim.tribunal, "TJPR"), padraoDe(dim.tribunal, "TJBA"), padraoDe(["TRF6", "STJ", "TRF2"], "TJPR"), padraoDe(["TST"], "TJPR")], [["STJ", "TJSC"], ["STJ", "TJPR"], ["STJ", "TJSC"], ["STJ", "TRF2", "TRF6"], ["TST"]]);
  assert.equal(botoesTribunais(["TST"], ["TST"]), ""); assert.deepEqual([...botoesTribunais(dim.tribunal, ["STJ"]).matchAll(/data-comparar="(\w+)" aria-pressed="(\w+)"/g)].map((m) => m[1] + m[2]), ["STJtrue", "TJSCfalse"]);
  // os estados que não entraram ficam numa lista pelo nome; o escolhido vira botão e sai da lista; o de base nunca some
  const naLista = (h) => [...h.matchAll(/<li><button type="button" data-comparar="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(naLista(botoesTribunais(["STJ", "TJSC", "TJRR", "TJAC", "TJDFT"], ["STJ", "TJSC"])), ["TJAC", "TJDFT", "TJRR"]); const comPR = botoesTribunais(dim.tribunal, ["STJ", "TJPR"]);
  assert.deepEqual(naLista(comPR), ["TJDFT"]); assert.ok(comPR.includes('data-comparar="TJPR" aria-pressed="true"') && comPR.includes('data-comparar="TJSC" aria-pressed="false"')); assert.ok(!botoesTribunais(["STJ", "TRF2", "TRF4", "TRF6"], ["STJ"]).includes("<details"));
});
test("assuntos do tema: uma frase curta, com sigla e nome próprio como são", () => {
  assert.equal(assuntos(["Dúvida leva ao júri?", "FGTS", "Justiça Federal ou Estadual"]), "dúvida leva ao júri, FGTS e Justiça Federal ou Estadual");
  assert.equal(assuntos(["Aaaa", "Bbbb", "Cccc", "Dddd"], 12), "aaaa, bbbb e mais 2"); assert.equal(assuntos(["Um"]), "um"); assert.equal(assuntos(["Imóvel, inclusive financiado", "Fazenda", "Cotas"]), "imóvel, inclusive financiado; Fazenda e cotas"); assert.equal(assuntos(), "");
});
test("filtro dos temas em que os tribunais diferem", () => {
  const T = [["a", "igual"], ["b", "parte"], ["c", "diferente"], ["d", null]].map(([slug, relacao]) => ({ slug, relacao, titulo: slug, pergunta: "", area: "x" }));
  assert.deepEqual(filtrarTemas(T, { dif: true }).map((t) => t.slug), ["b", "c"]); assert.equal(filtrarTemas(T, {}).length, 4); const E = T.map((t, i) => ({ ...t, estados: i ? {} : { TJDFT: "diferente" } }));
  assert.deepEqual(filtrarTemas(E, { dif: true, estado: "TJDFT" }).map((t) => t.slug), [T[0].slug]); assert.ok(listaTemas(E, true, "TJDFT").includes("TJDFT decide diferente do TJSC") && !listaTemas(E, true, "TJDFT").includes("STJ e TJSC"));
});
test("escolha de tribunais: sem escolha, valem os que abrem sozinhos", () => {
  const M = [{ sigla: "STF" }, { sigla: "STJ" }, { sigla: "TJSC" }, { sigla: "TST", padrao: false }, { sigla: "TRF6", padrao: false }], marcados = (h) => [...h.matchAll(/value="(\w+)" checked/g)].map((m) => m[1]);
  assert.deepEqual(marcados(listaTribunais(M)), ["STF", "STJ", "TJSC"]); assert.deepEqual(marcados(listaTribunais(M, ["TST"])), ["TST"]);
  assert.equal(nomeDaEscolha(M), "STF, STJ e TJSC"); assert.equal(nomeDaEscolha(M, ["TST"]), "TST"); assert.equal(nomeDaEscolha(M, M.map((t) => t.sigla)), "Todos os tribunais"); assert.equal(nomeDaEscolha(M, ["STF", "STJ", "TJSC", "TST"]), "STF, STJ, TJSC e TST"); assert.equal(nomeDaEscolha([...M, { sigla: "TRF2" }], M.map((t) => t.sigla)), "STF, STJ e mais 3");
  const F = JSON.parse(fs.readFileSync("indexador/tribunais.json", "utf8")); assert.deepEqual(Object.keys(F).filter((s) => F[s].padrao !== false), ["STF", "STJ", "TJSC", "TRF4"]);
});
test("diz onde procurou quando há tribunal de fora e ninguém escolheu", () => {
  const T = [{ sigla: "STF" }, { sigla: "STJ" }, { sigla: "TJSC" }, { sigla: "TST", padrao: false }, { sigla: "TRF2", padrao: false }];
  assert.equal(semHtml(ondeProcurou(T)), "Procuramos no STF, STJ e TJSC. Incluir também: TST TRF2"); assert.equal(ondeProcurou(T).split("data-incluir").length, 3);
  assert.equal(ondeProcurou(T, ["STJ"]), ""); assert.equal(ondeProcurou(T.slice(0, 3)), "");
});

// ---------- minuta inteira (textos inventados)
const MINUTA = `EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO
Processo n. 0000000-00.2026.8.24.0000
FULANO DE TAL, CPF 000.000.000-00, telefone (48) 99999-0000, vem apresentar defesa.

1. PRELIMINAR: VIOLAÇÃO DE DOMICÍLIO
Os policiais entraram na casa sem mandado, em violação do domici-
lio, contra o art. 5º, XI, da Constituição Federal e o art. 240
do CPP.
3
II.2 – Do tráfico privilegiado
Cabe o redutor do art. 33, § 4º, da Lei n. 11.343/2006, conforme o Tema 1.139 do STJ e as Súmulas 718 e 719 do STF.
III – DOS PEDIDOS
Requer a absolvição.`;
test("minuta: separa os tópicos pelos títulos e junta as linhas quebradas do PDF", () => {
  const l = separarTopicos(MINUTA);
  assert.deepEqual(l.filter((t) => t.comTitulo).map((t) => t.titulo), ["Preliminar: violação de domicílio", "Do tráfico privilegiado", "Dos pedidos"]);
  assert.match(l.find((t) => /domicílio/.test(t.titulo)).texto, /violação do domicilio, contra .* art\. 240 do CPP\.$/);
  for (const t of ["2.1 Da autoria", "2 MÉRITO", "DO DANO MORAL", "II – DO DIREITO", "2.1. Do dano moral", "Do dano moral", "a) Da prescrição"]) assert.ok(ehTitulo(t), t);
  for (const t of ["O autor comprou a passagem.", "conforme a Súmula 7 do STJ;", "2019 foi um ano difícil para o autor, que perdeu tudo o que tinha construído na vida", "“É devida a indenização”"]) assert.ok(!ehTitulo(t), t);
  const corrido = separarTopicos("A autora pediu o benefício e teve o pedido negado pela perícia, que não viu incapacidade para o trabalho habitual na lavoura, embora os exames mostrem a doença na coluna.\n\nO banco descontou parcelas de um empréstimo que ela nunca fez, e a assinatura do contrato é falsa, como a perícia nos papéis vai mostrar sem nenhuma dificuldade nesta ação.");
  assert.equal(corrido.length, 2); assert.ok(corrido.every((t) => t.titulo.endsWith("…")));
});
test("minuta: ementa colada no meio da peça não vira tópico", () => {
  const l = separarTopicos("1 AUTORIA\nA palavra dos policiais vale:\n\nAPELAÇÃO CRIMINAL. FURTO QUALIFICADO. SENTENÇA CONDENATÓRIA. RECURSO DA DEFESA.\nTESE AFASTADA. PALAVRAS DOS POLICIAIS MILITARES FIRMES E COERENTES EM JUÍZO.\n(TJSC, Apelação Criminal n. 0, j. 01-01-2024).\n\n2 DOSIMETRIA\nO réu é reincidente.");
  assert.deepEqual(l.map((t) => t.titulo), ["Autoria", "Dosimetria"]);
});
test("minuta: acha artigos com a lei, súmulas, temas e listas de números", () => {
  const r = (t) => citacoesDoTexto(t).map((c) => c.rotulo);
  assert.deepEqual(r(MINUTA).sort(), ["Súmula 718 do STF", "Súmula 719 do STF", "Tema 1.139 do STJ", "art. 240 do CPP", "art. 33 da Lei 11.343", "art. 5º da Constituição"].sort());
  assert.deepEqual(r("arts. 926 e 927 do Código de Processo Civil"), ["art. 926 do CPC", "art. 927 do CPC"]);
  assert.deepEqual(r("art. 14, § 3º, II, do CDC"), ["art. 14 do CDC"]); assert.deepEqual(r("Súmula Vinculante 59 do STF"), ["Súmula Vinculante 59"]);
  assert.deepEqual(r("no art. 5º ficou dito, em 2019, com 3 testemunhas"), []);
});
test("minuta: esconde documentos e telefones antes de ir para a IA, sem mexer em lei e súmula", () => {
  const { texto, n } = esconderDados(MINUTA + "\nCNPJ 00.000.000/0001-00, fulano@exemplo.com, CEP 88000-000, OAB/SC 12.345");
  assert.equal(n, 7); assert.ok(!/000\.000\.000-00|99999|0000000-00|0001-00|@exemplo|88000|12\.345/.test(texto));
  for (const x of ["11.343/2006", "Tema 1.139", "Súmulas 718 e 719", "art. 240"]) assert.ok(texto.includes(x), x);
});
test("minuta para a IA: numera os acórdãos de todos os tópicos e avisa sobre o resultado", () => {
  const d = { tribunal: "STJ", processo: "REsp 1", relator: "X", orgao: "Quinta Turma", julgado: "2025-01-02", resultado: "negou", link: "https://exemplo", ementa: "EMENTA." };
  const t = perguntaMinuta("texto", [{ titulo: "A", assuntos: ["a"], total: 9, placar: { negou: 9 }, docs: [d, d] }, { titulo: "B", assuntos: ["b"], total: 1, placar: { negou: 1 }, docs: [d] }]);
  assert.ok(t.includes("[3] (STJ, REsp 1") && !t.includes("[4]")); assert.match(t, /não se ele ajuda a minha tese/);
});

test("cada página avisa o navegador de todos os módulos que usa, para carregar de uma vez", () => {
  const usados = (f, vistos = new Set()) => { for (const [, m] of fs.readFileSync(`site/${f}`, "utf8").matchAll(/from "(\.\/[^"]+)"/g)) { const g = path.posix.join(path.posix.dirname(f), m); if (!vistos.has(g)) { vistos.add(g); usados(g, vistos); } } return vistos; };
  for (const p of ["index", "tema", "entendimentos", "pasta"]) {
    const html = fs.readFileSync(`site/${p}.html`, "utf8"), raiz = /<script type="module" src="([^"]+)"/.exec(html)[1];
    assert.deepEqual([...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]).sort(), [...usados(raiz)].sort(), p);
  }
});

test("minha pasta: guarda sem repetir, tira e não quebra com dado estragado", async () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; globalThis.document ??= { querySelectorAll: () => [] }; globalThis.addEventListener ??= () => {};
  const P = await import("../site/guardados.js"), d = (uid) => ({ uid, processo: "REsp 1", ementa: "EMENTA.", tribunal: "STJ", outro: "fica de fora" });
  P.guardar(d("a")); P.guardar(d("b")); P.guardar(d("a")); assert.deepEqual(P.lerPasta().map((x) => x.uid), ["b", "a"]); assert.ok(!("outro" in P.lerPasta()[0]) && P.naPasta("a"));
  P.tirar("b"); assert.equal(P.lerPasta().length, 1); m.set([...m.keys()][0], "{estragado"); assert.deepEqual(P.lerPasta(), []);
  assert.ok(P.guardar(d("n")) && P.anotar("n", "usar na apelação")); assert.equal(P.lerPasta().at(-1).nota, "usar na apelação"); P.anotar("n", "  "); assert.equal(P.lerPasta().at(-1).nota, undefined); P.tirar("n");
  for (const q of ["a", "b", "c", "d", "e", "f", "g", "B "]) P.lembrar(q); P.lembrar("x".repeat(200));
  assert.deepEqual(P.lerRecentes(), ["B", "g", "f", "e", "d", "c"]); P.esquecerRecentes(); assert.deepEqual(P.lerRecentes(), []);
  const { botoesCorte } = await import("../site/pecas.js"); assert.equal(botoesCorte({ STJ: 5 }), ""); assert.match(botoesCorte({ STJ: 5, TJSC: 1200 }, "STJ"), /data-corte="" aria-pressed="false">Todos.*TJSC <small>1\.200.*data-corte="STJ" aria-pressed="true"/); assert.match(botoesCorte({}, "STF"), /STF <small>0/);
  globalThis.localStorage.setItem = () => { throw Error("cheio"); }; assert.equal(P.guardar(d("c")), false); delete globalThis.document;
});

test("cartão do link: cada tema tem endereço, título e assuntos próprios, sem deixar o HTML quebrar", async () => {
  const { comCartao, paginaDoTema } = await import("../indexador/paginas.mjs"), modelo = fs.readFileSync("site/tema.html", "utf8");
  const h = comCartao(paginaDoTema(modelo, { slug: "guarda", titulo: 'Guarda & "visitas"', pergunta: "Vale $1 <ou> não?", assuntos: ["Vale $1 <ou> não?", "Avós"] }), "tema-guarda.html");
  assert.match(h, /<html lang="pt-BR" data-tema="guarda">/); assert.match(h, /<title>Guarda &#38; &#34;visitas&#34;: jurisprudência \| Ementário<\/title>/);
  assert.match(h, /og:title" content="Guarda &#38; &#34;visitas&#34;: jurisprudência"/); assert.match(h, /og:description" content="Vale \$1 &#60;ou&#62; não\? Consulte julgados/); assert.match(h, /og:url" content="https:\/\/[^"]+\/tema-guarda\.html"/);
  assert.equal(h.match(/<\/head>/g).length, 1); assert.match(comCartao(fs.readFileSync("site/index.html", "utf8"), "index.html"), /og:url" content="https:\/\/projeto-jurisprudencia\.fly\.dev\/"/);
});

test("página do tema para os buscadores: título, assuntos, pergunta e resumo já escritos, link de cada tema e mapa do site", async () => {
  const { comResumo, comTemas, mapaDoSite, paginaDoTema } = await import("../indexador/paginas.mjs"), { citasDe } = await import("../site/resumo.js");
  const T = { slug: "a", titulo: "Voo & atraso", area: "Consumidor", pergunta: "Cabe $& indenização?", assuntos: ["Prova", "Dano $&"], dim: { tribunal: ["STJ", "TJSC"] }, mudou: [], leis: [], docs: [{ uid: "STJ-1", processo: "REsp 1234567", tribunal: "STJ", julgado: "2025-02-01", link: "https://exemplo/?a=1&b=2" }],
    texto: { frase: "Só com <prova>.", conclusivo: true, lidos: 3, de: ["STJ"], feito: "2026-12-01", pontos: [{ titulo: "Prova", texto: "Vale R$ 5.000,00 [STJ-1]. Outro [STJ-9]." }] } };
  const h = comResumo(paginaDoTema(fs.readFileSync("site/tema.html", "utf8"), T), T);
  assert.ok(h.includes('id="titulo">Voo &#38; atraso</h1>') && h.includes('id="assuntos">Assuntos: prova e dano $&#38;.</p>') && h.includes('<h3 class="principal">Cabe $&#38; indenização?</h3><p class="frase">') && h.includes("Só com &#60;prova&#62;.") && h.includes('class="so-resumo"'));
  assert.match(h, /Vale R\$\u00a05\.000,00 \(<a class="cita"[^>]*>REsp 1\.234\.567, <span>01\/02\/2025<\/span><\/a>\)\. Outro\./); assert.ok(!/\[STJ-/.test(h)); assert.equal(citasDe(T).cita("STJ-9"), "");
  // cada tópico vem fechado, mas com o texto inteiro no HTML, para o buscador ler
  assert.match(h, /<details class="ponto"><summary><h3>Prova<\/h3><\/summary><p>Vale/); assert.ok(!h.includes('id="abrirPontos"'));
  assert.throws(() => comResumo("<html></html>", T), /a página mudou/);
  const l = comTemas(fs.readFileSync("site/entendimentos.html", "utf8"), [T, { ...T, slug: "b", area: "Civil" }]); assert.deepEqual([...l.matchAll(/href="(tema-[^"]+)"/g)].map((m) => m[1]), ["tema-b.html", "tema-a.html"]); assert.equal(l.match(/<details class="dobra" data-catalogo-estatico>/g).length, 2);
  const m = mapaDoSite([["", "2026-12-26"], ["sobre.html", ""]]); assert.match(m, /^<\?xml/); assert.match(m, /<url><loc>https:\/\/projeto-jurisprudencia\.fly\.dev\/<\/loc><lastmod>2026-12-26<\/lastmod><\/url>\n<url><loc>[^<]+sobre\.html<\/loc><\/url>/);
});

test("acórdão sem página direta: o botão leva à pesquisa do tribunal e avisa como conferir", async () => {
  const { soEmenta } = await import("../site/formatar.js");
  assert.equal(soEmenta({ link: "https://busca.tjsc.jus.br/jurisprudencia/" }), true);
  assert.equal(soEmenta({ link: "https://busca.tjsc.jus.br/jurisprudencia/html.do?q=&id=1&categoria=acordao" }), false);
  assert.equal(soEmenta({ link: "https://jurisprudencia.stf.jus.br/pages/search/sjur1/false" }), false);
  assert.equal(soEmenta({ link: "https://jurisdf.tjdft.jus.br/", processo: "Apelação Cível em segredo de justiça" }), true);
});

test("referência ABNT: ordem da norma, turma entre parênteses, câmara depois da ementa e corte com [...]", async () => {
  const { referenciaAbnt, referenciasAbnt, orgaoAbnt } = await import("../site/formatar.js"), { CORTE } = await import("../site/config.js"), hoje = new Date(2026, 11, 1);
  const d = { tribunal: "STJ", processo: "AgInt nos EDcl no AREsp 2017566", relator: "Francisco Falcão", orgao: "Segunda Turma", julgado: "2023-03-06", link: "https://exemplo", ementa: "PROCESSUAL CIVIL. AGRAVO INTERNO. PRAZO. 1. Texto da tese." };
  assert.equal(referenciaAbnt(d, hoje), "BRASIL. Superior Tribunal de Justiça (2. Turma). Agravo Interno nos Embargos de Declaração no Agravo em Recurso Especial 2.017.566. PROCESSUAL CIVIL. AGRAVO INTERNO. PRAZO. [...] Relator: Min. Francisco Falcão, julgado em 6 mar. 2023. Disponível em: https://exemplo. Acesso em: 1 dez. 2026.");
  const s = referenciaAbnt({ ...d, tribunal: "TJSC", processo: "Apelação 5000000-00.2024.8.24.0001", orgao: "3ª Câmara de Direito Civil", soPublicacao: true, ementa: "APELAÇÃO CÍVEL." }, hoje);
  assert.ok(s.startsWith("SANTA CATARINA. Tribunal de Justiça de Santa Catarina. Apelação 5000000-00.2024.8.24.0001. APELAÇÃO CÍVEL. 3. Câmara de Direito Civil. Relator: Des. Francisco Falcão, publicado em 6 mar. 2023."), s);
  assert.ok(referenciaAbnt({ ...d, tribunal: "TRF2", processo: "Apelação Cível 1", orgao: "5ª Turma Especializada" }, hoje).startsWith("BRASIL. Tribunal Regional Federal (2. Região, 5. Turma Especializada). Apelação Cível 1."));
  assert.ok(referenciaAbnt({ ...d, tribunal: "STF", processo: "RE 1542482 RG", relator: "Ministro Presidente", orgao: "Tribunal Pleno" }, hoje).includes("(Tribunal Pleno). Recurso Extraordinário 1542482 RG. ")); assert.ok(referenciaAbnt({ ...d, relator: "Ministro Presidente" }, hoje).includes("Relator: Ministro Presidente,"));
  const meio = (ementa) => referenciaAbnt({ ...d, ementa }, hoje).split("2.017.566. ")[1].split(" Relator")[0];
  assert.equal(meio(`APELAÇÃO CÍVEL. ${"COBRANÇA DE ALUGUEL. ".repeat(15)}VIOLAÇÃO DO ART. 85 DO CPC E DA SÚMULA N. 7. RECURSO DESPROVIDO. 1. Tese.`), `APELAÇÃO CÍVEL. ${"COBRANÇA DE ALUGUEL. ".repeat(15)}[...]`);
  assert.equal(meio("CIVIL. PENHORA. VIOLAÇÃO AO ART. 1.022 DO CPC. AUSÊNCIA. 1. Tese."), "CIVIL. PENHORA. VIOLAÇÃO AO ART. 1.022 DO CPC. AUSÊNCIA. [...]");
  const longa = referenciaAbnt({ ...d, ementa: "PALAVRA ".repeat(80) + ". 1. Tese." }, hoje); assert.ok(longa.length < 700 && longa.includes("PALAVRA [...] Relator"));
  assert.deepEqual(["Décima Primeira Câmara", "Décima Câmara", "06º Núcleo Civil", "Órgão Julgador: Oitava Câmara", "Órgão Especial", "Corte Especial"].map(orgaoAbnt), ["11. Câmara", "10. Câmara", "6. Núcleo Civil", "8. Câmara", "Órgão Especial", "Corte Especial"]);
  assert.deepEqual(referenciasAbnt([d, { ...d, processo: "AREsp 1" }], hoje).split("\n\n").map((x) => /Agravo Interno/.test(x)), [false, true]);
  for (const t of Object.keys(JSON.parse(fs.readFileSync("indexador/tribunais.json")))) assert.ok(CORTE[t], `${t} sem nome para a ABNT em site/config.js`);
});

test("acompanhar assunto: só conta o que entrou depois, soma o que não foi visto e não mexe em dado estragado", async () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const A = await import("../site/acompanhar.js"), e = { q: "Guarda ", t: [], filtros: { materia: ["Civil"] } }, um = () => A.lerAcompanhados()[0];
  assert.equal(A.acompanhar(e, ["STJ"], ["3aax", "3aax", "2zzy"], "b1", "3a0"), "ok"); assert.deepEqual(um().agora, ["3aax", "3aax"]); // antes do período, fica de fora
  assert.ok(A.acompanhado({ q: "guarda", t: [], filtros: { materia: ["Civil"] }, ordem: "recentes" })); assert.ok(!A.acompanhado({ ...e, filtros: {} }));
  const id = um().id, passa = (l, b) => A.atualizar(id, (a) => A.conferir(a, l, b, "3a0"));
  passa(["3aax", "3aax"], "b2"); assert.deepEqual([um().novos, um().visto, um().base], [0, true, "b2"]);
  passa(["3aax", "3aax", "3aax", "3abz"], "b3"); assert.deepEqual([um().novos, um().visto], [2, false]); // dois acórdãos iguais no mesmo dia contam um a um
  passa(["3aax", "3aax", "3aax", "3abz", "3acw"], "b4"); assert.equal(um().novos, 3); // não abriu: continua somando
  A.atualizar(id, (a) => ({ ...a, visto: true })); passa(["3aax", "3aax", "3aax", "3abz", "3acw", "3adk"], "b5"); assert.equal(um().novos, 1);
  // o TRF4 passou a abrir sozinho: o que ele já tinha (3ae1) não é novidade; o que entrou depois (3ae2) é
  A.atualizar(id, (a) => A.conferir(A.incluirTribunais({ ...a, visto: true }, ["TRF4"], ["3ae1"]), [...a.agora, "3ae1", "3ae2"], "b6", "3a0")); assert.deepEqual([um().novos, um().onde], [1, ["STJ", "TRF4"]]);
  A.largar(id); assert.equal(A.lerAcompanhados().length, 0);
  A.acompanhar(e, ["STJ"], Array.from({ length: 2500 }, (_, i) => `3${"abcdefghij"[i % 10]}0${i}`), "b", "3a0"); assert.ok(um().agora.length <= 2000 && um().agora.every((x) => x.slice(0, 3) >= um().desde)); assert.equal(A.quantosNovos(um().antes, um().agora), 0);
  for (let i = 0; i < 9; i++) A.acompanhar({ q: `x${i}` }, ["STJ"], [], "b"); assert.equal(A.acompanhar({ q: "outro" }, ["STJ"], [], "b"), "cheio");
  m.set([...m.keys()][0], "{"); assert.deepEqual(A.lerAcompanhados(), []); delete globalThis.localStorage;
});

test("ordem da lista à mão: três botões, um marcado", async () => {
  const { botoesOrdem } = await import("../site/pecas.js"), h = botoesOrdem("recentes", { citacoes: true });
  assert.doesNotMatch(botoesOrdem("recentes"), /Mais citados/);
  assert.deepEqual([...h.matchAll(/data-ordem="(\w+)" aria-pressed="(\w+)">([^<]+)/g)].map((m) => m.slice(1)), [["relevancia", "false", "Principais"], ["recentes", "true", "Mais recentes"], ["citacoes", "false", "Mais citados"]]);
});

test("modo escuro: toda página escolhe a cor antes de carregar o estilo, e nenhuma cor fixa escapa da troca", () => {
  for (const f of fs.readdirSync("site").filter((x) => x.endsWith(".html"))) { const h = fs.readFileSync(`site/${f}`, "utf8"); assert.ok(h.includes('<script src="cor.js"></script>\n<link rel="stylesheet" href="estilo.css">'), f); }
  const cor = fs.readFileSync("site/cor.js", "utf8"); assert.match(cor, /querySelector\("\.abas"\)\?\.prepend\(b\)/); assert.doesNotMatch(fs.readFileSync("site/estilo.css", "utf8"), /\.cor-topo \{[^}]*display: none/); // o botão fica no topo, também no celular
  const css = fs.readFileSync("site/estilo.css", "utf8"), semVariaveis = css.replace(/--[\w-]+:[^;}]*/g, "").replace("color: #0e2b2f", ""); assert.doesNotMatch(semVariaveis, /#[0-9a-f]{3,6}\b(?=[^{}]*\})|rgb\(/i);
// as pastas têm uma cor só: nenhuma área ganha cor própria
  assert.doesNotMatch(css, /data-area=/); assert.equal([...css.matchAll(/--capa: #/g)].length, 2);
});

test("a lista de tribunais e as sugestões ficam por cima do que vem abaixo do topo", () => {
  // view-transition-name isola a camada do topo; sem z-index nela, um cartão posicionado mais abaixo cobria a lista
  const css = fs.readFileSync("site/estilo.css", "utf8"), regra = /\.topo \.capa \{([^}]*view-transition-name[^}]*)\}/.exec(css);
  assert.ok(regra); assert.match(regra[1], /position: relative/); assert.match(regra[1], /z-index: [1-9]/);
});

test("toda área dos temas tem desenho, e a falta de um não quebra a lista", async () => {
  const { icone, temIcone } = await import("../site/icones.js"), temas = JSON.parse(fs.readFileSync("temas/temas.json", "utf8"));
  for (const a of new Set(temas.map((t) => t.area))) assert.ok(temIcone(a), a);
  assert.match(icone("Área nova", "caso-novo"), /<svg class="icone".*<path/);
});
