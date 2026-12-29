import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { aDecidir, areaDe, AREAS } from "../indexador/adecidir.mjs"; import { filtrar, sugerirPendentes, previaPendente } from "../site/a-decidir.js"; import { aDecidir as cartao, cortar } from "../site/pecas.js";

const stj = (x) => ({ tipo: "Tema", numero: 1, situacao: "Afetado", questao: "Questão", tese: "", afetado: "2026-01-02", julgado: "", link: "https://stj/x", ...x });
const prec = { temas: [stj({ numero: 1463, questao: "Definir a obrigatoriedade de custeio de musicoterapia, pela operadora de plano de saúde", suspende: "recurso", ordem: "Há determinação de suspensão dos recursos." }), stj({ numero: 1510, afetado: "2026-12-21", orgao: "S2" }), stj({ numero: 9, tese: "Já decidido" }), stj({ numero: 1464, porPublicar: true })],
  stf: [{ tipo: "RG", numero: 1485, questao: "Erro de tipo no estupro de vulnerável", tese: "", situacao: "Há repercussão geral. Leading case: afetado", link: "https://stf/1" }, { tipo: "RG", numero: 2, questao: "x", tese: "", situacao: "Não há repercussão geral (questão infraconstitucional). Leading case: afetado", link: "https://stf/2" },
    { tipo: "RG", numero: 3, questao: "ITBI", tese: "", situacao: "Há repercussão geral. Leading case: mérito julgado", link: "https://stf/3" }, { tipo: "SV", numero: 4, questao: "", tese: "" }],
  tst: [{ tipo: "IRR", numero: 315, questao: "Norma coletiva", tese: "", situacao: "Afetado", link: "http://" }, { tipo: "IRR", numero: 3, questao: "Antigo", tese: "", situacao: "Transitado em julgado", link: "https://tst/3" }] };
const temas = [{ slug: "plano", titulo: "Plano de saúde", area: "Saúde", temas: [1463] }];

test("o que ainda vai ser decidido: só o que está pendente, com a área e o tema do site", () => {
  const l = aDecidir(temas, prec);
  assert.deepEqual(l.filter((x) => !x.julgado).map((x) => x.nome), ["Tema 1510 do STJ", "Tema 1485 do STF", "Tema 315 do TST", "Tema 1463 do STJ"]);
  assert.deepEqual(l.filter((x) => x.julgado).map((x) => x.nome).sort(), ["Tema 1464 do STJ", "Tema 3 do STF"]);
  const p = l.find((x) => x.n === 1463); assert.equal(p.area, "Consumidor, bancos e saúde"); assert.deepEqual(p.temas, [{ slug: "plano", titulo: "Plano de saúde" }]);
  assert.match(l.find((x) => x.n === 315).link, /^https:\/\/www\.tst\.jus\.br\//); // a lista traz o endereço vazio
  assert.ok(l.every((x) => AREAS.includes(x.area)));
});
test("área pela questão, quando nenhum tema do site cita o item", () => {
  const a = (questao, x = {}) => areaDe({ t: "STF", questao, ...x });
  assert.equal(a("Adoção do piso nacional como base para o vencimento inicial da carreira do magistério"), "Servidor público");
  assert.equal(a("Crédito não tributário fundado em contrato de mútuo e prescrição"), "Processo civil");
  assert.equal(a("Qualquer assunto", { t: "STJ", orgao: "S3" }), "Criminal");
  assert.equal(a("Restrição do acesso de migrantes ao Programa Universidade para Todos"), "Outros assuntos");
});
test("filtro da página: palavras sem acento, tribunal, área e processos parados", () => {
  const l = aDecidir(temas, prec), n = (f) => filtrar(l, f).map((x) => x.n);
  assert.deepEqual(n({ texto: "operadora saude" }), [1463]); assert.deepEqual(n({ texto: "Tema 1.463" }), [1463]); assert.deepEqual(n({ para: true }), [1463]); assert.deepEqual(n({ t: "TST" }), [315]); assert.deepEqual(n({ texto: "consorcio" }), []);
});
test("sugestões com preview em Julgamentos pendentes: número, assunto, fallback entre filtros e combobox", () => {
  const l = aDecidir(temas, prec);
  const s1 = sugerirPendentes(l, { texto: "1.463" });
  assert.equal(s1.itens[0].item.n, 1463);
  assert.equal(s1.foraDoFiltro, false);
  assert.match(previaPendente(s1.itens[0].item), /STJ · Consumidor, bancos e saúde · Para processos · Definir a obrigatoriedade/);
  // Conflito de tribunal (filtro em TST mas busca por Tema 1485 do STF)
  const s2 = sugerirPendentes(l, { texto: "Tema 1485 STF", t: "TST" });
  assert.equal(s2.foraDoFiltro, true);
  assert.equal(s2.itens[0].item.n, 1485);
  // Página a-decidir.html tem combobox + listbox #sugestoes
  const pagina = fs.readFileSync("site/a-decidir.html", "utf8");
  assert.match(pagina, /role="combobox"[^>]*aria-controls="sugestoes"/);
  assert.match(pagina, /id="sugestoes" class="sugestoes" role="listbox"/);
});
test("cartão da questão: diz quem para, sem inventar quando a lista não informa", () => {
  const base = { nome: "Tema 1 do STJ", link: "https://stj/1", questao: "Q <b>", temas: [] };
  assert.match(cartao({ ...base, suspende: "nenhum", ordem: "Não suspender" }), /Os processos continuam andando/);
  assert.match(cartao({ ...base, ordem: "Texto confuso" }), /Ver se os processos param/);
  assert.doesNotMatch(cartao(base), /param|continuam/); assert.match(cartao(base), /Q &#60;b&#62;/);
  assert.match(cortar("a ".repeat(300)), /Ler o texto inteiro/); assert.doesNotMatch(cortar("curto"), /details/);
});
