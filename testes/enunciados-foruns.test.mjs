import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { montarEnunciados, montarForuns, montarOrientacoesForuns } from "../indexador/paginas.mjs";
import { montarCatalogo, filtrarCatalogo, sugerirSumulas, previaSumula, consultaParaAcordaos } from "../site/nucleo/sumulas.js";
import { motivoParaRefazer } from "../indexador/rapido.mjs";

const base = JSON.parse(fs.readFileSync("coleta/enunciados_foruns.json", "utf8"));
const { itens, fontes } = montarForuns(base);
const catalogo = montarCatalogo({ enunciados: montarEnunciados(null, null, base) });
const buscar = (texto, filtros = {}) => filtrarCatalogo(catalogo, { texto, ...filtros });
const id = (x) => x.id;

test("catálogos dos fóruns: números únicos por série, fontes e edição, assuntos editoriais", () => {
  assert.deepEqual(base.colecoes.map(c => [c.codigo, c.itens.length]), [
    ["fonaje-civel",178], ["fonaje-criminal",133], ["fonaje-fazenda",17], ["fonajef",226], ["fonavid",81]
  ]);
  assert.equal(itens.length, 635);
  assert.equal(new Set(itens.map(id)).size, 635);
  assert.equal(fontes.length, 5);
  for (const c of base.colecoes) {
    assert.deepEqual(c.itens.map(x=>x.numero).sort((a,b)=>a-b), Array.from({length:c.itens.length}, (_,i)=>i+1));
    assert.match(c.fonte, /^https:\/\//);
    assert.match(c.consultado, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(c.edicao);
  }
  assert.ok(itens.every(x => !x.editorial && x.texto.length > 0 && /^https:\/\//.test(x.link) && (x.assuntos.length || x.cancelada)));
  assert.ok(catalogo.every(x => x.tipo === "enunciado" && !x.editorial && x.texto.length > 0));
  assert.match(buscar("FONAJE criminal 133")[0].texto, /artigo 319 do CPP/);
});
test("busca exata respeita a origem, o número e a série do FONAJE", () => {
  assert.deepEqual(buscar("FONAJE 60").map(id).sort(), ["fonaje-civel-60", "fonaje-criminal-60"]);
  assert.deepEqual(buscar("FONAJE cível 60").map(id), ["fonaje-civel-60"]);
  assert.deepEqual(buscar("FONAJE 60 civil").map(id), ["fonaje-civel-60"]);
  assert.deepEqual(buscar("Enunciado nº 060 do FONAJE criminal").map(id), ["fonaje-criminal-60"]);
  assert.deepEqual(buscar("Enunciado 60 do FONAJE criminal").map(id), ["fonaje-criminal-60"]);
  assert.deepEqual(buscar("Enunciado 60 do FONAJE · Cíveis").map(id), ["fonaje-civel-60"]);
  assert.deepEqual(buscar("FONAJEF n. 222").map(id), ["fonajef-222"]);
  assert.deepEqual(buscar("FONAVID 078").map(id), ["fonavid-78"]);
  assert.deepEqual(buscar("FONAJE 999"), []);
  assert.ok(buscar("juros", {origem:"FONAJE",colecao:"fonaje-civel"}).some(x=>x.id==="fonaje-civel-70"));
  assert.match(consultaParaAcordaos(buscar("FONAVID 58")[0]), /q=Enunciado\+58\+FONAVID/);
});
test("históricos: cancelados, revogados, substituídos e renumerados não aparecem como atuais", () => {
  const historicos = ["fonaje-civel-2","fonaje-civel-102","fonaje-civel-153","fonaje-fazenda-3","fonaje-fazenda-6","fonaje-criminal-98","fonaje-criminal-120","fonajef-17","fonajef-69","fonajef-104","fonavid-2"];
  for (const k of historicos) {
    const x = catalogo.find(i=>i.id===k);
    assert.ok(x?.cancelada, k);
    assert.ok(!buscar("").some(i=>i.id===k), k);
    assert.ok(buscar("",{incluirCanceladas:true}).some(i=>i.id===k), k);
  }
  assert.equal(buscar("FONAJE fazenda 3")[0].situacao,"Revogado");
  assert.equal(buscar("FONAJE civel 2")[0].situacao,"Substituído pelo enunciado 58");
  assert.match(buscar("FONAJE criminal 75")[0].nota,/Súmula 438/);
  assert.match(buscar("FONAJE criminal 94")[0].nota,/Tema 506/);
  assert.match(buscar("FONAJE fazenda 13")[0].nota,/13.728/);
  assert.ok(!buscar("FONAJE civel 112")[0].cancelada);
});
test("associações temáticas: apenas textos oficiais vigentes, sem acoplar ao índice de acórdãos", () => {
  const porTema = montarOrientacoesForuns(base);
  const slugs = new Set(JSON.parse(fs.readFileSync("temas/temas.json","utf8")).map(t=>t.slug));
  assert.ok(Object.keys(porTema).length >= 15);
  for (const [slug, refs] of Object.entries(porTema)) {
    assert.ok(slugs.has(slug), slug);
    assert.equal(refs.length, new Set(refs.map(x=>x.nome)).size);
    assert.ok(refs.every(x=>!x.editorial && x.texto && /^https:\/\//.test(x.link)));
    for (const r of refs) assert.ok(!itens.find(x=>x.colecao===r.colecao && x.numero===r.numero).cancelada);
  }
  assert.ok(porTema["medidas-protetivas"].some(x=>x.origem==="FONAVID"&&x.numero==="79"));
  assert.ok(porTema["juros-abusivos"].some(x=>x.origem==="FONAJE"&&x.numero==="70"));
  assert.ok(porTema["aposentadoria-rural"].some(x=>x.origem==="FONAJEF"&&x.numero==="222"));
  assert.equal(motivoParaRefazer(["coleta/enunciados_foruns.json","site/tema.js","indexador/paginas.mjs",".dockerignore"]),"");
});
test("sugestões com preview em súmulas e enunciados: abreviações e fallback quando o filtro de tipo conflita", () => {
  const misto = montarCatalogo({
    stj: { sumulas: [{ numero: 350, texto: "O imposto de renda não incide sobre o valor da indenização.", link: "https://scon.stj.jus.br/" }] },
    enunciados: montarEnunciados(null, null, base),
  });
  // Abreviações e variações comuns no celular ("súm. 350", "STJ sumula 350", "súmula nº 350")
  for (const q of ["súm. 350", "sum 350", "súmula nº 350", "STJ sumula 350"]) {
    assert.equal(filtrarCatalogo(misto, { texto: q })[0]?.id, "STJ-SUM-350", q);
  }
  // Quando a pessoa chegou pelo atalho "Consultar enunciados" (tipo=enunciado) e digita "Sumula 350"
  const sugFora = sugerirSumulas(misto, { texto: "Sumula 350", tipo: "enunciado" });
  assert.equal(sugFora.foraDoFiltro, true);
  assert.equal(sugFora.itens[0].item.id, "STJ-SUM-350");
  assert.equal(sugFora.itens[0].foraDoFiltro, true);
  assert.match(previaSumula(sugFora.itens[0].item, 80, { foraDoFiltro: true }), /STJ · em Súmulas · O imposto de renda/);
  // Dentro do próprio filtro de enunciados, mostra o preview normalmente sem marcar foraDoFiltro
  const sugDentro = sugerirSumulas(misto, { texto: "FONAJE 60", tipo: "enunciado" });
  assert.equal(sugDentro.foraDoFiltro, false);
  assert.equal(sugDentro.total, 2);
  assert.match(previaSumula(sugDentro.itens[0].item), /^FONAJE · /);
  // Página sumulas.html tem combobox + listbox #sugestoes
  const pagina = fs.readFileSync("site/sumulas.html", "utf8");
  assert.match(pagina, /role="combobox"[^>]*aria-controls="sugestoes"/);
  assert.match(pagina, /id="sugestoes" class="sugestoes" role="listbox"/);
});
