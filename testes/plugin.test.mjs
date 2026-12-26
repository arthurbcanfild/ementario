import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { criar, FERRAMENTAS } from "../plugin/servidor.mjs"; import { Consulta, textoDaPesquisa, palavras } from "../plugin/consulta.mjs";

const d = (n, resultado, x = {}) => ({ uid: `TJSC-${n}`, tribunal: "TJSC", processo: `Apelação 500000${n}-11.2024.8.24.0001`, relator: "Fulana Relatora", orgao: "1ª Câmara de Direito Civil", julgado: "2024-05-10", publicado: "2024-05-12", materia: "Consumidor", resultado, decisao: "", ementa: "PLANO DE SAÚDE. CIRURGIA. <b>RECURSO</b> DESPROVIDO.", link: "https://exemplo/1", ...x });
const cob = { tribunais: [{ sigla: "STJ", nome: "Superior", n: 1, de: "2024-01-01", ate: "2024-12-31" }, { sigla: "TJSC", nome: "Santa Catarina", n: 2, de: "2024-01-01", ate: "2024-12-31" }, { sigla: "TJPR", nome: "Paraná", n: 9, de: "2024-01-01", ate: "2024-12-31", padrao: false }] };
function montar(docs = [d(1, "negou"), d(2, "aceitou", { ementa: "A ".repeat(2000) })]) {
  const pedidos = [], c = new Consulta({ fonte: { json: async (n) => ({ "entendimentos/indice.json": { temas: [{ slug: "avos", titulo: "Pensão dos avós", area: "Família", pergunta: "Quando?", total: 5 }] }, "entendimentos/teses.json": { teses: [] } })[n] } });
  c.base = () => ({ cobertura: async () => cob, buscar: async (q, op) => { pedidos.push([q, op]); if (q === "quebra") throw Error("segredo interno"); return { total: docs.length, semTermo: [], ampliada: false, placar: { negou: 1, aceitou: 1 }, anos: { 2024: { negou: 1, aceitou: 1 } }, facetas: { tribunal: { TJSC: 2 }, materia: { Consumidor: 2 }, relator: { "Fulana Relatora": 2 }, orgao: op.filtros?.resultado ? { "1ª Câmara de Direito Civil": 1 } : { "1ª Câmara de Direito Civil": 1, "Primeira Câmara de Direito Civil": 1 } }, consulta: { grupos: [] }, pagina: async (de, n) => docs.slice(de, de + n) }; } });
  return { pedidos, r: criar(c) };
}
const mandar = (r, corpo) => r(new Request("https://x/mcp", { method: "POST", body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }));
const chamar = async (r, name, args) => (await (await mandar(r, { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } })).json()).result;

test("plugin: conversa no padrão MCP, sem sessão", async () => {
  const { r } = montar(), ini = await (await mandar(r, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
  assert.equal(ini.result.protocolVersion, "2025-06-18"); assert.match(ini.result.instructions, /Nunca complete com julgado de memória/);
  assert.equal((await mandar(r, { jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const { tools } = (await (await mandar(r, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()).result;
  assert.deepEqual(tools.map((t) => t.name), FERRAMENTAS.map((t) => t.name)); assert.ok(tools.every((t) => t.annotations.readOnlyHint && t.inputSchema.type === "object" && !("fazer" in t)));
  assert.equal((await mandar(r, "{ruim")).status, 400); assert.equal((await mandar(r, "x".repeat(2e5))).status, 413); assert.equal((await r(new Request("https://x/mcp"))).status, 405);
  assert.equal((await (await mandar(r, { jsonrpc: "2.0", id: 3, method: "outro" })).json()).error.code, -32601); assert.equal((await (await mandar(r, [{ jsonrpc: "2.0", id: 4, method: "ping" }, { jsonrpc: "2.0", method: "x" }])).json()).length, 1);
});
test("plugin: pesquisa com citação, placar e aviso; erro diz como corrigir e não vaza detalhe", async () => {
  const { r, pedidos } = montar(), x = (await chamar(r, "pesquisar_jurisprudencia", { consulta: "plano de saúde cirurgia", tribunais: ["tjsc"], resultado: ["negou"], de: "2024-01-01" })).content[0].text;
  assert.deepEqual(pedidos[0][1].tribunais, ["TJSC"]); assert.deepEqual(pedidos[0][1].filtros, { de: "2024-01-01", resultado: ["negou"] });
  assert.match(x, /TOTAL: 2 acórdãos/); assert.match(x, /Negou \(negou\): 1 \(50%\)/); assert.match(x, /não quem ganhou a causa/); assert.match(x, /\[1\] \(TJSC, Apelação 5000001-11\.2024\.8\.24\.0001, Rel\. Des\. Fulana Relatora/); assert.match(x, /ementa cortada; use abrir_decisao/); assert.ok(x.length < 9000);
  await chamar(r, "pesquisar_jurisprudencia", { consulta: "guarda" }); assert.deepEqual(pedidos.at(-1)[1].tribunais, ["STJ", "TJSC"]); // sem escolher, só os do padrão
  for (const [a, diz] of [[{ consulta: "x", tribunais: ["TJSP"] }, /Não temos TJSP.*STJ, TJSC, TJPR/], [{}, /Escreva em `consulta`/], [{ consulta: "x", de: "10/05/2024" }, /AAAA-MM-DD/], [{ consulta: "x", resultado: ["constructor"] }, /não existe/]]) { const e = await chamar(r, "pesquisar_jurisprudencia", a); assert.equal(e.isError, true); assert.match(e.content[0].text, diz); }
  const e = await chamar(r, "pesquisar_jurisprudencia", { consulta: "quebra" }); assert.equal(e.isError, true); assert.doesNotMatch(e.content[0].text, /segredo interno/);
  const lento = await chamar(criar({ pesquisar: () => new Promise(() => {}) }, 20), "pesquisar_jurisprudencia", { consulta: "x" }); assert.equal(lento.isError, true); assert.match(lento.content[0].text, /Tente de novo/);
  assert.match(textoDaPesquisa({ q: "x", ts: ["TJSC"], p: 1, filtros: {}, docs: [], r: { total: 0, semTermo: ["x"] } }), /Não responda de memória/);
});
test("plugin: decisão pelo número confere o número inteiro; tema e página simples", async () => {
  const { r } = montar(), acha = (p) => chamar(r, "abrir_decisao", { processo: p }).then((x) => x.content[0].text);
  assert.match(await acha("5000001-11.2024.8.24.0001"), /Resultado do recurso: Negou/); assert.match(await acha("5000009-11.2024.8.24.0001"), /Não encontrei.*Não descreva essa decisão de memória/); assert.match(await acha("5000001-11.2024.8.26.0001"), /ainda não está na base/); assert.match(await acha("abc"), /número completo/);
  assert.match((await chamar(r, "ver_tema", {})).content[0].text, /avos: Pensão dos avós/); assert.match((await chamar(r, "ver_tema", { tema: "zzz" })).content[0].text, /Não há tema pronto/);
  const p = await r(new Request("https://x/pesquisa?q=%3Cscript%3E&tribunal=TJSC")), h = await p.text(); assert.equal(p.status, 200); assert.doesNotMatch(h, /<script>|<b>RECURSO/); assert.match(h, /Fulana Relatora/);
  assert.equal((await r(new Request("https://x/api/index?rota=mcp"))).status, 405); assert.match(await (await r(new Request("https://x/"))).text(), /https:\/\/x\/mcp/); assert.equal((await r(new Request("https://x/nada"))).status, 404);
});
test("plugin do Claude: arquivos apontam uns para os outros e para o servidor", () => {
  const ler = (f) => JSON.parse(fs.readFileSync(f, "utf8")), [p] = ler(".claude-plugin/marketplace.json").plugins, pasta = p.source;
  assert.equal(ler(`${pasta}/.claude-plugin/plugin.json`).name, p.name); assert.match(ler(`${pasta}/.mcp.json`).mcpServers.ementario.url, /^https:\/\/[\w.-]+\/mcp$/);
  const skill = fs.readFileSync(`${pasta}/skills/pesquisar-jurisprudencia/SKILL.md`, "utf8"); for (const f of FERRAMENTAS) assert.ok(skill.includes(f.name), f.name); assert.match(skill, /^---\nname: pesquisar-jurisprudencia\ndescription: .{50,1024}\n---/);
  assert.equal(ler("vercel.json").rewrites[0].source, "/");
});
test("plugin: câmara e relator pelo nome que a pessoa escreve, e comparação entre câmaras", async () => {
  assert.deepEqual(palavras("Décima Primeira Câmara Cível"), palavras("11ª Câmara Civil")); assert.deepEqual(palavras("Quarta Câmara de Direito Civil"), palavras("4a. câmara de direito civil")); assert.deepEqual(palavras("Des. Yhon Tostes"), ["yhon", "tostes"]);
  const { r, pedidos } = montar(); await chamar(r, "pesquisar_jurisprudencia", { consulta: "x", tribunais: ["TJSC"], camara: "1ª câmara cível", relator: "Des. fulana" });
  assert.deepEqual(pedidos.at(-1)[1].filtros, { orgao: ["1ª Câmara de Direito Civil", "Primeira Câmara de Direito Civil"], relator: ["Fulana Relatora"] });
  const e = await chamar(r, "pesquisar_jurisprudencia", { consulta: "x", camara: "11ª câmara" }); assert.equal(e.isError, true); assert.match(e.content[0].text, /não há acórdão com a câmara.*1ª Câmara de Direito Civil/);
  const c = (await chamar(r, "comparar_camaras", { consulta: "x" })).content[0].text; assert.match(c, /- 1ª Câmara de Direito Civil: 2 acórdãos; aceitou 1 \(50%\), em parte 0 \(0%\), negou 1 \(50%\); poucos acórdãos/); assert.match(c, /não quem ganhou/); assert.equal((c.match(/Câmara de Direito Civil:/g) ?? []).length, 1);
  assert.equal((await chamar(r, "comparar_camaras", { consulta: "x", por: "constructor" })).isError, true);
  assert.match(fs.readFileSync("site/ia.html", "utf8"), new RegExp(JSON.parse(fs.readFileSync("plugin/ementario/.mcp.json", "utf8")).mcpServers.ementario.url));
});
