import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { DIVISORIAS, separar } from "../site/divisorias.js"; import { pastaDaArea } from "../site/pecas.js";
const temas = JSON.parse(fs.readFileSync("temas/temas.json", "utf8"));

test("divisórias: todo tema da área está em uma só, e nenhuma aponta para tema que não existe", () => {
  for (const [area, d] of Object.entries(DIVISORIAS)) {
    const daArea = temas.filter((t) => t.area === area).map((t) => t.slug).sort();
    assert.deepEqual(Object.values(d).flat().sort(), daArea, area);
  }
});
test("divisórias: tema novo sem divisória não some da lista, e área pequena continua em uma lista só", () => {
  const novo = { slug: "novo", titulo: "Novo", area: "Criminal", assuntos: ["x"] }, l = [...temas.filter((t) => t.area === "Criminal"), novo];
  const s = separar("Criminal", l); assert.equal(s.reduce((n, [, x]) => n + x.length, 0), l.length); assert.deepEqual(s.at(-1), ["Outros assuntos", [novo]]);
  assert.deepEqual(separar("Ambiental", [novo]), [["", [novo]]]);
  const html = pastaDaArea("Criminal", [novo], "", ["Outros assuntos"]); assert.match(html, /<details class="divisoria" data-divisoria="Outros assuntos" open>/); assert.match(html, /tema-novo\.html/);
  assert.doesNotMatch(pastaDaArea("Ambiental", [novo]), /<details/);
});
