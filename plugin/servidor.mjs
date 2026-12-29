// Servidor do plugin: recebe pedidos no padrão MCP (Claude, ChatGPT) em /mcp e mostra a mesma pesquisa em página simples em /pesquisa.
// Só leitura, sem login e sem guardar nada. Função pura de Request para Response: roda em qualquer hospedagem.
import { Consulta, Engano, textoDaPesquisa, textoDaComparacao, textoDoNumero, textoDoTema, textoDosTribunais, textoDosPendentes, textoDoDanoMoral, textoDosJuros } from "./consulta.mjs";
import { CONFIG, RESULTADOS } from "../site/config.js"; import { OFICIAL } from "../site/oficial.js"; import { esc } from "../site/formatar.js";

const VERSOES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"], LIMITE = 1e5;
export const INSTRUCOES = `Ementário: pesquisa pública e gratuita de acórdãos brasileiros dos últimos cinco anos (STF, STJ, TJSC, TRF4 e outros), com ementas oficiais.
Como usar:
1. Transforme o caso narrado em 2 a 5 termos jurídicos curtos. "O plano negou a cirurgia reparadora depois da bariátrica" vira: plano de saúde cirurgia reparadora bariátrica. Não mande a pergunta inteira, nome de pessoa, CPF nem número de documento.
2. Se a pessoa citou um tribunal, use só ele. Se não citou, deixe em branco.
3. Faça de 2 a 4 pesquisas com termos diferentes antes de concluir. Se vierem menos de 5 acórdãos, simplifique os termos.
4. Procure os dois lados: repita com resultado "aceitou" e "em_parte", e depois com "negou".
5. Se a pessoa disse a câmara ou o relator, use os filtros camara e relator; para ver se as câmaras divergem, use comparar_camaras.
6. Para saber se há repetitivo ou repercussão geral pendente ou suspendendo processos, use ver_pendentes. Para valores de dano moral ou taxa média de juros do Banco Central no TJSC, use consultar_dano_moral e consultar_juros.
7. Leia as ementas antes de dizer o entendimento. O placar é do recurso, não de quem ganhou: negar o recurso do plano de saúde é vitória do paciente.
8. Responda: o entendimento em uma ou duas frases; quantos acórdãos foram achados e lidos; as decisões contrárias e o que mudou o resultado; as citações copiadas como vieram, com o link oficial.
9. Cite só o que esta ferramenta devolveu. Nunca complete com julgado de memória. Se não achou, diga que não achou.
10. Avise que a base pode não ter todos os julgados e que o inteiro teor deve ser conferido antes de citar em peça.`;

const LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, texto = (description) => ({ type: "string", description });
const TRIBUNAIS = { type: "array", items: { type: "string" }, maxItems: 4, description: 'Siglas, até 4. Ex.: ["TJSC"]. Vazio: STF, STJ, TJSC e TRF4. Veja todos em listar_tribunais.' };
export const FERRAMENTAS = [
  { name: "pesquisar_jurisprudencia", title: "Pesquisar jurisprudência", annotations: LEITURA,
    description: "Procura acórdãos de tribunais brasileiros por assunto. Devolve o total, o placar dos recursos, súmulas ligadas ao assunto e 8 acórdãos por página, com ementa, citação pronta e link oficial. Use termos jurídicos curtos, não a pergunta inteira.",
    inputSchema: { type: "object", required: ["consulta"], additionalProperties: false, properties: {
      consulta: texto('De 2 a 5 termos jurídicos. Aceita aspas para expressão exata, - para excluir e OU em maiúsculas. Ex.: plano de saúde "cirurgia reparadora" bariátrica'),
      tribunais: TRIBUNAIS,
      resultado: { type: "array", items: { type: "string", enum: Object.keys(RESULTADOS) }, description: "Só recursos com este resultado." },
      materia: texto("Só esta matéria, com o nome que aparece em MATÉRIAS no resultado."),
      camara: texto("Só esta câmara ou turma, com o nome completo. Ex.: 1ª Câmara de Direito Civil"), relator: texto("Só este relator. Ex.: Yhon Tostes"),
      de: texto("Julgados a partir desta data, AAAA-MM-DD."), ate: texto("Julgados até esta data, AAAA-MM-DD."),
      ordem: { type: "string", enum: ["relevancia", "recentes"], description: "Padrão: relevancia." }, pagina: { type: "integer", minimum: 1, maximum: 50, description: "Página de 8 acórdãos. Padrão: 1." } } },
    fazer: async (c, x) => textoDaPesquisa(await c.pesquisar(x)) },
  { name: "comparar_camaras", title: "Comparar câmaras ou relatores", annotations: LEITURA, description: "Mostra, para um assunto, quantos recursos cada câmara, turma ou relator de um tribunal aceitou, aceitou em parte e negou. Use quando a pessoa disser em que câmara ou com que relator está o recurso, ou perguntar se as câmaras divergem.",
    inputSchema: { type: "object", required: ["consulta"], additionalProperties: false, properties: { consulta: texto("Assunto, em 2 a 5 termos jurídicos."), tribunal: texto("Uma sigla. Padrão: TJSC."), por: { type: "string", enum: ["camara", "relator"], description: "Padrão: camara." }, de: texto("A partir desta data, AAAA-MM-DD."), ate: texto("Até esta data, AAAA-MM-DD.") } }, fazer: async (c, x) => textoDaComparacao(await c.comparar(x)) },
  { name: "abrir_decisao", title: "Abrir decisão pelo número", annotations: LEITURA, description: "Mostra a ementa inteira de um acórdão pelo número do processo. Serve também para conferir se uma citação existe na base.",
    inputSchema: { type: "object", required: ["processo"], additionalProperties: false, properties: { processo: texto("Número completo. Ex.: 5014093-60.2026.8.24.0022 ou REsp 2160810"), tribunal: texto("Sigla, se souber.") } }, fazer: async (c, x) => textoDoNumero(await c.decisao(x)) },
  { name: "ver_tema", title: "Ver tema pronto", annotations: LEITURA, description: "Resumo pronto de assuntos frequentes: resposta curta, pontos com citações, números, súmulas, temas repetitivos e lei nova. Sem `tema`, lista todos.",
    inputSchema: { type: "object", additionalProperties: false, properties: { tema: texto("Código ou assunto. Ex.: alimentos-avoengos") } }, fazer: async (c, x) => textoDoTema(await c.tema(x)) },
  { name: "ver_pendentes", title: "Ver temas pendentes de julgamento", annotations: LEITURA, description: "Lista temas repetitivos e de repercussão geral ainda não julgados (ou sem tese publicada) no STJ, STF e TST, indicando quais suspendem processos.",
    inputSchema: { type: "object", additionalProperties: false, properties: { consulta: texto("Palavras-chave do assunto. Ex.: plano de saúde, revisão, FGTS"), tribunal: texto("Filtrar por tribunal: STJ, STF ou TST."), area: texto("Filtrar por área do direito. Ex.: Civil, Tributário, Trabalhista."), so_suspensos: { type: "boolean", description: "Se true, mostra apenas questões com ordem de suspensão de processos." } } }, fazer: async (c, x) => textoDosPendentes(await c.pendentes(x)) },
  { name: "consultar_dano_moral", title: "Consultar valores de dano moral no TJSC", annotations: LEITURA, description: "Consulta a distribuição real de valores de dano moral fixados pelo TJSC desde 2024 por assunto e por câmara, com faixa central, valor mais comum e exemplos com link oficial. Sem `assunto`, lista todos os assuntos.",
    inputSchema: { type: "object", additionalProperties: false, properties: { assunto: texto("Código ou nome do assunto. Ex.: voo, nome-negativado, plano-de-saude, erro-medico."), camara: texto("Filtrar por câmara do TJSC. Ex.: 1ª Câmara de Direito Civil."), valor: { type: "number", description: "Valor em reais para comparar com as decisões do TJSC. Ex.: 10000." } } }, fazer: async (c, x) => textoDoDanoMoral(await c.danoMoral(x)) },
  { name: "consultar_juros", title: "Consultar juros médios do Banco Central e TJSC", annotations: LEITURA, description: "Consulta a taxa média de juros do Banco Central por tipo de crédito e mês (AAAA-MM), compara com a taxa de um contrato e mostra como o TJSC decidiu em casos na mesma faixa. Sem `tipo`, lista os 21 tipos de crédito.",
    inputSchema: { type: "object", additionalProperties: false, properties: { tipo: texto("Código da série do BC ou nome do crédito. Ex.: empréstimo pessoal, veículo, 25464."), mes: texto("Mês da contratação no formato AAAA-MM. Padrão: último mês disponível."), taxa_mensal: { type: "number", description: "Taxa mensal do contrato em %. Ex.: 4.5." }, taxa_anual: { type: "number", description: "Taxa anual do contrato em %, usada se taxa_mensal não for informada." }, camara: texto("Filtrar decisões do TJSC por câmara.") } }, fazer: async (c, x) => textoDosJuros(await c.juros(x)) },
  { name: "listar_tribunais", title: "Ver tribunais da base", annotations: LEITURA, description: "Tribunais disponíveis, com quantidade, período e o que falta em cada um.",
    inputSchema: { type: "object", additionalProperties: false, properties: {} }, fazer: async (c) => textoDosTribunais(await c.tribunais()) },
];

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name", "X-Content-Type-Options": "nosniff" };
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const pagina = (titulo, corpo, status = 200) => new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(titulo)}</title><style>body{font:1.0625rem/1.6 system-ui,sans-serif;color:#0f2a2e;max-width:46rem;margin:0 auto;padding:1.25rem 1rem 3rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}a{color:#1c3fa8}</style></head><body>${corpo}</body></html>`,
  { status, headers: { ...CORS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=600", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } });
const erro = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export function criar(consulta = new Consulta(), espera = 45000) {
  const usar = async (nome, x) => {
    const f = FERRAMENTAS.find((y) => y.name === nome); if (!f) return null;
    let relogio; const demora = new Promise((_, nao) => { relogio = setTimeout(nao, espera, new Error("demorou demais")); });
    try { return { content: [{ type: "text", text: await Promise.race([f.fazer(consulta, x && typeof x === "object" ? x : {}), demora]) }] }; }
    catch (e) { if (!(e instanceof Engano)) console.error(nome, e.message); return { isError: true, content: [{ type: "text", text: e instanceof Engano ? e.message : "A base não respondeu agora. Tente de novo em instantes. Não responda de memória como se fosse resultado da pesquisa." }] }; }
    finally { clearTimeout(relogio); }
  };
  const atender = async (m) => {
    if (!m || typeof m !== "object" || m.jsonrpc !== "2.0" || typeof m.method !== "string") return m && "id" in m && ("result" in m || "error" in m) ? null : erro(m?.id, -32600, "Pedido inválido");
    if (m.id === undefined) return null; // aviso: não tem resposta
    const ok = (result) => ({ jsonrpc: "2.0", id: m.id, result });
    switch (m.method) {
      case "initialize": return ok({ protocolVersion: VERSOES.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSOES[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "ementario", title: CONFIG.nome, version: "1.1.0", websiteUrl: CONFIG.endereco }, instructions: INSTRUCOES });
      case "ping": return ok({});
      case "tools/list": return ok({ tools: FERRAMENTAS.map(({ fazer, ...f }) => f) });
      case "tools/call": { const r = await usar(m.params?.name, m.params?.arguments); return r ? ok(r) : erro(m.id, -32602, "Ferramenta desconhecida"); }
      default: return erro(m.id, -32601, `Método não atendido: ${m.method.slice(0, 60)}`);
    }
  };
  return async function responder(pedido) {
    const u = new URL(pedido.url), caminho = u.pathname.startsWith("/api") ? `/${u.searchParams.get("rota") ?? ""}` : u.pathname, rota = caminho.replace(/\/+$/, "") || "/"; // a hospedagem pode mandar o caminho em "rota"
    if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (rota === "/mcp") {
      if (pedido.method !== "POST") return new Response("Este endereço é para IAs, no padrão MCP.", { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8" } });
      const corpo = await pedido.text(); if (corpo.length > LIMITE) return json(erro(null, -32600, "Pedido grande demais"), 413);
      let m; try { m = JSON.parse(corpo); } catch { return json(erro(null, -32700, "JSON inválido"), 400); }
      if (Array.isArray(m)) { if (!m.length || m.length > 10) return json(erro(null, -32600, "Pedido inválido"), 400); const l = (await Promise.all(m.map(atender))).filter(Boolean); return l.length ? json(l) : new Response(null, { status: 202, headers: CORS }); }
      const r = await atender(m); return r ? json(r, r.error?.code === -32600 ? 400 : 200) : new Response(null, { status: 202, headers: CORS });
    }
    if (pedido.method !== "GET" && pedido.method !== "HEAD") return new Response(null, { status: 405, headers: CORS });
    if (rota === "/pesquisa") {
      const g = (k) => u.searchParams.get(k) ?? undefined;
      const r = await usar("pesquisar_jurisprudencia", { consulta: g("q"), tribunais: g("tribunal"), resultado: g("resultado"), materia: g("materia"), camara: g("camara"), relator: g("relator"), de: g("de"), ate: g("ate"), ordem: g("ordem"), pagina: g("pagina") });
      return pagina(`${g("q") ?? "Pesquisa"} | ${CONFIG.nome}`, `<h1>${CONFIG.nome}</h1><pre>${esc(r.content[0].text)}</pre>`, r.isError ? 400 : 200);
    }
    if (rota === "/") return pagina(`${CONFIG.nome} para IAs`, `<h1>${CONFIG.nome} para IAs</h1><p>Este endereço liga o <a href="${OFICIAL}">${CONFIG.nome}</a> ao Claude, ao ChatGPT, ao Antigravity e ao Gemini CLI. O endereço do conector é <b>${esc(u.origin)}/mcp</b>.</p><h2>Privacidade</h2><p>Recebemos só os termos que a IA pesquisa. Eles não são guardados por nós nem usados para outra coisa. Não há login nem cookie. A hospedagem pode registrar por pouco tempo dados técnicos do acesso. O que você escreve na conversa segue as regras da IA que você usa.</p><h2>Uso</h2><p>Ementas oficiais e públicas. A base pode não ter todos os julgados: confira no site do tribunal antes de citar. Contato: ${esc(CONFIG.contato)}.</p>`);
    return pagina("Não encontrado", `<h1>Não encontrado</h1><p><a href="${OFICIAL}">Ir para o ${CONFIG.nome}</a></p>`, 404);
  };
}
