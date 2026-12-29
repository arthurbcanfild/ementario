import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { extrairCitacoes, identidadeDoProcesso } from "../site/nucleo/citacoes.js";
import { consolidarCitacoes, cruzarCitacoesPartes } from "../indexador/citacoes.mjs";

test("extração de citações: reconhece CNJ, antigos, classes superiores, súmulas, SV e temas canonicamente", () => {
  const texto = `
    Conforme precedente do STJ no REsp 1.987.654/SC, no AgInt nos EDcl no AREsp 2.010.000/PR,
    no EREsp 1.500.000/RS e do STF no RE 123.456/SP, ARE 999.888/RJ, ADI 4277 e ADPF 132.
    Também no HC 598.051/SP do STJ e no processo 5015915-61.2021.8.24.0054 do TJSC e 2012.012345-6 do TJSC.
    Aplicam-se a Súmula 231 do STJ, Súmulas 718 e 719 do STF, Súmula Vinculante 11 e os Temas 1.079 do STJ e 1.102 de Repercussão Geral.
  `;
  const cits = extrairCitacoes(texto);
  const ids = new Set(cits.map((c) => c.id));
  for (const esperado of [
    "STJ:RESP:1987654",
    "STJ:ARESP:2010000",
    "STJ:ERESP:1500000",
    "STF:RE:123456",
    "STF:ARE:999888",
    "STF:ADI:4277",
    "STF:ADPF:132",
    "STJ:HC:598051",
    "CNJ:50159156120218240054",
    "ANTIGO:TJSC:20120123456",
    "SUM:STJ:231",
    "SUM:STF:718",
    "SUM:STF:719",
    "SV:11",
    "TEMA:STJ:1079",
    "TEMA:STF:1102",
  ]) {
    assert.ok(ids.has(esperado), `faltou ${esperado}`);
  }
});

test("citações: elimina autocitações, duplicações na mesma ementa e colisões ambíguas entre tribunais/classes", () => {
  const texto = `
    Reitera-se o REsp 1.987.654/SC e novamente o REsp 1.987.654/SC e o AgRg no REsp 1.987.654/SC.
    Cita ainda o próprio processo REsp 1.111.111/SP, um HC 500.000 sem indicação do tribunal,
    uma Súmula 7 sem tribunal e um número antigo 2011.000123-4 sem tribunal.
  `;
  const cits = extrairCitacoes(texto, { proprioProcessoId: "STJ:RESP:1111111", proprioNumero: "1111111", proprioTribunal: "STJ" });
  // Apenas STJ:RESP:1987654 uma única vez; autocitação e ambíguos eliminados
  assert.deepEqual(cits.map((c) => c.id), ["STJ:RESP:1987654"]);

  // Colisão entre tribunais e classes: HC 500000 do STJ !== HC 500000 do STF !== REsp 500000 do STJ
  const a = extrairCitacoes("STJ, HC 500.000/SP e STF, HC 500.000/SP e REsp 500.000/SP").map((c) => c.id);
  assert.deepEqual(a.sort(), ["STF:HC:500000", "STJ:HC:500000", "STJ:RESP:500000"]);
});

test("identidade do processo: distingue processo em segredo, normaliza wrappers para o mesmo processo", () => {
  assert.equal(identidadeDoProcesso({ tribunal: "STJ", processo: "REsp 1987654" }), "STJ:RESP:1987654");
  assert.equal(identidadeDoProcesso({ tribunal: "STJ", processo: "AgInt nos EDcl no REsp 1987654" }), "STJ:RESP:1987654");
  assert.equal(identidadeDoProcesso({ tribunal: "TJSC", processo: "Apelação 5015915-61.2021.8.24.0054" }), "CNJ:50159156120218240054");
  assert.equal(identidadeDoProcesso({ tribunal: "TJSC", processo: "Apelação Cível em segredo de justiça" }), null);
});

test("cruzamento global: contabiliza citações entre tribunais diferentes e distingue acórdão único de processo com múltiplos acórdãos", async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "cit-global-"));
  const arq = path.join(pasta, "base.sqlite");
  const saida = path.join(pasta, "ind");

  execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
  const db = new DatabaseSync(arq);
  const ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  // STJ-0: acórdão único no REsp 1987654
  ins.run("STJ-0", "s0", "STJ", "REsp 1987654", "REsp", "Terceira Turma", "Min. A", "2024-05-01", "2024-05-01", "CIVIL. DANO MORAL. Tese paradigma.", "unânime", "Civil", "aceitou", "https://exemplo/0", "t");
  // STJ-1 e STJ-2: DOIS acórdãos do mesmo processo (REsp 2222222 e EDcl no REsp 2222222)
  ins.run("STJ-1", "s1", "STJ", "REsp 2222222", "REsp", "Terceira Turma", "Min. B", "2024-06-01", "2024-06-01", "CIVIL. CONTRATO. Julgamento principal.", "unânime", "Civil", "negou", "https://exemplo/1", "t");
  ins.run("STJ-2", "s2", "STJ", "EDcl no REsp 2222222", "EDcl", "Terceira Turma", "Min. B", "2024-07-01", "2024-07-01", "EMBARGOS NO REsp 2.222.222. Autocitação que não deve contar.", "unânime", "Civil", "negou", "https://exemplo/2", "t");
  // TJSC-0 e TJSC-1 citam ambos os precedentes do STJ; TJSC-0 cita REsp 1987654 duas vezes (só conta 1)
  ins.run("TJSC-0", "t0", "TJSC", "Apelação 5000001-11.2025.8.24.0001", "Apelação", "1ª Câmara", "Des. X", "2025-02-01", "2025-02-01", "CIVIL. Aplica o REsp 1.987.654/SC e reitera o REsp 1.987.654/SC. Também cita REsp 2.222.222/SP.", "unânime", "Civil", "aceitou", "https://exemplo/t0", "t");
  ins.run("TJSC-1", "t1", "TJSC", "Apelação 5000002-22.2025.8.24.0001", "Apelação", "2ª Câmara", "Des. Y", "2025-03-01", "2025-03-01", "CIVIL. Segue a orientação do REsp 1.987.654/SC.", "unânime", "Civil", "negou", "https://exemplo/t1", "t");
  // TJSC-2 em segredo de justiça: não deve virar alvo identificável
  ins.run("TJSC-2", "t2", "TJSC", "Apelação Cível em segredo de justiça", "Apelação", "1ª Câmara", "Des. X", "2025-04-01", "2025-04-01", "FAMÍLIA. Segredo.", "unânime", "Família e sucessões", "negou", "https://exemplo/t2", "t");
  db.close();

  try {
    execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, saida, "STJ", "TJSC"]);
    const meta = await consolidarCitacoes(saida);
    assert.deepEqual(meta.tribunaisProcessados, ["STJ", "TJSC"]);
    assert.equal(meta.totalAlvosCitados, 2);
    assert.equal(meta.totalLigacoes, 3); // 2 citações para 1987654 + 1 citação para 2222222 (autocitação do EDcl ignorada!)

    const idx = JSON.parse(fs.readFileSync(path.join(saida, "citacoes", "grafo-idx.json"), "utf8"));
    assert.equal(idx.blocos.length, 1);

    // Testa função pura para validar escopo "acordao" vs "processo"
    const res = cruzarCitacoesPartes([
      {
        tribunal: "STJ", parte: "STJ", n: 3,
        alvos: {
          "STJ:RESP:1987654": [[0, "STJ-0", "REsp 1987654", "2024-05-01", "aceitou"]],
          "STJ:RESP:2222222": [[1, "STJ-1", "REsp 2222222", "2024-06-01", "negou"], [2, "STJ-2", "EDcl no REsp 2222222", "2024-07-01", "negou"]],
        },
        arestas: [[2, "STJ-2", "STJ:RESP:2222222", "EDcl no REsp 2222222", "2024-07-01", "negou", ["STJ:RESP:2222222"]]],
      },
      {
        tribunal: "TJSC", parte: "TJSC", n: 2,
        alvos: {},
        arestas: [
          [0, "TJSC-0", "CNJ:50000011120258240001", "Apelação 5000001-11.2025.8.24.0001", "2025-02-01", "aceitou", ["STJ:RESP:1987654", "STJ:RESP:2222222"]],
          [1, "TJSC-1", "CNJ:50000022220258240001", "Apelação 5000002-22.2025.8.24.0001", "2025-03-01", "negou", ["STJ:RESP:1987654"]],
        ],
      },
    ]);
    assert.equal(res.grafo.get("STJ:RESP:1987654").escopo, "acordao");
    assert.equal(res.grafo.get("STJ:RESP:1987654").n, 2);
    assert.equal(res.grafo.get("STJ:RESP:2222222").escopo, "processo");
    assert.equal(res.grafo.get("STJ:RESP:2222222").decisoes, 2);
    assert.equal(res.grafo.get("STJ:RESP:2222222").n, 1);
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});
