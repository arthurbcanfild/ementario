import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { Buscador } from "../site/nucleo/busca.js";
import { fonteLocal } from "../indexador/fonte_local.mjs";
import { consolidarLegislacao, mesclarPartesLegislacao } from "../indexador/legislacao.mjs";

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "leg-busca-"));
const arq = path.join(pasta, "base.sqlite");
const saida = path.join(pasta, "ind");

const CASOS = [
  ["STJ", "2026-02-10", "PENAL. TRÁFICO PRIVILEGIADO. 1. Aplicável a minorante do art. 33, § 4º, da Lei nº 11.343/06 c/c art. 40, VI, da Lei de Drogas.", "Criminal", "aceitou"],
  ["STJ", "2025-05-15", "PENAL. TRÁFICO DE DROGAS. 1. Condenação nos termos do art. 33, caput, da Lei 11.343/2006, sem causa de diminuição.", "Criminal", "negou"],
  ["STJ", "2025-09-20", "PROCESSUAL PENAL. RECONHECIMENTO FOTOGRÁFICO. 1. Inobservância do art. 226 do CPP gera nulidade da prova.", "Criminal", "aceitou"],
  ["TJSC", "2026-01-12", "CONSUMIDOR. DANO MORAL. 1. Falha na prestação de serviço. Responsabilidade objetiva na forma do art. 14 da Lei nº 8.078/90.", "Consumidor", "aceitou"],
  ["TJSC", "2024-08-05", "CONSUMIDOR. DANO MORAL. 1. Inscrição indevida em cadastro de inadimplentes. Indenização devida sem menção a artigo.", "Consumidor", "aceitou"],
  ["TJSC", "2025-11-03", "VIOLÊNCIA DOMÉSTICA. DESCUMPRIMENTO DE MEDIDA PROTETIVA. 1. Crime previsto no art. 24-A da Lei Maria da Penha.", "Criminal", "negou"],
  ["STJ", "2023-06-01", "PROCESSUAL CIVIL. 1. Tutela antecipada analisada sob a égide do art. 273 do CPC/73.", "Processo civil", "negou"],
  ["STJ", "2026-03-01", "PROCESSUAL CIVIL. 1. Tutela de urgência concedida com base no art. 300 do CPC/2015.", "Processo civil", "aceitou"],
];

execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
const db = new DatabaseSync(arq);
const ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
CASOS.forEach(([trib, data, ementa, materia, res], i) => {
  ins.run(`${trib}-${i}`, `${trib}${i}`, trib, `REsp ${2000000 + i}`, "REsp", "Terceira Turma", "Relator Teste", data, data, ementa, "por unanimidade", materia, res, "https://exemplo", "teste");
});
db.close();

execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, saida, "STJ", "TJSC"]);
const buscador = new Buscador(fonteLocal(saida));
const buscarIds = async (q, opts) => {
  const r = await buscador.buscar(q, opts);
  const docs = await r.pagina(0, 20);
  return { r, ids: docs.map((d) => d.uid).sort() };
};

test.after(() => fs.rmSync(pasta, { recursive: true, force: true }));

test("indexação legislativa: hierarquia permite achar L11343:33:P4 tanto por § 4º quanto por art. 33", async () => {
  const p4 = await buscarIds("art. 33, § 4º, da Lei de Drogas", { tribunais: ["STJ"] });
  assert.deepEqual(p4.ids, ["STJ-0"]);

  const art33 = await buscarIds("art. 33 da Lei 11.343/06", { tribunais: ["STJ"] });
  assert.deepEqual(art33.ids, ["STJ-0", "STJ-1"]);

  const viaFiltro = await buscarIds("", { tribunais: ["STJ"], filtros: { legislacao: ["L11343:33:P4"] } });
  assert.deepEqual(viaFiltro.ids, ["STJ-0"]);
});

test("consultas legislativas na caixa de busca: CPP 226, CDC 14, Lei Maria da Penha art. 24-A e Dano moral + CDC 14", async () => {
  assert.deepEqual((await buscarIds("CPP 226", { tribunais: ["STJ", "TJSC"] })).ids, ["STJ-2"]);
  assert.deepEqual((await buscarIds("Art. 226 do CPP", { tribunais: ["STJ", "TJSC"] })).ids, ["STJ-2"]);
  assert.deepEqual((await buscarIds("Lei Maria da Penha, art. 24-A", { tribunais: ["STJ", "TJSC"] })).ids, ["TJSC-5"]);
  assert.deepEqual((await buscarIds("CDC 14", { tribunais: ["STJ", "TJSC"] })).ids, ["TJSC-3"]);
  // Combinação de texto livre + referência legislativa não traz o dano moral sem CDC 14
  assert.deepEqual((await buscarIds("Dano moral + CDC 14", { tribunais: ["STJ", "TJSC"] })).ids, ["TJSC-3"]);
});

test("filtro legislativo estrito: heurística de ampliação nunca retorna decisão sem a referência selecionada", async () => {
  // Busca com vários termos onde só 1 ou 0 batem no doc com CDC:14, mas outros termos batem em docs sem CDC:14
  const semMatch = await buscarIds("reconhecimento fotográfico nulidade prova", {
    tribunais: ["STJ", "TJSC"],
    filtros: { legislacao: ["CDC:14"] },
  });
  assert.equal(semMatch.r.total, 0);
  assert.deepEqual(semMatch.ids, []);

  // Combinação com filtro de resultado e período
  const comb = await buscarIds("", {
    tribunais: ["STJ", "TJSC"],
    filtros: { legislacao: ["L11343:33"], resultado: ["aceitou"], de: "2026-01-01", ate: "2026-12-31" },
  });
  assert.deepEqual(comb.ids, ["STJ-0"]);
});

test("versões legislativas na busca: CPC/73 e CPC/2015 não colidem", async () => {
  assert.deepEqual((await buscarIds("art. 273 do CPC/73", { tribunais: ["STJ"] })).ids, ["STJ-6"]);
  assert.deepEqual((await buscarIds("art. 300 do CPC/2015", { tribunais: ["STJ"] })).ids, ["STJ-7"]);
  assert.deepEqual((await buscarIds("", { tribunais: ["STJ"], filtros: { legislacao: ["CPC1973:273"] } })).ids, ["STJ-6"]);
  assert.deepEqual((await buscarIds("", { tribunais: ["STJ"], filtros: { legislacao: ["CPC:273"] } })).ids, []);
});

test("compatibilidade com índices antigos: parte sem flag leg=1 faz fallback sem quebrar", async () => {
  const antigoDir = path.join(pasta, "ind-antigo");
  fs.cpSync(saida, antigoDir, { recursive: true });
  const indPath = path.join(antigoDir, "STJ", "indice.json");
  const ind = JSON.parse(fs.readFileSync(indPath, "utf8"));
  delete ind.leg;
  fs.writeFileSync(indPath, JSON.stringify(ind));
  const bAntigo = new Buscador(fonteLocal(antigoDir));
  const r = await bAntigo.buscar("CPP 226", { tribunais: ["STJ"] });
  const docs = await r.pagina(0, 10);
  assert.deepEqual(docs.map((d) => d.uid), ["STJ-2"]);
});

test("catálogo consolidado de legislação: agrega partes, anos, tribunais e coocorrências e tolera partes sem dados", async () => {
  const cat = await consolidarLegislacao(saida);
  assert.ok(fs.existsSync(path.join(saida, "legislacao.json")));
  assert.deepEqual(cat.tribunaisProcessados, ["STJ", "TJSC"]);
  assert.equal(cat.parcial, false);
  assert.equal(cat.partesProcessadas.length, cat.partesTotal);
  const drogas = cat.diplomas.find((d) => d.codigo === "L11343");
  assert.ok(drogas);
  assert.equal(drogas.n, 2);
  const art33 = drogas.artigos.find((a) => a.id === "L11343:33");
  assert.equal(art33.n, 2);
  assert.ok(art33.co.some((c) => c.id === "L11343:40" && c.n === 1));

  // Atualização parcial: parte sem dados (null) é ignorada sem quebrar
  const parcial = mesclarPartesLegislacao([null, { tribunal: "STJ", diplomas: [{ codigo: "CPP", n: 1, anos: { 2025: 1 }, artigos: [{ id: "CPP:226", n: 1, anos: { 2025: 1 }, co: {} }] }] }]);
  assert.deepEqual(parcial.tribunaisProcessados, ["STJ"]);
  assert.equal(parcial.diplomas[0].codigo, "CPP");
});

test("combinação qualquer: união dos filtros, texto e dispositivos explícitos continuam obrigatórios", async () => {
  const filtros = { legislacao: ["L11343:33:P4", "CPP:226"] };
  assert.deepEqual((await buscarIds("", { tribunais: ["STJ"], filtros })).ids, []);
  filtros.legModo = "qualquer";
  assert.deepEqual((await buscarIds("", { tribunais: ["STJ"], filtros })).ids, ["STJ-0", "STJ-2"]);
  assert.deepEqual((await buscarIds("reconhecimento fotográfico", { tribunais: ["STJ"], filtros })).ids, ["STJ-2"]);
  assert.deepEqual((await buscarIds("CPP 226", { tribunais: ["STJ"], filtros })).ids, ["STJ-2"]);
  assert.deepEqual((await buscarIds("CDC 14", { tribunais: ["STJ", "TJSC"], filtros })).ids, []);
  assert.deepEqual((await buscarIds("", { tribunais: ["STJ"], filtros: { ...filtros, de: "2026-01-01" } })).ids, ["STJ-0"]);
});
test("destaques legislativos usam as referências efetivas da busca por filtro", async () => {
  const { destaques } = await import("../site/nucleo/busca.js");
  const { r } = await buscarIds("", { tribunais: ["STJ"], filtros: { legislacao: ["L11343:33:P4"] } });
  const texto = "O art. 33, § 4º, da Lei 11.343/06 é citado. Aplica-se o art. 33, § 4º, da Lei de Drogas. O art. 33 do CP não é a mesma referência.";
  const marcados = destaques(texto,r.consulta).map(([a,b]) => texto.slice(a,b));
  assert.equal(marcados.length, 2);
  assert.match(marcados[0], /11\.343/);
  assert.match(marcados[1], /Lei de Drogas/);
});
