// Normalização, dicionário e extração de referências legislativas brasileiras.
// O MESMO código roda no indexador (Node) e no navegador (busca, filtros, leitor e catálogo).
import { semAcento } from "./texto.js";

// Catálogo expansível das principais normas brasileiras.
// `url` aponta para o texto oficial no Portal da Legislação (Planalto).
// `redacao` diferencia normas vigentes de versões revogadas ou amplamente alteradas.
export const DIPLOMAS = [
  { codigo: "CF", sigla: "CF", nome: "Constituição Federal", lei: "Constituição Federal de 1988", ano: 1988,
    url: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm",
    redacao: "Redação compilada vigente (emendas constitucionais podem ter alterado dispositivos ao longo do tempo).",
    aliases: ["CF", "CF/88", "CF/1988", "CRFB", "CRFB/88", "CRFB/1988", "CR/88", "Constituição Federal", "Constituição da República", "Constituição da República Federativa do Brasil", "Constituição", "Carta Magna", "Lei Maior"] },
  { codigo: "CC", sigla: "CC", nome: "Código Civil", lei: "Lei nº 10.406/2002", numeroLei: "10406", ano: 2002,
    url: "https://www.planalto.gov.br/ccivil_03/leis/2002/l10406compilada.htm",
    redacao: "Código Civil de 2002 (vigente). Distinto do Código Civil de 1916 (CC1916).",
    aliases: ["CC", "CC/02", "CC/2002", "CCB", "Código Civil", "Código Civil de 2002", "Código Civil Brasileiro", "Novo Código Civil"] },
  { codigo: "CC1916", sigla: "CC/1916", nome: "Código Civil de 1916", lei: "Lei nº 3.071/1916", numeroLei: "3071", ano: 1916, revogada: true,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l3071.htm",
    redacao: "Redação anterior revogada pela Lei nº 10.406/2002 (CC/2002).",
    aliases: ["CC/1916", "CC/16", "CC1916", "CC de 1916", "Código Civil de 1916", "Antigo Código Civil", "Código Civil anterior"] },
  { codigo: "CP", sigla: "CP", nome: "Código Penal", lei: "Decreto-Lei nº 2.848/1940", numeroDL: "2848", ano: 1940,
    url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm",
    redacao: "Redação compilada vigente (diversos tipos penais e penas sofreram reformas posteriores).",
    aliases: ["CP", "CPB", "Código Penal", "Código Penal Brasileiro"] },
  { codigo: "CPC", sigla: "CPC", nome: "Código de Processo Civil", lei: "Lei nº 13.105/2015", numeroLei: "13105", ano: 2015,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13105.htm",
    redacao: "CPC de 2015 (vigente). Diferenciado do CPC de 1973 (CPC1973).",
    aliases: ["CPC", "CPC/15", "CPC/2015", "NCPC", "Novo CPC", "Código de Processo Civil", "Novo Código de Processo Civil", "Código de Processo Civil de 2015"] },
  { codigo: "CPC1973", sigla: "CPC/1973", nome: "Código de Processo Civil de 1973", lei: "Lei nº 5.869/1973", numeroLei: "5869", ano: 1973, revogada: true,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l5869.htm",
    redacao: "Redação anterior revogada pela Lei nº 13.105/2015 (CPC/2015).",
    aliases: ["CPC/73", "CPC/1973", "CPC1973", "CPC de 1973", "CPC de 73", "Antigo CPC", "CPC anterior", "Código de Processo Civil de 1973", "Antigo Código de Processo Civil"] },
  { codigo: "CPP", sigla: "CPP", nome: "Código de Processo Penal", lei: "Decreto-Lei nº 3.689/1941", numeroDL: "3689", ano: 1941,
    url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del3689compilado.htm",
    redacao: "Redação compilada vigente (inclui alterações como o Pacote Anticrime — Lei nº 13.964/2019).",
    aliases: ["CPP", "Código de Processo Penal"] },
  { codigo: "CDC", sigla: "CDC", nome: "Código de Defesa do Consumidor", lei: "Lei nº 8.078/1990", numeroLei: "8078", ano: 1990,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm",
    redacao: "Redação compilada vigente (inclui alterações da Lei do Superendividamento — Lei nº 14.181/2021).",
    aliases: ["CDC", "Código de Defesa do Consumidor", "Código do Consumidor"] },
  { codigo: "CTN", sigla: "CTN", nome: "Código Tributário Nacional", lei: "Lei nº 5.172/1966", numeroLei: "5172", ano: 1966,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["CTN", "Código Tributário Nacional"] },
  { codigo: "CTB", sigla: "CTB", nome: "Código de Trânsito Brasileiro", lei: "Lei nº 9.503/1997", numeroLei: "9503", ano: 1997,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9503compilado.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["CTB", "Código de Trânsito Brasileiro", "Código de Trânsito"] },
  { codigo: "CLT", sigla: "CLT", nome: "Consolidação das Leis do Trabalho", lei: "Decreto-Lei nº 5.452/1943", numeroDL: "5452", ano: 1943,
    url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm",
    redacao: "Redação compilada vigente (inclui alterações da Reforma Trabalhista — Lei nº 13.467/2017).",
    aliases: ["CLT", "Consolidação das Leis do Trabalho"] },
  { codigo: "ECA", sigla: "ECA", nome: "Estatuto da Criança e do Adolescente", lei: "Lei nº 8.069/1990", numeroLei: "8069", ano: 1990,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8069.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["ECA", "Estatuto da Criança e do Adolescente"] },
  { codigo: "LEP", sigla: "LEP", nome: "Lei de Execução Penal", lei: "Lei nº 7.210/1984", numeroLei: "7210", ano: 1984,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l7210.htm",
    redacao: "Redação compilada vigente (inclui reformas da Lei nº 13.964/2019 e da Lei nº 14.843/2024).",
    aliases: ["LEP", "Lei de Execução Penal", "Lei de Execuções Penais"] },
  { codigo: "L11340", sigla: "Lei Maria da Penha", nome: "Lei Maria da Penha", lei: "Lei nº 11.340/2006", numeroLei: "11340", ano: 2006,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2006/lei/l11340.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei Maria da Penha", "Maria da Penha", "LMP"] },
  { codigo: "L11343", sigla: "Lei de Drogas", nome: "Lei de Drogas", lei: "Lei nº 11.343/2006", numeroLei: "11343", ano: 2006,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2006/lei/l11343.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei de Drogas", "Lei Antidrogas", "Lei de Tóxicos", "Lei de Entorpecentes"] },
  { codigo: "L9099", sigla: "Lei 9.099/1995", nome: "Lei dos Juizados Especiais", lei: "Lei nº 9.099/1995", numeroLei: "9099", ano: 1995,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9099.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei dos Juizados Especiais", "Lei dos Juizados Especiais Cíveis e Criminais", "LJE"] },
  { codigo: "L10826", sigla: "Estatuto do Desarmamento", nome: "Estatuto do Desarmamento", lei: "Lei nº 10.826/2003", numeroLei: "10826", ano: 2003,
    url: "https://www.planalto.gov.br/ccivil_03/leis/2003/l10.826.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Estatuto do Desarmamento", "Lei de Armas"] },
  { codigo: "L8213", sigla: "Lei 8.213/1991", nome: "Lei de Benefícios da Previdência Social", lei: "Lei nº 8.213/1991", numeroLei: "8213", ano: 1991,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8213cons.htm",
    redacao: "Redação compilada vigente (sucessivas reformas previdenciárias alteraram requisitos e cálculos).",
    aliases: ["Lei de Benefícios da Previdência Social", "Lei de Benefícios Previdenciários", "Lei de Benefícios", "LBPS", "PBPS"] },
  { codigo: "L8429", sigla: "Lei de Improbidade", nome: "Lei de Improbidade Administrativa", lei: "Lei nº 8.429/1992", numeroLei: "8429", ano: 1992,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8429.htm",
    redacao: "Redação vigente amplamente reformada pela Lei nº 14.230/2021; acórdãos anteriores podem aplicar a redação original.",
    aliases: ["Lei de Improbidade Administrativa", "Lei de Improbidade", "LIA"] },
  { codigo: "L8245", sigla: "Lei do Inquilinato", nome: "Lei do Inquilinato", lei: "Lei nº 8.245/1991", numeroLei: "8245", ano: 1991,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8245.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei do Inquilinato", "Lei de Locações", "Lei das Locações"] },
  { codigo: "L14133", sigla: "Lei 14.133/2021", nome: "Nova Lei de Licitações e Contratos Administrativos", lei: "Lei nº 14.133/2021", numeroLei: "14133", ano: 2021,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/l14133.htm",
    redacao: "Redação vigente. Substituiu a Lei nº 8.666/1993.",
    aliases: ["Nova Lei de Licitações", "Nova Lei de Licitações e Contratos", "NLLC", "NLLCA"] },
  { codigo: "L8666", sigla: "Lei 8.666/1993", nome: "Lei de Licitações anterior (1993)", lei: "Lei nº 8.666/1993", numeroLei: "8666", ano: 1993, revogada: true,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8666cons.htm",
    redacao: "Redação anterior revogada pela Lei nº 14.133/2021 (ainda aplicada a contratos e certames anteriores).",
    aliases: ["Antiga Lei de Licitações", "Lei de Licitações de 1993", "Lei de Licitações anterior"] },
  { codigo: "L8009", sigla: "Lei 8.009/1990", nome: "Lei do Bem de Família", lei: "Lei nº 8.009/1990", numeroLei: "8009", ano: 1990,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8009.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei do Bem de Família", "Lei da Impenhorabilidade do Bem de Família"] },
  { codigo: "L8742", sigla: "LOAS", nome: "Lei Orgânica da Assistência Social", lei: "Lei nº 8.742/1993", numeroLei: "8742", ano: 1993,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8742.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LOAS", "Lei Orgânica da Assistência Social"] },
  { codigo: "L9656", sigla: "Lei 9.656/1998", nome: "Lei dos Planos de Saúde", lei: "Lei nº 9.656/1998", numeroLei: "9656", ano: 1998,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9656.htm",
    redacao: "Redação compilada vigente (alterada pela Lei nº 14.454/2022 quanto ao rol da ANS).",
    aliases: ["Lei dos Planos de Saúde", "Lei de Planos de Saúde"] },
  { codigo: "L11101", sigla: "Lei 11.101/2005", nome: "Lei de Recuperação Judicial e Falências", lei: "Lei nº 11.101/2005", numeroLei: "11101", ano: 2005,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2005/lei/l11101.htm",
    redacao: "Redação compilada vigente (reformada pela Lei nº 14.112/2020).",
    aliases: ["Lei de Falências", "Lei de Recuperação Judicial", "Lei de Recuperação Judicial e Falências", "LREF", "LRF"] },
  { codigo: "L8072", sigla: "Lei 8.072/1990", nome: "Lei dos Crimes Hediondos", lei: "Lei nº 8.072/1990", numeroLei: "8072", ano: 1990,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8072.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei dos Crimes Hediondos", "Lei de Crimes Hediondos"] },
  { codigo: "L6830", sigla: "LEF", nome: "Lei de Execuções Fiscais", lei: "Lei nº 6.830/1980", numeroLei: "6830", ano: 1980,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l6830.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LEF", "Lei de Execuções Fiscais", "Lei de Execução Fiscal"] },
  { codigo: "L12016", sigla: "Lei 12.016/2009", nome: "Lei do Mandado de Segurança", lei: "Lei nº 12.016/2009", numeroLei: "12016", ano: 2009,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l12016.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LMS", "Lei do Mandado de Segurança"] },
  { codigo: "L7347", sigla: "LACP", nome: "Lei da Ação Civil Pública", lei: "Lei nº 7.347/1985", numeroLei: "7347", ano: 1985,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l7347orig.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LACP", "Lei da Ação Civil Pública", "Lei de Ação Civil Pública"] },
  { codigo: "L9605", sigla: "Lei 9.605/1998", nome: "Lei de Crimes Ambientais", lei: "Lei nº 9.605/1998", numeroLei: "9605", ano: 1998,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9605.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LCA", "Lei de Crimes Ambientais", "Lei dos Crimes Ambientais"] },
  { codigo: "L13709", sigla: "LGPD", nome: "Lei Geral de Proteção de Dados", lei: "Lei nº 13.709/2018", numeroLei: "13709", ano: 2018,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["LGPD", "Lei Geral de Proteção de Dados", "Lei Geral de Proteção de Dados Pessoais"] },
  { codigo: "L9784", sigla: "Lei 9.784/1999", nome: "Lei do Processo Administrativo Federal", lei: "Lei nº 9.784/1999", numeroLei: "9784", ano: 1999,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9784.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei do Processo Administrativo Federal", "Lei de Processo Administrativo Federal"] },
  { codigo: "L8112", sigla: "Lei 8.112/1990", nome: "Estatuto dos Servidores Públicos Federais", lei: "Lei nº 8.112/1990", numeroLei: "8112", ano: 1990,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8112cons.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Estatuto dos Servidores Públicos Federais", "Regime Jurídico dos Servidores Públicos Federais"] },
  { codigo: "L12850", sigla: "Lei 12.850/2013", nome: "Lei das Organizações Criminosas", lei: "Lei nº 12.850/2013", numeroLei: "12850", ano: 2013,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12850.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei das Organizações Criminosas", "Lei de Organizações Criminosas"] },
  { codigo: "L9613", sigla: "Lei 9.613/1998", nome: "Lei de Lavagem de Dinheiro", lei: "Lei nº 9.613/1998", numeroLei: "9613", ano: 1998,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l9613.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei de Lavagem de Dinheiro", "Lei de Lavagem de Capitais"] },
  { codigo: "L13869", sigla: "Lei 13.869/2019", nome: "Lei de Abuso de Autoridade", lei: "Lei nº 13.869/2019", numeroLei: "13869", ano: 2019,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2019/lei/l13869.htm",
    redacao: "Redação vigente (revogou a Lei nº 4.898/1965).",
    aliases: ["Lei de Abuso de Autoridade", "Nova Lei de Abuso de Autoridade"] },
  { codigo: "L10741", sigla: "Estatuto da Pessoa Idosa", nome: "Estatuto da Pessoa Idosa", lei: "Lei nº 10.741/2003", numeroLei: "10741", ano: 2003,
    url: "https://www.planalto.gov.br/ccivil_03/leis/2003/l10.741.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Estatuto da Pessoa Idosa", "Estatuto do Idoso"] },
  { codigo: "L13146", sigla: "Estatuto da Pessoa com Deficiência", nome: "Estatuto da Pessoa com Deficiência (LBI)", lei: "Lei nº 13.146/2015", numeroLei: "13146", ano: 2015,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2015/lei/l13146.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Estatuto da Pessoa com Deficiência", "Lei Brasileira de Inclusão", "LBI"] },
  { codigo: "L8212", sigla: "Lei 8.212/1991", nome: "Lei de Custeio da Seguridade Social", lei: "Lei nº 8.212/1991", numeroLei: "8212", ano: 1991,
    url: "https://www.planalto.gov.br/ccivil_03/leis/l8212cons.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei de Custeio da Seguridade Social", "Lei Orgânica da Seguridade Social"] },
  { codigo: "L10259", sigla: "Lei 10.259/2001", nome: "Lei dos Juizados Especiais Federais", lei: "Lei nº 10.259/2001", numeroLei: "10259", ano: 2001,
    url: "https://www.planalto.gov.br/ccivil_03/leis/leis_2001/l10259.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei dos Juizados Especiais Federais", "JEF"] },
  { codigo: "L12153", sigla: "Lei 12.153/2009", nome: "Lei dos Juizados Especiais da Fazenda Pública", lei: "Lei nº 12.153/2009", numeroLei: "12153", ano: 2009,
    url: "https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/lei/l12153.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei dos Juizados Especiais da Fazenda Pública"] },
  { codigo: "LINDB", sigla: "LINDB", nome: "Lei de Introdução às Normas do Direito Brasileiro", lei: "Decreto-Lei nº 4.657/1942", numeroDL: "4657", ano: 1942,
    url: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del4657compilado.htm",
    redacao: "Redação compilada vigente (alterada pela Lei nº 13.655/2018).",
    aliases: ["LINDB", "LICC", "Lei de Introdução às Normas do Direito Brasileiro"] },
  { codigo: "LC101", sigla: "LC 101/2000", nome: "Lei de Responsabilidade Fiscal", lei: "Lei Complementar nº 101/2000", numeroLC: "101", ano: 2000,
    url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp101.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei de Responsabilidade Fiscal"] },
  { codigo: "LC123", sigla: "LC 123/2006", nome: "Estatuto da Microempresa e Empresa de Pequeno Porte (Simples Nacional)", lei: "Lei Complementar nº 123/2006", numeroLC: "123", ano: 2006,
    url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Estatuto da Microempresa", "Lei do Simples Nacional"] },
  { codigo: "LC116", sigla: "LC 116/2003", nome: "Lei do ISS", lei: "Lei Complementar nº 116/2003", numeroLC: "116", ano: 2003,
    url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei do ISS"] },
  { codigo: "LC87", sigla: "LC 87/1996", nome: "Lei Kandir (ICMS)", lei: "Lei Complementar nº 87/1996", numeroLC: "87", ano: 1996,
    url: "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp87.htm",
    redacao: "Redação compilada vigente.",
    aliases: ["Lei Kandir"] },
];

const POR_CODIGO = new Map(DIPLOMAS.map((d) => [d.codigo, d]));
const POR_LEI = new Map();
const POR_LC = new Map();
const POR_DL = new Map();
for (const d of DIPLOMAS) {
  if (d.numeroLei) POR_LEI.set(d.numeroLei, d.codigo);
  if (d.numeroLC) POR_LC.set(d.numeroLC, d.codigo);
  if (d.numeroDL) POR_DL.set(d.numeroDL, d.codigo);
}

// Prefixos de siglas curtas que em texto corrido podem colidir com outras siglas ("CC" = Conflito de Competência).
// Só valem quando acompanhadas de artigo ou preposição/ano inequívocos.
const SIGLAS_CURTAS = new Set(["CF", "CC", "CP"]);

const ORDINAIS = {
  primeiro: "1", "1o": "1",
  segundo: "2", "2o": "2",
  terceiro: "3", "3o": "3",
  quarto: "4", "4o": "4",
  quinto: "5", "5o": "5",
  sexto: "6", "6o": "6",
  setimo: "7", "7o": "7",
  oitavo: "8", "8o": "8",
  nono: "9", "9o": "9",
  decimo: "10", "10o": "10",
  unico: "U",
};

const ROMANO_RE = /^(?:M{0,3})(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/;
const ehRomanoValido = (s) => !!s && s.length <= 7 && /^[IVXLC]+$/.test(s) && ROMANO_RE.test(s);

const limparNum = (s) => String(s ?? "").replace(/\./g, "").replace(/^0+(?=\d)/, "");
const numBr = (n) => {
  const v = Number(n);
  return Number.isFinite(v) && v >= 1000 ? v.toLocaleString("pt-BR") : String(n);
};

// Normaliza um número de artigo ("1.015", "24-a", "5º") -> "1015", "24-A", "5", ou "" se inválido.
export function normalizarArtigo(bruto) {
  const m = /^\s*(\d{1,4}(?:\.\d{3})?)(?:\s*[-–]\s*([A-Za-z]{1,2}))?\s*[ºo°]?\s*$/.exec(String(bruto ?? ""));
  if (!m) return "";
  const n = Number(limparNum(m[1]));
  if (!Number.isInteger(n) || n < 1 || n > 2500) return "";
  return m[2] ? `${n}-${m[2].toUpperCase()}` : String(n);
}

// Normaliza parágrafo ("4º", "quarto", "único", "1-A") -> "P4", "PU", "P1-A", ou "".
export function normalizarParagrafo(bruto) {
  const s = semAcento(String(bruto ?? "")).replace(/[º°§.]/g, "").replace(/(\d)o\b/g, "$1").trim();
  if (!s) return "";
  if (s === "unico" || s === "u") return "PU";
  if (Object.hasOwn(ORDINAIS, s)) return ORDINAIS[s] === "U" ? "PU" : `P${ORDINAIS[s]}`;
  const m = /^(\d{1,3})(?:\s*[-–]\s*([a-z]))?$/.exec(s);
  if (!m) return "";
  const n = Number(m[1]);
  if (n < 1 || n > 200) return "";
  return m[2] ? `P${n}-${m[2].toUpperCase()}` : `P${n}`;
}

export function normalizarInciso(bruto) {
  const s = String(bruto ?? "").trim().toUpperCase().replace(/[ºo°.)]/g, "");
  return ehRomanoValido(s) ? s : "";
}

export function normalizarAlinea(bruto) {
  const m = /^["“”'‘’]?([a-zA-Z])["“”'‘’]?[.)]?$/.exec(String(bruto ?? "").trim());
  return m ? m[1].toUpperCase() : "";
}

// Resolve um texto de diploma ("Lei nº 11.343/06", "CPC/73", "Lei de Drogas", "CDC") para código canônico.
const ALIAS_ENTRIES = [];
for (const d of DIPLOMAS) {
  for (const a of d.aliases) {
    ALIAS_ENTRIES.push([semAcento(a).replace(/\s+/g, " ").trim(), d.codigo, a]);
  }
}
ALIAS_ENTRIES.sort((a, b) => b[0].length - a[0].length);

const ESC_RE = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Regex para casar qualquer nome/sigla de diploma no início de um trecho (já sem acento).
const DIPLOMA_ALIAS_RE = new RegExp(
  `^(?:${ALIAS_ENTRIES.map(([k]) => ESC_RE(k).replace(/ /g, "\\s+")).join("|")})(?![a-z0-9])`,
  "i"
);
const ALIAS_MAP = new Map(ALIAS_ENTRIES.map(([k, cod]) => [k, cod]));

// Regex de lei numerada no início de um trecho (já sem acento):
// "lei complementar n 101/2000", "lei federal n 11.343/06", "decreto-lei n 2.848/40", "emenda constitucional n 103"
const LEI_NUM_INI_RE = /^(?:(lei\s+complementar|lc|lcp)|(decreto\s*[-–]?\s*lei|dl)|(emenda\s+constitucional|ec)|(lei(?:\s+(?:federal|ordinaria|nacional))?))\s*(?:n\.?\s*[ºo°.]?\s*|no\.?\s*)?(\d{1,2}(?:\.\d{3})+|\d{1,6})(?:\s*\/\s*(\d{2,4}))?(?![a-z0-9])/i;

// Diferencia CPC/1973 vs CPC/2015 e CC/1916 vs CC/2002 mesmo quando escritos com "de 1973" ou "/73".
function resolverDiplomaNoInicio(trechoSemAcento) {
  const s = trechoSemAcento;
  const mLei = LEI_NUM_INI_RE.exec(s);
  if (mLei) {
    const num = limparNum(mLei[5]);
    const anoBruto = mLei[6] ?? "";
    const ano4 = anoBruto.length === 4 ? Number(anoBruto) : 0;
    const ano2 = anoBruto.length === 2 ? Number(anoBruto) : -1;
    // Evita anos confundidos com números de lei ("Lei 2024")
    if (!num || Number(num) === 0 || (num.length === 4 && !anoBruto && Number(num) >= 1900 && Number(num) <= 2100)) return null;
    if (mLei[1]) {
      return { codigo: POR_LC.get(num) ?? `LC${num}`, fim: mLei[0].length, explicito: true };
    }
    if (mLei[2]) {
      return { codigo: POR_DL.get(num) ?? `DL${num}`, fim: mLei[0].length, explicito: true };
    }
    if (mLei[3]) {
      if (Number(num) > 500) return null;
      return { codigo: `EC${num}`, fim: mLei[0].length, explicito: true };
    }
    // Lei ordinária: confere se o ano conflita com lei conhecida de mesmo número
    const conhecido = POR_LEI.get(num);
    if (conhecido && (ano4 || ano2 >= 0)) {
      const dip = POR_CODIGO.get(conhecido);
      const bate = !dip?.ano || (ano4 ? Math.abs(dip.ano - ano4) <= 1 : Math.abs((dip.ano % 100) - ano2) <= 1);
      if (!bate) return { codigo: `L${num}`, fim: mLei[0].length, explicito: true };
    }
    return { codigo: conhecido ?? `L${num}`, fim: mLei[0].length, explicito: true };
  }

  const mAlias = DIPLOMA_ALIAS_RE.exec(s);
  if (!mAlias) return null;
  const chave = mAlias[0].replace(/\s+/g, " ").trim().toLowerCase();
  let codigo = ALIAS_MAP.get(chave);
  let fim = mAlias[0].length;
  // Verifica sufixo de ano logo após o alias ("CPC de 1973", "CPC 1973", "CPC/73", "CC 1916", "CF 88")
  const resto = s.slice(fim);
  const mAno = /^(?:\s*\/\s*|\s+de\s+|\s+)(1916|1973|1988|2002|2015|73|88|02|15|16)(?![0-9a-z])/.exec(resto);
  if (mAno) {
    const a = mAno[1];
    if (codigo === "CPC" && (a === "1973" || a === "73")) { codigo = "CPC1973"; fim += mAno[0].length; }
    else if (codigo === "CPC" && (a === "2015" || a === "15")) { codigo = "CPC"; fim += mAno[0].length; }
    else if (codigo === "CC" && (a === "1916" || a === "16")) { codigo = "CC1916"; fim += mAno[0].length; }
    else if (codigo === "CC" && (a === "2002" || a === "02")) { codigo = "CC"; fim += mAno[0].length; }
    else if (codigo === "CF" && (a === "1988" || a === "88")) { codigo = "CF"; fim += mAno[0].length; }
  }
  return codigo ? { codigo, fim, explicito: !SIGLAS_CURTAS.has(chave.toUpperCase()) } : null;
}

export function resolverDiploma(texto) {
  const s = semAcento(String(texto ?? "")).replace(/\s+/g, " ").trim();
  if (!s) return null;
  const r = resolverDiplomaNoInicio(s);
  if (!r || r.fim !== s.length) return null;
  return r.codigo;
}

export function diplomaPorId(codigo) {
  const c = String(codigo ?? "").toUpperCase().split(":")[0];
  if (POR_CODIGO.has(c)) return POR_CODIGO.get(c);
  if (/^L(\d+)$/.test(c)) {
    const n = c.slice(1);
    return { codigo: c, sigla: `Lei ${numBr(n)}`, nome: `Lei nº ${numBr(n)}`, lei: `Lei nº ${numBr(n)}`, url: "" };
  }
  if (/^LC(\d+)$/.test(c)) {
    const n = c.slice(2);
    return { codigo: c, sigla: `LC ${numBr(n)}`, nome: `Lei Complementar nº ${numBr(n)}`, lei: `Lei Complementar nº ${numBr(n)}`, url: "" };
  }
  if (/^DL(\d+)$/.test(c)) {
    const n = c.slice(2);
    return { codigo: c, sigla: `DL ${numBr(n)}`, nome: `Decreto-Lei nº ${numBr(n)}`, lei: `Decreto-Lei nº ${numBr(n)}`, url: "" };
  }
  if (/^EC(\d+)$/.test(c)) {
    const n = c.slice(2);
    return { codigo: c, sigla: `EC ${numBr(n)}`, nome: `Emenda Constitucional nº ${numBr(n)}`, lei: `Emenda Constitucional nº ${numBr(n)}`, url: "" };
  }
  return null;
}

// Monta identificador canônico a partir das partes: { diploma, artigo?, paragrafo?, inciso?, alinea? }
export function montarIdLegislacao({ diploma, artigo = "", paragrafo = "", inciso = "", alinea = "" }) {
  const d = String(diploma ?? "").toUpperCase().trim();
  if (!d) return "";
  const partes = [d];
  if (artigo) {
    partes.push(artigo);
    if (paragrafo) partes.push(paragrafo);
    if (inciso) partes.push(inciso);
    if (alinea) partes.push(alinea);
  }
  return partes.join(":");
}

// Expande um identificador específico para todos os níveis ancestrais pesquisáveis.
// Ex.: "L11343:33:P4:IV" -> ["L11343", "L11343:33", "L11343:33:P4", "L11343:33:P4:IV"]
export function expandirHierarquia(id) {
  const p = String(id ?? "").toUpperCase().split(":").filter(Boolean);
  if (!p.length) return [];
  const saida = [];
  for (let i = 1; i <= p.length; i++) saida.push(p.slice(0, i).join(":"));
  return saida;
}

// Token gravado no índice invertido (em minúsculas com prefixo ~l: para nunca colidir com texto).
export const tokenLegislacao = (id) => `~l:${String(id ?? "").toLowerCase()}`;

// Decompõe um ID canônico em partes legíveis.
export function decomporIdLegislacao(id) {
  const p = String(id ?? "").toUpperCase().split(":").filter(Boolean);
  if (!p.length) return null;
  const diploma = p[0];
  let artigo = "", paragrafo = "", inciso = "", alinea = "";
  if (p[1]) artigo = p[1];
  for (let i = 2; i < p.length; i++) {
    const seg = p[i];
    if (/^P(?:\d+(?:-[A-Z])?|U)$/.test(seg) && !paragrafo) paragrafo = seg;
    else if (ehRomanoValido(seg) && !inciso && !(seg.length === 1 && seg === "A" && i === p.length - 1 && inciso)) inciso = seg;
    else if (/^[A-Z]$/.test(seg) && !alinea) alinea = seg;
  }
  return { id: p.join(":"), diploma, artigo, paragrafo, inciso, alinea };
}

// Formata ID canônico para exibição humana ("Art. 33, § 4º, da Lei de Drogas (Lei nº 11.343/2006)").
export function formatarLegislacao(id, { curto = false } = {}) {
  const info = decomporIdLegislacao(id);
  if (!info) return String(id ?? "");
  const dip = diplomaPorId(info.diploma);
  const nomeDip = curto ? (dip?.sigla ?? info.diploma) : (dip?.nome ?? info.diploma);
  if (!info.artigo) return nomeDip;
  const [nBase, sufixo] = info.artigo.split("-");
  const artTxt = `Art. ${numBr(nBase)}${Number(nBase) <= 9 && !sufixo ? "º" : ""}${sufixo ? `-${sufixo}` : ""}`;
  const extras = [];
  if (info.paragrafo) {
    if (info.paragrafo === "PU") extras.push("parágrafo único");
    else {
      const [pn, ps] = info.paragrafo.slice(1).split("-");
      extras.push(`§ ${pn}${Number(pn) <= 9 && !ps ? "º" : ""}${ps ? `-${ps}` : ""}`);
    }
  }
  if (info.inciso) extras.push(info.inciso);
  if (info.alinea) extras.push(`alínea "${info.alinea.toLowerCase()}"`);
  const prep = /^(?:Lei|Constitui|Consolida|Emenda|CF|CLT|LEP|LOAS|LGPD|LINDB|LACP|LEF|LMS|LC)/i.test(nomeDip) ? "da" : "do";
  const corpo = [artTxt, ...extras].join(", ");
  return curto ? `${corpo} ${prep} ${nomeDip}` : `${corpo}, ${prep} ${nomeDip}`;
}

// Analisa uma cadeia de especificadores de artigos e subdivisões:
// Ex.: "33, § 4º", "155, § 4º, IV", "926 e 927", "5º, LV, alínea 'a'", "33, §§ 1º e 4º"
// Devolve [{ artigo, paragrafo, inciso, alinea }].
function analisarListaDispositivos(trechoSemAcento) {
  // Separa por "c/c" ou ";", depois trata artigos encadeados
  const itens = [];
  let artAtual = "";
  let parAtual = "";
  let incAtual = "";

  // Tokenizador leve da sequência de dispositivos
  const re = new RegExp(
    [
      "(?:\\b(?:artigos?|arts?\\.?)\\s*)",
      "(?:§§|paragrafos?)\\s*",
      "(?:§|paragrafo)\\s*",
      "\\b(?:incisos?|incs?\\.?)\\s*",
      "\\b(?:alineas?|als?\\.?)\\s*",
      "\\bcaput\\b",
      "\\bunico\\b",
      "\\b(?:primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono|decimo)\\b",
      "\\bc\\/c\\b",
      "\\b(?:todos|ambos|ambas|combinado|combinados|com)\\b",
      "\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?",
      "[\"“”'‘’]?[a-z][\"“”'‘’]?(?=[\\s,;.)]|$)",
      "\\b[ivxlc]{1,7}\\b",
      "[,;&+]|\\be\\b",
    ].join("|"),
    "gi"
  );

  let modo = "artigo"; // "artigo" | "paragrafo" | "paragrafos" | "inciso" | "alinea"
  let pendente = null; // último item construído para receber subdivisões
  const empurrar = (item) => { itens.push(item); pendente = item; };

  for (const m of trechoSemAcento.matchAll(re)) {
    const bruto = m[0].trim();
    const low = bruto.toLowerCase();
    if (!low || /^(?:todos|ambos|ambas|combinado|combinados|com)$/.test(low)) continue;

    if (/^(?:artigos?|arts?\.?)$/.test(low)) {
      modo = "artigo"; parAtual = ""; incAtual = "";
      continue;
    }
    if (low === "c/c") {
      modo = "artigo"; parAtual = ""; incAtual = "";
      continue;
    }
    if (/^(?:§§|paragrafos)$/.test(low)) {
      modo = "paragrafos"; incAtual = "";
      continue;
    }
    if (/^(?:§|paragrafo)$/.test(low)) {
      modo = "paragrafo"; incAtual = "";
      continue;
    }
    if (/^(?:incisos?|incs?\.?)$/.test(low)) {
      modo = "inciso";
      continue;
    }
    if (/^(?:alineas?|als?\.?)$/.test(low)) {
      modo = "alinea";
      continue;
    }
    if (low === "caput") {
      if (artAtual && (!pendente || pendente.paragrafo || pendente.inciso)) {
        empurrar({ artigo: artAtual, paragrafo: "", inciso: "", alinea: "" });
      }
      parAtual = ""; incAtual = "";
      continue;
    }
    if (low === "," || low === ";" || low === "e" || low === "&" || low === "+") {
      continue;
    }

    // Parágrafo por extenso ("único", "quarto", ...)
    if (Object.hasOwn(ORDINAIS, low)) {
      if (!artAtual) continue;
      const p = normalizarParagrafo(low);
      if (!p) continue;
      if (pendente && pendente.artigo === artAtual && !pendente.paragrafo && !pendente.inciso && !pendente.alinea) {
        pendente.paragrafo = p;
      } else {
        empurrar({ artigo: artAtual, paragrafo: p, inciso: "", alinea: "" });
      }
      parAtual = p; incAtual = "";
      if (modo === "paragrafo") modo = "pos_paragrafo";
      continue;
    }

    // Número (pode ser artigo ou parágrafo)
    if (/^\d/.test(low)) {
      if (modo === "paragrafo" || modo === "paragrafos") {
        if (!artAtual) continue;
        const p = normalizarParagrafo(low);
        if (!p) continue;
        if (pendente && pendente.artigo === artAtual && !pendente.paragrafo && !pendente.inciso && !pendente.alinea) {
          pendente.paragrafo = p;
        } else {
          empurrar({ artigo: artAtual, paragrafo: p, inciso: "", alinea: "" });
        }
        parAtual = p; incAtual = "";
        if (modo === "paragrafo") modo = "pos_paragrafo";
      } else {
        const a = normalizarArtigo(low);
        if (!a) continue;
        artAtual = a; parAtual = ""; incAtual = "";
        empurrar({ artigo: a, paragrafo: "", inciso: "", alinea: "" });
        modo = "artigo";
      }
      continue;
    }

    // Alínea explícita ("a", "b")
    if (modo === "alinea") {
      const al = normalizarAlinea(bruto);
      if (al && artAtual) {
        if (pendente && pendente.artigo === artAtual && pendente.paragrafo === parAtual && pendente.inciso === incAtual && !pendente.alinea) {
          pendente.alinea = al;
        } else {
          empurrar({ artigo: artAtual, paragrafo: parAtual, inciso: incAtual, alinea: al });
        }
      }
      continue;
    }

    // Alínea entre aspas mesmo sem palavra "alínea" (ex.: art. 5º, LV, "a")
    if (/^["“”'‘’][a-z]["“”'‘’]$/i.test(bruto) && artAtual) {
      const al = normalizarAlinea(bruto);
      if (al) {
        if (pendente && pendente.artigo === artAtual && pendente.paragrafo === parAtual && pendente.inciso === incAtual && !pendente.alinea) {
          pendente.alinea = al;
        } else {
          empurrar({ artigo: artAtual, paragrafo: parAtual, inciso: incAtual, alinea: al });
        }
      }
      continue;
    }

    // Inciso romano (ex.: IV, LV, XXXV)
    const inc = normalizarInciso(bruto);
    if (inc && artAtual) {
      // Uma letra solta em minúsculas que não é "i" ou "v" ou "x" nunca entra aqui;
      // mesmo "i"/"v"/"x" em minúsculas sem contexto de inciso só entra se vier como romano válido em posição de inciso.
      if (pendente && pendente.artigo === artAtual && pendente.paragrafo === parAtual && !pendente.inciso && !pendente.alinea) {
        pendente.inciso = inc;
      } else {
        empurrar({ artigo: artAtual, paragrafo: parAtual, inciso: inc, alinea: "" });
      }
      incAtual = inc;
      if (modo === "inciso") modo = "inciso";
    }
  }
  return itens;
}

// Bloco sintático de artigos + subdivisões (até o conector "do/da" + diploma).
const SUBDIV_SEG = `(?:\\s*(?:,|;|\\be\\b|\\bc\\/c\\b|\\bcaput\\b|\\btodos\\b|\\bambos\\b|\\bambas\\b|§+\\s*(?:\\d{1,3}(?:\\s*[-–]\\s*[a-z])?[ºo°]?|unico)|paragrafos?\\s+(?:unico|primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono|decimo|\\d{1,3}[ºo°]?)|(?:incisos?|incs?\\.?)\\s+[ivxlc]{1,7}\\b|(?:alineas?|als?\\.?)\\s+["“”'‘’]?[a-z]["“”'‘’]?|\\b[ivxlc]{1,7}\\b|["“”'‘’][a-z]["“”'‘’]|(?:artigos?|arts?\\.?)\\s*\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?|\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?))`;

// Padrão A: "art(s). <dispositivos> do/da <diploma>"
const ARTIGO_ANTES_RE = new RegExp(
  `\\b(?:artigos?|arts?\\.?)\\s*(\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?${SUBDIV_SEG}{0,24}?)\\s*,?\\s*(?:todos\\s+|ambos\\s+|ambas\\s+)?(?:d[oa]s?|n[oa]s?)\\s+`,
  "gi"
);

// Padrão B (rápido): localiza "art(s). <dispositivos>" e confere se há um diploma imediatamente ANTES (nos 80 chars anteriores).
const ARTIGO_SOLTO_RE = new RegExp(
  `\\b(?:artigos?|arts?\\.?)\\s*(\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?${SUBDIV_SEG}{0,20})`,
  "gi"
);
const DIPLOMA_NO_FIM_RE = new RegExp(
  `(?:^|[^a-z0-9])((?:${ALIAS_ENTRIES.map(([k]) => ESC_RE(k).replace(/ /g, "\\s+")).join("|")}|(?:lei(?:\\s+(?:complementar|federal|ordinaria|nacional))?|decreto\\s*[-–]?\\s*lei|lc|lcp|dl)\\s*(?:n\\.?\\s*[ºo°.]?\\s*|no\\.?\\s*)?(?:\\d{1,2}(?:\\.\\d{3})+|\\d{1,6})(?:\\s*\\/\\s*\\d{2,4})?)(?:(?:\\s*\\/\\s*|\\s+de\\s+|\\s+)(?:1916|1973|1988|2002|2015|73|88|02|15|16))?)\\s*(?:,|[-–:])?\\s*$`,
  "i"
);

// Menção isolada de diploma explícito em texto (sem artigo): "Lei nº 11.343/06", "Código de Defesa do Consumidor", "Lei Maria da Penha".
const DIPLOMA_EXPLICITO_RE = new RegExp(
  `\\b(?:(?:lei\\s+complementar|decreto\\s*[-–]?\\s*lei|lei(?:\\s+(?:federal|ordinaria|nacional))?)\\s*(?:n\\.?\\s*[ºo°.]?\\s*|no\\.?\\s*)?(?:\\d{1,2}(?:\\.\\d{3})+|\\d{1,6})(?:\\s*\\/\\s*\\d{2,4})|${ALIAS_ENTRIES.filter(([k]) => k.length >= 3 && !SIGLAS_CURTAS.has(k.toUpperCase()) && !["lrf", "jef", "lca", "lbi", "lje", "lms", "lmp", "lef", "lia"].includes(k)).map(([k]) => ESC_RE(k).replace(/ /g, "\\s+")).join("|")})(?![a-z0-9])`,
  "gi"
);

const TEM_ARTIGO_RE = /\bart(?:s?\.|igo|\s+\d)/i;

// Extrai todas as referências legislativas de um texto (ementa, consulta ou peça).
// Devolve lista deduplicada [{ id, diploma, artigo, paragrafo, inciso, alinea, rotulo, inicio, fim }].
export function extrairLegislacao(texto, { incluirDiplomasSoltos = false, todasOcorrencias = false } = {}) {
  const bruto = String(texto ?? "");
  if (!bruto.trim()) return [];
  const temArt = TEM_ARTIGO_RE.test(bruto);
  if (!temArt && !incluirDiplomasSoltos) return [];
  // Mantém o mesmo comprimento de caracteres de `bruto` ao remover acentos
  let base = semAcento(bruto);
  if (base.length !== bruto.length) {
    base = Array.from(bruto, (c) => (c.length > 1 ? "  " : (semAcento(c)[0] ?? " "))).join("");
  }

  const porId = new Map();
  const intervalos = [];
  const registrar = (diploma, item, inicio, fim) => {
    const id = montarIdLegislacao({ diploma, ...item });
    if (!id) return;
    const chave = todasOcorrencias ? id + "@" + inicio + ":" + fim : id;
    if (!porId.has(chave)) {
      porId.set(chave, {
        id,
        diploma,
        artigo: item.artigo || "",
        paragrafo: item.paragrafo || "",
        inciso: item.inciso || "",
        alinea: item.alinea || "",
        rotulo: formatarLegislacao(id, { curto: true }),
        inicio,
        fim,
      });
    }
    intervalos.push([inicio, fim]);
  };

  if (temArt) {
    // 1) Padrão A: artigo(s) antes do diploma ("art. 33, § 4º, da Lei 11.343/06")
    for (const m of base.matchAll(ARTIGO_ANTES_RE)) {
      const apos = base.slice(m.index + m[0].length, m.index + m[0].length + 90);
      const dip = resolverDiplomaNoInicio(apos);
      if (!dip) continue;
      const itens = analisarListaDispositivos(m[1]);
      const fim = m.index + m[0].length + dip.fim;
      for (const it of itens) registrar(dip.codigo, it, m.index, fim);
    }

    // 2) Padrão B: diploma antes do(s) artigo(s) ("CPP, art. 226", "Lei Maria da Penha, art. 24-A")
    for (const m of base.matchAll(ARTIGO_SOLTO_RE)) {
      if (intervalos.some(([a, b]) => m.index >= a && m.index < b)) continue;
      const iniPref = Math.max(0, m.index - 80);
      const pref = base.slice(iniPref, m.index);
      const md = DIPLOMA_NO_FIM_RE.exec(pref);
      if (!md) continue;
      const dip = resolverDiplomaNoInicio(md[1]);
      if (!dip) continue;
      const itens = analisarListaDispositivos(m[1]);
      const inicio = iniPref + md.index + (md[0].length - md[0].trimStart().length);
      const fim = m.index + m[0].length;
      for (const it of itens) registrar(dip.codigo, it, inicio, fim);
    }
  }

  // 3) Diplomas explícitos soltos (opcional, útil para indexação de menções à lei sem artigo)
  if (incluirDiplomasSoltos) {
    for (const m of base.matchAll(DIPLOMA_EXPLICITO_RE)) {
      const dip = resolverDiplomaNoInicio(m[0]);
      if (!dip) continue;
      if (todasOcorrencias || !porId.has(dip.codigo)) {
        registrar(dip.codigo, { artigo: "", paragrafo: "", inciso: "", alinea: "" }, m.index, m.index + dip.fim);
      }
    }
  }

  return [...porId.values()];
}

// Extrai todos os tokens canônicos hierárquicos (para indexação em montar.mjs).
// Ex.: "art. 33, § 4º, da Lei 11.343/06" -> Set { "L11343", "L11343:33", "L11343:33:P4" }
export function chavesLegislacaoDoTexto(texto) {
  const refs = extrairLegislacao(texto, { incluirDiplomasSoltos: true });
  const chaves = new Set();
  for (const r of refs) {
    for (const h of expandirHierarquia(r.id)) chaves.add(h);
  }
  return chaves;
}

// Interpreta referências legislativas escritas na caixa de busca pelo usuário,
// inclusive formas compactas como "CPP 226", "CDC 14", "Dano moral + CDC 14", "L11343:33:P4",
// "Lei Maria da Penha, art. 24-A", "Art. 226 do CPP".
// Retorna { refs: [{ id, rotulo, ... }], textoRestante: string }
const ID_CANONICO_RE = /\b([A-Z]{2,7}(?:\d{4})?|L\d{1,6}|LC\d{1,5}|DL\d{1,5}|EC\d{1,3}):(\d{1,4}(?:-[A-Z])?)(?::(P(?:\d{1,3}(?:-[A-Z])?|U)))?(?::([IVXLC]{1,7}))?(?::([A-Z]))?\b/g;
const COMPACTO_RE = new RegExp(
  `\\b(CF(?:\\/(?:88|1988))?|CC(?:\\/(?:1916|16|2002|02))?|CP|CPC(?:\\/(?:1973|73|2015|15))?|NCPC|CPP|CDC|CTN|CTB|CLT|ECA|LEP|LOAS|LGPD|LINDB|LEF|LACP|LMS|(?:lei\\s+)?maria\\s+da\\s+penha|lei\\s+de\\s+drogas|LMP)\\s+(\\d{1,4}(?:\\.\\d{3})?(?:\\s*[-–]\\s*[a-z])?[ºo°]?${SUBDIV_SEG}{0,8})`,
  "gi"
);

// Normaliza atalhos práticos de teclado (especialmente no celular) apenas na consulta do usuário:
// "CP 155 p4 IV" -> "CP 155 §4 IV", "CP 155 par 1" -> "CP 155 §1", "CP 155 par unico" -> "CP 155 §unico".
export function incisoDaConsulta(valor) {
  const entrada = String(valor ?? "").trim().replace(/[º°]$/, "");
  if (!/^\d{1,3}$/.test(entrada)) return normalizarInciso(entrada);
  let n = Number(entrada), romano = "";
  if (!n || n > 399) return "";
  for (const [valor, simbolo] of [[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]]) {
    while (n >= valor) { romano += simbolo; n -= valor; }
  }
  return normalizarInciso(romano);
}

function expandirAtalhosConsulta(texto) {
  return String(texto ?? "")
    .replace(/\b(inciso|inc\.?)\s+(\d{1,3})(?:º|°)?(?![\w.-])/gi, (s, _, n) => {
      const romano = incisoDaConsulta(n);
      return romano ? "inciso " + romano : s;
    })
    .replace(/(\b\d{1,4}(?:\.\d{3})?(?:-[a-z])?[ºo°]?(?:\s*,)?\s+)p\.?\s*(\d{1,2}|unico|único)\b/gi, "$1§ $2")
    .replace(/(\b\d{1,4}(?:\.\d{3})?(?:-[a-z])?[ºo°]?(?:\s*,)?\s+)par\.?\s*(\d{1,2}|unico|único)\b/gi, "$1§ $2");
}

export function interpretarConsultaLegislacao(consulta) {
  let texto = expandirAtalhosConsulta(consulta);
  if (!texto.trim()) return { refs: [], textoRestante: "" };

  const refs = [];
  const vistos = new Set();
  const spans = [];
  const add = (r, ini, fim) => {
    if (!r?.id || vistos.has(r.id)) return;
    vistos.add(r.id);
    refs.push(r);
    if (ini !== undefined && fim !== undefined) spans.push([ini, fim]);
  };

  // 1) IDs canônicos diretos (ex.: "L11343:33:P4", "CPP:226")
  for (const m of texto.matchAll(ID_CANONICO_RE)) {
    const id = m[0].toUpperCase();
    const d = decomporIdLegislacao(id);
    if (d && normalizarArtigo(d.artigo)) {
      add({ ...d, rotulo: formatarLegislacao(id, { curto: true }) }, m.index, m.index + m[0].length);
    }
  }

  // 2) Formas completas ("Art. 226 do CPP", "Lei Maria da Penha, art. 24-A", "art. 33, § 4º, da Lei 11.343/06")
  for (const r of extrairLegislacao(texto, { incluirDiplomasSoltos: false })) {
    add(r, r.inicio, r.fim);
  }

  // 3) Forma compacta de busca ("CPP 226", "CDC 14", "CP 155, § 4º, IV")
  const base = semAcento(texto);
  for (const m of base.matchAll(COMPACTO_RE)) {
    // Não reprocessa se já estiver dentro de um span capturado
    const ini = m.index, fim = ini + m[0].length;
    if (spans.some(([a, b]) => ini >= a && ini < b)) continue;
    const dip = resolverDiplomaNoInicio(m[1]);
    if (!dip) continue;
    // Ignora quando o número logo após a sigla é o próprio ano do código ("CPC 2015", "CPC 1973", "CC 2002", "CC 1916", "CF 1988")
    const prim = m[2].trim().split(/[\s,]/)[0];
    if ((dip.codigo === "CPC" && (prim === "2015" || prim === "1973")) ||
        (dip.codigo === "CC" && (prim === "2002" || prim === "1916")) ||
        (dip.codigo === "CF" && prim === "1988")) continue;
    const itens = analisarListaDispositivos(m[2]);
    for (const it of itens) {
      const id = montarIdLegislacao({ diploma: dip.codigo, ...it });
      if (id) add({ id, diploma: dip.codigo, ...it, rotulo: formatarLegislacao(id, { curto: true }) }, ini, fim);
    }
  }

  // Remove os trechos de legislação capturados (e conectores '+' isolados) para obter o texto livre restante
  spans.sort((a, b) => a[0] - b[0]);
  const mesclados = [];
  for (const [a, b] of spans) {
    const u = mesclados.at(-1);
    if (u && a <= u[1]) u[1] = Math.max(u[1], b);
    else mesclados.push([a, b]);
  }
  let restante = "", pos = 0;
  for (const [a, b] of mesclados) {
    restante += texto.slice(pos, a) + " ";
    pos = b;
  }
  restante += texto.slice(pos);
  restante = restante.replace(/(?:^|\s)[+,;]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();

  return { refs, textoRestante: restante };
}

const ART_SOZINHO_RE = /^(?:artigos?|arts?\.?)\s*(\d{1,4}(?:\.\d{3})?(?:\s*[-–]\s*[a-z])?)(?:[ºo°])?(?:[\s,]+(.+))?$/i;
const SO_SUBDIVISAO_RE = /^(?:§{1,2}\s*\d{1,2}[ºo°]?|§\s*unico|paragrafos?\s*(?:\d{1,2}[ºo°]?|unico|primeiro|segundo|terceiro|quarto|quinto|sexto|setimo|oitavo|nono|decimo)|incisos?\s*[ivxlc]+|incs?\.?\s*[ivxlc]+|alineas?\s*["']?[a-z]["']?|als?\.?\s*["']?[a-z]["']?|caput|[ivxlc]{1,7}|[,;\s]+)+$/i;
export function artigoSemDiploma(texto) {
  const m = ART_SOZINHO_RE.exec(semAcento(expandirAtalhosConsulta(texto)).trim());
  if (!m || (m[2] && !SO_SUBDIVISAO_RE.test(m[2].trim()))) return null;
  return analisarListaDispositivos(m[1] + (m[2] ? " " + m[2] : ""))[0] ?? null;
}
const DIPLOMAS_FALLBACK_ART = ["CP", "CPP", "CF", "CPC", "CC", "CDC"];

// Sugestões de autocomplete para diplomas e artigos ("Art. 155", "CPP 226", "maria da penha", "11343", "cdc 14").
// `catalogo` (opcional): dados agregados de `legislacao.json` para incluir contagens reais e artigos frequentes.
export function sugerirLegislacao(texto, catalogo = null, limite = 6) {
  const bruto = expandirAtalhosConsulta(String(texto ?? "").trim());
  if (bruto.length < 2 || bruto.length > 120) return [];
  const norm = semAcento(bruto).replace(/\s+/g, " ").trim();
  const saida = [];
  const vistos = new Set();
  const push = (item) => {
    if (vistos.has(item.id)) return;
    vistos.add(item.id);
    saida.push(item);
  };

  const mapaCat = new Map((catalogo?.diplomas ?? []).map((d) => [d.codigo, d]));
  const totalDe = (id) => {
    const [cod, ...resto] = id.split(":");
    const entry = mapaCat.get(cod);
    if (!entry) return null;
    if (!resto.length) return entry.n ?? null;
    const art = entry.artigos?.find((a) => a.id === id);
    return art?.n ?? null;
  };

  // 1) Se o usuário já digitou uma referência completa ou compacta (ex.: "CPP 226", "art. 14 do CDC", "L11343:33:P4")
  const { refs } = interpretarConsultaLegislacao(bruto);
  for (const r of refs) {
    push({
      id: r.id,
      diploma: r.diploma,
      rotulo: formatarLegislacao(r.id, { curto: true }),
      subtitulo: diplomaPorId(r.diploma)?.nome ?? "",
      n: totalDe(r.id),
      tipo: "artigo",
    });
  }

  if (refs.length) return saida.slice(0, limite);

  // 1b) Usuário digitou apenas "Art. 155" (ou "Art. 155 §4 IV") ainda sem a lei:
  // sugere os diplomas em que esse artigo mais aparece na base, sem adivinhar silenciosamente na busca.
  if (!refs.length) {
    const mArt = ART_SOZINHO_RE.exec(norm);
    if (mArt && (!mArt[2] || SO_SUBDIVISAO_RE.test(mArt[2].trim()))) {
      const parsed = analisarListaDispositivos(mArt[1] + (mArt[2] ? " " + mArt[2] : ""))[0];
      const artNorm = parsed?.artigo ?? normalizarArtigo(mArt[1]);
      if (artNorm) {
        const temSub = Boolean(parsed?.paragrafo || parsed?.inciso || parsed?.alinea);
        const candidatos = [];
        for (const dep of catalogo?.diplomas ?? []) {
          const art = dep.artigos?.find((a) => a.id === `${dep.codigo}:${artNorm}`);
          if (art) candidatos.push({ codigo: dep.codigo, n: art.n });
        }
        candidatos.sort((a, b) => b.n - a.n);
        if (!candidatos.length) {
          for (const codigo of DIPLOMAS_FALLBACK_ART) candidatos.push({ codigo, n: null });
        }
        for (const c of candidatos) {
          if (saida.length >= limite) break;
          const dip = diplomaPorId(c.codigo);
          const id = montarIdLegislacao({
            diploma: c.codigo,
            artigo: artNorm,
            paragrafo: parsed?.paragrafo ?? "",
            inciso: parsed?.inciso ?? "",
            alinea: parsed?.alinea ?? "",
          });
          if (!id) continue;
          push({
            id,
            diploma: c.codigo,
            rotulo: formatarLegislacao(id, { curto: true }),
            subtitulo: dip?.nome ?? c.codigo,
            n: temSub ? null : c.n,
            tipo: "artigo",
          });
        }
        return saida.slice(0, limite);
      }
    }
  }

  // 2) Diploma + prefixo de artigo ou busca por nome/sigla/número da lei
  const palavras = norm.split(/[^a-z0-9]+/).filter(Boolean);
  const numDigitado = palavras.find((p) => /^\d{1,5}$/.test(p));
  const palavrasTexto = palavras.filter((p) => !/^\d+$/.test(p) && p !== "art" && p !== "artigo" && p !== "lei" && p !== "do" && p !== "da" && p !== "de");

  const candidatosArt = [];
  for (const d of DIPLOMAS) {
    if (saida.length >= limite && !numDigitado) break;
    const alvo = semAcento([d.codigo, d.sigla, d.nome, d.lei, ...(d.aliases ?? [])].join(" "));
    const bateTexto = palavrasTexto.length > 0 && palavrasTexto.every((p) => alvo.includes(p));
    const bateNumLei = numDigitado && (d.numeroLei === numDigitado || d.numeroLC === numDigitado || d.numeroDL === numDigitado ||
      (numDigitado.length >= 3 && (d.numeroLei?.startsWith(numDigitado) || d.numeroLC?.startsWith(numDigitado))));

    if (bateTexto && numDigitado && !bateNumLei) {
      const art = normalizarArtigo(numDigitado);
      if (art) {
        const id = `${d.codigo}:${art}`;
        candidatosArt.push({ id, diploma: d.codigo, rotulo: formatarLegislacao(id, { curto: true }), subtitulo: d.nome, n: totalDe(id), tipo: "artigo" });
      }
    } else if (bateTexto || bateNumLei) {
      push({ id: d.codigo, diploma: d.codigo, rotulo: d.nome, subtitulo: d.lei, n: totalDe(d.codigo), tipo: "diploma" });
      // Se tiver artigos no catálogo para esse diploma, sugere os 2 mais citados quando a busca foca no diploma
      const cat = mapaCat.get(d.codigo);
      if (cat?.artigos?.length && saida.length < limite && (palavrasTexto.length >= 1 || bateNumLei)) {
        for (const a of cat.artigos.slice(0, 2)) {
          if (saida.length >= limite) break;
          push({ id: a.id, diploma: d.codigo, rotulo: formatarLegislacao(a.id, { curto: true }), subtitulo: d.nome, n: a.n, tipo: "artigo" });
        }
      }
    }
  }
  if (candidatosArt.length) {
    candidatosArt.sort((a, b) => (b.n ?? -1) - (a.n ?? -1));
    for (const c of candidatosArt) {
      if (saida.length >= limite) break;
      push(c);
    }
  }

  return saida.slice(0, limite);
}
