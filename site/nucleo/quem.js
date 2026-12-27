// Descobre quem recorreu a partir da ementa. Só responde quando o texto diz;
// se houver sinal dos dois lados, ou nenhum, devolve null (sem chute).
import { semAcento } from "./texto.js";

const MP = "(?:ministerio publico|parquet|mpf|mp[a-z]{2}|orgao (?:ministerial|acusatorio)|acusacao|assistente de acusacao)";
const DEFESA = "(?:defesa|defensoria publica|reu|sentenciado|apenado|condenado|acusado|paciente|denunciado|executado|reeducando|investigado)";
const POR = "(?:pel[oa]s?|d[oa]s?)";
const FEITO = "(?:interpost[oa]s?|opost[oa]s?|manejad[oa]s?|apresentad[oa]s?|formulad[oa]s?|ajuizad[oa]s?|aviad[oa]s?)";

// O recurso julgado agora, conforme a classe: num agravo regimental, "recurso especial
// interposto pelo Ministério Público" fala do recurso anterior e não serve.
function nomesDoRecurso(classe, t = "") {
  // tribunais estaduais: a classe é a do processo; o recurso julgado está no começo da ementa
  // nas turmas recursais de SC, a classe é muitas vezes a da ação no juizado, e o recurso é o inominado
  if (/^(Apelação|Agravo|Recurso|Remessa|Embargos|Correição|Procedimento (?:do Juizado|Comum))/.test(classe)) {
    const c = t.slice(0, 160);
    if (/^(?:recursos? de )?embargos de declaracao|^[^.]{0,60}\.? ?embargos de declaracao (?:em|no|na)\b/.test(c)) return "(?:embargos(?: de declaracao)?|aclaratorios|declaratorios|recurso)";
    return "(?:apelac(?:ao|oes)(?: (?:civel|criminal))?|apelos?|recursos?(?: inominados?)?|reclamos?|agravo(?: (?:de instrumento|interno|em execucao))?)";
  }
  // TST: um acórdão costuma julgar o agravo e, aberto o caminho, o recurso de revista
  if (/(?:^|-)(?:E|Emb|RR|AIRR|ARR|RRAg|ROT?|IRR)(?:-|$)/.test(classe.split(" ")[0])) return "(?:agravos?(?: (?:de instrumento|internos?|regimenta(?:l|is)))?(?: em (?:agravo(?: de instrumento)?(?: em)? )*recurso de revista(?: com agravo)?)?|recursos? de (?:revista(?: com agravo)?|embargos|ordinario)|embargos(?: de declaracao)?|recursos? ordinarios?|recursos?)";
  if (/^(EDcl|EDv|EREsp|EAREsp|ED)\b/.test(classe)) return "(?:embargos(?: de (?:declaracao|divergencia))?|declaratorios|aclaratorios)";
  if (/^(AgRg|AgInt)\b/.test(classe)) return "(?:agravo (?:regimental|interno)|regimental|agravo)";
  if (/^AREsp\b/.test(classe)) return "(?:agravo em recurso especial|agravo|recurso especial|recurso)";
  if (/^(REsp|RMS|Pet|ProAfR)\b/.test(classe)) return "(?:recurso especial|recurso ordinario(?: em mandado de seguranca)?|recurso)";
  return null;
}
const limpo = (s) => semAcento(s).replace(/\s+/g, " ");
const algum = (t, ...rs) => rs.some((r) => r.test(t));

export function quemCriminal(classe, ementa, decisao = "") {
  const t = limpo(ementa), nome = nomesDoRecurso(classe, t);
  if (/^(HC|RHC|Habeas Corpus)\b/.test(classe)) return /(?:impetrad[oa]|interpost[oa]) pel[oa] ministerio publico/.test(t) ? "mp" : "defesa";
  if (!nome) return null;
  const mp = algum(t,
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} ${POR} ${MP}\\b`), new RegExp(`\\b${nome} (?:do|da) ${MP}\\b`), new RegExp(`\\b${nome} (?:ministerial|acusatorio)\\b`),
    new RegExp(`(?:insurgencia|irresignacao|inconformismo) (?:do|da) ${MP}\\b`), /(?:insurgencia|irresignacao) ministerial/,
    /\b(?:reincidencia|habitualidade|contumacia|antecedentes|multirreincidencia|absolvicao|condenacao|primariedade|prisao)(?: [a-z]+)? d[oa]s? (?:agravad[oa]|recorrid[oa]|embargad[oa])s?\b/,
    /\b(?:agravante|recorrente|embargante),? (?:o )?(?:ministerio publico|parquet)\b/, /\b(?:agravad[oa]|recorrid[oa]|embargad[oa])s? foi (?:absolvid|condenad|denunciad|pres)/,
    /^.{0,1800}\bo (?:ministerio publico(?: (?:federal|estadual|do estado [a-z ]{4,25}?))?|parquet|agravante, ministerio publico) (?:sustenta|alega|argumenta|requer|pleiteia|busca|pretende|pugna|aponta|insurge-se)\b/);
  const defesa = algum(t,
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} por (?:\\[(?:nome omitido|parte)\\]|(?:[a-z]\\. ?){2,})`), // pessoa física
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} ${POR} ${DEFESA}\\b`), new RegExp(`\\b${nome} (?:do|da) ${DEFESA}\\b`), new RegExp(`\\b${nome} defensivo\\b`),
    new RegExp(`(?:insurgencia|irresignacao|inconformismo) (?:do|da) ${DEFESA}\\b`), /(?:insurgencia|irresignacao) defensiva/,
    /\b(?:reincidencia|habitualidade|contumacia|antecedentes|multirreincidencia|condenacao|primariedade|culpabilidade|prisao(?: preventiva)?|custodia(?: cautelar)?|confissao|periculosidade|conduta)(?: (?:delitiva|criminosa|penal))? d[oa]s? (?:agravante|recorrente|embargante)s?\b/,
    /\b(?:agravante|recorrente|embargante)s? (?:foi|foram|e|era|possui|ostenta|e reincidente)(?: [a-z]+)? (?:condenad|denunciad|pres[oa]|reincident|multirreincident|absolvid|maus antecedentes|condenacoes|pronunciad|flagrad|surpreendid)/,
    /^.{0,1800}\b(?:a defesa|a defensoria publica) (?:sustenta|alega|argumenta|requer|pleiteia|busca|pretende|pugna|aponta|insurge-se|reitera|afirma)\b/,
    // em habeas corpus, só a defesa perde quando a ordem é recusada
    /\bHC$/.test(classe) || /\b(?:HC|RHC)\b/.test(classe) ? /(?:decisao|monocratica)[^.;]{0,60}? que (?:[a-z]+ )?(?:denegou|nao conheceu|nao se conheceu|indeferiu(?: liminarmente)?|negou (?:provimento|seguimento)|julgou prejudicad[oa]|conheceu (?:em parte|parcialmente)[^.;]{0,40}(?:denegou|negou))[^.;]{0,30}(?:habeas corpus|\bhc\b|writ|ordem|recurso ordinario|recurso em habeas|impetracao)/ : /$^/);
  return mp === defesa ? null : mp ? "mp" : "defesa";
}

// Fora do criminal: `partes` = {autor: "segurad|autor", reu: "inss|autarquia"} (expressões do tema).
// `partes.invertido`: ações em que quem entrou na Justiça é o lado que, no resto do tema, é o réu.
const AUTORES = "autor|autora|autores|autoras|demandantes?|requerentes?|promoventes?|exequentes?", REUS = "reu|re|reus|res|demandad[oa]s?|requerid[oa]s?|promovid[oa]s?|executad[oa]s?";
export function quemCivel(classe, ementa, partes) {
  const t = limpo(ementa).slice(0, 2500), nome = nomesDoRecurso(classe, t);
  if (!nome) return null;
  const lado = (extra, base) => {
    const P = `(?:${[base, extra].filter(Boolean).join("|")})`;
    return algum(t, new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} ${POR} (?:part[e]s? )?${P}\\b`), new RegExp(`\\b${nome} (?:do|da|dos|das)(?: parte)? ${P}\\b`),
      new RegExp(`(?:insurgencia|irresignacao|inconformismo)(?: recursal)? (?:do|da|dos|das)(?: parte)? ${P}\\b`), new RegExp(`\\b(?:agravante|recorrente|embargante),? (?:o |a )?${P}\\b`));
  };
  const [a, r] = partes?.invertido && new RegExp(partes.invertido).test(t) ? [REUS, AUTORES] : [AUTORES, REUS];
  const autor = lado(partes?.autor, a), reu = lado(partes?.reu, r);
  return autor === reu ? null : autor ? "autor" : "reu";
}

// De quem é o recurso, nas palavras da própria ementa ("da ré", "do banco"), para a tarja da lista. Não depende do tema.
// Com mais de um recurso, mais de um nome ou nenhum, devolve "": a tarja fica só com o resultado.
const NOMES = { reu: "réu", re: "ré", reus: "réus", res: "rés", uniao: "União", municipio: "Município", estado: "Estado", inss: "INSS", autarquia: "autarquia", "instituicao financeira": "instituição financeira", "casa bancaria": "casa bancária",
  "companhia aerea": "companhia aérea", "empresa aerea": "empresa aérea", concessionaria: "concessionária", "fazenda publica": "Fazenda Pública", "fazenda nacional": "Fazenda Nacional", "ente publico": "ente público", mae: "mãe", condominio: "condomínio" };
const OUTROS = "consumidor|consumidora|segurad[oa]|banco|instituicao financeira|casa bancaria|operadora|plano de saude|seguradora|companhia aerea|empresa aerea|construtora|concessionaria|inss|autarquia|uniao|fazenda (?:publica|nacional)|estado|municipio|ente publico|genitora?|pai|mae|alimentante|contribuinte|devedora?|credora?|condominio";
const VARIOS = /recursos? adesiv|apelo adesiv|\bambos\b|ambas as partes|recursos? das partes|apelacoes|\bagravos\b|\bapelos\b|recursos (?:especia|conhecid|provid|desprovid|parcialmente|d[eoa]s?\b|interpost|simultane)|\b(?:primeir|segund)[oa] (?:apelo|recurso|apelante|recorrente)/;
export function donoDoRecurso(d) {
  if (d.tribunal === "TST") return ""; // lá o mesmo acórdão julga o recurso dos dois lados
  const classe = d.processo.replace(/ (?:[\d.\-/]+|em segredo de justiça)$/, "");
  if (/^(?:Criminal|Execução penal)$/.test(d.materia)) return { defesa: "da defesa", mp: "do Ministério Público" }[quemCriminal(classe, d.ementa)] ?? "";
  const t = limpo(d.ementa).slice(0, 2500).replace(/\b(?:sem|(?:ausencia|falta|a mingua) de) (?:recurso|insurgencia|irresignacao|apelo)\b/g, "sem"), c = t.slice(0, 700); let nome = nomesDoRecurso(classe, t); if (!nome || VARIOS.test(t)) return "";
  // recurso dentro do recurso: "agravo interno contra a decisão que deu provimento à apelação da ré" não é da ré
  if (/^(?:Apelação|Agravo|Recurso|Remessa|Procedimento)/.test(classe)) nome = /embargos de declaracao|aclaratorios/.test(c) ? "(?:embargos(?: de declaracao)?|aclaratorios)" : /agravo (?:interno|regimental)|\bmonocratica|\bunipessoal/.test(c) ? "agravo (?:interno|regimental)" : nome;
  const P = `(parte )?(${AUTORES}|${REUS}|${OUTROS})\\b`, achados = new Map();
  for (const r of [`\\b${nome}(?: [a-z]+){0,3} ${FEITO} (?:pel|d)([oa]s?) ${P}`, `\\b${nome} d([oa]s?) ${P}`, `(?:insurgencia|irresignacao|inconformismo)(?: recursal)? d([oa]s?) ${P}`])
    for (const [, artigo, parte = "", quem] of t.matchAll(new RegExp(r, "g"))) {
      const lado = new RegExp(`^(?:${AUTORES})$`).test(quem) ? "autor" : new RegExp(`^(?:${REUS})$`).test(quem) ? "reu" : quem;
      if (!achados.has(lado)) achados.set(lado, `d${artigo} ${parte}${NOMES[quem] ?? quem}`);
    }
  return achados.size === 1 ? [...achados.values()][0] : "";
}
