import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { analisarDesfecho, extrairMotivos, resumirDesfechos, desfechoDoCubo } from "../site/nucleo/desfecho.js";
import { seloDesfecho } from "../site/pecas.js";
import { destacarTexto } from "../site/nucleo/sumulas.js";

test("desfecho: cruza recorrente × resultado com precisão em TJSC, STJ e STF", () => {
  // TJSC Consumidor: recurso da parte autora negado -> favorável à parte ré
  const r1 = analisarDesfecho({
    tribunal: "TJSC", materia: "Consumidor", processo: "Apelação 5003939-47.2024.8.24.0282", resultado: "negou",
    ementa: "APELAÇÃO CÍVEL. RECURSO DA PARTE AUTORA. DANO MORAL NÃO PRESUMIDO. RECURSO DESPROVIDO.",
  });
  assert.equal(r1.vencedor?.polo, "reu");
  assert.equal(r1.vencedor?.rotulo, "Favorável à parte ré");
  assert.equal(r1.vencedor?.confianca, "alta");

  // TJSC Consumidor: recurso do banco negado -> favorável ao consumidor
  const r2 = analisarDesfecho({
    tribunal: "TJSC", materia: "Consumidor", processo: "Apelação 5000001-00.2025.8.24.0001", resultado: "negou",
    ementa: "APELAÇÃO CÍVEL. RECURSO DO BANCO. FALHA NA PRESTAÇÃO DO SERVIÇO. DANO MORAL IN RE IPSA. RECURSO DESPROVIDO.",
  });
  assert.equal(r2.vencedor?.polo, "consumidor");
  assert.equal(r2.vencedor?.rotulo, "Favorável ao consumidor");
  assert.ok(r2.motivos.some((m) => m.id === "dano_in_re_ipsa" || m.id === "falha_servico"));

  // STJ Criminal: agravo ministerial negado -> favorável à defesa
  const r3 = analisarDesfecho({
    tribunal: "STJ", materia: "Criminal", processo: "AgRg no HC 928043", resultado: "negou",
    ementa: "AGRAVO REGIMENTAL NO HABEAS CORPUS. FURTO. PRINCÍPIO DA INSIGNIFICÂNCIA. INCIDÊNCIA. IRRESIGNAÇÃO MINISTERIAL. AGRAVO REGIMENTAL NÃO PROVIDO.",
  });
  assert.equal(r3.vencedor?.polo, "defesa");
  assert.equal(r3.vencedor?.rotulo, "Favorável à defesa");
  assert.ok(r3.motivos.some((m) => m.id === "insignificancia_aplicada"));

  // STF Criminal: agravo da defesa em HC negado -> favorável à acusação (MP)
  const r4 = analisarDesfecho({
    tribunal: "STF", materia: "Criminal", processo: "HC 255046 AgR", resultado: "negou",
    ementa: "Agravo regimental em habeas corpus. Furto qualificado. Multirreincidente. Princípio da insignificância. Inaplicabilidade. Afastamento da incidência do princípio da insignificância.",
  });
  assert.equal(r4.vencedor?.polo, "mp");
  assert.equal(r4.vencedor?.rotulo, "Favorável à acusação (MP)");
  assert.ok(r4.motivos.some((m) => m.id === "insignificancia_afastada"));
  assert.ok(!r4.motivos.some((m) => m.id === "insignificancia_aplicada"));
});

test("desfecho: evita falsos positivos capturados no piloto (Ext 1904, REsp 1924324, STF sem Súmula 7/STJ, múltiplos recursos)", () => {
  // STF Ext 1904 AgR: pedido de revogação indeferido NÃO pode marcar defesa como vencedora!
  const ext = analisarDesfecho({
    tribunal: "STF", materia: "Criminal", processo: "Ext 1904 AgR", resultado: "negou",
    ementa: "AGRAVO REGIMENTAL NA EXTRADIÇÃO. PEDIDO DE REVOGAÇÃO DA PRISÃO PREVENTIVA PARA EXTRADIÇÃO. INDEFERIMENTO. AGRAVO REGIMENTAL DESPROVIDO.",
  });
  assert.notEqual(ext.vencedor?.polo, "defesa");

  // STJ REsp 1924324: "não caracterização de dano moral in re ipsa" não pode disparar dano_in_re_ipsa
  const resp = extrairMotivos({
    tribunal: "STJ", materia: "Consumidor", processo: "REsp 1924324", resultado: "aceitou",
    ementa: "COBRANÇA INDEVIDA. MERO ABORRECIMENTO. NÃO CARACTERIZAÇÃO DE DANO MORAL IN RE IPSA.",
  });
  assert.ok(resp.some((m) => m.id === "mero_aborrecimento"));
  assert.ok(!resp.some((m) => m.id === "dano_in_re_ipsa"));

  // STF com "reexame de fatos e provas" deve marcar Súmula 279/STF, nunca Súmula 7/STJ
  const stf = extrairMotivos({
    tribunal: "STF", materia: "Civil", processo: "ARE 1500000 AgR", resultado: "negou",
    ementa: "AGRAVO INTERNO NO RECURSO EXTRAORDINÁRIO COM AGRAVO. OFENSA REFLEXA. NECESSIDADE DE REEXAME DE FATOS E PROVAS.",
  });
  assert.ok(stf.some((m) => m.id === "sumula279_stf"));
  assert.ok(!stf.some((m) => m.id === "sumula7_stj"));

  // TJSC art. 226 CPP rejeitado por provas autônomas não pode marcar nulidade reconhecida
  const rec = extrairMotivos({
    tribunal: "TJSC", materia: "Criminal", processo: "Apelação Criminal 5000553-66.2023.8.24.0048", resultado: "negou",
    ementa: "PRELIMINAR DE NULIDADE DO RECONHECIMENTO FOTOGRÁFICO. INOBSERVÂNCIA DO ART. 226 DO CPP. NÃO ACOLHIMENTO. CONDENAÇÃO LASTREADA EM CONJUNTO PROBATÓRIO ROBUSTO E AUTÔNOMO. MERO VÍCIO FORMAL.",
  });
  assert.ok(rec.some((m) => m.id === "art226_mantido"));
  assert.ok(!rec.some((m) => m.id === "art226_nulo"));

  // Recurso de ambas as partes -> não chuta vencedor
  const ambos = analisarDesfecho({
    tribunal: "TJSC", materia: "Consumidor", processo: "Apelação 5000954-24.2024.8.24.0018", resultado: "outro",
    ementa: "APELAÇÕES CÍVEIS. INSURGÊNCIA DE AMBAS AS PARTES. SENTENÇA DE PROCEDÊNCIA PARCIAL.",
  });
  assert.equal(ambos.vencedor, null);
});

test("resumirDesfechos e seloDesfecho: agrega lados/motivos e formata selo discreto com ajuda", () => {
  const docs = [
    { tribunal: "STJ", materia: "Criminal", processo: "AgRg no HC 1", resultado: "negou", ementa: "AGRAVO REGIMENTAL NO HABEAS CORPUS. REEXAME DE PROVAS. SÚMULA 7/STJ. AGRAVO DA DEFESA DESPROVIDO." },
    { tribunal: "STJ", materia: "Criminal", processo: "AgRg no HC 2", resultado: "negou", ementa: "AGRAVO REGIMENTAL NO HABEAS CORPUS. SÚMULA 7 DO STJ. AGRAVO REGIMENTAL DA DEFESA DESPROVIDO." },
    { tribunal: "STJ", materia: "Criminal", processo: "AgRg no HC 3", resultado: "negou", ementa: "AGRAVO REGIMENTAL NO HABEAS CORPUS. IRRESIGNAÇÃO MINISTERIAL. AGRAVO NÃO PROVIDO." },
  ];
  const res = resumirDesfechos(docs);
  assert.equal(res.analisados, 3);
  // Óbices processuais não autorizam inferir um lado vencedor. A única
  // classificação restante não atinge o mínimo de três para mostrar percentuais.
  assert.equal(res.comVencedor, 1);
  assert.deepEqual(res.lados, []);
  assert.equal(res.motivos[0].id, "sumula7_stj");
  assert.equal(res.motivos[0].n, 2);

  const htmlSelo = seloDesfecho(docs[0]);
  assert.doesNotMatch(htmlSelo, /favorável à acusação/i);
  assert.match(htmlSelo, /Menções na ementa:/);
  const semObices = [
    {...docs[0], ementa: "AGRAVO DA DEFESA DESPROVIDO. PRISÃO PREVENTIVA MANTIDA."},
    {...docs[1], ementa: "AGRAVO REGIMENTAL DA DEFESA DESPROVIDO. PRISÃO PREVENTIVA MANTIDA."},
    docs[2],
  ];
  const resumo = resumirDesfechos(semObices);
  assert.equal(resumo.comVencedor, 3);
  assert.equal(resumo.lados[0].polo, "mp");
  assert.equal(resumo.lados[0].n, 2);
  assert.match(seloDesfecho(semObices[0]), /No recurso: favorável à acusação \(MP\)/);
  assert.match(htmlSelo, /Súmula 7\/STJ/);
  assert.match(htmlSelo, /data-ajuda=/);
});

test("destacarTexto em súmulas não destaca preposições curtas dentro de palavras (ex.: 'do' em 'juizado')", () => {
  const h = destacarTexto("medidas cautelares · juizado especial", "Enunciado 133 do FONAJE · Criminais");
  assert.doesNotMatch(h, /<mark>do<\/mark>/);
  assert.equal(h, "medidas cautelares · juizado especial");
});

test("desfechoDoCubo: resume resultados formais do cubo sem converter não conhecimento em vitória", () => {
  const crim = desfechoDoCubo({
    defesa: { placar: { aceitou: 200, negou: 700, nao_conheceu: 100, em_parte: 50 } },
    mp: { placar: { aceitou: 80, negou: 120, em_parte: 10 } },
  }, (q) => ({ defesa: "Defesa", mp: "Ministério Público" })[q]);
  // Favorável ao MP no recurso = 80 (MP aceitou) + 700 (defesa negou) = 780.
  // Os 100 não conhecidos não indicam lado vencedor.
  // Favorável à Defesa = 200 (defesa aceitou) + 120 (mp negou) = 320
  // Parcial = 50 + 10 = 60
  assert.equal(crim.favorA, 320);
  assert.equal(crim.favorB, 780);
  assert.equal(crim.parcial, 60);
  assert.equal(crim.total, 1160);
  assert.equal(crim.linhas[0].rotulo, "Favorável ao Ministério Público");
  assert.equal(crim.linhas[1].rotulo, "Favorável à Defesa");
  assert.equal(crim.linhas[2].rotulo, "Provimento parcial");

  const cons = desfechoDoCubo({
    autor: { placar: { aceitou: 40, negou: 10 } },
    reu: { placar: { aceitou: 20, negou: 180, nao_conheceu: 10 } },
  }, (q) => ({ autor: "Consumidor", reu: "Banco" })[q]);
  assert.equal(cons.favorA, 220); // 40 + 180; não inclui os 10 não conhecidos
  assert.equal(cons.favorB, 30);  // 20 + 10
  assert.equal(cons.linhas[0].rotulo, "Favorável ao Consumidor");
  assert.equal(cons.linhas[1].rotulo, "Favorável ao Banco");

  const temaHtml = fs.readFileSync("site/tema.html", "utf8");
  assert.match(temaHtml, /id="desfechoTema"/);
  assert.match(temaHtml, /id="obicesTema"/);
});
