import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { daConta, motivoParaRefazer, modoPublicacao, trocar } from "../indexador/rapido.mjs";

test("publicação rápida: só com página, estilo ou texto; o que mexe na base refaz tudo", () => {
  const conta = daConta(); for (const f of ["site/nucleo/busca.js", "site/nucleo/texto.js", "site/nucleo/sinonimos.js", "site/nucleo/quem.js", "site/config.js", "indexador/partes.mjs"]) assert.ok(conta.has(f), f);
  assert.equal(motivoParaRefazer(["site/estilo.css", "site/app.js", "site/index.html", "indexador/paginas.mjs", "coleta/enunciados_foruns.json", "indexador/indices.py", "indexador/temas-varas.mjs", "site/juros.js", "site/nucleo/juros.js", "coleta/varas.py", "indexador/varas.py", "indexador/acolhidos.mjs", "site/varas/indice.json", "ANDAMENTO.md", "deploy/fly/README.md", "testes/busca.test.mjs", "plugin/api.mjs"]), "");
  for (const f of ["site/nucleo/busca.js", "temas/temas.json", "temas/notas/guarda.json", "coleta/regras.py", "indexador/tribunais.json", "indexador/remover.mjs", ".github/workflows/coleta-semanal.yml", "package.json"]) assert.equal(motivoParaRefazer(["site/estilo.css", f]), f);
});
test("publicação rápida: não troca nada se a cópia do site não estiver inteira", () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), "rapido-")); fs.writeFileSync(path.join(p, "velho.html"), "x");
  assert.throws(() => trocar(p), /inteiro/); assert.ok(fs.existsSync(path.join(p, "velho.html"))); fs.rmSync(p, { recursive: true });
});

test("modo de publicação: temas e notas reaproveitam a base, mudanças mistas no motor não", () => {
  assert.equal(modoPublicacao(["site/estilo.css"]), "rapido");
  assert.equal(modoPublicacao(["temas/temas.json", "temas/notas/guarda.json", "site/estilo.css"]), "temas");
  assert.equal(modoPublicacao(["temas/notas/guarda.json"]), "temas");
  assert.equal(modoPublicacao(["temas/temas.json", "site/nucleo/busca.js"]), "completo");
  assert.equal(modoPublicacao(["temas/notas/guarda.json", "coleta/regras.py"]), "completo");
  assert.equal(modoPublicacao(["temas/outro.json"]), "completo");
});
