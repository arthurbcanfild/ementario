import test from "node:test";
import assert from "node:assert/strict";
import { analisarDesfecho, efeitosDoJulgamento, resumirDesfechos, desfechoDoCubo } from "../site/nucleo/desfecho.js";
import { seloDesfecho, seloLegislacao, tarjaDe } from "../site/pecas.js";
import { interpretarConsultaLegislacao } from "../site/nucleo/legislacao.js";

const hc = { tribunal: "STJ", processo: "HC 1", materia: "Criminal", resultado: "nao_conheceu",
  decisao: 'por unanimidade, não conhecer do pedido e conceder "Habeas Corpus" de ofício',
  ementa: "IV. Dispositivo 6. Ordem concedida de ofício para declarar a nulidade do reconhecimento fotográfico." };
const anulada = { tribunal: "TRF4", processo: "Apelação 1", materia: "Previdenciário", resultado: "aceitou",
  decisao: "Por unanimidade, dar provimento à apelação para anular a sentença, julgando prejudicados os demais pontos do recurso.",
  ementa: "Apelação da parte autora. Benefício assistencial. Cerceamento de defesa. Sentença anulada para reabertura da instrução." };
const civil = { tribunal:"TJSC", processo:"Apelação 1", materia:"Civil", resultado:"aceitou", decisao:"Dar provimento à apelação.", ementa:"Apelação da parte autora. Pedido de reparação. Recurso provido." };

test("não conhecer do HC e conceder ordem de ofício são resultados distintos", () => {
  const r = analisarDesfecho(hc, "da defesa");
  assert.equal(r.vencedor, null);
  assert.deepEqual(r.efeitos.map(e => e.id), ["ordem_de_oficio"]);
  assert.match(tarjaDe(hc, "da defesa"), /Não conheceu/);
  const selo = seloDesfecho(hc, "da defesa");
  assert.match(selo, /Ordem concedida de ofício/);
  assert.doesNotMatch(selo, /favorável à acusação/i);
  assert.equal(analisarDesfecho({...hc, decisao:"Não conhecer do pedido.", ementa:"Habeas corpus não conhecido."}, "da defesa").vencedor, null);
  assert.deepEqual(efeitosDoJulgamento({...hc, decisao:"Não conhecer do pedido.", ementa:"IV. Dispositivo: Ordem concedida de ofício. Tese de julgamento: situação excepcional."}).map(e=>e.id), ["ordem_de_oficio"]);
});
test("anular sentença não afirma procedência do pedido", () => {
  assert.deepEqual(efeitosDoJulgamento(anulada).map(e=>e.id), ["sentenca_anulada"]);
  assert.equal(analisarDesfecho(anulada, "da parte autora").vencedor, null);
  assert.match(seloDesfecho(anulada, "da parte autora"), /Sentença anulada ou cassada/);
  assert.equal(efeitosDoJulgamento({...anulada, decisao:"Dar provimento à apelação.", ementa:"Sentença anulada com a determinação de reabertura da instrução."})[0]?.id, "sentenca_anulada");
  assert.equal(efeitosDoJulgamento({...anulada, decisao:"Anular de ofício a sentença.", ementa:"Recurso prejudicado."})[0]?.id, "sentenca_anulada");
});
test("não exibe efeitos que sejam pedido, hipótese, negativa ou acontecimento anterior", () => {
  const exemplos = [
    "Não há motivo para anular a sentença. Recurso desprovido.",
    "Por unanimidade, negar provimento ao pedido para anular a sentença.",
    "A sentença anulada anteriormente deu origem a novo julgamento. Recurso provido.",
    "Pedido de anular a sentença rejeitado.",
    "Não conceder a ordem de ofício.",
    "Pedido de ordem concedida de ofício rejeitado.",
    "IV. Dispositivo: Recurso desprovido. Tese de julgamento: ordem concedida de ofício em hipótese excepcional.",
    "O dispositivo legal prevê anulação. Pedido de anular a sentença.",
    "No precedente citado, a ordem concedida de ofício dizia respeito a outro caso. Agravo desprovido.",
    "Em julgamento anterior, a sentença anulada deu lugar a nova decisão. Recurso provido."
  ];
  for (const ementa of exemplos) assert.deepEqual(efeitosDoJulgamento({ementa}), [], ementa);
});
test("não atribui lado vencedor a óbice ou recurso de ambas as partes", () => {
  assert.equal(analisarDesfecho({...civil, tribunal:"STJ", resultado:"negou", ementa:"Recurso da parte autora. Incidência da Súmula 7/STJ. Agravo desprovido."}, "do autor").vencedor, null);
  assert.equal(analisarDesfecho({...civil, resultado:"negou", decisao:"Conhecer dos recursos e negar-lhes provimento.", ementa:"Apelações das partes."}, "do autor").vencedor, null);
  assert.equal(analisarDesfecho({...civil, resultado:"em_parte"}, "do autor").vencedor, null);
  assert.equal(analisarDesfecho(civil, "do autor").vencedor?.polo, "autor");
  assert.match(seloDesfecho(civil, "do autor"), /No recurso: favorável à parte autora/);
  const r = resumirDesfechos([hc,anulada,civil,undefined]);
  assert.equal(r.analisados, 3);
  assert.equal(r.efeitos.length,2);
  assert.equal(r.lados.length,0);
  assert.equal(desfechoDoCubo({defesa:{placar:{nao_conheceu:10}},mp:{placar:{}}}), null);
});
const consulta = (q) => ({ legislacao: interpretarConsultaLegislacao(q).refs });
test("referência exata: não confunde artigo, parágrafo, inciso ou versão", () => {
  const c = consulta("CP 155 p4 II");
  assert.equal(seloLegislacao({ementa:"Art. 155, § 4º, II, do CP."}, c), "");
  for (const ementa of ["Art. 155, § 4º, IV, do CP.", "Art. 155 do CP e art. 157, § 4º, II, do CP.", "Art. 155, § 4º, II, do CPP."]) {
    assert.match(seloLegislacao({ementa},c), /Referência legal não confirmada/);
  }
  assert.equal(seloLegislacao({ementa:"Código Penal, artigos 14, inciso II, 44, incisos I, II e III, e 155, § 4º, inciso II."},c),"");
  assert.equal(seloLegislacao({ementa:"Código de Processo Civil, artigos 373, inciso II, 1.015, parágrafo único, e 85, § 14."}, consulta("CPC 1015 par unico")), "");
  assert.match(seloLegislacao({ementa:"Art. 273 do CPC/1973."}, consulta("CPC 273")), /não confirmada/);
  assert.equal(seloLegislacao({ementa:"Art. 24-A da Lei nº 11.340/2006."}, consulta("Lei Maria da Penha 24-A")), "");
});
test("verificação por ementa respeita filtros 'todas' e 'qualquer' sem soltar referência da consulta", () => {
  const filtros = {legislacao:["CPP:226","CDC:14"],legModo:"qualquer"};
  const q = {referenciasLegislativas:filtros.legislacao,legislacao:[]};
  const d = {ementa:"Art. 226 do CPP."};
  assert.equal(seloLegislacao(d,q,filtros),"");
  assert.match(seloLegislacao(d,q,{...filtros,legModo:"todas"}),/não confirmada/);
  assert.match(seloLegislacao({ementa:"Art. 14 do CDC."},{...q,legislacao:[{id:"CPP:226"}]},filtros),/não confirmada/);
  assert.equal(seloLegislacao(d,null),"");
});
