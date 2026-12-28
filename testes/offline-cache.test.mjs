import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

test("cache offline limita downloads e preserva os índices entre atualizações", async () => {
  const handlers = {}, removidos = [], baixados = [];
  let ativos = 0, pico = 0, ativou = false, assumiu = false;
  const cache = { add: async (u) => {
    ativos++; pico = Math.max(pico, ativos);
    await new Promise(r => setImmediate(r));
    ativos--; baixados.push(u);
    if (u === "sumulas.html") throw Error("arquivo ausente");
  }};
  const self = {
    addEventListener: (n, f) => { handlers[n] = f; },
    skipWaiting: async () => { ativou = true; },
    clients: { claim: async () => { assumiu = true; } },
    location: { origin: "https://exemplo.test" }
  };
  vm.runInNewContext(fs.readFileSync("site/sw.js", "utf8"), {
    self, URL, caches: {
      open: async () => cache,
      keys: async () => ["ementario-offline-v1", "ementario-offline-v2", "ementario-offline-v3", "ementario-offline-v4", "ementario-offline-v5", "ementario-offline-v6", "ementario-offline-v7", "ementario-offline-v8", "ementario-offline-v9", "ementario-offline-v10", "ementario-offline-v11", "ementario-offline-v12", "ementario-offline-v13", "ementario.indice", "outro"],
      delete: async k => { removidos.push(k); }
    }
  });
  const executar = async n => {
    let trabalho;
    handlers[n]({ waitUntil: p => { trabalho = p; } });
    await trabalho;
  };
  await executar("install");
  assert.equal(pico, 3);
  assert.equal(ativos, 0);
  assert.ok(baixados.length > 20);
  assert.ok(ativou);
  await executar("activate");
  assert.deepEqual(removidos, ["ementario-offline-v1", "ementario-offline-v2", "ementario-offline-v3", "ementario-offline-v4", "ementario-offline-v5", "ementario-offline-v6", "ementario-offline-v7", "ementario-offline-v8", "ementario-offline-v9", "ementario-offline-v10", "ementario-offline-v11", "ementario-offline-v12", "ementario-offline-v13"]);
  assert.ok(assumiu);
  for (const req of [
    { method: "GET", url: "https://exemplo.test/dados/STJ/indice.json?v=1", headers: new Headers() },
    { method: "GET", url: "https://exemplo.test/dados/STJ/texto-0.bin?v=1", headers: new Headers({Range:"bytes=0-3"}) }
  ]) {
    handlers.fetch({request:req, respondWith: () => assert.fail("dados da busca não devem ser interceptados")});
  }
});
