import test from "node:test";
import assert from "node:assert/strict";
import {
  DIPLOMAS,
  resolverDiploma,
  diplomaPorId,
  normalizarArtigo,
  normalizarParagrafo,
  normalizarInciso,
  normalizarAlinea,
  expandirHierarquia,
  formatarLegislacao,
  extrairLegislacao,
  chavesLegislacaoDoTexto,
  interpretarConsultaLegislacao,
  sugerirLegislacao,
} from "../site/nucleo/legislacao.js";

test("normalização legislativa: reconhece variações da mesma norma e produz o mesmo identificador canônico", () => {
  const variantes = [
    "art. 33, § 4º, da Lei nº 11.343/06",
    "Artigo 33, parágrafo quarto, da Lei de Drogas",
    "art. 33, §4°, da Lei 11343/2006",
    "art. 33, § 4o, da Lei n. 11.343/2006",
    "Lei 11.343/06, art. 33, § 4º",
    "Lei de Drogas, artigo 33, parágrafo 4º",
  ];
  for (const v of variantes) {
    const ids = extrairLegislacao(v).map((r) => r.id);
    assert.deepEqual(ids, ["L11343:33:P4"], `falhou em: ${v}`);
  }
});

test("normalização legislativa: artigos com letras, parágrafo único, incisos e alíneas", () => {
  assert.deepEqual(extrairLegislacao("art. 155, § 4º, IV, do CP").map((r) => r.id), ["CP:155:P4:IV"]);
  assert.deepEqual(extrairLegislacao("art. 5º, LV, da CF").map((r) => r.id), ["CF:5:LV"]);
  assert.deepEqual(extrairLegislacao('art. 5º, inciso LV, alínea "a", da CF/88').map((r) => r.id), ["CF:5:LV:A"]);
  assert.deepEqual(extrairLegislacao("art. 24-A da Lei Maria da Penha").map((r) => r.id), ["L11340:24-A"]);
  assert.deepEqual(extrairLegislacao("Lei Maria da Penha, art. 24-A").map((r) => r.id), ["L11340:24-A"]);
  assert.deepEqual(extrairLegislacao("art. 217-A do Código Penal").map((r) => r.id), ["CP:217-A"]);
  assert.deepEqual(extrairLegislacao("art. 927, parágrafo único, do Código Civil").map((r) => r.id), ["CC:927:PU"]);
  assert.deepEqual(extrairLegislacao("art. 1.015, parágrafo único, do CPC/2015").map((r) => r.id), ["CPC:1015:PU"]);
  assert.deepEqual(extrairLegislacao("art. 14, § 3º, II, da Lei nº 8.078/90").map((r) => r.id), ["CDC:14:P3:II"]);
  assert.deepEqual(extrairLegislacao("art. 226 do CPP").map((r) => r.id), ["CPP:226"]);
});

test("normalização legislativa: referências consecutivas a vários artigos e parágrafos do mesmo diploma", () => {
  assert.deepEqual(
    extrairLegislacao("arts. 186, 187 e 927 do Código Civil").map((r) => r.id),
    ["CC:186", "CC:187", "CC:927"]
  );
  assert.deepEqual(
    extrairLegislacao("arts. 926 e 927 do CPC").map((r) => r.id),
    ["CPC:926", "CPC:927"]
  );
  assert.deepEqual(
    extrairLegislacao("art. 33, §§ 1º e 4º, da Lei 11.343/06").map((r) => r.id),
    ["L11343:33:P1", "L11343:33:P4"]
  );
  assert.deepEqual(
    extrairLegislacao("art. 33, § 4º, c/c art. 40, VI, da Lei nº 11.343/2006").map((r) => r.id),
    ["L11343:33:P4", "L11343:40:VI"]
  );
  assert.deepEqual(
    extrairLegislacao("CC/2002, arts. 186 e 927").map((r) => r.id),
    ["CC:186", "CC:927"]
  );
});

test("versões legislativas: diferencia CPC/1973 vs CPC/2015, CC/1916 vs CC/2002 e Licitações 8.666 vs 14.133", () => {
  assert.deepEqual(extrairLegislacao("art. 273 do CPC/73").map((r) => r.id), ["CPC1973:273"]);
  assert.deepEqual(extrairLegislacao("art. 273 do Código de Processo Civil de 1973").map((r) => r.id), ["CPC1973:273"]);
  assert.deepEqual(extrairLegislacao("art. 273 da Lei 5.869/73").map((r) => r.id), ["CPC1973:273"]);
  assert.deepEqual(extrairLegislacao("art. 300 do CPC/2015").map((r) => r.id), ["CPC:300"]);
  assert.deepEqual(extrairLegislacao("art. 300 do NCPC").map((r) => r.id), ["CPC:300"]);
  assert.deepEqual(extrairLegislacao("art. 300 da Lei 13.105/2015").map((r) => r.id), ["CPC:300"]);

  assert.deepEqual(extrairLegislacao("art. 159 do CC/1916").map((r) => r.id), ["CC1916:159"]);
  assert.deepEqual(extrairLegislacao("art. 159 da Lei 3.071/16").map((r) => r.id), ["CC1916:159"]);
  assert.deepEqual(extrairLegislacao("art. 186 do CC/2002").map((r) => r.id), ["CC:186"]);

  assert.deepEqual(extrairLegislacao("art. 87 da Lei 8.666/93").map((r) => r.id), ["L8666:87"]);
  assert.deepEqual(extrairLegislacao("art. 75 da Lei 14.133/2021").map((r) => r.id), ["L14133:75"]);
  assert.deepEqual(extrairLegislacao("art. 75 da Nova Lei de Licitações").map((r) => r.id), ["L14133:75"]);
  assert.deepEqual(extrairLegislacao("art. 24 da antiga Lei de Licitações").map((r) => r.id), ["L8666:24"]);

  assert.equal(diplomaPorId("CPC1973").revogada, true);
  assert.equal(diplomaPorId("CPC").revogada, undefined);
  assert.equal(diplomaPorId("L8666").revogada, true);
});

test("referências ambíguas: não atribui artigo sem diploma e não confunde processo com artigo", () => {
  assert.deepEqual(extrairLegislacao("Conforme dispõe o art. 5º, não houve nulidade."), []);
  assert.deepEqual(extrairLegislacao("Nos termos do art. 33, § 4º, o pedido improcede."), []);
  // Conflito de Competência (CC 180.123) não é artigo do Código Civil
  assert.deepEqual(extrairLegislacao("Precedente: STJ, CC 180.123/SP, Rel. Min. Fulano."), []);
  // "Lei de Licitações" genérica sem número/adjetivo é ambígua entre 8.666 e 14.133
  assert.deepEqual(extrairLegislacao("Conforme o art. 24 da Lei de Licitações."), []);
  // Ano não vira número de artigo em "CPC 2015" ou "CPC 1973"
  assert.deepEqual(interpretarConsultaLegislacao("CPC 2015").refs, []);
  assert.deepEqual(interpretarConsultaLegislacao("CPC 1973").refs, []);
  assert.deepEqual(interpretarConsultaLegislacao("CC 2002").refs, []);
});

test("hierarquia e formatação: subdivisão expande até artigo principal e diploma", () => {
  assert.deepEqual(expandirHierarquia("L11343:33:P4"), ["L11343", "L11343:33", "L11343:33:P4"]);
  assert.deepEqual(expandirHierarquia("CP:155:P4:IV"), ["CP", "CP:155", "CP:155:P4", "CP:155:P4:IV"]);
  const chaves = chavesLegislacaoDoTexto("Aplicável a minorante do art. 33, § 4º, da Lei nº 11.343/06.");
  assert.ok(chaves.has("L11343"));
  assert.ok(chaves.has("L11343:33"));
  assert.ok(chaves.has("L11343:33:P4"));
  assert.equal(formatarLegislacao("CPP:226", { curto: true }), "Art. 226 do CPP");
  assert.equal(formatarLegislacao("L11343:33:P4", { curto: true }), "Art. 33, § 4º da Lei de Drogas");
  assert.equal(formatarLegislacao("CC:927:PU", { curto: true }), "Art. 927, parágrafo único do CC");
  assert.equal(formatarLegislacao("CF:5:LV", { curto: true }), "Art. 5º, LV da CF");
});

test("interpretação de consultas do usuário: formas compactas, completas e combinadas com texto livre", () => {
  assert.deepEqual(interpretarConsultaLegislacao("CPP 226"), {
    refs: [{ id: "CPP:226", diploma: "CPP", artigo: "226", paragrafo: "", inciso: "", alinea: "", rotulo: "Art. 226 do CPP" }],
    textoRestante: "",
  });
  assert.deepEqual(interpretarConsultaLegislacao("Art. 226 do CPP").refs.map((r) => r.id), ["CPP:226"]);
  assert.deepEqual(interpretarConsultaLegislacao("Lei Maria da Penha, art. 24-A").refs.map((r) => r.id), ["L11340:24-A"]);
  assert.deepEqual(interpretarConsultaLegislacao("CDC 14").refs.map((r) => r.id), ["CDC:14"]);
  const comb = interpretarConsultaLegislacao("Dano moral + CDC 14");
  assert.deepEqual(comb.refs.map((r) => r.id), ["CDC:14"]);
  assert.equal(comb.textoRestante, "Dano moral");

  const canon = interpretarConsultaLegislacao("L11343:33:P4 tráfico privilegiado");
  assert.deepEqual(canon.refs.map((r) => r.id), ["L11343:33:P4"]);
  assert.equal(canon.textoRestante, "tráfico privilegiado");
});

test("dicionário legislativo: cobre principais diplomas com links oficiais e autocomplete", () => {
  const esperados = ["CF", "CC", "CP", "CPC", "CPC1973", "CPP", "CDC", "CTN", "CTB", "CLT", "ECA", "LEP", "L11340", "L11343", "L9099", "L10826", "L8213", "L8429", "L8245", "L14133", "L8666"];
  for (const c of esperados) {
    const d = diplomaPorId(c);
    assert.ok(d && d.nome && d.url.startsWith("https://www.planalto.gov.br/"), `diploma ${c}`);
  }
  assert.equal(resolverDiploma("Lei 8.078/90"), "CDC");
  assert.equal(resolverDiploma("Lei Complementar 101/2000"), "LC101");
  assert.equal(resolverDiploma("Lei nº 12.345/2010"), "L12345");
  assert.equal(normalizarArtigo("24-a"), "24-A");
  assert.equal(normalizarParagrafo("quarto"), "P4");
  assert.equal(normalizarParagrafo("único"), "PU");
  assert.equal(normalizarInciso("lv"), "LV");
  assert.equal(normalizarAlinea('"a"'), "A");

  const cat = { diplomas: [{ codigo: "CPP", n: 20000, artigos: [{ id: "CPP:226", n: 4250 }, { id: "CPP:312", n: 12800 }] }] };
  const s1 = sugerirLegislacao("CPP 226", cat);
  assert.equal(s1[0].id, "CPP:226");
  assert.equal(s1[0].n, 4250);
  const s2 = sugerirLegislacao("licitações");
  assert.ok(s2.some((x) => x.id === "L14133") && s2.some((x) => x.id === "L8666"));
  assert.ok(DIPLOMAS.length >= 40);
});

test("interface legislativa: filtro com contagem, autocomplete e catálogo por legislação", async () => {
  const { htmlFiltros, nomeDe } = await import("../site/filtros.js");
  const { sugerir } = await import("../site/sugestoes.js");
  const { filtrarCatalogoLegislacao, htmlListaDiplomas, htmlDetalheArtigo, htmlEvolucaoAnual } = await import("../site/legislacao-catalogo.js");

  assert.equal(nomeDe("legislacao", "CPP:226"), "Art. 226 do CPP");
  const hFiltro = htmlFiltros(
    { t: [], filtros: { legislacao: ["CPP:226"] } },
    { legislacao: { "CPP:226": 42 }, resultado: {}, materia: {}, orgao: {}, relator: {}, classe: {} },
    [{ sigla: "STJ" }]
  );
  assert.match(hFiltro, /name="legislacao" value="CPP:226" checked/);
  assert.match(hFiltro, /Art\. 226 do CPP/);
  assert.match(hFiltro, /<small>42<\/small>/);

  const sug = sugerir("CPP 226", [], { diplomas: [{ codigo: "CPP", n: 100, artigos: [{ id: "CPP:226", n: 42 }] }] });
  assert.equal(sug.legislacao?.[0]?.id, "CPP:226");
  assert.equal(sug.legislacao?.[0]?.n, 42);

  const cat = {
    diplomas: [
      {
        codigo: "CPP", sigla: "CPP", nome: "Código de Processo Penal", lei: "Decreto-Lei nº 3.689/1941",
        url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del3689compilado.htm",
        redacao: "Redação compilada vigente.",
        n: 100, tribunais: { STJ: 60, TJSC: 40 }, anos: { "2024": 40, "2025": 60 },
        artigos: [
          { id: "CPP:226", rotulo: "Art. 226 do CPP", n: 42, tribunais: { STJ: 22, TJSC: 20 }, anos: { "2024": 18, "2025": 24 }, co: [{ id: "CPP:386", rotulo: "Art. 386 do CPP", n: 12 }] },
        ],
      },
    ],
  };
  assert.equal(filtrarCatalogoLegislacao(cat, "226").length, 1);
  assert.equal(filtrarCatalogoLegislacao(cat, "inexistente").length, 0);
  const arvore = htmlListaDiplomas(cat.diplomas);
  assert.match(arvore, /Código de Processo Penal/);
  assert.match(arvore, /data-leg-ref="CPP:226"/);
  const det = htmlDetalheArtigo(cat.diplomas[0].artigos[0], cat.diplomas[0], { tribunal: "STJ" });
  assert.match(det, /Texto oficial \(Planalto\)/);
  assert.match(det, /Art\. 386 do CPP/);
  assert.match(det, /leg=CPP%3A226&leg=CPP%3A386/);
  assert.match(htmlEvolucaoAnual({ "2024": 18, "2025": 24 }), /2025/);
});

test("autocomplete de artigo sem diploma ('Art. 155') e atalhos de celular ('p4', 'par 1')", () => {
  const cat = {
    diplomas: [
      { codigo: "CF", n: 50000, artigos: [{ id: "CF:155", n: 3200 }] },
      { codigo: "CP", n: 40000, artigos: [{ id: "CP:155", n: 18500 }] },
      { codigo: "CPP", n: 30000, artigos: [{ id: "CPP:155", n: 9400 }] },
    ],
  };
  const sArt = sugerirLegislacao("Art. 155", cat, 3);
  assert.deepEqual(sArt.map((x) => x.id), ["CP:155", "CPP:155", "CF:155"]);
  assert.equal(sArt[0].n, 18500);

  // Com subdivisão sem diploma: preserva § 4º, IV em cada diploma sugerido
  const sSub = sugerirLegislacao("Art. 155 §4 IV", cat, 2);
  assert.deepEqual(sSub.map((x) => x.id), ["CP:155:P4:IV", "CPP:155:P4:IV"]);

  // Sem catálogo carregado ainda: oferece fallback dos códigos principais
  const sFallback = sugerirLegislacao("Art. 155", null, 3);
  assert.equal(sFallback.length, 3);
  assert.equal(sFallback[0].id, "CP:155");

  // Atalhos rápidos de teclado no celular
  assert.deepEqual(interpretarConsultaLegislacao("CP 155 p4 IV").refs.map((r) => r.id), ["CP:155:P4:IV"]);
  assert.deepEqual(interpretarConsultaLegislacao("CP 155 par 1").refs.map((r) => r.id), ["CP:155:P1"]);
  assert.deepEqual(interpretarConsultaLegislacao("CDC 14 par unico").refs.map((r) => r.id), ["CDC:14:PU"]);
  // Não interfere em busca ambígua sem diploma (interpretarConsultaLegislacao continua rigoroso)
  assert.deepEqual(interpretarConsultaLegislacao("Art. 155").refs, []);
});


