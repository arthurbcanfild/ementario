// O que o STF, o STJ e o TST já escolheram para decidir e ainda não decidiram: a lista da página "O que ainda vai ser decidido".
// Sai das mesmas listas oficiais das súmulas e temas (dados/precedentes). A área vem do tema do site que cita o item ou, sem ele, das palavras da questão.
import { semAcento } from "../site/nucleo/texto.js";

export const AREAS = ["Criminal", "Família e sucessões", "Consumidor, bancos e saúde", "Imóveis", "Previdenciário", "Servidor público", "Tributário", "Trabalhista", "Processo civil", "Outros assuntos"];
const DO_TEMA = { "Execução penal": "Criminal", Consumidor: "Consumidor, bancos e saúde", "Bancário": "Consumidor, bancos e saúde", "Saúde": "Consumidor, bancos e saúde", "Imobiliário": "Imóveis", Administrativo: "", Ambiental: "", Civil: "", Empresarial: "" };
// A ordem importa: vale a primeira regra que bater.
const REGRAS = [
  ["Criminal", /\bcrimes?\b|\bpenal\b|\bpena de (?:multa|reclusao)|trafico|delito|\bjuri\b|pronuncia\b|busca (?:pessoal|e apreensao domiciliar)|apenad|preso\b|carcerari|persecucao|infracion(?:al|ais)|socioeducativ|habeas corpus|lei n[.º° ]*6\.683|colaboracao premiada|relatorios de inteligencia financeira|sigilo (?:telematico|de dados telematicos)|saida temporaria|folha de antecedentes|contravenc|arma de fogo|indulto|judicial criminal/],
  ["Previdenciário", /previdencia social|segurad[oa]|auxilio-doenca|salario de (?:beneficio|contribuicao)|\brgps\b|\binss\b|aposentadoria(?! (?:especial voluntaria|proporcional)).{0,60}(?:emenda|ec n|deficiencia)|acao previdenciaria|beneficio previdenciario|prestacao continuada|transtorno do espectro autista de nivel|\btempo especial\b|labor para fins|regra de transicao prevista/],
  ["Tributário", /tribut|\bicms\b|\bipi\b|\biss\b|\bitbi\b|\biptu\b|\bipva\b|\birpj\b|\birpf\b|\birrf\b|\bcsll\b|\bpis\b|cofins|imposto|simples nacional|contribuicao previdenciaria, prevista no art|contribuic(?:ao|oes) (?:ao pis|previdenciaria(?:s)? (?:patronal|a cargo)|social|devida pelo empregador)|imunidade reciproca|\bperse\b|prejuizos fiscais|\bcadin\b|compensacao de creditos|natureza remuneratoria ou indenizatoria/],
  ["Família e sucessões", /alimentos complementares|\bavos\b|uniao estavel|divorcio|adocao de (?:crianca|menor)|\bguarda\b(?!-)|heranca|adiantamento de legitima|curatela/],
  ["Servidor público", /servidor|magisterio|professor|militar|concursos? publicos?|8\.112|emendas constitucionais 41|vpni|vantagem pessoal|\burv\b|agentes? (?:comunitarios?|politicos?|penitenciario)|conciliadores|juizes leigos|carreira|emprego publico|empregado publico|cargos? de medico|remuneratorias? decorrentes|pensao por morte inaugura|filha maior solteira|proventos|taxa de inscricao/],
  ["Consumidor, bancos e saúde", /consumidor|plano de saude|planos de saude|bancari|banco de dados de entidades|emprestimo|conta-corrente|cartao de credito|telefon|plano de franquia|caderneta de poupanca, por|depositos em caderneta|poupanca por alegados|divida prescrita|gluten|alienacao fiduciaria, especia|juros remuneratorios|cedulas? de credito rural|medicament|cannabis|tratamento medico|acoes e servicos publicos de saude|transporte aereo|energia eletrica|\bfies\b|plano de previdencia complementar|assistencia medica|previdencia complementar/],
  ["Imóveis", /imove(?:l|is)|condomini|associacoes de moradores|garagem|hipotec|locacao|desapropriac|usucap|sistema financeiro d[ae] habitacao|imissao provisoria/],
  ["Trabalhista", /vinculo empregaticio|justica do trabalho|contrato de trabalho|condicoes de trabalho|demissao|empregad[oa]s?\b|trabalhador|licenca-maternidade|sindica(?:l|to)|terceiriz|salarial/],
  ["Processo civil", /honorarios|sentenca|cumprimento|execuc(?:ao|oes)|penhora|citacao|justica gratuita|gratuidade|precatorio|requisitorio|competencia (?:territorial|jurisdicional|para processar)|prescricao|multa(?:s)? cominatoria|astreintes|legitimidade|defensoria|correcao monetaria|selic|juros de mora|coisa julgada|reserva de plenario|audiencia de conciliacao|interesse de agir|hipossuficiencia/],
];
const plano = (s) => semAcento(s ?? "").toLowerCase().replace(/\s+/g, " ").replace(/nao tributario/g, "");
export function areaDe(x, temas = []) {
  if (x.t === "TST") return "Trabalhista";
  const doSite = temas.map((t) => DO_TEMA[t.area] ?? t.area).find(Boolean); if (doSite) return doSite;
  if (x.orgao === "S3") return "Criminal"; // a Terceira Seção do STJ só julga matéria penal
  const q = plano(x.questao); return REGRAS.find(([a, r]) => r.test(q) && !(a === "Criminal" && ["S1", "S2"].includes(x.orgao)))?.[0] ?? "Outros assuntos";
}

const NOME = { STF: (n) => `Tema ${n} do STF`, STJ: (n) => `Tema ${n} do STJ`, IAC: (n) => `IAC ${n} do STJ`, TST: (n) => `Tema ${n} do TST` };
const link = (u, reserva) => (/^https?:\/\/[^/]+\//.test(u ?? "") ? u : reserva);
const doDia = (s) => (/^\d\d\/\d\d\/\d{4}$/.test(s ?? "") ? s.split("/").reverse().join("-") : "");
// O STF julga e a tese demora a sair na lista: quem só espera a publicação vai com `julgado`, para não parecer que falta decidir.
export function aDecidir(temas, prec) {
  const itens = [];
  for (const x of prec.temas) if (!x.tese) itens.push({ t: "STJ", n: x.numero, nome: NOME[x.tipo === "IAC" ? "IAC" : "STJ"](x.numero), questao: x.questao, desde: x.afetado || "", orgao: x.orgao ?? "", ...(x.suspende && { suspende: x.suspende }), ...(x.ordem && { ordem: x.ordem }), ...((x.porPublicar || x.julgado) && { julgado: true }), ...(/julgamento/i.test(x.situacao) && { comecou: true }), link: x.link, chave: x.tipo === "Tema" ? "stj" : "" });
  for (const x of prec.stf) if (x.tipo === "RG" && !x.tese && !/^n[ãa]o h[áa]/i.test(x.situacao)) itens.push({ t: "STF", n: x.numero, nome: NOME.STF(x.numero), questao: x.questao, desde: "", ...(/m[ée]rito julgado|ac[óo]rd[ãa]o publicado|tr[âa]nsit/i.test(x.situacao) && { julgado: true }), ...(/em an[áa]lise/i.test(x.situacao) && { admissao: true }), link: x.link, chave: "stf" });
  for (const x of prec.tst ?? []) if (x.tipo === "IRR" && !x.tese && /^afetad/i.test(x.situacao)) itens.push({ t: "TST", n: x.numero, nome: NOME.TST(x.numero), questao: x.questao, desde: "", link: link(x.link, "https://www.tst.jus.br/nugep-sp/recursos-repetitivos"), chave: "tst" });
  const cita = { stj: (t, n) => t.temas?.includes(n), stf: (t, n) => t.stf?.RG?.includes(n), tst: (t, n) => t.tst?.IRR?.includes(n) };
  const prontos = itens.filter((x) => x.questao).map(({ chave, orgao, ...x }) => {
    const l = chave ? temas.filter((t) => cita[chave](t, x.n)) : [];
    return { ...x, area: areaDe({ ...x, orgao }, l), temas: l.map((t) => ({ slug: t.slug, titulo: t.titulo })) };
  });
  // o mais novo de cada tribunal por vez: só o STJ informa a data em que escolheu o caso, e no STF e no TST vale o número
  const filas = ["STJ", "STF", "TST"].map((t) => prontos.filter((x) => x.t === t).sort((a, b) => (a.desde !== b.desde ? (a.desde < b.desde ? 1 : -1) : b.n - a.n))), saida = [];
  for (let i = 0; filas.some((f) => i < f.length); i++) for (const f of filas) if (f[i]) saida.push(f[i]);
  return saida;
}
