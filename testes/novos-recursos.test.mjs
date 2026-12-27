import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";

import { palavrasNome, combinarFiltro, agruparCamaras, htmlComparacaoCamaras } from "../site/camaras.js";
import { htmlFiltros, filtrarListaOpcoes } from "../site/filtros.js";
import { exportarBackup, validarBackup, mesclarBackup, resumoImportacao, nomeArquivoBackup } from "../site/backup.js";
import { extrairTextoDocx, textoDoXmlWord } from "../site/nucleo/docx.js";
import { extrairJulgadosCitados, conferirJulgados } from "../site/conferir-citacoes.js";
import { docxRelatorio } from "../site/relatorio.js";
import { blocosMemoria } from "../site/textos_calculo.js";
import { pascoa, feriadosNacionais, calcularPrazo } from "../site/nucleo/prazos.js";
import { calcularRemicao, calcularProgressao, prazoPrescricaoAnos, calcularPrescricao } from "../site/nucleo/execucao-penal.js";
import { criar, FERRAMENTAS } from "../plugin/servidor.mjs";
import { Consulta } from "../plugin/consulta.mjs";

test("camaras: normaliza nomes, agrupa variações e renderiza barras clicáveis", () => {
  assert.deepEqual(palavrasNome("4ª Câmara de Direito Civil"), palavrasNome("Quarta Câmara de Direito Cível"));
  assert.equal(combinarFiltro("4ª Câmara de Direito Civil", "4a camara civel"), true);
  assert.equal(combinarFiltro("Des. Yhon Tostes", "tostes"), true);
  assert.equal(combinarFiltro("1ª Câmara Criminal", "civil"), false);

  const linhas = agruparCamaras(
    { orgao: { "1ª Câmara de Direito Civil": 10, "Primeira Câmara de Direito Civil": 2, "2ª Câmara de Direito Civil": 8 } },
    {
      aceitou: { orgao: { "1ª Câmara de Direito Civil": 3, "2ª Câmara de Direito Civil": 4 } },
      em_parte: { orgao: { "Primeira Câmara de Direito Civil": 1 } },
      negou: { orgao: { "1ª Câmara de Direito Civil": 7, "Primeira Câmara de Direito Civil": 1, "2ª Câmara de Direito Civil": 4 } },
    },
    "orgao"
  );
  assert.equal(linhas.length, 2);
  assert.equal(linhas[0].nome, "1ª Câmara de Direito Civil");
  assert.equal(linhas[0].n, 12);
  assert.equal(linhas[0].aceitou, 3);
  assert.equal(linhas[0].em_parte, 1);
  assert.equal(linhas[0].negou, 8);
  assert.deepEqual(linhas[0].nomes.sort(), ["1ª Câmara de Direito Civil", "Primeira Câmara de Direito Civil"]);

  const html = htmlComparacaoCamaras(linhas, { por: "orgao", tribunal: "TJSC", ativos: ["2ª Câmara de Direito Civil"] });
  assert.match(html, /data-camara-campo="orgao"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /não indica quem ganhou/);
});

test("filtros: inclui busca rápida quando há mais de 6 opções e filtra com normalização", () => {
  const facetas = {
    resultado: { negou: 5, aceitou: 3 },
    materia: {},
    orgao: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`${i + 1}ª Câmara de Direito Civil`, 10 - i])),
    relator: {},
    classe: {},
  };
  const html = htmlFiltros({ t: [], filtros: {} }, facetas, [{ sigla: "TJSC", nome: "TJSC" }]);
  assert.match(html, /data-filtro-busca="orgao"/);
  assert.doesNotMatch(html, /data-filtro-busca="resultado"/);

  const itens = ["1ª Câmara de Direito Civil", "4ª Câmara de Direito Civil", "2ª Câmara Criminal"].map((rotulo) => ({
    dataset: { rotulo },
    hidden: false,
  }));
  const vazio = { hidden: true };
  const detalheFake = { querySelectorAll: () => itens, querySelector: () => vazio };
  assert.equal(filtrarListaOpcoes(detalheFake, "4a camara civel"), 1);
  assert.equal(itens[1].hidden, false);
  assert.equal(itens[0].hidden, true);
  assert.equal(vazio.hidden, true);
  assert.equal(filtrarListaOpcoes(detalheFake, "inexistente"), 0);
  assert.equal(vazio.hidden, false);
});

test("backup: exporta, valida e mescla cadernos e decisões sem perder dados existentes", () => {
  const c1 = { id: "col-1", nome: "Família", objetivo: "Ação de guarda", pesquisas: [{ id: "p1", q: "guarda compartilhada", t: ["TJSC"], filtros: {}, ordem: "relevancia", total: 10, escopo: ["TJSC"], quando: "2026-12-27T10:00:00.000Z" }] };
  const c2 = { id: "col-2", nome: "Consumidor", pesquisas: [] };
  const d1 = { uid: "TJSC-1", tribunal: "TJSC", processo: "Apelação 1", ementa: "EMENTA 1. Guarda compartilhada.", colecao: "col-1", nota: "Nota original", trechos: [{ id: "t1", texto: "Guarda compartilhada.", cor: "amarelo", inicio: 10, fim: 31 }] };
  const d2 = { uid: "STJ-2", tribunal: "STJ", processo: "REsp 2", ementa: "EMENTA 2. Dano moral.", colecao: "col-2" };

  const bUnico = exportarBackup({ filtro: "col-1", colecoes: [c1, c2], docs: [d1, d2], agora: new Date("2026-12-27T12:00:00Z") });
  assert.equal(bUnico.escopo, "caderno");
  assert.equal(bUnico.colecoes.length, 1);
  assert.equal(bUnico.decisoes.length, 1);
  assert.equal(nomeArquivoBackup("Direito de Família"), "ementario-direito-de-fam-lia.json");

  assert.ok(validarBackup("não é json").erro);
  assert.ok(validarBackup({ formato: "outro", versao: 1 }).erro);

  // Importar backup com caderno de mesmo nome (ID diferente), 1 decisão nova e 1 repetida com novo destaque
  const entr = {
    formato: "ementario-pasta",
    versao: 1,
    colecoes: [{ id: "col-externo", nome: "família", objetivo: "Outro objetivo", pesquisas: [{ id: "p2", q: "alimentos", t: ["STJ"], filtros: {}, ordem: "recentes", total: 5, escopo: ["STJ"], quando: "2026-12-27T11:00:00.000Z" }] }],
    decisoes: [
      { ...d1, nota: "Tentativa de sobrescrever", colecao: "col-externo", trechos: [{ id: "t2", texto: "EMENTA 1.", cor: "verde", inicio: 0, fim: 9 }] },
      { uid: "STJ-3", tribunal: "STJ", processo: "REsp 3", ementa: "EMENTA 3.", colecao: "col-externo" },
    ],
  };
  const merged = mesclarBackup(entr, { colecoes: [c1], decisoes: [d1] });
  assert.equal(merged.colecoes.length, 1);
  assert.equal(merged.colecoes[0].objetivo, "Ação de guarda"); // preservado
  assert.equal(merged.colecoes[0].pesquisas.length, 2);
  assert.equal(merged.decisoes.length, 2);
  assert.equal(merged.decisoes[0].nota, "Nota original"); // não sobrescreve nota existente
  assert.equal(merged.decisoes[0].trechos.length, 2); // mesclou destaque novo
  assert.equal(merged.decisoes[1].colecao, "col-1"); // remapeou col-externo -> col-1
  assert.match(resumoImportacao(merged.resumo), /1 decisão nova, 1 decisão atualizada, 1 consulta nova/);
});

test("docx: lê arquivos .docx sem compressão (stored) e comprimidos (deflate)", async () => {
  // 1) Stored (gerado pelo próprio relatorio.js)
  const storedBytes = docxRelatorio([{ tipo: "h1", texto: "Petição Inicial" }, { tipo: "p", texto: "Trata-se de ação de indenização & tutela." }]);
  const textoStored = await extrairTextoDocx(storedBytes);
  assert.match(textoStored, /Petição Inicial/);
  assert.match(textoStored, /indenização & tutela\./);

  // 2) Deflated (gerado por Python zipfile.ZIP_DEFLATED, padrão do Word/LibreOffice)
  const deflated = execFileSync("python3", ["-c", `import io, sys, zipfile
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>DOS FATOS</w:t></w:r></w:p><w:p><w:r><w:t>Conforme REsp 2.160.810/SC.</w:t></w:r></w:p></w:body></w:document>')
sys.stdout.buffer.write(buf.getvalue())`]);
  const textoDeflated = await extrairTextoDocx(new Uint8Array(deflated));
  assert.equal(textoDeflated, "DOS FATOS\n\nConforme REsp 2.160.810/SC.");
  assert.equal(textoDoXmlWord("<w:p><w:r><w:t>A &amp; B</w:t></w:r></w:p>"), "A & B");
});

test("conferir citações: extrai processos CNJ e recursos superiores e classifica corretamente", async () => {
  const texto = `
    Conforme precedente do TJSC (Apelação 5014093-60.2026.8.24.0022), do TJSP (1002345-12.2025.8.26.0100)
    e do STJ no REsp 2.160.810/SC e no AgInt nos EDcl no AREsp 1.999.000/PR.
    Repete o mesmo processo 5014093-60.2026.8.24.0022 para testar deduplicação.
  `;
  const citados = extrairJulgadosCitados(texto, ["STJ", "TJSC", "TRF4"]);
  assert.equal(citados.length, 4);
  assert.equal(citados[0].numero, "50140936020268240022");
  assert.equal(citados[0].tribunal, "TJSC");
  assert.equal(citados[1].tribunal, ""); // TJSP fora da base
  assert.equal(citados[2].tribunal, "STJ");

  const buscadorFake = {
    async buscar(q) {
      if (q === "50140936020268240022") {
        return { pagina: async () => [{ uid: "TJSC-1", tribunal: "TJSC", processo: "Apelação 5014093-60.2026.8.24.0022", ementa: "Ementa ok", resultado: "negou" }] };
      }
      return { pagina: async () => [] };
    },
  };
  const res = await conferirJulgados(citados, {
    buscador: buscadorFake,
    cobertura: { tribunais: [{ sigla: "STJ" }, { sigla: "TJSC" }] },
  });
  assert.equal(res[0].situacao, "encontrado");
  assert.equal(res[1].situacao, "fora_da_base");
  assert.equal(res[2].situacao, "nao_encontrado");
});

test("exportação .docx das calculadoras gera pacote OOXML válido", () => {
  const zip = docxRelatorio(blocosMemoria("MEMÓRIA DE CÁLCULO\nData: 27/12/2026\nTOTAL: R$ 10.000,00", "Memória de cálculo — Teste"));
  execFileSync("python3", ["-c", `import zipfile, io, sys, xml.etree.ElementTree as ET
z = zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert z.testzip() is None
for n in z.namelist(): ET.fromstring(z.read(n))
assert 'R$ 10.000,00' in z.read('word/document.xml').decode()`], { input: zip });
});

test("prazos processuais: Páscoa, feriados nacionais, recesso forense, dobro e CPP corrido", () => {
  assert.equal(pascoa(2024), "2024-03-31");
  assert.equal(pascoa(2025), "2025-04-20");
  assert.equal(pascoa(2026), "2026-04-05");
  assert.ok(feriadosNacionais(2026).has("2026-11-20")); // Consciência Negra
  assert.ok(!feriadosNacionais(2023).has("2023-11-20"));

  // CPC 5 dias úteis a partir de segunda 2026-03-02 -> inicia terça 03, termina segunda 09/03
  const cpc = calcularPrazo({ dataBase: "2026-03-02", dias: 5, rito: "cpc" });
  assert.equal(cpc.inicio, "2026-03-03");
  assert.equal(cpc.vencimento, "2026-03-09");

  // CPC atravessando recesso forense (20/12 a 20/01): intimação 17/12/2026 (qui), 5 dias úteis:
  // dia 1 = 18/12 (sex), recesso 20/12..20/01, dia 2 = 21/01/2027 (qui), dia 3 = 22/01 (sex), dia 4 = 25/01 (seg), dia 5 = 26/01/2027 (ter)
  const rec = calcularPrazo({ dataBase: "2026-12-17", dias: 5, rito: "cpc" });
  assert.equal(rec.inicio, "2026-12-18");
  assert.equal(rec.vencimento, "2027-01-26");

  // Prazo em dobro + feriado local
  const dobro = calcularPrazo({ dataBase: "2026-03-02", dias: 5, rito: "cpc", dobro: true, suspensoes: [{ data: "2026-03-05", motivo: "Feriado local" }] });
  assert.equal(dobro.totalDias, 10);
  assert.equal(dobro.vencimento, "2026-03-17");

  // CPP 5 dias corridos a partir de terça 2026-03-03 -> inicia quarta 04, 5º dia é domingo 08 -> prorroga para segunda 09/03
  const cpp = calcularPrazo({ dataBase: "2026-03-03", dias: 5, rito: "cpp" });
  assert.equal(cpp.inicio, "2026-03-04");
  assert.equal(cpp.prorrogado, true);
  assert.equal(cpp.vencimento, "2026-03-09");
});

test("execução penal e prescrição: frações LEP, remição e tabela do art. 109 do CP", () => {
  const rem = calcularRemicao({ diasTrabalho: 31, horasEstudo: 36, concluiuCiclo: true, livros: 2 });
  assert.equal(rem.trabalho, 10);
  assert.equal(rem.estudo, 3);
  assert.equal(rem.bonusCiclo, 1);
  assert.equal(rem.leitura, 8);
  assert.equal(rem.total, 22);

  const prog = calcularProgressao({ anos: 5, fracaoId: "16", dataBase: "2026-01-01", detracaoDias: 30, diasTrabalho: 30 });
  assert.equal(prog.penaDias, 1825);
  assert.equal(prog.exigidoDias, 292); // ceil(1825 * 0.16) = 292
  assert.equal(prog.cumpridoAntes, 40); // 30 detração + 10 remição
  assert.equal(prog.faltamDias, 252);
  assert.equal(prog.dataProvavel, "2026-09-09");

  assert.equal(prazoPrescricaoAnos(365 * 13), 20);
  assert.equal(prazoPrescricaoAnos(365 * 10), 16);
  assert.equal(prazoPrescricaoAnos(365 * 6), 12);
  assert.equal(prazoPrescricaoAnos(365 * 3), 8);
  assert.equal(prazoPrescricaoAnos(365 * 2), 4);
  assert.equal(prazoPrescricaoAnos(180), 3);
  assert.equal(prazoPrescricaoAnos(180, { anterior2010: true }), 2);

  // Pena 4 anos -> 8 anos; com redução pela metade (art. 115) -> 4 anos; marco 2022-05-10 -> vence 2026-05-09 (art. 10 CP)
  const presc = calcularPrescricao({ anos: 4, dataMarco: "2022-05-10", reduzirMetade: true, hojeIso: "2026-12-27" });
  assert.equal(presc.prazoTexto, "4 anos");
  assert.equal(presc.dataLimite, "2026-05-09");
  assert.equal(presc.prescrito, true);
});

test("MCP: novas ferramentas ver_pendentes, consultar_dano_moral e consultar_juros funcionam corretamente", async () => {
  const c = new Consulta({
    fonte: {
      json: async (n) => ({
        "entendimentos/a-decidir.json": {
          em: { STJ: "2026-12-26", STF: "2026-12-26", TST: "2026-12-26" },
          itens: [
            { t: "STJ", nome: "Tema 1399", area: "Saúde", suspende: "todos", desde: "2026-06-01", questao: "Cobertura de terapia pelo plano de saúde.", temas: [], link: "https://stj.exemplo/1399" },
            { t: "STF", nome: "Tema 1400", area: "Tributário", suspende: "nenhum", questao: "Incidência de ICMS.", temas: [], link: "https://stf.exemplo/1400" },
          ],
        },
      })[n],
    },
  });
  const responder = criar(c);
  const chamar = async (name, args) => (await (await responder(new Request("https://x/mcp", {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
  }))).json()).result;

  const pend = (await chamar("ver_pendentes", { consulta: "plano de saúde", so_suspensos: true })).content[0].text;
  assert.match(pend, /Tema 1399/);
  assert.match(pend, /suspende processos em todo o país/);
  assert.doesNotMatch(pend, /Tema 1400/);

  const dmLista = (await chamar("consultar_dano_moral", {})).content[0].text;
  assert.match(dmLista, /nome-negativado/);
  const dmVoo = (await chamar("consultar_dano_moral", { assunto: "voo", valor: 10000 })).content[0].text;
  assert.match(dmVoo, /Voo atrasado/);
  assert.match(dmVoo, /Comparação com R\$/);

  const jurosLista = (await chamar("consultar_juros", {})).content[0].text;
  assert.match(jurosLista, /25464/);
  const jurosComp = (await chamar("consultar_juros", { tipo: "25464", mes: "2025-06", taxa_mensal: 8 })).content[0].text;
  assert.match(jurosComp, /Média do Banco Central:/);
  assert.match(jurosComp, /COMO O TJSC DECIDIU/);
});

test("skill do Antigravity e Service Worker estão completos e coerentes", () => {
  const skill = fs.readFileSync(".agents/skills/pesquisar-jurisprudencia/SKILL.md", "utf8");
  assert.match(skill, /^---\nname: pesquisar-jurisprudencia\ndescription: .{50,}/);
  for (const f of FERRAMENTAS) assert.ok(skill.includes(f.name), `skill Antigravity sem ${f.name}`);
  const cli = fs.readFileSync(".agents/skills/pesquisar-jurisprudencia/scripts/consultar.mjs", "utf8");
  assert.match(cli, /ementario-mu\.vercel\.app\/mcp/);

  const sw = fs.readFileSync("site/sw.js", "utf8");
  assert.match(sw, /req\.headers\.has\("range"\)/);
  assert.match(sw, /\/dados\//);
  const lista = [...sw.matchAll(/^\s+"([^"]+)",$/gm)].map((m) => m[1]).filter((x) => x !== "./");
  assert.ok(lista.length > 20);
  for (const f of lista) assert.ok(fs.existsSync(`site/${f}`), `sw.js referencia arquivo inexistente: ${f}`);
});

test("tamanho do texto global: cor.js aplica preferência cedo e oferece botão Aa no site todo", () => {
  const cor = fs.readFileSync("site/cor.js", "utf8");
  assert.match(cor, /ementario\.leitura-v1/);
  assert.match(cor, /leitura-topo/);
  assert.match(cor, /data-preferencias-leitura/);
  const css = fs.readFileSync("site/estilo.css", "utf8");
  assert.match(css, /:root\[data-leitura-tamanho=grande\]\s*\{\s*font-size:\s*112\.5%/);
  assert.match(css, /:root\[data-leitura-tamanho=extra\]\s*\{\s*font-size:\s*125%/);
  assert.match(css, /\.leitura-topo\s*\{/);
});

test("súmulas, teses e enunciados: monta catálogo unificado, busca por número e texto, oculta canceladas e gera links", async () => {
  const { montarCatalogo, filtrarCatalogo, destacarTexto, consultaParaAcordaos } = await import("../site/nucleo/sumulas.js");
  const { montarEnunciados } = await import("../indexador/paginas.mjs");
  const cjf = JSON.parse(fs.readFileSync("coleta/enunciados_cjf.json", "utf8"));
  const outras = JSON.parse(fs.readFileSync("coleta/orientacoes.json", "utf8"));
  const enunciados = montarEnunciados(cjf, outras);
  assert.ok(enunciados.itens.some((x) => x.origem === "CJF"));
  assert.ok(enunciados.itens.some((x) => x.origem === "Outras"));

  const itens = montarCatalogo({
    stj: {
      sumulas: [
        { numero: 385, texto: "Da anotação irregular em cadastro de proteção ao crédito, não cabe indenização por dano moral, quando preexistente legítima inscrição.", julgado: "2009-04-27", cancelada: false, link: "https://stj/385" },
        { numero: 120, texto: "Cancelada.", julgado: "1994-12-01", cancelada: true, link: "https://stj/120" },
      ],
      temas: [
        { tipo: "Tema", numero: 1069, questao: "Cirurgia reparadora pós-bariátrica", tese: "É de cobertura obrigatória pelos planos de saúde a cirurgia plástica de caráter reparador.", julgado: "2023-09-13", link: "https://stj/1069" },
      ],
    },
    stf: {
      itens: [
        { tipo: "SV", numero: 14, questao: "", tese: "É direito do defensor acesso amplo aos elementos de prova.", link: "https://stf/sv14" },
      ],
    },
    tst: {
      itens: [
        { tipo: "SUM", numero: 244, titulo: "GESTANTE", tese: "O desconhecimento do estado gravídico não afasta o direito.", cancelada: false, link: "https://tst/244" },
        { tipo: "OJ1", numero: 394, titulo: "RSR", tese: "A majoração do repouso semanal remunerado.", cancelada: false, link: "https://tst/oj394" },
      ],
    },
    enunciados,
  });

  // Cancelada fica oculta por padrão, mas aparece quando buscada exatamente pelo número ou com incluirCanceladas
  assert.ok(!filtrarCatalogo(itens, {}).some((x) => x.id === "STJ-SUM-120"));
  assert.ok(filtrarCatalogo(itens, { incluirCanceladas: true }).some((x) => x.id === "STJ-SUM-120"));
  assert.equal(filtrarCatalogo(itens, { texto: "Súmula 120 STJ" })[0].id, "STJ-SUM-120");

  // Busca exata por número sobe o verbete certo para primeiro
  assert.equal(filtrarCatalogo(itens, { texto: "súmula 385" })[0].id, "STJ-SUM-385");
  assert.equal(filtrarCatalogo(itens, { texto: "sv 14" })[0].id, "STF-SV-14");
  assert.equal(filtrarCatalogo(itens, { texto: "tema 1069" })[0].id, "STJ-Tema-1069");
  assert.equal(filtrarCatalogo(itens, { texto: "oj 394" })[0].id, "TST-OJ1-394");

  // Busca por palavras sem acento e filtro por origem/tipo
  assert.equal(filtrarCatalogo(itens, { texto: "cirurgia bariatrica", origem: "STJ", tipo: "tema" })[0].id, "STJ-Tema-1069");
  assert.equal(destacarTexto("Dano moral <teste>", "moral"), "Dano <mark>moral</mark> &lt;teste&gt;");
  assert.match(consultaParaAcordaos(itens.find((x) => x.id === "TST-SUM-244")), /q=S%C3%BAmula\+244\+TST&t=TST/);
});
