import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

// Validação barata, sem baixar a base: complementa conferir_notas.mjs,
// que verifica os trechos e valores nas ementas reais durante a publicação.
const pasta = new URL("../temas/notas/", import.meta.url);
const temas = JSON.parse(fs.readFileSync(new URL("../temas/temas.json", import.meta.url), "utf8"));
const slugs = new Set(temas.map(t => t.slug));
const arquivos = fs.readdirSync(pasta).filter(f => f.endsWith(".json"));
const ids = texto => [...texto.matchAll(/\[([A-Z0-9]+-[\w-]+)\]/g)].map(m => m[1]);

test("notas de temas: referências, lados e tribunal são coerentes", () => {
  assert.ok(arquivos.length > 0, "catálogo de notas vazio");
  for (const arquivo of arquivos) {
    const slug = path.basename(arquivo, ".json");
    assert.ok(slugs.has(slug), `${slug}: tema inexistente`);
    const { notas, resumo } = JSON.parse(fs.readFileSync(new URL(arquivo, pasta), "utf8"));
    assert.ok(notas && Object.keys(notas).length, `${slug}: notas vazias`);
    assert.ok(resumo.frase?.trim(), `${slug}: resumo vazio`);
    const referencias = (texto, onde, tribunal) => {
      const citados = ids(texto);
      assert.ok(citados.length, `${slug}/${onde}: sem referência`);
      for (const id of citados) {
        assert.ok(Object.hasOwn(notas, id), `${slug}/${onde}: ${id} não tem nota`);
        if (tribunal) assert.ok(id.startsWith(tribunal + "-"), `${slug}/${onde}: ${id} pertence a outro tribunal`);
      }
    };
    for (const ponto of resumo.pontos) referencias(ponto.texto, ponto.titulo);
    for (const lado of ["favor", "contra"]) {
      for (const id of resumo[lado]) assert.equal(notas[id]?.lado, lado, `${slug}: ${id} no lado errado`);
    }
    for (const [tribunal, texto] of Object.entries(resumo.tribunais ?? {})) {
      if (tribunal !== "relacao" && tribunal !== "comparacao") referencias(texto, tribunal, tribunal);
    }
    for (const [tribunal, estado] of Object.entries(resumo.estados ?? {})) referencias(estado.texto, tribunal, tribunal);
  }
});
