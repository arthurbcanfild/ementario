// Peças da interface que decidem o que a pessoa lê. Textos inventados para teste.
import test from "node:test";
import assert from "node:assert/strict";
import { empilhar, fimDoVerbete, itensDaEmenta, ementaInteira, barraPlacar, desfecho } from "../site/pecas.js";
import { sugerir, temaDaPesquisa, filtrarTemas } from "../site/sugestoes.js";
import { prepararAssuntos, assuntosDoTrecho, temasDoTrecho } from "../site/trecho.js";

const semHtml = (h) => h.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, x) => String.fromCharCode(x));

test("pilhas: a soma das folhas acompanha o ano, e nenhum ano com acórdão fica vazio", () => {
  const { vale, pilhas } = empilhar({ 2023: { negou: 1 }, 2024: { negou: 900, aceitou: 100 }, 2025: { negou: 250, aceitou: 250 } });
  assert.ok(vale * 14 >= 1000); assert.ok(pilhas[2024].length <= 14); assert.equal(pilhas[2023].length, 1);
  assert.equal(pilhas[2025].filter((x) => x === "negou").length, Math.round(pilhas[2025].length / 2));
  assert.deepEqual(empilhar({ 2024: { negou: 2, aceitou: 1 } }), { vale: 1, pilhas: { 2024: ["negou", "negou", "aceitou"] } });
});

test("ementa inteira: só ganha quebras, sem perder nem trocar letra", () => {
  const t = 'DIREITO CIVIL. AGRAVO "INTERNO". ART. 5º. 1. Primeiro ponto & outro <x>. 2. Segundo, na forma da Lei 1. 2 vezes. 3. Terceiro. 7. Não é item.';
  const h = ementaInteira(t, [[t.indexOf("Segundo"), t.indexOf("Segundo") + 7]]);
  assert.equal(semHtml(h), t); assert.match(h, /<mark>Segundo<\/mark>/);
  assert.equal(itensDaEmenta(t).length, 3); assert.equal(t.slice(fimDoVerbete(t)).startsWith("1. Primeiro"), true);
  assert.equal(fimDoVerbete("Recurso em sentido estrito. Texto comum."), 0);
});

test("legenda: o resultado escolhido fica marcado e não some quando zera", () => {
  const h = barraPlacar({ negou: 3 }, 3, { filtrar: true, escolhidos: ["aceitou"] });
  assert.match(h, /data-resultado="aceitou" aria-pressed="true"/); assert.match(h, /data-resultado="negou" aria-pressed="false"/); assert.doesNotMatch(h, /0,1/);
});

const TEMAS = [
  { slug: "a", titulo: "Partilha de bens no divórcio", pergunta: "O que divide?", pesquisa: "partilha de bens divórcio união estável", area: "Família" },
  { slug: "b", titulo: "Reconhecimento de união estável", pergunta: "O que prova?", pesquisa: "reconhecimento de união estável", area: "Família" },
  { slug: "c", titulo: "Furto e princípio da insignificância", pergunta: "É crime?", pesquisa: "furto", area: "Criminal" },
];
test("sugestões: acham sem acento e pela metade da palavra", () => {
  assert.deepEqual(sugerir("insignif", TEMAS).temas.map((t) => t.slug), ["c"]);
  assert.ok(sugerir("pensao al", TEMAS).termos.includes("pensão alimentícia"));
  assert.deepEqual(sugerir("de", TEMAS), { temas: [], termos: [] });
});
test("tema pronto: prefere o título e não chuta com palavra solta", () => {
  assert.equal(temaDaPesquisa("união estável", TEMAS).slug, "b"); assert.equal(temaDaPesquisa("furto", TEMAS).slug, "c");
  assert.equal(temaDaPesquisa("estável", TEMAS), null); assert.equal(temaDaPesquisa("guarda compartilhada", TEMAS), null);
});
test("filtro de temas: por outro nome do assunto, plural, área e sem achar nada", () => {
  const T = TEMAS.map((t) => ({ ...t, busca: t.slug === "c" ? "bagatela, art. 155, Repouso noturno" : "" })), f = (x) => filtrarTemas(T, x).map((t) => t.slug);
  assert.deepEqual(f({}), ["a", "b", "c"]); assert.deepEqual(f({ texto: "Bagatelas" }), ["c"]); assert.deepEqual(f({ texto: "art. 155" }), ["c"]);
  assert.deepEqual(f({ area: "Família" }), ["a", "b"]); assert.deepEqual(f({ texto: "furto", area: "Família" }), []); assert.deepEqual(f({ texto: "divorcio" }), ["a"]);
});
test("cartão do tema: diz o que foi negado e de quem era o pedido, sem percentual de amostra pequena", () => {
  const t = { total: 1000, placar: { negou: 800, aceitou: 200 }, nomes: { reu: "Banco" }, quem: { autor: { total: 12, negou: 6 }, reu: { total: 300, negou: 150 } } };
  assert.equal(semHtml(desfecho(t)), "1.000 acórdãos. 80% negaram o recurso ou pedido.Banco: 300 pedidos identificados, 50% negados");
  assert.equal(semHtml(desfecho({ total: 2, placar: { aceitou: 2 } })), "2 acórdãos.");
});

test("trecho colado: acha os assuntos escritos nele, sem repetir a mesma ideia, e aponta o tema pronto", () => {
  const por = prepararAssuntos([["tráfico de drogas", 18000], ["tráfico privilegiado", 1500], ["reconhecimento do tráfico privilegiado", 85], ["violação de domicílio", 640], ["danos morais", 8000], ["busca domiciliar", 580], ["nulidade absoluta", 90]]);
  const t = "Os policiais entraram na casa sem mandado, em clara violação do domicílio. Pede-se, ainda, o reconhecimento do tráfico privilegiado.", l = assuntosDoTrecho(t, por).map((a) => a.texto);
  assert.ok(l.includes("violação de domicílio")); assert.equal(l.filter((x) => /privilegiado/.test(x)).length, 1);
  assert.ok(!l.includes("danos morais") && !l.includes("busca domiciliar"));
  assert.deepEqual(assuntosDoTrecho("Fui ao mercado comprar pão e café.", por), []);
  assert.deepEqual(assuntosDoTrecho("violação " + "outra coisa qualquer aqui ".repeat(5) + "domicílio", por).map((a) => a.texto), []);
  const temas = [{ titulo: "Tráfico privilegiado", pesquisa: "tráfico privilegiado" }, { titulo: "Partilha de bens no divórcio", pesquisa: "partilha de bens divórcio" }];
  assert.deepEqual(temasDoTrecho(t, temas, por).map((x) => x.titulo), ["Tráfico privilegiado"]);
});
