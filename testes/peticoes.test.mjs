import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { montarPeca, textoDaPeca, lacunas, camposAtivos, valorDaCausa, lerValor, dataPorExtenso, fraseDaContagem, marcadosDeInicio, camposDoJuizo, camposDasPartes, usados, trechoAutomatico, emCitacao } from "../site/nucleo/peticao.js";
import { docxPeca } from "../site/relatorio.js";

const ler = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8")), PASTA = "site/peticoes/";
const nomes = fs.readdirSync(new URL(`../${PASTA}`, import.meta.url)).filter((f) => f.endsWith(".json") && !["indice.json", "fontes.json"].includes(f));
const modelos = nomes.map((f) => ler(PASTA + f)), so = process.env.TEMA; // TEMA=slug confere um modelo só
const LADOS = ["autor", "reu"], textoDe = (x) => (typeof x === "string" ? x : x.texto);

for (const m of modelos.filter((x) => !so || x.slug === so)) test(`petição ${m.slug}: argumentos, decisões e campos conferem`, () => {
  const notas = ler(`temas/notas/${m.tema ?? m.slug}.json`).notas, erros = [], erro = (x) => erros.push(x);
  if (!nomes.includes(m.slug + ".json")) erro("o arquivo tem outro nome");
  for (const k of ["titulo", "area", "frase", "juizo"]) if (!m[k]) erro(`falta ${k}`);
  if (!["jec", "vara", "familia"].includes(m.juizo)) erro("juizo precisa ser jec, vara ou familia");
  if (m.juizo === "familia" && !(m.partes?.autor && m.partes.reu)) erro("falta partes: como chamar cada lado na tela");
  if (!/^https:\/\//.test(m.modelo?.link ?? "")) erro("falta o link do modelo de base");
  for (const lado of LADOS) {
    const L = m[lado], onde = `${lado}: `, ids = new Set(L.argumentos.map((a) => a.id)), campos = new Set(L.campos.map((c) => c.id));
    if (L.argumentos.length < 3) erro(onde + "menos de 3 argumentos");
    if (ids.size !== L.argumentos.length || campos.size !== L.campos.length) erro(onde + "id repetido");
    if (!L.argumentos.some((a) => a.marcado)) erro(onde + "nenhum argumento já vem marcado");
    for (const c of L.campos) { if (!["texto", "longo", "data", "valor", "gastos", "escolha"].includes(c.tipo)) erro(`${onde}campo ${c.id} com tipo ${c.tipo}`); if (["texto", "longo"].includes(c.tipo) && !c.ex) erro(`${onde}campo ${c.id} sem exemplo`); if (c.tipo === "gastos" && !(c.itens?.length > 1)) erro(`${onde}campo ${c.id} sem itens`); if (/^(autor|reu)\d?_|^(comarca|vara|processo|advogado|valor_causa)$/.test(c.id)) erro(`${onde}campo ${c.id} usa nome reservado`); }
    const textos = [L.acao, ...L.fatos.map(textoDe), ...L.pedidos.map(textoDe), ...L.argumentos.flatMap((a) => [...a.texto, ...(a.caso ?? []), ...(a.rebate ?? [])])], u = usados(textos);
    for (const x of u) if (!campos.has(x) && !(m.representado && x === `${m.representado}_rep_quem`)) erro(`${onde}{${x}} não está em campos`);
    for (const x of campos) if (!u.has(x)) erro(`${onde}o campo ${x} não é usado em nenhum texto`);
    for (const x of [...L.fatos, ...L.pedidos]) if (x.se && !ids.has(x.se)) erro(`${onde}"se": ${x.se} não é um argumento`);
    for (const x of L.pedidos) if (/[.;]$/.test(textoDe(x))) erro(`${onde}pedido termina com pontuação: ${textoDe(x).slice(0, 50)}`);
    for (const t of textos) {
      if (/\d{7}-?\d\d\.\d{4}|\b(?:AREsp|REsp|AgInt|Apelação)\s+n?\.?\s?\d|[Rr]el(?:\.|ator)/.test(t)) erro(`${onde}decisão digitada no texto (só por UID): ${t.slice(0, 70)}`);
      if (/R\$\s?\d/.test(t)) erro(`${onde}valor digitado no texto: ${t.slice(0, 70)}`);
      if (/\b(?:garantid[oa]|certamente|com certeza|sem dúvida|data venia|outrossim|destarte)\b/i.test(t)) erro(`${onde}expressão a evitar: ${t.slice(0, 70)}`);
    }
    for (const a of L.argumentos) {
      const q = `${onde}${a.id}: `, todas = [...a.aceitou, ...a.recusou];
      for (const x of todas) if (!notas[x]) erro(`${q}${x} não está entre as decisões lidas do tema`);
      if (new Set(todas).size !== todas.length) erro(q + "decisão repetida, ou nos dois lados");
      if (a.aceitou.length < 2) erro(q + "menos de 2 decisões que aceitaram");
      if (!a.cite.length || a.cite.length > 3) erro(q + "cite precisa ter de 1 a 3 decisões"); for (const x of a.cite) if (!a.aceitou.includes(x)) erro(`${q}cite tem ${x}, que não está em aceitou`);
      if (a.recusou.length && !a.contra) erro(q + "há decisões que recusaram e falta o aviso em contra");
      if (!a.titulo || !a.quando || !a.texto.length || !a.fontes.length) erro(q + "falta titulo, quando, texto ou fontes");
      if (!a.topico || !a.caso?.length) erro(q + "falta topico ou caso");
      for (const x of a.cite) { const s = a.trechos?.[x]; if (!s) erro(`${q}falta o trecho da ementa de ${x}`); else if (s.length > 1000) erro(`${q}trecho de ${x} longo demais`); }
      for (const x of Object.keys(a.trechos ?? {})) if (!a.cite.includes(x)) erro(`${q}trecho de ${x}, que não está em cite`);
      if ([...a.texto, ...(a.caso ?? []), ...(a.rebate ?? [])].some((s) => /\((?:arts?\.|Súmula|Tema|Lei)/.test(s))) erro(q + "lei ou súmula entre parênteses: ponha no corpo da frase");
      for (const k of a.transcreva ?? []) if (!a.fontes.includes(k)) erro(`${q}${k} em transcreva e fora de fontes`);
      // todo artigo, súmula ou tema citado no texto precisa ter a fonte oficial declarada
      const t = [...a.texto, ...(a.caso ?? []), ...(a.rebate ?? [])].join(" "), nums = new Set(a.fontes.map((k) => k.split(" ")[1].replace(/^\D+/, "")));
      for (const [, l] of t.matchAll(/\barts?\. ([\dº.A-Z-]+(?:(?:, § \d+º?|, [IVXL]+|, parágrafo único)*(?:, | e )(?=\d)[\dº.A-Z-]+)*)/g)) for (const n of l.replace(/§ \d+º?/g, "").match(/\d[\d.]*(?:-[A-Z])?/g) ?? []) if (!nums.has(n.replace(/\.(?=\d{3})|\.$/g, ""))) erro(`${q}art. ${n} citado sem estar em fontes`);
      for (const [, tipo, n] of t.matchAll(/\b(Súmula(?: Vinculante)?|Tema)s? (?:n\. )?([\d.]+\d|\d)/g)) if (!a.fontes.some((k) => new RegExp(`^ST[JF] ${tipo === "Tema" ? "(?:T|RG)" : tipo === "Súmula" ? "S" : "SV"}${n.replace(/\./g, "")}$`).test(k))) erro(`${q}${tipo} ${n} sem estar em fontes`);
    }
  }
  assert.deepEqual(erros, []);
});

test("petições: índice e fontes oficiais em dia com os modelos", { skip: so && "só um tema" }, () => {
  const indice = ler(PASTA + "indice.json"), fontes = ler(PASTA + "fontes.json");
  assert.deepEqual(indice.map((x) => x.slug).sort(), modelos.map((m) => m.slug).sort(), "rode python3 indexador/peticoes.py");
  for (const m of modelos) for (const l of LADOS) for (const a of m[l].argumentos) for (const k of a.fontes) assert.ok(fontes[k]?.texto && fontes[k].nome, `${m.slug}: sem o texto oficial de ${k}`);
  for (const [k, f] of Object.entries(fontes)) assert.match(f.link, /^https?:\/\//, k);
});

const M = ler(PASTA + "furto-estacionamento.json"), F = ler(PASTA + "fontes.json");
const doc = (uid) => ({ uid, tribunal: "STJ", processo: "REsp 1234567", orgao: "Terceira Turma", relator: "Nome de Teste", julgado: "2026-02-03", publicado: "2026-02-05", resultado: "negou", ementa: "EMENTA DE TESTE. DANO. 1. Tese.", link: "https://exemplo.jus.br/x", nota: { texto: "Resumo de teste." } });
const docs = new Map(LADOS.flatMap((l) => M[l].argumentos.flatMap((a) => a.cite)).map((u) => [u, doc(u)])), op = { juizo: "jec", empresa: M.empresa }, hoje = new Date(2026, 11, 29);
const montar = (mais = {}) => montarPeca({ modelo: M, lado: "autor", marcados: marcadosDeInicio(M.autor), docs, fontes: F, op, hoje, ...mais });

test("petição: datas, valores e valor da causa", () => {
  assert.equal(dataPorExtenso("2026-03-01"), "1º de março de 2026"); assert.equal(dataPorExtenso("x"), "");
  assert.deepEqual(["1.234,56", "1234,5", "1234.50", "R$ 2.000", "10000", "", "abc", "1.23.4"].map(lerValor), [1234.56, 1234.5, 1234.5, 2000, 10000, null, null, null]);
  const m = new Set(["guarda", "provas"]);
  assert.equal(valorDaCausa(M.autor, m, { valor_bem: "1.000,00", valor_moral: "5.000,00" }), 1000, "o dano moral só entra se o argumento estiver marcado");
  assert.equal(valorDaCausa(M.autor, new Set([...m, "moral"]), { valor_bem: "1.000,00", valor_moral: "5.000,00" }), 6000);
  assert.equal(valorDaCausa(M.autor, m, { valor_bem: "1.000,00", valor_causa: "9.000" }), 9000, "o valor escrito pela pessoa vence a soma");
});
test("petição: o que não foi preenchido vira lacuna, e o que foi entra sem quebrar a frase", () => {
  const vazia = montar(), t = textoDaPeca(vazia);
  assert.match(t, /\[dia do fato\]/); assert.ok(lacunas(vazia).has("comarca")); assert.doesNotMatch(t, /\{|\}|undefined|null/);
  const cheia = textoDaPeca(montar({ valores: { data: "2026-03-01", resposta: "não respondeu.\nDisse que é problema da polícia. ", comarca: "Lages/SC", valor_bem: "1500" } }));
  assert.match(cheia, /No dia 1º de março de 2026/); assert.match(cheia, /a parte ré não respondeu\.; Disse que é problema da polícia\. Diante disso/); assert.match(cheia, /COMARCA DE LAGES\/SC/); assert.match(cheia, /Dá-se à causa o valor de R\$ 1\.500,00\./);
});
test("petição: argumento desmarcado tira o texto, o pedido e o campo; decisão repetida só é lembrada", () => {
  const sem = textoDaPeca(montar()), com = textoDaPeca(montar({ marcados: new Set(["guarda", "provas", "moral"]) }));
  assert.doesNotMatch(sem, /compensação por dano moral, com correção/); assert.match(com, /compensação por dano moral, com correção/);
  assert.ok(!camposAtivos(M.autor, marcadosDeInicio(M.autor)).some((c) => c.id === "abalo")); assert.ok(camposAtivos(M.autor, new Set(["moral"])).some((c) => c.id === "abalo"));
  assert.match(com, /julgado já transcrito: STJ, REsp 1\.234\.567.*\(item 1\)/); assert.match(sem, /Embora existam decisões/);
  const b = montar({ marcados: new Set(M.autor.argumentos.map((a) => a.id)) }).filter((x) => x.tipo === "julgado").map((x) => x.uid); assert.equal(new Set(b).size, b.length); assert.ok(b.length > 5);
  assert.doesNotMatch(textoDaPeca(montar({ semResposta: new Set(["guarda"]) })), /Embora existam decisões/);
});
test("petição: vara, contestação, advocacia e pessoa ou empresa mudam o texto certo", () => {
  const vara = textoDaPeca(montar({ op: { ...op, juizo: "vara", advogado: true, conciliacao: false, gratuidade: true, prioridade: "idoso" } }));
  assert.match(vara, /AO JUÍZO DA \[Nº DA\] VARA CÍVEL/); assert.match(vara, /honorários advocatícios, nos termos do art\. 85/); assert.match(vara, /não tem interesse na audiência/); assert.match(vara, /60 anos ou mais/); assert.match(vara, /\[nome e OAB\]/);
  assert.doesNotMatch(textoDaPeca(montar()), /honorários advocatícios/);
  const def = textoDaPeca(montar({ lado: "reu", marcados: marcadosDeInicio(M.reu) }));
  assert.match(def, /Processo nº \[número do processo\]/); assert.match(def, /CONTESTAÇÃO/); assert.match(def, /a improcedência dos pedidos/); assert.doesNotMatch(def, /Dá-se à causa/);
  assert.ok(camposDasPartes(op, "autor").reu.some((c) => c.nome === "CNPJ")); assert.ok(camposDasPartes({ empresa: { reu: false } }, "autor").reu.some((c) => c.nome === "CPF"));
  assert.ok(camposDoJuizo({ juizo: "vara", advogado: true }, "reu").some((c) => c.id === "processo"));
});
test("petição: as três formas de citar e a contagem honesta", () => {
  const uid = M.autor.argumentos[0].cite[0], certo = M.autor.argumentos[0].trechos[uid], real = new Map(docs).set(uid, { ...doc(uid), ementa: `TÍTULO. 1. Outra coisa. ${certo} 3. Fim.` });
  const t = textoDaPeca(montar({ docs: real })); assert.ok(t.includes(emCitacao(certo))); assert.doesNotMatch(t.split("Decisões citadas")[0], /3\. Fim\.|Resumo de teste/); assert.match(t, /colhe-se da jurisprudência do Superior Tribunal de Justiça:/);
  assert.ok(!textoDaPeca(montar()).includes(emCitacao(certo)), "trecho que não está na ementa publicada não entra na peça"); assert.match(textoDaPeca(montar()), /EMENTA DE TESTE\. DANO\. 1\. Tese\. \(STJ, REsp 1\.234\.567/);
  assert.match(textoDaPeca(montar({ docs: real, op: { ...op, citacao: "ementa" } })), /3\. Fim\. \(STJ/); assert.match(textoDaPeca(montar({ op: { ...op, citacao: "referencia" } })), /Nesse sentido: STJ, REsp/);
  assert.match(t, /Disponível em: https:\/\/exemplo/); assert.doesNotMatch(textoDaPeca(montar({ op: { ...op, lista: false } })), /Disponível em/);
  assert.deepEqual(["2. Nos termos da lei.", "(iii) a vaga gratuita não afasta o dever;", "3.4. A ausência das imagens. 3.5. O resto.", "FURTO. DEVER DE GUARDA", "O art. 14 vale.", "3. Um ponto [...] 2. Outro ponto."].map(emCitacao), ["Nos termos da lei.", "[...] a vaga gratuita não afasta o dever [...]", "3.4. A ausência das imagens. 3.5. O resto.", "FURTO. DEVER DE GUARDA [...]", "O art. 14 vale.", "Um ponto [...] Outro ponto."]);
  assert.equal(trechoAutomatico('TÍTULO. IV. DISPOSITIVO E TESE Recurso desprovido. Tese de julgamento: "1. A vaga gratuita não afasta o dever de guarda do estabelecimento." Dispositivos relevantes citados: CDC, art. 14.'), "1. A vaga gratuita não afasta o dever de guarda do estabelecimento.");
  assert.match(trechoAutomatico("Frase da ementa com algum tamanho. ".repeat(60)), /tamanho\. \[\.\.\.\]$/);
  const c = (s, n) => fraseDaContagem({ aceitou: Array(s), recusou: Array(n) });
  assert.equal(c(12, 3), "Aceito em 12 de 15 decisões lidas sobre este ponto"); assert.equal(c(5, 0), "Aceito nas 5 decisões lidas sobre este ponto"); assert.equal(c(3, 0), "Só 3 decisões lidas sobre este ponto: todas aceitaram"); assert.equal(c(2, 1), "Só 3 decisões lidas sobre este ponto: 2 aceitaram e 1 recusou");
});
test("petição: o Word marca em amarelo o que falta e protege os sinais do texto", () => {
  const x = Buffer.from(docxPeca(montar({ valores: { local: "Mercado & Cia <Centro>" } }))).toString("utf8");
  assert.match(x, /w:highlight w:val="yellow"/); assert.match(x, /Mercado &amp; Cia &lt;Centro&gt;/); assert.match(x, /w:left="2268"/); assert.match(x, /\[Content_Types\]\.xml/);
});

test("petições: a página publicada já traz a lista pronta e entra no mapa do site", async () => {
  const { comModelos, PAGINAS_PUBLICAS } = await import("../indexador/paginas.mjs"), l = JSON.parse(fs.readFileSync("site/peticoes/indice.json", "utf8")), h = comModelos(fs.readFileSync("site/peticoes.html", "utf8"), l);
  assert.equal([...h.matchAll(/href="peticoes\.html\?t=[a-z-]+&amp;lado=(?:autor|reu)"/g)].length, l.length * 2); assert.doesNotMatch(h, /<div id="modelos"><p class="carregando">/); assert.ok(PAGINAS_PUBLICAS.includes("peticoes.html"));
  // duas abas, uma lista à vista por vez, e os quatro passos esperando o caso
  assert.match(h, /data-lado="autor" aria-pressed="true"/); assert.match(h, /data-casos="reu" hidden/); assert.doesNotMatch(h, /data-casos="autor" hidden/);
  for (const p of ["argumentos", "fatos", "partes", "peticao"]) assert.ok(h.includes(`href="#${p}"`) && h.includes(`<section id="${p}"`), p);
});

test("petições: a sigla do tribunal no nome do relator convocado sai em maiúsculas", async () => {
  const { citacao, referenciaAbnt, nomeRelator } = await import("../site/nucleo/citar.js"), d = { tribunal: "STJ", processo: "REsp 1.000.000", relator: "Fulano Fictício (Desembargador Convocado do Tjmg)", orgao: "Terceira Turma", julgado: "2025-01-02", ementa: "CIVIL.", link: "https://exemplo.invalid/" };
  assert.match(citacao(d), /Convocado do TJMG/); assert.match(referenciaAbnt(d, new Date(2026, 11, 29)), /Convocado do TJMG/); assert.equal(nomeRelator({}), ""); assert.equal(nomeRelator({ relator: "Maria Trfeldt" }), "Maria Trfeldt");
});

test("petições: na defesa, a preliminar vem antes do mérito e a numeração segue", () => {
  const m = JSON.parse(fs.readFileSync("site/peticoes/despejo-e-aluguel.json", "utf8")), monta = (ids) => montarPeca({ modelo: m, lado: "reu", marcados: new Set(ids), op: { citacao: "trecho", juizo: "vara", empresa: {} }, hoje: new Date(2026, 11, 29) }).filter((b) => /^h[23]$/.test(b.tipo)).map((b) => b.pedacos.map((x) => x.t).join(""));
  const t = monta(["valor", "citacao"]); assert.deepEqual(t.slice(1, 5), ["II. Da preliminar", "1. Da irregularidade da citação", "III. Do mérito", "2. Do excesso na cobrança"]); assert.ok(t.includes("IV. Dos pedidos"));
  assert.deepEqual(monta(["citacao"]).slice(1), ["II. Da preliminar", "1. Da irregularidade da citação", "III. Dos pedidos"]); assert.equal(monta(["valor"])[1], "II. Do mérito");
  for (const f of fs.readdirSync("site/peticoes")) { const x = JSON.parse(fs.readFileSync(`site/peticoes/${f}`, "utf8")); for (const a of x.autor?.argumentos ?? []) assert.ok(!a.preliminar, f); }
});

// ---------- família
const PENSAO = JSON.parse(fs.readFileSync("site/peticoes/pensao-para-filho-menor.json", "utf8"));
const familia = ({ lado = "autor", valores = {}, op = {}, tira = [] } = {}) => montarPeca({ modelo: PENSAO, lado, valores, marcados: new Set(PENSAO[lado].argumentos.map((a) => a.id).filter((x) => !tira.includes(x))), op: { filhos: 1, juizo: "familia", empresa: {}, advogado: true, citacao: "trecho", lista: true, ...op }, hoje: new Date(2026, 11, 29) });
const corrido = (b) => (b.blocos ?? b).map((x) => x.pedacos.map((p) => p.t).join("")).join("\n");
test("petição de família: segredo de justiça, vara, Ministério Público e quem representa a criança", () => {
  const t = corrido(familia({ valores: { autor_nasc: "2018-05-10", autor_rep_quem: "sua mãe" } }));
  assert.match(t, /^Ao Juízo da Vara da Família da Comarca/); assert.match(t, /Segredo de justiça: art\. 189, II/); assert.match(t, /, representada por sua mãe, \[/); assert.match(t, / vem propor a presente/); assert.match(t, /a intimação do Ministério Público, nos termos do art\. 178, II/); assert.match(t, /sob os cuidados de sua mãe/);
  assert.match(corrido(familia({ valores: { autor_nasc: "2010-12-29" } })), /, assistida por /); assert.match(corrido(familia({ valores: { autor_nasc: "2010-12-30" } })), /, representada por /); // faz 16 anos no dia
  const irmas = corrido(familia({ valores: { autor_nasc: "2018-05-10", autor2_nasc: "2010-02-01" }, op: { filhos: 2, defensoria: true } }));
  assert.match(irmas, /; e \[nome da 2ª/); assert.match(irmas, /representadas ou assistidas, conforme a idade, por/); assert.match(irmas, /com assistência da Defensoria Pública, vêm propor/);
});
test("petição de família: gastos somados e causa de doze prestações", () => {
  const t = corrido(familia({ valores: { gastos__0: "600", gastos__1: "350,00", valor_mensal: "960" } }));
  assert.match(t, /R\$ 950,00, somando alimentação \(R\$ 600,00\) e moradia \(R\$ 350,00\)/); assert.match(t, /Dá-se à causa o valor de R\$ 11\.520,00/);
});
test("petição de família: a defesa também corre em segredo e não pede a intimação que é da inicial", () => {
  const t = corrido(familia({ lado: "reu" })); assert.match(t, /CONTESTAÇÃO/i); assert.match(t, /Segredo de justiça/); assert.doesNotMatch(t, /intimação do Ministério Público|Dá-se à causa/);
});
test("petições: a lista separa por assunto, com um atalho para cada um, e nenhum caso some", async () => {
  const { porAssunto, htmlModelos } = await import("../site/modelos.js"), l = JSON.parse(fs.readFileSync("site/peticoes/indice.json", "utf8")), g = porAssunto([...l, { slug: "x", titulo: "X", frase: "y", area: "Área nova" }]);
  assert.equal(g.flatMap(([, c]) => c).length, l.length + 1); assert.equal(g[0][0], "Família"); assert.equal(g.at(-1)[0], "Área nova");
  const h = htmlModelos(l); for (const [, a] of h.matchAll(/href="#([^"]+)"/g)) assert.equal(h.split(`id="${a}"`).length, 2, a);
});

// ---------- mudar, encerrar e cobrar a pensão
const modelo = (s) => JSON.parse(fs.readFileSync(new URL(`../site/peticoes/${s}.json`, import.meta.url)));
const peca = (s, lado, { valores = {}, op = {} } = {}) => { const m = modelo(s); return corrido(montarPeca({ modelo: m, lado, valores, marcados: new Set(m[lado].argumentos.map((a) => a.id)), op: { juizo: "familia", empresa: {}, advogado: true, ...op }, hoje: new Date(2026, 11, 29) })); };
test("família: a criança também pode estar do lado de quem responde", () => {
  const inicial = peca("diminuir-pensao", "autor", { valores: { reu_nasc: "2018-05-10" }, op: { filhos: 2 } });
  assert.match(inicial, /contra \[[^\]]+\], pessoa menor de idade nascida em 10 de maio de 2018/); assert.match(inicial, /representadas por/);
  const defesa = peca("diminuir-pensao", "reu", { op: { filhos: 2 } });
  assert.match(defesa, /vêm, na ação proposta por/); assert.match(defesa, /intimação do Ministério Público/);
});
test("família: para mudar a pensão, a causa vale doze vezes a diferença", () => {
  const conta = (s, v) => valorDaCausa(modelo(s).autor, new Set(), v);
  assert.equal(conta("aumentar-pensao", { valor_atual: "400,00", valor_novo: "700,00" }), 3600);
  assert.equal(conta("diminuir-pensao", { valor_atual: "700,00", valor_novo: "400,00" }), 3600);
  assert.equal(conta("aumentar-pensao", { valor_novo: "700,00" }), null); assert.equal(conta("aumentar-pensao", { valor_atual: "700,00", valor_novo: "400,00" }), null);
});
test("família: cobrar pensão atrasada segue a forma do cumprimento de sentença", () => {
  const menor = peca("cobrar-pensao-atrasada", "autor"), maior = peca("cobrar-pensao-atrasada", "autor", { op: { maior: true } });
  assert.match(menor, /Processo de origem nº/); assert.match(menor, /vem requerer o/); assert.match(menor, /a parte exequente requer:/); assert.match(menor, /em 3 dias/);
  assert.doesNotMatch(menor, /citação da parte|art\. 85 do|parte autora|parte ré/); assert.match(menor, /pessoa menor de idade/); assert.match(menor, /Ministério Público/);
  assert.doesNotMatch(maior, /pessoa menor de idade|Ministério Público/);
  for (const nome of ["JUSTIFICATIVA", "IMPUGNAÇÃO AO CUMPRIMENTO DE SENTENÇA"]) assert.match(peca("cobrar-pensao-atrasada", "reu", { valores: { peca: nome } }), new RegExp(`apresentar sua\\s+${nome}`));
});
