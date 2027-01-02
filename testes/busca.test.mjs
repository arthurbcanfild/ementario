import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { Buscador, interpretar, destaques } from "../site/nucleo/busca.js";
import { radical, tokens } from "../site/nucleo/texto.js";
import { fonteLocal } from "../indexador/fonte_local.mjs";
import { citacao, frasePlacar, perguntaIa, esc } from "../site/formatar.js";

// textos inventados, só em pasta temporária: nunca entram na base. As siglas vão no comando para a montagem não buscar na rede os tribunais de outros repositórios
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "indice-")), arq = path.join(pasta, "b.sqlite");
const T = [
  ["2026-03-01", "FAMÍLIA. GUARDA COMPARTILHADA. MELHOR INTERESSE. 1. Texto sobre a criança.", "Família e sucessões", "negou"],
  ["2025-03-01", "CIVIL. GUARDA DE VEÍCULO. 1. Garagem compartilhada entre vizinhos.", "Civil", "aceitou"],
  ["2024-03-01", "PREVIDENCIÁRIO. AUXÍLIO POR INCAPACIDADE TEMPORÁRIA. 1. Benefício do segurado.", "Previdenciário", "em_parte"],
  ["2023-03-01", "PREVIDENCIÁRIO. AUXÍLIO-DOENÇA. 1. Seguradas do INSS.", "Previdenciário", "negou"],
  ["2022-03-01", "TRIBUTÁRIO. ICMS. 1. Contribuição de crédito. A vida é toda feita de revisão.", "Tributário", "nao_conheceu"],
  ["2022-04-01", "PREVIDENCIÁRIO. REVISÃO DA VIDA INTEIRA. 1. Súmula 1.234 do tribunal.", "Previdenciário", "negou"],
  ["2022-05-01", "SAÚDE. REMÉDIO COM REGISTRO. REGISTRO VÁLIDO. 1. Remédio com registro, remédio em dia.", "Administrativo", "negou"],
  ["2022-06-01", "SAÚDE. REMÉDIO SEM REGISTRO. 1. Texto.", "Administrativo", "negou"]];
execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'coleta');import base;base.abrir(sys.argv[1]).close()", arq]);
const db = new DatabaseSync(arq), ins = db.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
for (const trib of ["STJ", "TJXX"]) T.forEach(([d, e, m, r], i) => ins.run(`${trib}-${i}`, `${trib}${i}`, trib, `REsp ${1000000 + i}`, "REsp", "Terceira Turma", "Nancy Andrighi", d, d, e, "por unanimidade", m, r, "https://exemplo", "teste"));
db.close();
execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, path.join(pasta, "ind"), "STJ", "TJXX"]);
const b = new Buscador(fonteLocal(path.join(pasta, "ind")));
const busca = async (q, o) => { const r = await b.buscar(q, o); return { ...r, docs: await r.pagina(0, 20) }; };
test.after(() => fs.rmSync(pasta, { recursive: true }));

test("raiz junta plural e gênero, sem estragar latim", () => {
  assert.equal(radical("seguradas"), radical("segurado")); assert.equal(radical("decisoes"), radical("decisao"));
  assert.equal(radical("especiais"), radical("especial")); assert.equal(radical("corpus"), "corpus");
  assert.equal(tokens("Súmula 1.234")[1].t, "1234");
});
test("expressão exata exige as palavras juntas", async () => {
  assert.equal((await busca('"guarda compartilhada"', { tribunais: ["STJ"] })).total, 1);
  assert.equal((await busca("guarda compartilhada", { tribunais: ["STJ"] })).docs[0].uid, "STJ-0");
});
test("OU soma duas pesquisas, só em maiúsculas e fora das aspas", async () => {
  const so = { tribunais: ["STJ"] }, ids = async (q) => (await busca(q, so)).docs.map((d) => d.uid).sort();
  const a = await ids('"guarda compartilhada"'), c = await ids('"auxílio-doença"'), soma = await ids('"guarda compartilhada" OU "auxílio-doença"');
  assert.deepEqual(soma, [...new Set([...a, ...c])].sort()); assert.ok(a.length && c.length);
  assert.deepEqual(await ids('guarda compartilhada OU xilofone'), await ids("guarda compartilhada"));
  assert.deepEqual(await ids('OU guarda compartilhada OU'), await ids("guarda compartilhada"));
  assert.ok(!(await ids('"guarda compartilhada" OU "auxílio-doença" -guarda')).includes(a[0]));
  assert.equal(interpretar("dano moral ou material").lados, 1); assert.equal(interpretar('"dano moral OU material"').lados, 1);
  assert.equal(interpretar("dano moral OU dano material").lados, 2);
});
test("súmula, tema, artigo e lei: o número só vale junto da palavra, com ou sem n.", async () => {
  assert.deepEqual((await busca("Súmula n. 1234", { tribunais: ["STJ"] })).docs.map((d) => d.uid), ["STJ-5"]);
  assert.equal((await busca("Súmula 1", { tribunais: ["STJ"] })).total, 0); // há "1." e há "Súmula", mas não "Súmula 1"
  const g = interpretar("art. 14 do CDC Lei 8.078/90 Tema 1.069").grupos; assert.deepEqual(g.map((x) => x.rotulo), ["art. 14", "CDC", "Lei 8.078", "Tema 1.069"]);
  assert.ok(g[0].alts.some((a) => a.ts.join(" ") === "artig 14") && g[2].alts.some((a) => a.des.join() === "0,2"));
});
test("sinônimos de 2027 valem na pesquisa e não mudam os Temas", () => {
  const alts = (modo) => interpretar("taxas condominiais", modo).grupos.flatMap((g) => g.alts.map((a) => a.ts.join(" ")));
  assert.ok(alts(true).length >= 5); assert.ok(alts(true).some((a) => a.startsWith("cot"))); assert.ok(!alts("temas").some((a) => a.startsWith("cot")));
  assert.deepEqual(interpretar("plano de saúde", "temas"), interpretar("plano de saúde", true));
});
test("sinônimos encontram o nome novo do benefício; aspas não", async () => {
  assert.equal((await busca("auxílio-doença", { tribunais: ["STJ"] })).total, 2);
  assert.equal((await busca('"auxílio-doença"', { tribunais: ["STJ"] })).total, 1);
});
test("sem registro vem antes de com registro", async () => {
  assert.deepEqual((await busca("remédio sem registro", { tribunais: ["STJ"] })).docs.map((d) => d.uid), ["STJ-7", "STJ-6"]);
  assert.equal((await busca("remédio com registro", { tribunais: ["STJ"] })).docs[0].uid, "STJ-6");
});
test("acórdão com pedido de remoção sai da montagem, só no tribunal certo", () => {
  const env = { ...process.env, REMOCOES: path.join(pasta, "remocoes.txt") }, sai = path.join(pasta, "ind2");
  const n = (t) => JSON.parse(fs.readFileSync(path.join(sai, "cobertura.json"))).tribunais.find((x) => x.sigla === t).n;
  const so = path.join(pasta, "so.sqlite"); fs.copyFileSync(arq, so);
  const x = new DatabaseSync(so); x.exec("DELETE FROM acordaos WHERE tribunal='TJXX'"); x.close();
  execFileSync("node", ["--no-warnings", "indexador/remover.mjs", so, "REsp 1.000.000"], { env });
  assert.doesNotMatch(fs.readFileSync(env.REMOCOES, "utf8"), /STJ|1000000/);
  execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, sai, "STJ", "TJXX"], { env });
  assert.equal(n("STJ"), T.length - 1); assert.equal(n("TJXX"), T.length);
  assert.throws(() => execFileSync("node", ["--no-warnings", "indexador/remover.mjs", so, "9999999"], { env, stdio: "ignore" }));
});
test("teto do tribunal guarda os dias mais recentes e acerta a cobertura", () => {
  const sai = path.join(pasta, "ind3"); execFileSync("node", ["--no-warnings", "indexador/montar.mjs", arq, sai, "STJ", "TJXX"], { env: { ...process.env, MAXIMO: "3" } });
  const c = JSON.parse(fs.readFileSync(path.join(sai, "cobertura.json"))).tribunais.find((x) => x.sigla === "STJ");
  assert.deepEqual([c.n, c.de, c.ate, Object.keys(c.anos).length], [3, "2024-03-01", "2026-03-01", 3]);
});
test("em turma recursal quem relata não é desembargador", async () => {
  const { citacao } = await import("../site/formatar.js"), d = { tribunal: "TJPR", processo: "Recurso 1", relator: "Fulano Fictício", orgao: "Primeira Turma Recursal", julgado: "2025-01-02" };
  assert.ok(citacao(d).includes(", Rel. Fulano Fictício,")); assert.ok(citacao({ ...d, orgao: "1ª Câmara Cível" }).includes(", Rel. Des. Fulano Fictício,"));
});
test("juizados de SC: a citação sai com a sigla do tribunal e o número do processo é procurado nas câmaras e nas turmas", async () => {
  const { citacao, comJuizados } = await import("../site/formatar.js");
  assert.equal(citacao({ tribunal: "TRSC", processo: "Recurso 1", relator: "Fulano Fictício", orgao: "1ª Turma Recursal - Florianópolis", julgado: "2025-01-02" }), "(TJSC, Recurso 1, Rel. Fulano Fictício, 1ª Turma Recursal - Florianópolis, julgado em 02/01/2025)");
  assert.deepEqual(comJuizados("TJSC", [{ sigla: "TJSC" }, { sigla: "TRSC" }]), ["TJSC", "TRSC"]);
  assert.deepEqual(comJuizados("TJSC", [{ sigla: "TJSC" }]), ["TJSC"]); assert.deepEqual(comJuizados("STJ", [{ sigla: "TRSC" }]), ["STJ"]);
});
test("processo em segredo só entra depois de liberado", () => {
  const copia = path.join(pasta, "segredo.sqlite"), conta = (env) => { const sai = path.join(pasta, `seg-${env ?? "livre"}`); execFileSync("node", ["--no-warnings", "indexador/montar.mjs", copia, sai, "STJ"], { env: { ...process.env, ...(env && { SEGREDO: env }) } });
    return JSON.parse(fs.readFileSync(path.join(sai, "cobertura.json"))).tribunais[0].n; };
  fs.copyFileSync(arq, copia); const b = new DatabaseSync(copia); b.exec("UPDATE acordaos SET processo='Apelação Cível em segredo de justiça' WHERE uid='STJ-3'"); b.close();
  assert.equal(conta() - conta("fora"), 1);
  assert.deepEqual(["TJDFT", "TJPR", "TJBA", "TJRR"].map((t) => JSON.parse(fs.readFileSync("indexador/tribunais.json"))[t].segredo), [undefined, undefined, undefined, undefined]);
});
test("tribunais, exclusão, filtros e placar batem", async () => {
  assert.equal((await busca("previdenciário")).total, 6);
  assert.equal((await busca("previdenciário -revisão", { tribunais: ["TJXX"] })).total, 2);
  const r = await busca("previdenciário", { tribunais: ["STJ"], filtros: { resultado: ["negou"] } });
  assert.deepEqual([r.total, r.placar, r.facetas.resultado], [2, { negou: 2 }, { negou: 2, em_parte: 1 }]);
  assert.equal(r.docs.every((d) => d.resultado === "negou"), true);
  // um tribunal de cada vez: o placar é só dele, e a contagem dos outros continua para trocar
  const so = await busca("previdenciário", { filtros: { tribunal: ["STJ"] } }), dele = await busca("previdenciário", { tribunais: ["STJ"] });
  assert.deepEqual([so.total, so.placar, so.anos, so.facetas.tribunal], [3, dele.placar, dele.anos, { STJ: 3, TJXX: 3 }]); assert.ok(so.docs.every((d) => d.tribunal === "STJ"));
  const dois = await busca("previdenciário", { filtros: { tribunal: ["TJXX"], resultado: ["negou"] } }), stj = await busca("previdenciário", { filtros: { resultado: ["negou"] } });
  assert.deepEqual(dois.facetas.tribunal, stj.facetas.tribunal);
  assert.equal((await busca("previdenciário", { tribunais: ["STJ"], filtros: { de: "2023-01-01", ate: "2023-12-31" } })).total, 1);
});
test("número do processo e palavra inexistente", async () => {
  assert.equal((await busca("1.000.003", { tribunais: ["STJ"] })).docs[0].uid, "STJ-3");
  const r = await busca("icms zzzzqqq"); assert.deepEqual(r.semTermo, ["zzzzqqq"]); assert.equal(r.total, 2);
  assert.equal((await busca("zzzzqqq")).total, 0);
});
test("palavras vizinhas pesam mais; ordem por data", async () => {
  assert.equal((await busca("revisão da vida", { tribunais: ["STJ"] })).docs[0].uid, "STJ-5");
  const r = await busca("previdenciário", { ordem: "recentes" }); assert.equal(r.docs[0].julgado, "2024-03-01");
});
test("destaque marca o trecho certo", () => {
  const t = "A Guarda Compartilhada é a regra", m = destaques(t, interpretar("guarda compartilhada"));
  assert.deepEqual(m.map((x) => t.slice(...x)), ["Guarda Compartilhada"]);
});
test("citação, placar e pergunta para IA", async () => {
  const { docs, total, placar } = await busca("guarda compartilhada", { tribunais: ["STJ"] });
  assert.equal(citacao(docs[0]), "(STJ, REsp 1.000.000, Rel. Min. Nancy Andrighi, Terceira Turma, julgado em 01/03/2026, publicado em 01/03/2026)");
  assert.equal(frasePlacar(84, { negou: 61, aceitou: 19, em_parte: 4 }).partes.join(", "), "19 aceitaram, 4 aceitaram em parte, 61 negaram o recurso ou pedido");
  const p = perguntaIa("guarda", "", docs, total, placar);
  for (const x of ["A FAVOR", "CONTRA", "SOMENTE", "proibido citar", "[1]", "https://exemplo"]) assert.ok(p.includes(x), x);
  assert.equal(esc('<a b="1">'), "&#60;a b=&#34;1&#34;&#62;");
});
test("tribunal que só informa a publicação: a data vale na ordem, no ano e no filtro, e a citação não diz que é o julgamento", async () => {
  const so = path.join(pasta, "pub.sqlite"), sai = path.join(pasta, "ind5"); fs.copyFileSync(arq, so);
  const x = new DatabaseSync(so); x.exec("UPDATE acordaos SET julgado='' WHERE tribunal='TJXX' AND uid<>'TJXX-0'"); x.close();
  execFileSync("node", ["--no-warnings", "indexador/montar.mjs", so, sai, "STJ", "TJXX"]);
  const cob = JSON.parse(fs.readFileSync(path.join(sai, "cobertura.json"))).tribunais, t = cob.find((y) => y.sigla === "TJXX"), c = new Buscador(fonteLocal(sai));
  assert.deepEqual([t.n, t.de, t.ate, t.anos["2022"], t.partes[0].soPublicacao], [T.length, "2022-03-01", "2026-03-01", 4, true]); assert.equal(cob.find((y) => y.sigla === "STJ").partes[0].soPublicacao, undefined);
  const r = await c.buscar("guarda compartilhada", { tribunais: ["TJXX"] }), d = await r.pagina(0, 5), so1 = d.find((y) => y.uid === "TJXX-1"), com = d.find((y) => y.uid === "TJXX-0");
  assert.equal(citacao(so1), "(TJXX, REsp 1.000.001, Rel. Nancy Andrighi, Terceira Turma, publicado em 01/03/2025)"); assert.ok(citacao(com).endsWith("julgado em 01/03/2026, publicado em 01/03/2026)"));
  const f = await c.buscar("previdenciário", { tribunais: ["TJXX"], filtros: { de: "2023-01-01", ate: "2023-12-31" } }); assert.deepEqual((await f.pagina(0, 9)).map((y) => y.uid), ["TJXX-3"]);
});
test("tribunal dividido por ano, com uma parte em outro endereço, responde igual ao inteiro", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), dir = path.join(pasta, "partes"), sai = path.join(pasta, "ind4"), longe = path.join(pasta, "longe");
  fs.mkdirSync(dir); fs.copyFileSync(arq, path.join(dir, "STJ.sqlite"));
  const so = (nome, onde) => { const x = new DatabaseSync(path.join(dir, nome)); x.exec(`DELETE FROM acordaos WHERE NOT (${onde})`); x.close(); };
  so("STJ.sqlite", "tribunal='STJ'");
  fs.copyFileSync(arq, path.join(dir, "TJXX-2022.sqlite")); so("TJXX-2022.sqlite", "tribunal='TJXX' AND julgado<'2023'");
  fs.copyFileSync(arq, path.join(dir, "TJXX-2023.sqlite")); so("TJXX-2023.sqlite", "tribunal='TJXX' AND julgado>='2023'");
  execFileSync("node", ["--no-warnings", "indexador/montar.mjs", dir, sai, "STJ", "TJXX"]);
  const cob = JSON.parse(fs.readFileSync(path.join(sai, "cobertura.json"))), t = cob.tribunais.find((x) => x.sigla === "TJXX");
  assert.deepEqual(t.partes.map((p) => p.id), ["TJXX-2023", "TJXX-2022"]); assert.deepEqual([t.n, t.de, t.ate], [T.length, "2022-03-01", "2026-03-01"]);
  // a parte mais antiga vai para outro servidor, que guarda uma versão mais nova que a conhecida aqui
  fs.mkdirSync(longe); fs.renameSync(path.join(sai, "TJXX-2022"), path.join(longe, "TJXX-2022"));
  const servir = (raiz) => new Promise((k) => { const s = http.createServer((q, r) => {
    const a = path.join(raiz, q.url.split("?")[0]); if (!fs.existsSync(a)) { r.writeHead(404); return r.end(); }
    const b = fs.readFileSync(a), m = /bytes=(\d+)-(\d+)/.exec(q.headers.range ?? ""); r.writeHead(m ? 206 : 200); r.end(m ? b.subarray(+m[1], +m[2] + 1) : b); }).listen(0, "127.0.0.1", () => k(s)); });
  const [perto, fora] = await Promise.all([servir(sai), servir(longe)]), url = (s) => `http://127.0.0.1:${s.address().port}/`;
  Object.assign(t.partes[1], { onde: url(fora), versao: "velha" }); fs.writeFileSync(path.join(sai, "cobertura.json"), JSON.stringify(cob));
  try {
    const d = new Buscador(fonteWeb(url(perto)));
    for (const q of ["previdenciário", "guarda compartilhada", "remédio sem registro", '"auxílio-doença" OU guarda']) for (const tribunais of [["TJXX"], []]) {
      const a = await b.buscar(q, { tribunais }), c = await d.buscar(q, { tribunais }), ids = async (r) => (await r.pagina(0, 50)).map((x) => x.uid).sort();
      assert.equal(c.total, a.total, q); assert.deepEqual(c.placar, a.placar); assert.deepEqual(c.facetas.tribunal, a.facetas.tribunal); assert.deepEqual(c.anos, a.anos); assert.deepEqual(await ids(c), await ids(a));
    }
  } finally { perto.close(); fora.close(); }
});
test("pedido parado: pede de novo, e vale o primeiro que responder", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http");
  let n = 0; const s = http.createServer((q, r) => { if (n++ < 2) return; r.writeHead(206); r.end("abc"); }); // os dois primeiros ficam sem resposta
  await new Promise((k) => s.listen(0, "127.0.0.1", k));
  try { assert.equal(new TextDecoder().decode(await fonteWeb(`http://127.0.0.1:${s.address().port}/`, 60).ler("x.bin", 0, 3)), "abc"); assert.equal(n, 3); } finally { s.closeAllConnections(); s.close(); }
});
test("pedido só lento não é jogado fora, e erro repetido chega a quem pediu", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [];
  const s = http.createServer((q, r) => { vistos.push(q.url); if (decodeURIComponent(q.url).startsWith("/falta")) { r.writeHead(500); r.end(); } else if (vistos.length === 1) setTimeout(() => { r.writeHead(206); r.end("abc"); }, 400); }); // só o primeiro responde, no meio entre o segundo pedido (200 ms) e o terceiro (600 ms)
  await new Promise((k) => s.listen(0, "127.0.0.1", k)); const f = fonteWeb(`http://127.0.0.1:${s.address().port}/`, 200);
  try {
    assert.equal(new TextDecoder().decode(await f.ler("x.bin", 0, 3)), "abc"); assert.deepEqual(vistos, ["/x.bin?p=0-3", "/x%2Ebin?p=0-3"]);
    vistos.length = 0; await assert.rejects(f.json("falta.json"), /HTTP 500/); assert.equal(vistos.length, 3);
  } finally { s.closeAllConnections(); s.close(); }
});

test("resposta que para no meio: pede de novo; a que vem devagar é esperada; e tudo parado vira erro", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [];
  const s = http.createServer((q, r) => { vistos.push(q.url); r.writeHead(206); r.write("a");
    if (q.url.startsWith("/devagar")) { let i = 0; const t = setInterval(() => { r.write("b"); if (++i === 6) { clearInterval(t); r.end(); } }, 30); }
    else if (q.url.startsWith("/meio%2E")) r.end("bc"); }); // o resto começa e nunca termina
  await new Promise((k) => s.listen(0, "127.0.0.1", k)); const f = fonteWeb(`http://127.0.0.1:${s.address().port}/`, 80), txt = async (n) => new TextDecoder().decode(await f.ler(n, 0, 9));
  try {
    assert.equal(await txt("meio.bin"), "abc"); assert.equal(vistos.length, 2);
    vistos.length = 0; assert.equal(await txt("devagar.bin"), "abbbbbb"); assert.equal(vistos.length, 1);
    vistos.length = 0; await assert.rejects(txt("nunca.bin"), /não respondeu/); assert.equal(vistos.length, 5);
  } finally { s.closeAllConnections(); s.close(); }
});
test("arquivo preso junto com as duas primeiras escritas alternativas: a quarta ainda resolve", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [];
  const s = http.createServer((q, r) => { vistos.push(q.url); if (vistos.length > 3) { r.writeHead(206); r.end("abc"); } });
  await new Promise((k) => s.listen(0, "127.0.0.1", k));
  try { assert.equal(new TextDecoder().decode(await fonteWeb(`http://127.0.0.1:${s.address().port}/`, 30).ler("texto-1.bin", 0, 3)), "abc"); assert.equal(new Set(vistos).size, 4); assert.ok(vistos.every((u) => decodeURIComponent(u) === "/texto-1.bin?p=0-3")); }
  finally { s.closeAllConnections(); s.close(); }
});
test("arquivo preso na hospedagem: pede com o endereço escrito de outro jeito, que leva ao mesmo arquivo; e o que não existe falha na hora", async () => {
  const { fonteWeb, outraEscrita } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [];
  for (const u of ["https://a.b/c-1/texto-1.bin?v=1&p=2.5-3", "dados/cobertura.json", "x.bin", "/d/sem-ponto?q=a.b"]) { const l = [0, 1, 2].map((v) => outraEscrita(u, v)); assert.equal(l[0], u); for (const x of l) assert.equal(decodeURIComponent(x), u); assert.notEqual(l[2], u); if (/\.[a-z]+(\?|$)/.test(u.split("?")[0])) assert.equal(new Set(l).size, 3); assert.equal(new URL(l[2], "https://z.z/").href.includes("%"), true); }
  const s = http.createServer((q, r) => { vistos.push(q.url); if (q.url.startsWith("/nada")) { r.writeHead(404); return r.end(); } if (q.url.split("?")[0] === "/dados/t-1.bin") return; r.writeHead(206); r.end("abc"); }); await new Promise((k) => s.listen(0, "127.0.0.1", k));
  try { const f = fonteWeb(`http://127.0.0.1:${s.address().port}/dados/`, 40); assert.equal(new TextDecoder().decode(await f.ler("t-1.bin?v=1", 0, 3)), "abc"); assert.deepEqual(vistos, ["/dados/t-1.bin?v=1&p=0-3", "/dados/t-1%2Ebin?v=1&p=0-3"]);
    vistos.length = 0; await assert.rejects(fonteWeb(`http://127.0.0.1:${s.address().port}/nada/`, 40).json("x.json"), (e) => e.status === 404); assert.equal(vistos.length, 1); } finally { s.closeAllConnections(); s.close(); }
});
test("um pedaço parado não segura os outros do mesmo arquivo", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [];
  const s = http.createServer((q, r) => { vistos.push(q.url); r.writeHead(206); r.end("abc"); }); await new Promise((k) => s.listen(0, "127.0.0.1", k));
  try { const f = fonteWeb(`http://127.0.0.1:${s.address().port}/`); await Promise.all([f.ler("x.bin?v=1", 0, 3), f.ler("x.bin?v=1", 3, 3), f.ler("y.bin", 0, 3)]);
    assert.deepEqual(vistos.sort(), ["/x.bin?v=1&p=0-3", "/x.bin?v=1&p=3-3", "/y.bin?p=0-3"]); } finally { s.closeAllConnections(); s.close(); }
});

test("tribunal que não abre sozinho só entra na pesquisa quando escolhido", async () => {
  const f = fonteLocal(path.join(pasta, "ind")), c = structuredClone(await f.json("cobertura.json")); c.tribunais.find((t) => t.sigla === "TJXX").padrao = false;
  const d = new Buscador({ ...f, json: async (n, ...r) => (n === "cobertura.json" ? c : f.json(n, ...r)) });
  assert.deepEqual((await d.buscar("previdenciário")).facetas.tribunal, { STJ: 3 });
  assert.deepEqual((await d.buscar("previdenciário", { tribunais: ["TJXX"] })).facetas.tribunal, { TJXX: 3 });
});

test("assunto acompanhado: as marcas não mudam ao montar de novo, e o acórdão que entrou sobe para o começo", async () => {
  const { marcaDoDia } = await import("../site/nucleo/busca.js"), mais = path.join(pasta, "mais.sqlite"), sai = path.join(pasta, "ind6"); fs.copyFileSync(arq, mais);
  const antes = (await b.buscar("previdenciário", { tribunais: ["STJ"] })).marcas(marcaDoDia("2015-01-01")); assert.equal(antes.length, 3);
  const x = new DatabaseSync(mais); x.prepare("INSERT INTO acordaos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run("STJ-novo", "STJnovo", "STJ", "REsp 9", "REsp", "Terceira Turma", "Nancy Andrighi", "2022-02-01", "2022-02-01", "OUTRO. 1. Texto longo que fala uma vez só de tema previdenciário no meio.", "", "Civil", "negou", "https://exemplo", "teste"); x.close();
  execFileSync("node", ["--no-warnings", "indexador/montar.mjs", mais, sai, "STJ"]);
  const r = await new Buscador(fonteLocal(sai)).buscar("previdenciário", { tribunais: ["STJ"] }); assert.notEqual((await r.pagina(0, 1))[0].uid, "STJ-novo");
  assert.equal(r.novosNaFrente(marcaDoDia("2022-02-02"), antes), 0); assert.equal(r.novosNaFrente(marcaDoDia("2015-01-01"), antes), 1);
  assert.deepEqual((await r.pagina(0, 9)).map((d) => [d.uid === "STJ-novo", !!d.novo]), [[true, true], [false, false], [false, false], [false, false]]);
});
test("índice guardado no aparelho: a segunda visita não baixa de novo, e versão nova tira a antiga", async () => {
  const { fonteWeb } = await import("../site/fonte_web.js"), http = await import("node:http"), vistos = [], g = new Map(), abs = (k) => k.url ?? new URL(k, location.href).href;
  globalThis.location = { href: "http://site/" };
  globalThis.caches = { open: async () => ({ match: async (k) => g.get(abs(k))?.clone(), put: async (k, r) => { g.set(abs(k), r); }, keys: async () => [...g.keys()].map((url) => ({ url })), delete: async (k) => g.delete(abs(k)) }) };
  const s = http.createServer((q, r) => { vistos.push(q.url); r.end('{"a":1}'); }); await new Promise((k) => s.listen(0, "127.0.0.1", k));
  try { const url = `http://127.0.0.1:${s.address().port}/`, f = fonteWeb(url), espera = () => new Promise((k) => setTimeout(k, 20));
    await f.json("STJ/indice.json?v=1"); await espera(); assert.deepEqual(await f.json("STJ/indice.json?v=1"), { a: 1 }); assert.equal(vistos.length, 1);
    await f.ler("STJ/colunas.bin?v=1"); await f.json("STJ/indice.json?v=2"); await espera(); assert.deepEqual([...g.keys()].map((k) => k.replace(url, "")).sort(), ["STJ/colunas.bin?v=1", "STJ/indice.json?v=2"]);
    await f.json("cobertura.json"); await espera(); assert.equal(g.size, 2); await f.esquecer("STJ/?v=2"); assert.equal(g.size, 0);
  } finally { s.closeAllConnections(); s.close(); delete globalThis.caches; delete globalThis.location; }
});

test("juntar soma as partes de um tribunal, aqui e em outro repositório", async () => {
  const { juntar } = await import("../indexador/partes.mjs");
  const t = juntar("TJSC", [{ id: "TJSC", n: 3, de: "2021-01-05", ate: "2025-10-08", atualizado: "2026-12-26", anos: { 2021: 1, 2025: 2 } }, { id: "TJSC-novo", n: 2, de: "2025-10-09", ate: "2026-12-18", atualizado: "2026-12-20", anos: { 2025: 1, 2026: 1 }, onde: "https://x/" }]);
  assert.deepEqual([t.n, t.de, t.ate, t.atualizado, t.anos], [5, "2021-01-05", "2026-12-18", "2026-12-26", { 2021: 1, 2025: 3, 2026: 1 }]);
  assert.equal(t.partes.find((p) => p.id === "TJSC-novo").onde, "https://x/");
});

test("nome do órgão todo em maiúsculas fica legível", async () => {
  const { nomeDoOrgao } = await import("../indexador/partes.mjs");
  assert.deepEqual(["8ª TURMA ESPECIALIZADA", "1a. SEÇÃO ESPECIALIZADA", "CÂMARA DE DIREITO CIVIL", "2ª Turma - PREV/SERV"].map(nomeDoOrgao),
    ["8ª Turma Especializada", "1ª Seção Especializada", "Câmara de Direito Civil", "2ª Turma - PREV/SERV"]);
});

test("número do processo: acha com pontos, sem pontos, entre aspas, no meio da frase e com a UF no fim", async () => {
  const { numeroDoProcesso, interpretar } = await import("../site/nucleo/busca.js"), n = "50159156120218240054";
  for (const q of ["5015915-61.2021.8.24.0054", n, "processo nº 5015915-61.2021.8.24.0054 guarda"]) assert.equal(numeroDoProcesso(q), n, q);
  assert.equal(numeroDoProcesso("art. 5º da Lei 11.343/2006"), "");
  const g = (q) => JSON.stringify(interpretar(q).grupos.map((x) => x.alts)); assert.equal(g("5015915-61.2021.8.24.0054"), g(n)); assert.equal(g("REsp 2.160.810/SP"), g("REsp 2.160.810"));
});
