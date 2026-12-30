// Descobre quem recorreu a partir da ementa. Só responde quando o texto diz;
// se houver sinal dos dois lados, ou nenhum, devolve null (sem chute).
import { semAcento } from "./texto.js";

const MP = "(?:ministerio publico|parquet|mpf|mp[a-z]{2}|orgao (?:ministerial|acusatorio)|acusacao|assistente de acusacao)";
const DEFESA = "(?:defesas?|defensoria publica|(?:cor)?reus?|(?:cor)?re|(?:sentenciad|apenad|condenad|acusad|denunciad|executad|reeducand|investigad|representad)[oa]s?|pacientes?|adolescentes?)";
const POR = "(?:pel[oa]s?|d[oa]s?)";
const FEITO = "(?:interpost[oa]s?|opost[oa]s?|manejad[oa]s?|apresentad[oa]s?|formulad[oa]s?|ajuizad[oa]s?|aviad[oa]s?)";

// O recurso julgado agora, conforme a classe: num agravo regimental, "recurso especial
// interposto pelo Ministério Público" fala do recurso anterior e não serve.
function nomesDoRecurso(classe, t = "") {
  if (/^Embargos (?:de Declaração|Infringentes)/.test(classe)) return "(?:embargos(?: de declaracao| infringentes(?: e de nulidade)?)?|aclaratorios|declaratorios)";
  // tribunais estaduais: a classe é a do processo; o recurso julgado está no começo da ementa
  // nas turmas recursais de SC, a classe é muitas vezes a da ação no juizado, e o recurso é o inominado
  if (/^(Apelação|Agravo|Recurso|Remessa|Embargos|Correição|Procedimento (?:do Juizado|Comum))/.test(classe)) {
    const c = t.slice(0, 160);
    if (/^(?:recursos? de )?embargos de declaracao|^[^.]{0,60}\.? ?embargos de declaracao (?:em|no|na)\b|^(?:(?:direito|processo|processual)[^.]{0,60}\. ){1,2}embargos de declaracao\b/.test(c)) return "(?:embargos(?: de declaracao)?|aclaratorios|declaratorios|recurso)";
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
// "ausência de recurso ministerial" não é recurso do Ministério Público
const semNegados = (t) => t.replace(/\b(?:sem|(?:ausencia|falta|a mingua|inexistencia) de) (?:recurso|apelo|insurgencia|irresignacao)s?\b/g, "sem");
// "decisão que deu provimento ao agravo ministerial": esse recurso já foi julgado, não é o deste acórdão
const semAnterior = (t) => t.replace(/\b(?:decisao|decisum|acordao|monocratica|julgado)\b[^.;:]{0,80}? que,? (?:[a-z]+ ){0,3}?(?:deu|dera|negou|negara|proveu|desproveu|acolheu|rejeitou|conheceu|conhecera)\b[^.;:]{0,140}/g, "decisao");
// Os dois lados recorreram: responder só com o primeiro nome achado jogaria o resultado inteiro para um lado.
const DOIS_LADOS = /recursos? adesiv|apelo adesiv|\bambos os (?:recursos|apelos|litigantes|polos)|\bambas as (?:partes|apelacoes)|(?:recursos?|apelos|apelacoes|insurgencias?|irresignac(?:ao|oes)|inconformismos?)(?: simultaneos?)? d(?:as|os) (?:partes|litigantes|contendores)|recursos? de ambos|recursos? de ambas|recursos simultaneos|recursos reciprocos|(?:interpost|manejad)[oa]s? por ambas/;
// "recursos da autora, do banco e da construtora", "apelações interpostas pela ré e pela autora"
const UM = "(?:(?:pel|d)[oa]s?|por) (?:(?!(?:contra|em face|em desfavor|que|para|sentenca|decisao|acordao)\\b)[^.;:()]){2,70}?";
const doisDonos = (nome) => new RegExp(`\\b(?:${nome}|insurgencias?|irresignac(?:ao|oes))(?: [a-z]+){0,3}?(?: ${FEITO})? ${UM},? e (?:tambem )?(?:(?:pel|d)[oa]s?|por) (?!(?:decisao|sentenca|acordao|remessa|reexame|conselho|jurisprudencia|lei|art|codigo|stj|stf|tese|tema)\\b)|\\b(?:recursos|apelacoes|apelos)(?: [a-z]+){0,3} por [^.;:]{2,40}? e (?:por )?(?:re|reus?|autora?|banco|empresa)\\b`);
// "recurso da autora desprovido. recurso da cedente provido": cada recurso com seu dono e seu fim
const DESTINO = /\b(?:recursos?|apelos?|apelac(?:ao|oes)|reclamos?|insurgencias?|agravos?) d[oa]s? (?:parte )?([a-z]+)(?: [a-z]+){0,2}? (?:nao |parcialmente |integralmente |em parte )?(?:conhecid|provid|desprovid|improvid|prejudicad|acolhid|rejeitad)/g;
const donosComDestino = (t) => new Set([...t.matchAll(DESTINO)].map((m) => m[1].replace(/s$/, "")).filter((x) => !/^(?:instrumento|revista|declaracao|qual|origem|lei|sentenca)$/.test(x)));
const algum = (t, ...rs) => rs.some((r) => r.test(t));

const RECORREM = "(?:recursos?|apelos?|apelac(?:ao|oes)|insurgencias?|agravos?|embargos)(?: [a-z]+){0,3}?(?: interpost[oa]s?| opost[oa]s?)? (?:(?:pel|d)[oa]s?|por)", E_DE = "[^.;]{0,60}? e (?:tambem )?(?:(?:pel|d)[oa]s?|por)(?: [a-z]+){0,2}?";
const OS_DOIS_NO_CRIME = new RegExp(`\\b${RECORREM} (?:${MP}\\b${E_DE} (?:${DEFESA}\\b|\\[|[a-z]\\. )|${DEFESA}\\b${E_DE} ${MP}\\b)|\\brecursos defensivos? e (?:ministeria|acusatori)|\\brecursos (?:ministeria(?:l|is)|acusatorios?) e defensivos?`);

export function quemCriminal(classe, ementa, decisao = "") {
  const t = semNegados(limpo(ementa)), nome = nomesDoRecurso(classe, t);
  // no habeas corpus, "recurso interposto pelo Ministério Público" é o que foi julgado antes, na origem
  if (/^(HC|RHC|Habeas Corpus)\b/.test(classe)) return /impetrad[oa] pel[oa] ministerio publico/.test(t) ? "mp" : "defesa";
  if (!nome || DOIS_LADOS.test(t) || OS_DOIS_NO_CRIME.test(t)) return null;
  const donos = [...donosComDestino(t)];
  if (donos.some((x) => /^(?:ministerio|acusacao|parquet|assistente)$/.test(x)) && donos.some((x) => new RegExp(`^${DEFESA}$`).test(x))) return null;
  const deAgora = semAnterior(t), mp = algum(deAgora,
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} ${POR} ${MP}\\b`), new RegExp(`\\b${nome} (?:do|da) ${MP}\\b`), new RegExp(`\\b${nome} (?:ministeria(?:l|is)|acusatorios?)\\b`),
    new RegExp(`(?:insurgencia|irresignacao|inconformismo) (?:do|da) ${MP}\\b`), /(?:insurgencia|irresignacao) ministerial/,
    /\b(?:reincidencia|habitualidade|contumacia|antecedentes|multirreincidencia|absolvicao|condenacao|primariedade|prisao)(?: [a-z]+)? d[oa]s? (?:agravad[oa]|recorrid[oa]|embargad[oa])s?\b/,
    /\b(?:agravante|recorrente|embargante),? (?:o )?(?:ministerio publico|parquet)\b/, /\b(?:agravad[oa]|recorrid[oa]|embargad[oa])s? foi (?:absolvid|condenad|denunciad|pres)/,
    /^.{0,1800}\bo (?:ministerio publico(?: (?:federal|estadual|do estado [a-z ]{4,25}?))?|parquet|agravante, ministerio publico) (?:sustenta|alega|argumenta|requer|pleiteia|busca|pretende|pugna|aponta|insurge-se)\b/);
  const defesa = algum(deAgora,
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} por (?:\\[(?:nome omitido|parte)\\]|(?:[a-z]\\. ?){2,})`), // pessoa física
    new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} (?:${POR}|por) ${DEFESA}\\b`), new RegExp(`\\b${nome} d[oa]s? ${DEFESA}\\b`), new RegExp(`\\b${nome} defensivos?\\b`),
    new RegExp(`(?:insurgencia|irresignacao|inconformismo) (?:do|da) ${DEFESA}\\b`), /(?:insurgencia|irresignacao) defensiva/,
    /\b(?:reincidencia|habitualidade|contumacia|antecedentes|multirreincidencia|condenacao|primariedade|culpabilidade|prisao(?: preventiva)?|custodia(?: cautelar)?|confissao|periculosidade|conduta)(?: (?:delitiva|criminosa|penal))? d[oa]s? (?:agravante|recorrente|embargante)s?\b/,
    /\b(?:agravante|recorrente|embargante)s? (?:foi|foram|e|era|possui|ostenta|e reincidente)(?: [a-z]+)? (?:condenad|denunciad|pres[oa]|reincident|multirreincident|absolvid|maus antecedentes|condenacoes|pronunciad|flagrad|surpreendid)/,
    /^.{0,1800}\b(?:a defesa|a defensoria publica) (?:sustenta|alega|argumenta|requer|pleiteia|busca|pretende|pugna|aponta|insurge-se|reitera|afirma)\b/,
    // em habeas corpus, só a defesa perde quando a ordem é recusada
  ) || algum(t, /\bHC$/.test(classe) || /\b(?:HC|RHC)\b/.test(classe) ? /(?:decisao|monocratica)[^.;]{0,60}? que (?:[a-z]+ )?(?:denegou|nao conheceu|nao se conheceu|indeferiu(?: liminarmente)?|negou (?:provimento|seguimento)|julgou prejudicad[oa]|conheceu (?:em parte|parcialmente)[^.;]{0,40}(?:denegou|negou))[^.;]{0,30}(?:habeas corpus|\bhc\b|writ|ordem|recurso ordinario|recurso em habeas|impetracao)/ : /$^/);
  return mp === defesa ? null : mp ? "mp" : "defesa";
}

// Fora do criminal: `partes` = {autor: "segurad|autor", reu: "inss|autarquia"} (expressões do tema).
// `partes.invertido`: ações em que quem entrou na Justiça é o lado que, no resto do tema, é o réu.
const AUTORES = "autor|autora|autores|autoras|demandantes?|requerentes?|promoventes?|exequentes?", REUS = "reu|re|reus|res|demandad[oa]s?|requerid[oa]s?|promovid[oa]s?|executad[oa]s?";
// alternativas de uma expressão, sem cortar as que estão entre parênteses
function opcoes(e) {
  const l = [""]; let n = 0;
  for (const c of e) { if (c === "|" && !n) l.push(""); else { l[l.length - 1] += c; n += c === "(" ? 1 : c === ")" ? -1 : 0; } }
  return l;
}
const livres = (base, doOutro) => doOutro ? base.split("|").filter((w) => !new RegExp(`^(?:${doOutro})$`).test(w.replace("[oa]", "a").replace(/s\?$/, ""))).join("|") || "$^" : base;
export function quemCivel(classe, ementa, partes) {
  const t = semNegados(limpo(ementa).slice(0, 2500)), nome = nomesDoRecurso(classe, t);
  if (!nome || DOIS_LADOS.test(t) || doisDonos(nome).test(t)) return null;
  const deAgora = semAnterior(t), lado = (extra, base) => {
    const P = `(?:${[base, extra].filter(Boolean).join("|")})`;
    return algum(deAgora, new RegExp(`\\b${nome}(?: [a-z]+){0,3} ${FEITO} ${POR} (?:part[e]s? )?${P}\\b`), new RegExp(`\\b${nome} (?:do|da|dos|das)(?: parte)? ${P}\\b`),
      new RegExp(`(?:insurgencia|irresignacao|inconformismo)(?: recursal)? (?:do|da|dos|das)(?: parte)? ${P}\\b`), new RegExp(`\\b(?:agravante|recorrente|embargante),? (?:o |a )?${P}\\b`));
  };
  // a palavra que o tema dá a um lado não vale para o outro: na penhora, "exequente" é o credor, mesmo sendo quem entrou com a ação
  const invertido = !!partes?.invertido && new RegExp(partes.invertido).test(t), [x, y] = invertido ? [REUS, AUTORES] : [AUTORES, REUS];
  // na ação invertida, "autor" e "réu" escritos no tema também trocam de lado
  const doTema = (p) => invertido && p ? opcoes(p).filter((w) => !["autor", "autora", "reu", "re", "demandada", "requerida"].some((g) => new RegExp(`^(?:${w})$`).test(g))).join("|") : p;
  const doAutor = doTema(partes?.autor), doReu = doTema(partes?.reu), a = livres(x, doReu), r = livres(y, doAutor);
  const donos = [...donosComDestino(t)], todos = (...x) => { const e = new RegExp(`^(?:${x.filter(Boolean).join("|")})$`); return donos.every((d) => e.test(d)); };
  if (donos.length > 1 && !todos(a, doAutor) && !todos(r, doReu)) return null;
  const autor = lado(doAutor, a), reu = lado(doReu, r);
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
