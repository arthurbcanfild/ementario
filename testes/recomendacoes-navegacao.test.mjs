import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { Buscador } from "../site/nucleo/busca.js";
import { fonteLocal } from "../indexador/fonte_local.mjs";
import { consolidarCitacoes } from "../indexador/citacoes.mjs";
import { seloCitacoes } from "../site/pecas.js";
import { carregarJurisprudenciaRelacionada, htmlCitacoesRecebidas, htmlRecomendacoes } from "../site/relacionados.js";
import { pontuarSemelhanca, decisoesParecidas, perfilDaDecisao, termosDeBusca } from "../site/nucleo/recomendacoes.js";
import { raridade } from "../site/nucleo/raridade.js";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "nav-rec-"));
const arq = path.join(pasta, "base.sqlite");
const saida = path.join(pasta, "ind");

execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
const db = new DatabaseSync(arq);
const ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");

// STJ-0: precedente paradigma sobre reconhecimento fotográfico (art. 226 CPP) — será citado por 2 acórdãos
ins.run("STJ-0", "s0", "STJ", "REsp 1900100", "REsp", "Sexta Turma", "Min. A", "2024-03-10", "2024-03-10",
  "PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. 1. A inobservância do art. 226 do CPP invalida o reconhecimento fotográfico isolado. Súmula 7 do STJ afastada.",
  "unânime", "Criminal", "aceitou", "https://exemplo/stj0", "t");

// STJ-1: segundo acórdão sobre reconhecimento fotográfico (art. 226 CPP), citado por 0 acórdãos, mas cita REsp 1900100
ins.run("STJ-1", "s1", "STJ", "HC 700200", "HC", "Sexta Turma", "Min. B", "2025-05-15", "2025-05-15",
  "PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. 1. Mantida a nulidade com base no art. 226 do CPP e no precedente REsp 1.900.100/SC. Súmula 7 do STJ.",
  "unânime", "Criminal", "aceitou", "https://exemplo/stj1", "t");

// STJ-2 e STJ-3: dois acórdãos do MESMO processo (REsp 1900300) sobre tráfico privilegiado — citado por 1 acórdão
ins.run("STJ-2", "s2", "STJ", "REsp 1900300", "REsp", "Quinta Turma", "Min. C", "2024-08-01", "2024-08-01",
  "PENAL. TRÁFICO PRIVILEGIADO. 1. Aplicável o art. 33, § 4º, da Lei nº 11.343/06 quando ausente dedicação a atividades criminosas.",
  "unânime", "Criminal", "aceitou", "https://exemplo/stj2", "t");
ins.run("STJ-3", "s3", "STJ", "EDcl no REsp 1900300", "EDcl", "Quinta Turma", "Min. C", "2024-09-01", "2024-09-01",
  "PENAL. EMBARGOS DE DECLARAÇÃO. TRÁFICO PRIVILEGIADO. 1. Sem omissão quanto ao art. 33, § 4º, da Lei 11.343/2006.",
  "unânime", "Criminal", "negou", "https://exemplo/stj3", "t");

// TJSC-0: cita REsp 1900100 e também um processo externo inexistente (REsp 9999999)
ins.run("TJSC-0", "t0", "TJSC", "Apelação 5000100-11.2025.8.24.0001", "Apelação", "1ª Câmara Criminal", "Des. X", "2025-08-20", "2025-08-20",
  "PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. 1. Inobservância do art. 226 do CPP, conforme REsp 1.900.100/SC e REsp 9.999.999/SP.",
  "unânime", "Criminal", "negou", "https://exemplo/tjsc0", "t");

// TJSC-1: cita REsp 1900300 (tráfico privilegiado)
ins.run("TJSC-1", "t1", "TJSC", "Apelação 5000200-22.2025.8.24.0001", "Apelação", "2ª Câmara Criminal", "Des. Y", "2025-09-01", "2025-09-01",
  "PENAL. TRÁFICO PRIVILEGIADO. 1. Redutor do art. 33, § 4º, da Lei de Drogas na linha do REsp 1.900.300/SC.",
  "unânime", "Criminal", "aceitou", "https://exemplo/tjsc1", "t");

// TJSC-2: assunto totalmente diverso (dano moral consumidor)
ins.run("TJSC-2", "t2", "TJSC", "Apelação 5000300-33.2025.8.24.0001", "Apelação", "1ª Câmara Civil", "Des. Z", "2025-10-01", "2025-10-01",
  "CONSUMIDOR. DANO MORAL. 1. Cobrança indevida de tarifa bancária nos termos do art. 14 do CDC.",
  "unânime", "Consumidor", "aceitou", "https://exemplo/tjsc2", "t");
db.close();

execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, saida, "STJ", "TJSC"]);
await consolidarCitacoes(saida);
const buscador = new Buscador(fonteLocal(saida));

test.after(() => fs.rmSync(pasta, { recursive: true, force: true }));

test("ordenação por quantidade de citações coloca o precedente mais citado no topo", async () => {
  const r = await buscador.buscar("reconhecimento fotográfico", { tribunais: ["STJ", "TJSC"], ordem: "citacoes" });
  const docs = await r.pagina(0, 10);
  assert.equal(docs[0].uid, "STJ-0");
  assert.equal(docs[0].citacoes.n, 2);
  assert.equal(docs[0].citacoes.escopo, "acordao");
  assert.equal(docs[0].citacoes.processado, true);
});

test("indicador visual de citações: diferencia acórdão vs processo e não mostra zero para tribunal não processado", () => {
  const hAcordao = seloCitacoes({ citacoes: { processado: true, n: 47, escopo: "acordao", decisoes: 1 } });
  assert.match(hAcordao, /Citado em 47 decisões da base/);
  assert.match(hAcordao, /força vinculante/);

  const hProcesso = seloCitacoes({ citacoes: { processado: true, n: 12, escopo: "processo", decisoes: 3 } });
  assert.match(hProcesso, /Processo citado em 12 decisões da base/);
  assert.match(hProcesso, /3 acórdãos na base/);

  // Não processado ou zero: nunca exibe "0 citações"
  assert.equal(seloCitacoes({ citacoes: { processado: false, n: 0 } }), "");
  assert.equal(seloCitacoes({ citacoes: { processado: true, n: 0 } }), "");
  assert.equal(seloCitacoes({}), "");

  // No leitor, diferencia claramente tribunal não processado de ausência de citações
  assert.match(htmlCitacoesRecebidas({ processado: false }), /ainda não foram processados/);
  assert.match(htmlCitacoesRecebidas({ processado: true, n: 0 }), /Nenhuma decisão desta base/);
});

test("navegação jurisprudencial no leitor: distingue ligação confirmada de busca aproximada e abre decisão diretamente", async () => {
  const r = await buscador.buscar("5000100-11.2025.8.24.0001", { tribunais: ["TJSC"] });
  const [tjsc0] = await r.pagina(0, 1);
  const rel = await carregarJurisprudenciaRelacionada(tjsc0, buscador, { tribunais: ["STJ", "TJSC"] });

  assert.ok(rel.dispositivos.some((d) => d.id === "CPP:226"));
  const conf = rel.precedentesResolvidos.find((p) => p.id === "STJ:RESP:1900100");
  const aprox = rel.precedentesResolvidos.find((p) => p.id === "STJ:RESP:9999999");
  assert.equal(conf.confirmado, true);
  assert.equal(aprox.confirmado, false);
  assert.match(rel.html, /Ligação confirmada na base/);
  assert.match(rel.html, /Busca aproximada pelo número/);

  // Abre diretamente o precedente confirmado no leitor via (parte, d)
  const [parte, d] = conf.alvo;
  const aberto = await buscador.abrirDecisao(parte, d);
  assert.equal(aberto.uid, "STJ-0");
  assert.equal(aberto.citacoes.n, 2);

  // Citações recebidas do STJ-0 trazem STJ-1 e TJSC-0
  const recStj0 = await buscador.citacoesRecebidas(aberto);
  assert.equal(recStj0.processado, true);
  assert.equal(recStj0.n, 2);
  assert.deepEqual(recStj0.citantes.map((x) => x[2]).sort(), ["STJ-1", "TJSC-0"]);

  // Processo com múltiplos acórdãos (REsp 1900300) sinaliza escopo "processo"
  const recMulti = await buscador.citacoesRecebidas({ tribunal: "STJ", processo: "REsp 1900300" });
  assert.equal(recMulti.escopo, "processo");
  assert.equal(recMulti.decisoes, 2);
  assert.equal(recMulti.n, 1);
});

test("decisões parecidas: separa por resultado, mostra o que há em comum e ignora o mesmo processo", async () => {
  const r = await buscador.buscar("5000100-11.2025.8.24.0001", { tribunais: ["TJSC"] }), [tjsc0] = await r.pagina(0, 1);
  const lados = await decisoesParecidas(tjsc0, buscador, { tribunais: ["STJ", "TJSC"] });
  const uids = (k) => lados[k].map((x) => x.doc.uid);
  assert.deepEqual(uids("aceitou").sort(), ["STJ-0", "STJ-1"]);
  assert.ok(![...uids("aceitou"), ...uids("negou")].some((u) => ["TJSC-0", "TJSC-2"].includes(u)), "nem a própria decisão, nem a de outro assunto");
  assert.ok(lados.aceitou[0].motivos.some((m) => /Art\. 226 do CPP/.test(m)));
  assert.ok(lados.aceitou.every((x) => ["aceitou", "em_parte"].includes(x.doc.resultado)) && lados.negou.every((x) => x.doc.resultado === "negou"));

  const docA = { uid: "STJ-2", tribunal: "STJ", processo: "REsp 1900300", ementa: "PENAL. TRÁFICO PRIVILEGIADO. art. 33, § 4º, da Lei 11.343/06.", materia: "Criminal" };
  assert.equal(pontuarSemelhanca(docA, { ...docA, uid: "STJ-3", processo: "EDcl no REsp 1900300" }), null);

  const html = htmlRecomendacoes(lados);
  assert.match(html, /se o banco recorreu e perdeu, está em Recurso negado/); assert.match(html, /Em comum: /);
  assert.match(html, /data-lado="aceitou" aria-pressed="true">Recurso aceito <small>2</); assert.match(html, /data-painel-lado="negou" hidden><p class="nota">Nenhuma decisão parecida com recurso negado/);
  assert.match(htmlRecomendacoes({ aceitou: [], negou: lados.aceitou, outros: [] }), /data-lado="negou" aria-pressed="true"/, "sem aceito, abre no negado");
  assert.match(htmlRecomendacoes({ aceitou: [], negou: [] }), /Nenhuma decisão parecida/);
  // o número do botão segue a lista que o leitor usa para abrir
  const rel = await carregarJurisprudenciaRelacionada(tjsc0, buscador, { tribunais: ["STJ", "TJSC"] });
  assert.deepEqual([...rel.html.matchAll(/data-abrir-rec="(\d+)"/g)].map((m) => +m[1]), rel.recomendadas.map((_, i) => i));
});

test("decisões parecidas com um texto colado, sem número nem tribunal", async () => {
  const lados = await decisoesParecidas({ ementa: "O acusado foi apontado apenas por reconhecimento fotográfico feito na delegacia, sem seguir o procedimento do art. 226 do CPP." }, buscador, { tribunais: ["STJ", "TJSC"] });
  assert.ok(lados.aceitou.some((x) => x.doc.uid === "STJ-0")); assert.ok(lados.negou.some((x) => x.doc.uid === "TJSC-0"));
  assert.deepEqual(await decisoesParecidas({ ementa: "Recurso conhecido e desprovido." }, buscador, { tribunais: ["TJSC"] }), { aceitou: [], negou: [], outros: [] });
});

test("texto colado: nome de pessoa não entra na comparação", () => {
  const texto = "Requerente JOÃO ZYLBERKAN e Maria Wuttkowski pedem usucapião do imóvel. Zylberkan mora ali há vinte anos, com posse mansa e pacífica.";
  const termos = termosDeBusca(perfilDaDecisao({ ementa: texto })).map(([t]) => t);
  for (const t of termos) assert.ok(!/zylberk|wuttkow/.test(t), t);
  assert.ok(termos.some((t) => t.startsWith("usucap")) && termos.some((t) => t.startsWith("pacif")));
});

test("palavra rara vale mais que palavra repetida, e frase pronta não conta", () => {
  const perfil = perfilDaDecisao({ ementa: "APELAÇÃO CÍVEL. AUXÍLIO-ACIDENTE. NÃO COMPARECIMENTO À PERÍCIA. SENTENÇA DE IMPROCEDÊNCIA. SENTENÇA MANTIDA. PREQUESTIONAMENTO. JULGADOR QUE NÃO ESTÁ OBRIGADO A ANALISAR EXAUSTIVAMENTE TODOS OS DISPOSITIVOS. RECURSO CONHECIDO E DESPROVIDO." });
  const termos = termosDeBusca(perfil).map(([t]) => t);
  assert.ok(termos.indexOf("compareciment") >= 0 && termos.indexOf("compareciment") < 4);
  for (const t of ["recurs", "exaustivament", "prequestionament"]) assert.ok(!termos.includes(t), t);
  assert.ok(!termos.includes("sentenc") || termos.indexOf("sentenc") > termos.indexOf("compareciment"), "a repetida fica depois da rara");
  assert.ok(raridade("recurs") < 1 && raridade("compareciment") > 4 && raridade("palavrainexistente") >= raridade("compareciment"));
});

test("compatibilidade sem pasta citacoes/: busca e leitor degradam graciosamente sem erros", async () => {
  const semCit = path.join(pasta, "sem-cit");
  fs.cpSync(saida, semCit, { recursive: true });
  fs.rmSync(path.join(semCit, "citacoes"), { recursive: true, force: true });
  const bSem = new Buscador(fonteLocal(semCit));
  const r = await bSem.buscar("reconhecimento fotográfico", { tribunais: ["STJ"], ordem: "citacoes" });
  const docs = await r.pagina(0, 5);
  assert.ok(docs.length > 0);
  assert.equal(docs[0].citacoes, undefined);
  const rec = await bSem.citacoesRecebidas(docs[0]);
  assert.equal(rec.processado, false);
});

test("grafo não confunde versões e navegação exige o UID quando informado", async () => {
  const base = fonteLocal(saida);
  const anterior = new Buscador({
    ...base,
    json: async (arq, ...args) => {
      const j = await base.json(arq, ...args);
      if (arq === "citacoes/meta.json") {
        const partes = { ...j.partes }, id = Object.keys(partes)[0];
        partes[id] = { ...partes[id], versao: "indice-antigo" };
        return { ...j, partes };
      }
      return j;
    },
  });
  assert.equal(await anterior.metaCitacoes(), null);
  const grafo = await buscador.grafoCitacoes("STJ:RESP:1900100");
  const [parte, d, uid] = grafo.alvos[0];
  assert.equal((await buscador.abrirDecisao(parte,d,uid)).uid, uid);
  assert.equal(await buscador.abrirDecisao(parte,d,"uid-diferente"), null);
});
