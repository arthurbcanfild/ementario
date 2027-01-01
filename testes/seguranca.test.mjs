import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { createHash } from "node:crypto";
import { validarBackup } from "../site/backup.js"; import { itemAcordao } from "../site/pecas.js"; import { htmlRelatorio } from "../site/relatorio.js";
const ler = (f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8"), MAU = "<img src=x onerror=alert(1)>";
const doc = (x) => ({ uid: "TJSC-1", tribunal: "TJSC", processo: "Apelação 1", orgao: "1ª Câmara", relator: "Fulano", julgado: "2025-01-02", materia: "Civil", resultado: "negou", ementa: "DIREITO CIVIL. Texto de teste.", link: "https://exemplo.jus.br/1", ...x });
const importar = (d) => validarBackup({ formato: "ementario-pasta", versao: 1, colecoes: [], decisoes: [d] }).dados.decisoes[0];

test("backup de outra pessoa: data, link e resultado fora do formato não entram; os certos ficam", () => {
  const r = importar(doc({ julgado: "2025-01-" + MAU, publicado: MAU, link: "javascript:alert(1)", resultado: "constructor" }));
  for (const k of ["julgado", "publicado", "link", "resultado"]) assert.equal(r[k], undefined, k);
  assert.deepEqual(importar(doc({ publicado: "2025-01-03" })), doc({ publicado: "2025-01-03" }));
  assert.equal(importar(doc({ julgado: "" })).julgado, "");
});
test("nenhum campo da decisão vira HTML no cartão, nem se já estava guardado no aparelho", () => {
  for (const pasta of [true, false]) for (const k of Object.keys(doc())) if (k !== "resultado") {
    const h = itemAcordao(doc({ [k]: k === "julgado" ? "2025-01-" + MAU : MAU }), [], 0, { pasta });
    assert.ok(!h.includes("<img"), k);
  }
});
test("a política de segurança do Fly não libera script embutido, e nenhuma página depende de um", () => {
  const csp = /Content-Security-Policy "([^"]+)" always/.exec(ler("deploy/fly/nginx.conf"))[1], scripts = /script-src ([^;]+)/.exec(csp)[1];
  assert.doesNotMatch(scripts, /'unsafe-inline'|'unsafe-eval'|https?:|\*/); assert.match(csp, /frame-ancestors 'none'/);
  for (const f of fs.readdirSync(new URL("../site/", import.meta.url)).filter((x) => x.endsWith(".html"))) { const h = ler("site/" + f); assert.doesNotMatch(h, /<script(?![^>]*\bsrc=)[^>]*>/, f); assert.doesNotMatch(h, /<[^>]+\son[a-z]+="/, f); }
  const [, acao] = /onclick="([^"]+)"/.exec(htmlRelatorio([])); assert.ok(scripts.includes(`'sha256-${createHash("sha256").update(acao).digest("base64")}'`)); // o botão Imprimir do relatório
  for (const x of Object.values(JSON.parse(ler("indexador/tribunais.json")))) for (const o of x.onde ?? []) assert.ok(csp.includes(new URL(o).origin), o);
});
test("a ferramenta que recebe a senha do Fly tem versão fixa", () => {
  assert.match(ler(".github/workflows/deploy-fly.yml"), /superfly\/flyctl-actions\/setup-flyctl@[0-9a-f]{40}\b/);
});
