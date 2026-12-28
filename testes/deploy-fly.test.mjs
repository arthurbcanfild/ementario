import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const ler = nome => fs.readFileSync(new URL("../" + nome, import.meta.url), "utf8");
test("deploy de interface herda um snapshot imutável sem baixar ou copiar todos os índices", () => {
  const s = ler("Dockerfile");
  assert.match(s, /^ARG IMAGEM_DADOS=registry\.fly\.io\/projeto-jurisprudencia@sha256:[0-9a-f]{64}$/m);
  assert.ok(s.includes("FROM ${IMAGEM_DADOS} AS dados"));
  assert.match(s, /COPY --from=dados \/srv\/www\/dados\/cobertura\.json dados\/pronto\/dados\//);
  assert.match(s, /COPY --from=dados \/srv\/www\/dados\/entendimentos\/ dados\/pronto\/dados\/entendimentos\//);
  assert.match(s, /^FROM dados$/m);
  assert.match(s, /rm -rf \/opt\/site/);
  assert.doesNotMatch(s, /baixar\.py|compactar\.py|ADD https:|COPY .*\/srv\/www\/dados\/$/m);
  assert.match(s, /USER 101:101\nEXPOSE 8080/);
});
test("montagem completa permanece disponível e não é o padrão de produção", () => {
  const s = ler("Dockerfile.completo");
  assert.match(s, /python baixar\.py && python compactar\.py/);
  assert.match(s, /COPY --from=indices \/build\/dados\/pronto\/dados\/ \/srv\/www\/dados\//);
  assert.match(ler(".dockerignore"), /^!Dockerfile\.completo$/m);
  const cfg=ler("fly.toml");
  assert.match(cfg, /dockerfile\s*=\s*"Dockerfile"/);
  assert.match(cfg, /min_machines_running\s*=\s*1/);
});
