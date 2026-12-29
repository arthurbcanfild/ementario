import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const ler = nome => fs.readFileSync(new URL("../" + nome, import.meta.url), "utf8");
test("deploy de interface herda um snapshot imutável sem baixar ou copiar todos os índices", () => {
  const s = ler("Dockerfile");
  assert.match(s, /^ARG IMAGEM_DADOS$/m);
  assert.doesNotMatch(s, /^ARG IMAGEM_DADOS=/m);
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

test("Fly: modos leves sempre usam o digest da máquina atual e conferem o snapshot", () => {
  const y = ler(".github/workflows/deploy-fly.yml");
  assert.match(y, /options: \[rapido, temas, completo, antigo\]/);
  assert.match(y, /image_ref\.digest/);
  assert.equal((y.match(/--build-arg "IMAGEM_DADOS=\$IMAGEM_DADOS"/g) ?? []).length, 2);
  assert.match(y, /fontesSHA256/);
  assert.match(y, /diff -u .*snapshot-antes.*snapshot-depois/);
  const d = ler("Dockerfile.temas");
  assert.match(d, /^ARG IMAGEM_DADOS$/m);
  assert.match(d, /^FROM dados$/m);
  assert.match(d, /baixar_temas\.py base/);
  assert.match(d, /COPY --from=catalogo .*entendimentos\/ \/srv\/www\/dados\/entendimentos\//);
  assert.doesNotMatch(d, /compactar\.py|python baixar\.py/);
  assert.match(ler(".dockerignore"), /^!Dockerfile\.temas$/m);
});
test("endereço: a página, o robots, o app do Fly e a publicação usam o mesmo, e o antigo só redireciona", async () => {
  const { OFICIAL, ANTIGO } = await import("../site/oficial.js");
  const app = new URL(OFICIAL).hostname.replace(".fly.dev", ""), velho = new URL(ANTIGO).hostname.replace(".fly.dev", "");
  assert.notEqual(app, velho);
  assert.match(ler("fly.toml"), new RegExp(`^app = "${app}"$`, "m"));
  assert.match(ler("deploy/fly/antigo/fly.toml"), new RegExp(`^app = "${velho}"$`, "m"));
  const y = ler(".github/workflows/deploy-fly.yml");
  assert.match(y, new RegExp(`APP: ${app}\\n`)); assert.ok(y.includes("SITE: " + OFICIAL.slice(0, -1) + "\n"));
  assert.ok(ler("site/robots.txt").includes(OFICIAL + "sitemap.xml"));
  assert.ok(ler("deploy/fly/antigo/nginx.conf").includes(`return 301 ${OFICIAL.slice(0, -1)}$request_uri;`));
  // a pasta guardada só é entregue ao endereço novo, e as chaves são as que o site usa
  const p = ler("deploy/fly/antigo/pasta.html");
  assert.ok(p.includes(`const NOVO = "${OFICIAL.slice(0, -1)}"`)); assert.doesNotMatch(p, /postMessage\([^)]*"\*"/);
  const { CHAVE_COLECOES } = await import("../site/colecoes.js");
  assert.ok(p.includes(`ler("${CHAVE_COLECOES}")`)); assert.ok(p.includes('ler("ementario.pasta")')); assert.ok(ler("site/guardados.js").includes('"ementario.pasta"'));
});
