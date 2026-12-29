// Leitura conservadora do resultado do recurso (lado favorecido no recurso) e dos principais óbices ou fundamentos explícitos na ementa.
// Nunca chuta: quando há ambiguidade, recurso das duas partes ou ausência de sinal claro, devolve null / [].
import { semAcento } from "./texto.js";
import { donoDoRecurso } from "./quem.js";

const norm = (s) => semAcento(String(s ?? "")).replace(/\s+/g, " ").trim();

const LADO_CONSUMIDOR = /\bconsumidor(?:a|es)?\b/;
const LADO_FORNECEDOR = /\b(?:banco|instituicao financeira|casa bancaria|operadora|plano de saude|seguradora|companhia aerea|empresa aerea|construtora|concessionaria)\b/;
const LADO_SEGURADO = /\bsegurad[oa]s?\b/;
const LADO_INSS = /\b(?:inss|autarquia)\b/;
const LADO_CONTRIBUINTE = /\bcontribuintes?\b/;
const LADO_FAZENDA = /\b(?:uniao|fazenda(?: publica| nacional)?|estado|municipio|ente publico)\b/;
const LADO_AUTOR = /\b(?:autor(?:a|es|as)?|demandantes?|requerentes?|promoventes?|exequentes?|credor(?:a|es)?|impetrantes?)\b/;
const LADO_REU = /\b(?:reu|re|reus|res|demandad[oa]s?|requerid[oa]s?|promovid[oa]s?|executad[oa]s?|devedor(?:a|es)?)\b/;

const MULTI_RECURSO = /\b(?:ambos os recursos|ambas as partes|recursos? das partes|recurso adesivo|apelo adesivo|apelacoes|primeir[oa] (?:apelo|recurso|apelante)|segund[oa] (?:apelo|recurso|apelante))\b/;

const PARES = {
  defesa: { oposto: "mp", favoravel: "Favorável à defesa", curto: "Defesa" },
  mp: { oposto: "defesa", favoravel: "Favorável à acusação (MP)", curto: "Acusação (MP)" },
  consumidor: { oposto: "fornecedor", favoravel: "Favorável ao consumidor", curto: "Consumidor" },
  fornecedor: { oposto: "consumidor", favoravel: "Favorável ao fornecedor / banco", curto: "Fornecedor / banco" },
  segurado: { oposto: "inss", favoravel: "Favorável ao segurado", curto: "Segurado" },
  inss: { oposto: "segurado", favoravel: "Favorável ao INSS", curto: "INSS" },
  contribuinte: { oposto: "fazenda", favoravel: "Favorável ao contribuinte", curto: "Contribuinte" },
  fazenda: { oposto: "contribuinte", favoravel: "Favorável à Fazenda Pública", curto: "Fazenda Pública" },
  autor: { oposto: "reu", favoravel: "Favorável à parte autora", curto: "Parte autora" },
  reu: { oposto: "autor", favoravel: "Favorável à parte ré", curto: "Parte ré" },
};

function poloDeDono(dono, materia = "") {
  if (!dono) return null;
  const s = norm(dono);
  if (/^(?:Criminal|Execução penal)$/.test(materia)) {
    if (s.includes("defesa")) return "defesa";
    if (s.includes("ministerio publico")) return "mp";
    return null;
  }
  if (LADO_CONSUMIDOR.test(s)) return "consumidor";
  if (LADO_FORNECEDOR.test(s)) return materia === "Consumidor" ? "fornecedor" : "reu";
  if (LADO_SEGURADO.test(s)) return "segurado";
  if (LADO_INSS.test(s)) return materia === "Previdenciário" ? "inss" : "reu";
  if (LADO_CONTRIBUINTE.test(s)) return "contribuinte";
  if (LADO_FAZENDA.test(s)) return materia === "Tributário" ? "fazenda" : "reu";
  const ehA = LADO_AUTOR.test(s), ehR = LADO_REU.test(s);
  if (ehA && !ehR) return "autor";
  if (ehR && !ehA) return "reu";
  return null;
}

// Normaliza polos equivalentes para checar conflito entre sinal do recorrente e sinal de mérito.
const familiaPolo = (p) => ({
  consumidor: "autor", segurado: "autor", contribuinte: "autor", autor: "autor",
  fornecedor: "reu", inss: "reu", fazenda: "reu", reu: "reu",
  defesa: "defesa", mp: "mp",
}[p] ?? null);

// Apenas frases dispositivas fechadas e inequívocas (nunca palavras soltas como "revogação da prisão").
function vencedorPorMeritoFechado(d, t) {
  if (MULTI_RECURSO.test(t) || d.tribunal === "TST") return null;
  const criminal = /^(?:Criminal|Execução penal)$/.test(d.materia ?? "") || /^(?:HC|RHC|Habeas Corpus|Apelação Criminal|RSE|Agravo de Execução)\b/i.test(d.processo ?? "");
  const achados = new Set();

  if (criminal) {
    if (/\b(?:sentenca absolutoria mantida|absolvicao mantida|mantida a absolvicao|absolvicao decretada|decretada a absolvicao|ordem concedida|concedida a ordem|habeas corpus concedid[oa]|extinta a punibilidade)\b/.test(t) &&
        !/\b(?:afastad[oa]|descabid[oa]|inviavel|impossibilidade|indeferid[oa]|rejeitad[oa]|nao ha falar em)[^.;]{0,35}(?:absolvicao|concessao da ordem|extincao da punibilidade)/.test(t)) {
      achados.add("defesa");
    }
    if (/\b(?:sentenca condenatoria mantida|condenacao mantida|mantida a condenacao|decreto condenatorio mantido|ordem denegada|denegada a ordem|habeas corpus denegad[oa]|prisao(?: preventiva)? mantida|custodia(?: cautelar)? mantida|pronuncia mantida)\b/.test(t) &&
        !/\b(?:afastad[oa]|reformad[oa]|cassad[oa]|anulad[oa]|revogad[oa])[^.;]{0,30}(?:condenacao|prisao|custodia|pronuncia)/.test(t)) {
      achados.add("mp");
    }
  } else {
    if (/\b(?:sentenca de improcedencia mantida|improcedencia(?: dos pedidos| da acao| do pleito)? mantida|mantida a improcedencia|pedidos? julgados? improcedentes|acao julgada improcedente)\b/.test(t) &&
        !/\b(?:afastad[oa]|reformad[oa]|rejeitad[oa])[^.;]{0,30}improcedencia/.test(t)) {
      achados.add("reu");
    }
    if (/\b(?:sentenca de procedencia mantida|procedencia(?: dos pedidos| da acao| do pleito)? mantida|mantida a procedencia|pedidos? julgados? procedentes|acao julgada procedente)\b/.test(t) &&
        !/\b(?:afastad[oa]|reformad[oa]|parcial procedencia|procedencia parcial)/.test(t)) {
      achados.add("autor");
    }
  }
  return achados.size === 1 ? [...achados][0] : null;
}

// Regras de óbices processuais (alta precisão) e fundamentos de mérito com polaridade verificada.
const REGRAS_MOTIVOS = [
  // --- Óbices processuais / admissibilidade ---
  {
    id: "sumula7_stj", nome: "Súmula 7/STJ (reexame de provas)", cat: "processual",
    cond: (t, d) => /\b(?:sumula(?: n\.? ?)? ?7(?:\/stj| do stj)?|enunciado(?: n\.? ?)? ?7(?:\/stj| do stj))\b/.test(t) ||
      (d.tribunal === "STJ" && /\breexame de (?:provas?|fatos|materia fatico[- ]probatoria|acervo fatico[- ]probatorio)\b/.test(t)),
    nega: /\b(?:afastad[oa]|inaplicavel|nao incide|nao esbarra na|superad[oa])[^.;]{0,30}sumula(?: n\.? ?)? ?7\b/,
  },
  {
    id: "sumula279_stf", nome: "Súmula 279/STF (reexame de provas)", cat: "processual",
    cond: (t, d) => /\bsumula(?: n\.? ?)? ?279(?:\/stf| do stf)?\b/.test(t) ||
      (d.tribunal === "STF" && /\breexame de (?:provas?|fatos|materia fatico[- ]probatoria|acervo fatico[- ]probatorio)\b/.test(t)),
  },
  {
    id: "sumula5_stj", nome: "Súmula 5/STJ (interpretação contratual)", cat: "processual",
    cond: (t) => /\b(?:sumula(?: n\.? ?)? ?5(?:\/stj| do stj)?|interpretacao de clausulas? contratuais?)\b/.test(t),
  },
  {
    id: "sumula83_stj", nome: "Súmula 83/STJ (jurisprudência consolidada)", cat: "processual",
    cond: (t) => /\b(?:sumula(?: n\.? ?)? ?83(?:\/stj| do stj)?|harmonia com a jurisprudencia(?: desta corte| do stj| consolidada))\b/.test(t),
  },
  {
    id: "ofensa_reflexa", nome: "Ofensa reflexa / matéria infraconstitucional", cat: "processual",
    cond: (t) => /\b(?:ofensa (?:reflexa|indireta)|violacao (?:reflexa|indireta)|legislacao infraconstitucional|materia infraconstitucional|sumula(?: n\.? ?)? ?636)\b/.test(t),
  },
  {
    id: "sem_rg", nome: "Ausência de repercussão geral", cat: "processual",
    cond: (t) => /\b(?:ausencia de repercussao geral|inexistencia de repercussao geral|sem repercussao geral)\b/.test(t),
  },
  {
    id: "prequestionamento", nome: "Falta de prequestionamento", cat: "processual",
    cond: (t) => /\b(?:ausencia de prequestionamento|falta de prequestionamento|nao prequestionad[oa]|sumula(?: n\.? ?)? ?(?:211|282|356)\b)\b/.test(t),
  },
  {
    id: "impugnacao", nome: "Falta de impugnação específica (Súm. 182/283)", cat: "processual",
    cond: (t) => /\b(?:sumula(?: n\.? ?)? ?(?:182|283)(?:\/st[jf])?|ausencia de impugnacao especifica|principio da dialeticidade|nao impugnou especificamente|fundamento inatacado)\b/.test(t),
  },
  {
    id: "sumula284", nome: "Deficiência de fundamentação (Súm. 284/STF)", cat: "processual",
    cond: (t) => /\b(?:sumula(?: n\.? ?)? ?284(?:\/stf| do stf)?|deficiencia (?:na|de) fundamentacao)\b/.test(t),
  },
  {
    id: "via_inadequada", nome: "Via inadequada / sucedâneo recursal", cat: "processual",
    cond: (t) => /\b(?:sucedaneo recursal|via eleita inadequada|inadequacao da via eleita|nao serve o habeas corpus como sucedaneo|habeas corpus substitutivo de recurso)\b/.test(t),
  },
  {
    id: "intempestividade", nome: "Intempestividade", cat: "processual",
    cond: (t) => /\b(?:recurso intempestivo|intempestividade(?: recursal| do recurso| reconhecida)?|fora do prazo legal)\b/.test(t),
    nega: /\b(?:afastada a intempestividade|recurso tempestivo|tempestividade comprovada)\b/,
  },
  {
    id: "desercao", nome: "Deserção / falta de preparo", cat: "processual",
    cond: (t) => /\b(?:desercao|recurso deserto|ausencia de preparo|falta de preparo)\b/.test(t),
    nega: /\b(?:afastada a desercao|desercao afastada)\b/,
  },
  {
    id: "inovacao", nome: "Inovação recursal", cat: "processual",
    cond: (t) => /\binovacao recursal\b/.test(t),
    nega: /\b(?:inocorr[eê]ncia|ausencia|nao ha) de? inovacao recursal\b/,
  },
  {
    id: "supressao", nome: "Supressão de instância", cat: "processual",
    cond: (t) => /\bsupressao de instancia\b/.test(t),
    nega: /\b(?:nao ha|ausencia de|sem) supressao de instancia\b/,
  },
  {
    id: "perda_objeto", nome: "Perda de objeto / recurso prejudicado", cat: "processual",
    cond: (t) => /\b(?:perda superveniente do objeto|perda de objeto|recurso prejudicado|habeas corpus prejudicado)\b/.test(t),
  },
  {
    id: "prescricao", nome: "Prescrição / decadência reconhecida", cat: "processual",
    cond: (t) => /\b(?:prescricao(?: quinquenal| trienal| bienal| intercorrente| da pretensao(?: punitiva| executoria)?)? (?:reconhecida|consumada|configurada|caracterizada|decretada|mantida)|reconhecida a prescricao|decretada a prescricao|extinta a punibilidade pela prescricao|decadencia (?:reconhecida|consumada|configurada))\b/.test(t),
    nega: /\b(?:prescricao afastada|inocorr[eê]ncia de prescricao|nao ocorrencia de prescricao|afastada a prescricao|rejeitada a prejudicial de prescricao|nao ha falar em prescricao)\b/,
  },
  {
    id: "cerceamento", nome: "Cerceamento de defesa reconhecido", cat: "processual",
    cond: (t) => /\b(?:cerceamento de defesa (?:configurado|caracterizado|reconhecido|evidenciado)|configurado o cerceamento de defesa|nulidade da sentenca por cerceamento)\b/.test(t),
    nega: /\b(?:inocorr[eê]ncia de cerceamento|ausencia de cerceamento|cerceamento de defesa nao (?:caracterizado|configurado)|cerceamento de defesa afastado|nao ha cerceamento)\b/,
  },

  // --- Fundamentos de mérito com polaridade explícita ---
  {
    id: "mero_aborrecimento", nome: "Mero aborrecimento / dano moral afastado", cat: "merito",
    cond: (t) => /\b(?:mero aborrecimento|mero dissabor|inexistencia de dano moral|dano moral nao (?:configurado|caracterizado|presumido)|nao caracterizacao de dano moral|ausencia de dano moral)\b/.test(t),
    nega: /\b(?:ultrapassa o mero|extrapola o mero|supera o mero|nao se trata de mero|afastado o mero|transborda o mero)\b/,
  },
  {
    id: "dano_in_re_ipsa", nome: "Dano moral presumido (in re ipsa)", cat: "merito",
    cond: (t) => /\b(?:dano moral in re ipsa|dano moral presumido|abalo moral in re ipsa)\b/.test(t),
    nega: /\b(?:nao (?:caracterizac|configurac|e|se configura|ha|e caso de|presumid)|afastad[oa]|inaplicavel|ausencia de|inexistencia de|descabimento)[^.;]{0,35}(?:in re ipsa|dano moral presumido)|(?:in re ipsa|dano moral presumido)[^.;]{0,25}(?:afastad[oa]|nao configurad[oa]|nao caracterizad[oa]|inaplicavel|inocorrente)\b/,
  },
  {
    id: "sumula385", nome: "Súmula 385/STJ (inscrição preexistente)", cat: "merito",
    cond: (t) => /\b(?:sumula(?: n\.? ?)? ?385|inscricoes? preexistentes?|anotacoes? preexistentes?)\b/.test(t),
    nega: /\b(?:afastad[oa]|inaplicavel|nao se aplica)[^.;]{0,25}sumula(?: n\.? ?)? ?385\b/,
  },
  {
    id: "falha_servico", nome: "Falha na prestação do serviço", cat: "merito",
    cond: (t) => /\b(?:falha na prestacao do servico|defeito na prestacao do servico)\b/.test(t),
    nega: /\b(?:ausencia de falha|inexistencia de falha|nao houve falha|sem falha na prestacao|falha na prestacao(?: do servico)? nao (?:comprovada|demonstrada|configurada|evidenciada))\b/,
  },
  {
    id: "culpa_exclusiva", nome: "Culpa exclusiva / exercício regular de direito", cat: "merito",
    cond: (t) => /\b(?:culpa exclusiva d[oa]|fato exclusivo d[oa] consumidor|exercicio regular de direito|fortuito externo)\b/.test(t),
    nega: /\b(?:afastad[oa]|nao configurad[oa]|nao caracterizad[oa]|inocorr[eê]ncia de|ausencia de)[^.;]{0,30}(?:culpa exclusiva|fato exclusivo|exercicio regular|fortuito externo)\b/,
  },
  {
    id: "ausencia_prova", nome: "Ausência / insuficiência de provas", cat: "merito",
    cond: (t) => /\b(?:insuficiencia probatoria|insuficiencia de provas|in dubio pro reo|fragilidade probatoria|nao se desincumbiu do onus(?: probatorio| da prova)?|ausencia de provas?(?: minimas| suficientes)?|ausencia de comprovacao)\b/.test(t),
    nega: /\b(?:conjunto probatorio robusto|autoria e materialidade(?: devidamente)? comprovadas|provas? suficientes?|suficiencia probatoria)\b/,
  },
  {
    id: "insignificancia_afastada", nome: "Insignificância afastada (reiteração/reprovabilidade)", cat: "merito",
    cond: (t) => /\b(?:insignificancia|bagatela)\b/.test(t) &&
      /\b(?:inaplicabilidade|inaplicavel|inviabilidade|inviavel|afastamento|afastad[oa]|rejeitad[oa]|nao (?:incide|se aplica)|descabid[oa])[^;]{0,45}(?:insignificancia|bagatela)|(?:insignificancia|bagatela)[^;]{0,45}(?:inaplicavel|inviavel|inviabilidade|inaplicabilidade|afastad[oa]|rejeitad[oa]|descabid[oa]|nao (?:incide|se aplica))\b/.test(t),
  },
  {
    id: "insignificancia_aplicada", nome: "Princípio da insignificância aplicado", cat: "merito",
    cond: (t) => /\b(?:principio da insignificancia|crime de bagatela)\b/.test(t) &&
      /\b(?:incidencia|aplicabilidade|aplicacao|reconhecid[oa]|aplicad[oa]|atipicidade material)[^;]{0,40}(?:insignificancia|bagatela)|(?:insignificancia|bagatela)[^;]{0,35}(?:incidencia|aplicad[oa]|reconhecid[oa]|atipicidade material)\b/.test(t),
    nega: /\b(?:inaplicabilidade|inaplicavel|inviabilidade|inviavel|afastamento|afastad[oa]|nao (?:incide|se aplica)|ausencia de atipicidade)\b/,
  },
  {
    id: "art226_nulo", nome: "Nulidade do reconhecimento (art. 226 CPP)", cat: "merito",
    cond: (t) => /\b(?:art\.? 226|reconhecimento fotografico|reconhecimento pessoal|reconhecimento de pessoas)\b/.test(t) &&
      /\b(?:nulidade(?: do reconhecimento)? reconhecida|reconhecimento(?: fotografico| pessoal)? nulo|ilicitude do reconhecimento|absolvicao que se impoe|inobservancia do art\.? 226[^.;]{0,45}(?:nulidade|absolvicao|ilicitude))\b/.test(t),
    nega: /\b(?:nao acolhimento|mero vicio formal|conjunto probatorio robusto|provas? autonomas?|outras provas|nulidade afastada|nulidade rejeitada)\b/,
  },
  {
    id: "art226_mantido", nome: "Reconhecimento mantido (provas autônomas)", cat: "merito",
    cond: (t) => /\b(?:art\.? 226|reconhecimento fotografico|reconhecimento pessoal)\b/.test(t) &&
      /\b(?:provas? autonomas?|conjunto probatorio robusto|outras provas independentes|corroborado por outros elementos|mero vicio formal)\b/.test(t),
  },
  {
    id: "busca_nula", nome: "Nulidade de busca pessoal/domiciliar", cat: "merito",
    cond: (t) => /\b(?:busca pessoal|busca domiciliar|ingresso em domicilio|invasao de domicilio)\b/.test(t) &&
      /\b(?:ausencia de fundada suspeita|ausencia de fundadas razoes|nulidade das provas|provas ilicitas|ilicitude da busca|ilicitude das provas)\b/.test(t),
    nega: /\b(?:fundadas razoes presentes|fundada suspeita (?:configurada|evidenciada|presente)|legalidade da busca|nulidade afastada|licitude da busca)\b/,
  },
  {
    id: "trafico_priv_afastado", nome: "Tráfico privilegiado afastado (dedicação criminosa)", cat: "merito",
    cond: (t) => /\b(?:trafico privilegiado|art\.? 33,? § ?4|redutor do trafico)\b/.test(t) &&
      /\b(?:afastad[oa]|inaplicavel|inviavel|impossibilidade|dedicacao a atividades criminosas|reincidencia|integrar organizacao criminosa)\b/.test(t),
    nega: /\b(?:afastada a dedicacao|nao comprovada a dedicacao|ausencia de prova da dedicacao|aplicacao do redutor|reconhecido o trafico privilegiado)\b/,
  },
  {
    id: "ordem_publica", nome: "Prisão mantida (garantia da ordem pública)", cat: "merito",
    cond: (t) => /\b(?:garantia da ordem publica|gravidade concreta|risco de reiteracao)\b/.test(t) &&
      /\b(?:prisao(?: preventiva)? mantida|manutencao da prisao|custodia(?: cautelar)? mantida|requisitos(?: do art\.? 312)? (?:presentes|preenchidos|atendidos)|ordem denegada)\b/.test(t),
    nega: /\b(?:prisao revogada|revogacao da prisao|relaxamento da prisao|ordem concedida|ausencia de fundamentacao idonea)\b/,
  },
];

export function extrairMotivos(d, max = 2) {
  const t = norm(d?.ementa);
  if (!t) return [];
  const achados = [];
  for (const r of REGRAS_MOTIVOS) {
    if (!r.cond(t, d)) continue;
    if (r.nega && r.nega.test(t)) continue;
    achados.push({ id: r.id, nome: r.nome, cat: r.cat });
    if (achados.length >= max) break;
  }
  return achados;
}

// Preferir o dispositivo; na ementa estruturada não interpretar tese abstrata
// ou lista de precedentes como se fosse a decisão deste processo.
function conclusoes(d) {
  const e = norm(d?.ementa);
  const titulo = /\b(?:(?:iv|v)\s*[.\-–)]\s*dispositivo(?:\s+e\s+tese)?\b\s*[:.]?|dispositivo(?:\s+e\s+tese)?\s*:)\s*/.exec(e);
  const semAnexos = (t) => t.split(/\b(?:tese(?:s)? de julgamento|dispositivos relevantes citados|jurisprudencia relevante citada|legislacao(?: relevante)? citada)\s*:/)[0];
  const trecho = titulo ? semAnexos(e.slice(titulo.index + titulo[0].length)) : semAnexos(e).slice(-650);
  return [norm(d?.decisao), trecho].filter(Boolean);
}

// Só em formulações afirmativas e explícitas. Não interpretar pedidos, citação
// de decisão anterior ou negação como efeito efetivamente determinado.
const EFEITOS = [
  { id: "ordem_de_oficio", nome: "Ordem concedida de ofício",
    re: /\b(?:ordem|habeas corpus) concedid[ao]\s*,?\s*(?:de|ex) oficio\b|\bconced(?:er|eu|e-se|ida|ido)\s+[\s"'“”]*(?:a\s+ordem|habeas corpus|o\s+habeas corpus)[\s"'“”]*,?\s*(?:de|ex) oficio\b|\bconced(?:er|eu|e-se)\s*,?\s*(?:de|ex) oficio\s*,?\s*(?:a ordem|o habeas corpus|habeas corpus)\b/ },
  { id: "sentenca_anulada", nome: "Sentença anulada ou cassada",
    re: /\b(?:sentenca (?:anulada|cassada|desconstituida)|(?:anular|cassar|desconstituir)\s+(?:(?:de oficio|integralmente)\s+)?a sentenca|(?:anula|cassa|desconstitui)-se a sentenca|(?:anulada|cassada|desconstituida) a sentenca)\b/ },
];
const HISTORICO = /\b(?:anteriormente|na origem|pelo juizo de origem|em julgamento anterior|em outro processo|no julgamento anterior|em precedente)\b/;
const NAO_AFIRMA = /\b(?:nao|sem|impossibilidade de|inviabilidade de|descabimento de|pedido de|pretensao de|pretende|requer|requerimento|pleiteia|busca|postula|possibilidade de|necessidade de|hipotese|precedente|alega|sustenta)\b/;
function temEfeito(texto, re) {
  for (const frase of texto.split(/[.;](?:\s|$)/)) {
    const m = re.exec(frase);
    if (!m || HISTORICO.test(frase.slice(m.index, m.index + m[0].length + 55))) continue;
    const antes = frase.slice(Math.max(0, m.index - 65), m.index);
    // "não conhecer ... e conceder de ofício": o não se refere ao conhecimento.
    const contexto = antes.split(/\b(?:mas|porem|contudo|entretanto)\b/).at(-1);
    // Só remove a negativa se houver um comando autônomo posterior ("e conceder").
    const contextoSeguro = /\bnao conhecer\b[^.;]{0,55}\be\s*$/.test(antes) ? "" : contexto;
    if (NAO_AFIRMA.test(contextoSeguro) || HISTORICO.test(antes)) continue;
    if (/\b(?:pedido|pretensao|requerimento)\s+(?:de|para)\s*$/.test(antes)) continue;
    if (/^\s*(?:e?\s*indeferid[ao]|afastad[ao]|rejeitad[ao]|nao acolhid[ao])\b/.test(frase.slice(m.index + m[0].length))) continue;
    // Infinitivo de anulação só quando houver comando decisório explícito.
    if (/^(?:anular|cassar|desconstituir)\b/.test(m[0]) && !/\b(?:dar|deu|da-se|dando)\b[^.;]{0,100}\bprovimento\b[^.;]{0,100}\bpara\s*$/.test(antes) &&
        !/\b(?:anular|cassar|desconstituir) de oficio\b/.test(m[0]) &&
        !/\b(?:decidem|decidiram|por unanimidade|por maioria|acordam)\b[\s,:]*$/.test(antes)) continue;
    return true;
  }
  return false;
}
export function efeitosDoJulgamento(d) {
  const textos = conclusoes(d);
  return EFEITOS.filter(x => textos.some(t => temEfeito(t, x.re))).map(({id, nome}) => ({id, nome}));
}

export function analisarDesfecho(d, dono = d ? donoDoRecurso(d) : null) {
  if (!d) return { vencedor: null, motivos: [], efeitos: [] };
  const t = norm(d.ementa), motivos = extrairMotivos(d, 2), efeitos = efeitosDoJulgamento(d);
  const finais = conclusoes(d);
  const multiplos = MULTI_RECURSO.test(t) || finais.some(f => /\b(?:ambos os recursos|ambas as partes|conhecer dos recursos|negar-lhes provimento|dar-lhes provimento|recursos de ambas)\b/.test(f));
  // Não conhecer não é julgar o mérito. Anulação, concessão de ofício,
  // recurso de ambas as partes e óbices processuais também tornam insegura
  // a inferência entre o resultado formal e um lado favorecido.
  if (multiplos || efeitos.length || !["aceitou", "negou"].includes(d.resultado) ||
      motivos.some(m => m.cat === "processual")) return { vencedor: null, motivos, efeitos };

  const poloRecorrente = poloDeDono(dono, d.materia);
  const poloFormal = d.resultado === "aceitou" ? poloRecorrente : PARES[poloRecorrente]?.oposto;
  const meritos = new Set(finais.map(f => vencedorPorMeritoFechado(d, f)).filter(Boolean));
  const merito = meritos.size === 1 ? [...meritos][0] : null;
  const conflito = meritos.size > 1 || (merito && poloFormal && familiaPolo(merito) !== familiaPolo(poloFormal));
  const polo = !conflito && (poloFormal || merito);
  const vencedor = polo ? {
    polo, rotulo: PARES[polo].favoravel, curto: PARES[polo].curto,
    confianca: poloFormal ? "alta" : "media",
    origem: poloFormal ? "resultado formal do recurso e recorrente identificado" : "desfecho explícito no final da ementa",
  } : null;
  return { vencedor, motivos, efeitos };
}

export function resumirDesfechos(docs = []) {
  docs = docs.filter(Boolean);
  const analisados = docs.length;
  const ladosMap = new Map();
  const motivosMap = new Map(), efeitosMap = new Map();
  let comVencedor = 0;

  for (const d of docs) {
    const { vencedor, motivos, efeitos } = analisarDesfecho(d);
    for (const e of efeitos) {
      const cur = efeitosMap.get(e.id) ?? { ...e, n: 0 }; cur.n++; efeitosMap.set(e.id, cur);
    }
    if (vencedor) {
      comVencedor++;
      const cur = ladosMap.get(vencedor.polo) ?? { polo: vencedor.polo, rotulo: vencedor.curto, n: 0 };
      cur.n++;
      ladosMap.set(vencedor.polo, cur);
    }
    for (const m of motivos) {
      const cur = motivosMap.get(m.id) ?? { ...m, n: 0 };
      cur.n++;
      motivosMap.set(m.id, cur);
    }
  }

  const lados = comVencedor >= 3 && comVencedor / Math.max(1, analisados) >= 0.2
    ? [...ladosMap.values()].sort((a, b) => b.n - a.n)
    : [];
  const motivos = [...motivosMap.values()]
    .filter((m) => m.n >= (analisados <= 5 ? 1 : 2))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);

  return { analisados, comVencedor, lados, motivos, efeitos: [...efeitosMap.values()] };
}

function favoravelComArtigo(nome) {
  const n = String(nome ?? "").trim();
  if (!n) return "Favorável";
  const s = norm(n);
  if (/^(?:defesa|fazenda|parte|uniao|autarquia|operadora|seguradora|companhia|empresa|concessionaria|construtora|mae|re|res|autora|autoras|vitima|familia)\b/.test(s)) {
    return `Favorável à ${n}`;
  }
  if (/^(?:os |as )/.test(s)) return `Favorável a ${n}`;
  return `Favorável ao ${n}`;
}

// Calcula o desfecho consolidado no recurso sobre 100% do cubo de um tema (sem amostra):
// recurso do lado A aceito + recurso do lado B negado = resultado formal favorável ao lado A.
// O cubo não contém os efeitos individuais: não inclui não conhecimento.
export function desfechoDoCubo(porQuem = {}, nomeQuem = (q) => q) {
  const par = (porQuem.defesa || porQuem.mp) ? ["defesa", "mp"]
    : (porQuem.autor || porQuem.reu) ? ["autor", "reu"]
    : null;
  if (!par) return null;
  const [a, b] = par;
  const pA = porQuem[a]?.placar ?? {}, pB = porQuem[b]?.placar ?? {};
  const favorA = (pA.aceitou ?? 0) + (pB.negou ?? 0);
  const favorB = (pB.aceitou ?? 0) + (pA.negou ?? 0);
  const parcial = (pA.em_parte ?? 0) + (pB.em_parte ?? 0);
  const total = favorA + favorB + parcial;
  if (!total) return null;
  const linhas = [
    { chave: a, rotulo: favoravelComArtigo(nomeQuem(a)), n: favorA },
    { chave: b, rotulo: favoravelComArtigo(nomeQuem(b)), n: favorB },
  ].sort((x, y) => y.n - x.n);
  if (parcial > 0) linhas.push({ chave: "parcial", rotulo: "Provimento parcial", n: parcial });
  return { total, favorA, favorB, parcial, linhas };
}
