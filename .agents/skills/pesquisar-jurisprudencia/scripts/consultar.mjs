#!/usr/bin/env node
// Cliente leve de linha de comando para consultar o Ementário pelo endpoint MCP (ou localmente se disponível).
// Uso: node consultar.mjs <ferramenta> '<json-de-argumentos>'
// Exemplo: node consultar.mjs pesquisar_jurisprudencia '{"consulta":"plano de saúde cirurgia reparadora","tribunais":["TJSC"]}'

const ENDPOINT = process.env.EMENTARIO_MCP_URL || "https://ementario-mu.vercel.app/mcp";
const [,, ferramenta, argsBruto = "{}"] = process.argv;

if (!ferramenta || ferramenta === "--help" || ferramenta === "-h") {
  console.log(`Uso: node consultar.mjs <ferramenta> '<json>'
Ferramentas:
  pesquisar_jurisprudencia  {"consulta":"...","tribunais":["TJSC"],"resultado":["negou"]}
  comparar_camaras          {"consulta":"...","tribunal":"TJSC","por":"camara"}
  abrir_decisao             {"processo":"5014093-60.2026.8.24.0022"}
  ver_tema                  {"tema":"alimentos-avoengos"}
  ver_pendentes             {"consulta":"plano de saúde","so_suspensos":true}
  consultar_dano_moral      {"assunto":"voo","valor":10000}
  consultar_juros           {"tipo":"empréstimo pessoal","mes":"2025-06","taxa_mensal":6.5}
  listar_tribunais          {}`);
  process.exit(0);
}

let args;
try {
  args = JSON.parse(argsBruto);
} catch {
  console.error("Erro: o segundo argumento precisa ser um JSON válido.");
  process.exit(1);
}

const resposta = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: ferramenta, arguments: args },
  }),
});

if (!resposta.ok) {
  console.error(`Erro HTTP ${resposta.status} ao consultar ${ENDPOINT}`);
  process.exit(1);
}

const corpo = await resposta.json();
if (corpo.error) {
  console.error(`Erro MCP (${corpo.error.code}): ${corpo.error.message}`);
  process.exit(1);
}

const texto = (corpo.result?.content ?? []).map((c) => c.text ?? "").join("\n");
console.log(texto);
if (corpo.result?.isError) process.exit(2);
