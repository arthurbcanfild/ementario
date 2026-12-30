// Extração e normalização canônica de citações jurisprudenciais (processos, súmulas e temas).
// O MESMO código roda no indexador (Node) e no navegador (leitor, conferência de citações e recomendações).
import { tribunalDoNumero, processoBr, emSegredo } from "../formatar.js";

const algarismos = (s) => String(s ?? "").replace(/\D/g, "");
const numBr = (n) => {
  const v = Number(n);
  return Number.isFinite(v) && v >= 1000 ? v.toLocaleString("pt-BR") : String(n);
};

// Classes cuja competência identifica univocamente o tribunal (evita colisões entre tribunais).
const TRIBUNAL_EXCLUSIVO = {
  RESP: "STJ", ARESP: "STJ", ERESP: "STJ", EARESP: "STJ",
  RE: "STF", ARE: "STF", ADI: "STF", ADC: "STF", ADPF: "STF", ADO: "STF",
  RR: "TST", AIRR: "TST", ERR: "TST",
};

// Normaliza sigla de classe processual para chave canônica sem pontuação.
const CLASSE_MAP = {
  resp: "RESP", aresp: "ARESP", eresp: "ERESP", earesp: "EARESP",
  re: "RE", are: "ARE", adi: "ADI", adin: "ADI", adc: "ADC", adpf: "ADPF", ado: "ADO",
  hc: "HC", rhc: "RHC", rms: "RMS", ms: "MS", rcl: "RCL", cc: "CC", ar: "AR",
  rr: "RR", airr: "AIRR", "e-rr": "ERR", err: "ERR",
  "recurso especial": "RESP",
  "agravo em recurso especial": "ARESP",
  "embargos de divergencia em recurso especial": "ERESP",
  "recurso extraordinario": "RE",
  "recurso extraordinario com agravo": "ARE",
  "acao direta de inconstitucionalidade": "ADI",
  "acao declaratoria de constitucionalidade": "ADC",
  "arguicao de descumprimento de preceito fundamental": "ADPF",
  "habeas corpus": "HC",
  "recurso em habeas corpus": "RHC",
  "recurso ordinario em habeas corpus": "RHC",
  "recurso em mandado de seguranca": "RMS",
  "mandado de seguranca": "MS",
  "reclamacao": "RCL",
  "conflito de competencia": "CC",
  "recurso de revista": "RR",
  "agravo de instrumento em recurso de revista": "AIRR",
};

const TRIBUNAIS_SIGLAS = ["STF", "STJ", "TST", "TRT12", "TSE", "TRESC", "STM", "TJSC", "TRSC", "TJPR", "TJDFT", "TJBA", "TJRR", "TJMS", "TJMT", "TJCE", "TJPE", "TJRO", "TJRN", "TJES", "TJPA", "TJPI", "TJAC", "TJSP", "TJRJ", "TJMG", "TJRS", "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TRF6", "TNU"];
const TRIBUNAL_PROXIMO_G = new RegExp(`\\b(${TRIBUNAIS_SIGLAS.join("|")}|Superior Tribunal de Justi[çc]a|Supremo Tribunal Federal|Tribunal Superior do Trabalho|Tribunal Superior Eleitoral|TRE[-/]SC|TRT[- ]?(?:12|SC))\\b`, "gi");

function normalizarTribunalTexto(s) {
  if (!s) return "";
  const u = String(s).trim().toUpperCase().replace(/^TRE[-/ ]SC$/, "TRESC").replace(/^TRT[- ]?(?:12|SC)$/, "TRT12");
  if (TRIBUNAIS_SIGLAS.includes(u)) return u === "TRSC" ? "TJSC" : u;
  if (/SUPERIOR TRIBUNAL DE JUSTI/i.test(u)) return "STJ";
  if (/SUPREMO TRIBUNAL FEDERAL/i.test(u)) return "STF";
  if (/TRIBUNAL SUPERIOR DO TRABALHO/i.test(u)) return "TST";
  if (/TRIBUNAL SUPERIOR ELEITORAL/i.test(u)) return "TSE";
  return "";
}

// Encontra o tribunal mencionado mais próximo de [inicio, fim] (evita capturar tribunal de citação anterior).
function tribunalMaisProximo(texto, inicio, fim, raio = 40) {
  const de = Math.max(0, inicio - raio);
  const ate = Math.min(texto.length, fim + raio);
  let melhor = "", dist = Infinity;
  for (const m of texto.slice(de, ate).matchAll(TRIBUNAL_PROXIMO_G)) {
    const absIni = de + m.index;
    const absFim = absIni + m[0].length;
    const d = absFim <= inicio ? (inicio - absFim) : absIni >= fim ? (absIni - fim) : 0;
    if (d < dist) {
      dist = d;
      melhor = normalizarTribunalTexto(m[1]);
    }
  }
  return melhor;
}

function normalizarClasseBase(bruta) {
  const limpa = String(bruta ?? "").replace(/\s+/g, " ").trim();
  // Em "AgInt nos EDcl no AREsp", extrai a classe-base final ("AREsp")
  const partes = limpa.split(/\s+n[oa]s?\s+/i);
  const ultima = partes.at(-1).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return CLASSE_MAP[ultima] ?? "";
}

const CNJ_RE = /(?<!\d)(\d{7})-?(\d{2})\.?(\d{4})\.?(\d)\.?(\d{2})\.?(\d{4})(?!\d)/g;
const ANTIGO_RE = /(?<!\d)(\d{4})\.(\d{6})-(\d)(?!\d)/g;
const CLASSE_WRAPPER = "(?:(?:AgInt|AgRg|EDcl|EDv|AgR|EmbDecl)(?:\\s+n[oa]s?\\s+(?:AgInt|AgRg|EDcl|EDv|EREsp|EAREsp|AREsp|REsp|RMS|RHC|HC|ARE|RE|ADI|ADC|ADPF|Rcl|MS|CC|RR|AIRR|E-RR))*)";
const CLASSE_BASE = "(?:EAREsp|EREsp|AREsp|REsp|RHC|RMS|ADPF|ADI|ADIn|ADC|ADO|ARE|AIRR|E-RR|RR|Rcl|HC|MS|RE|CC)";
const PROCESSO_SUPERIOR_RE = new RegExp(
  `\\b(${CLASSE_WRAPPER}|${CLASSE_BASE})\\s*(?:n[.ºo°]*\\s*)?(\\d{1,3}(?:\\.\\d{3})+|\\d{3,8})(?:\\/([A-Z]{2}))?(?![\\d-])`,
  "g"
);
const SV_RE = /\b(?:S[úu]mula\s+Vinculante|SV)\s*(?:n[.ºo°]*\s*)?(\d{1,3})(?:\s*(?:,|e)\s*(\d{1,3}))*\b/gi;
const SUMULA_RE = /\bS[úu]mulas?\s*(?:n[.ºo°]*\s*)?(\d{1,4}(?:\.\d{3})?(?:(?:\s*,\s*|\s+e\s+)\d{1,4}(?:\.\d{3})?)*)(?:\s*(?:\/\s*|\s+d[oa]\s+(?:c\.?\s*|e\.?\s*|colendo\s+|egr[ée]gio\s+)?)(STF|STJ|TST|TSE|TJSC|TJPR|TJDFT|TJBA|TJRR|TRF[1-6]|TNU|Superior Tribunal de Justi[çc]a|Supremo Tribunal Federal|Tribunal Superior do Trabalho))?/gi;
const TEMA_RE = /\bTemas?\s*(?:(Repetitivos?|de\s+Repercuss[ãa]o\s+Geral|RG|IRR)\s*)?(?:n[.ºo°]*\s*)?(\d{1,4}(?:\.\d{3})?(?:(?:\s*,\s*|\s+e\s+)\d{1,4}(?:\.\d{3})?)*)(?:\s*(?:\/\s*|\s+d[oa]\s+(?:c\.?\s*|e\.?\s*|colendo\s+|egr[ée]gio\s+)?)(STF|STJ|TST|TNU|Superior Tribunal de Justi[çc]a|Supremo Tribunal Federal|Tribunal Superior do Trabalho))?(?:\s+(?:de\s+)?(Repercuss[ãa]o\s+Geral|Repetitivos?|RG|IRR))?/gi;

// Identificador canônico do processo ao qual um acórdão pertence.
// Permite cruzar citações recebidas e distinguir processo com 1 acórdão vs vários acórdãos.
export function identidadeDoProcesso(doc) {
  if (!doc || emSegredo(doc)) return null;
  const proc = String(doc.processo ?? "").trim();
  const trib = normalizarTribunalTexto(doc.tribunal) || String(doc.tribunal ?? "").toUpperCase();
  if (!proc) return null;

  const mCnj = /(?<!\d)(\d{7})-?(\d{2})\.?(\d{4})\.?(\d)\.?(\d{2})\.?(\d{4})(?!\d)/.exec(proc);
  if (mCnj) return `CNJ:${mCnj.slice(1, 7).join("")}`;

  const mAnt = /(?<!\d)(\d{4})\.(\d{6})-(\d)(?!\d)/.exec(proc);
  if (mAnt && trib) return `ANTIGO:${trib}:${mAnt.slice(1, 4).join("")}`;

  // Processos de tribunais superiores e classes numeradas ("REsp 1987654", "AgInt no REsp 1987654", "RE 123456 RG")
  const mNum = /^(.*?)\s+(?:n[.ºo°]*\s*)?(\d{1,3}(?:\.\d{3})+|\d{2,8})(?:\s*(?:\/[A-Z]{2}|RG|QO|MC|ED|AgR))*$/i.exec(proc);
  if (mNum && trib) {
    const num = algarismos(mNum[2]);
    const classe = normalizarClasseBase(mNum[1]);
    if (classe && num) return `${trib}:${classe}:${num}`;
  }
  return null;
}

// Extrai citações jurisprudenciais de um texto (processos CNJ, antigos, superiores, súmulas, SV e temas).
// Deduplica por ID canônico, elimina autocitações e separa citações de alta e baixa confiança.
export function extrairCitacoes(texto, {
  proprioProcessoId = "",
  proprioNumero = "",
  proprioTribunal = "",
  siglasConhecidas = [],
  incluirBaixaConfianca = false,
  soProcessos = false,
  limite = 60,
} = {}) {
  const s = String(texto ?? "");
  if (!s.trim() || !/\d/.test(s)) return [];
  const tribProprio = normalizarTribunalTexto(proprioTribunal);
  const numProprio = algarismos(proprioNumero);
  const vistos = new Set();
  const saida = [];
  const spansCnj = [];

  const ehAutocitacao = (id, trib, num) => {
    if (proprioProcessoId && id === proprioProcessoId) return true;
    if (numProprio && num && num === numProprio && (!trib || !tribProprio || trib === tribProprio)) return true;
    return false;
  };

  const adicionar = (item) => {
    if (saida.length >= limite) return;
    if (!item.id || vistos.has(item.id)) return;
    if (item.tipo === "processo" && ehAutocitacao(item.id, item.tribunal, item.numero)) return;
    if (!incluirBaixaConfianca && item.confianca !== "alta") return;
    vistos.add(item.id);
    saida.push(item);
  };

  // 1) Processos CNJ (20 dígitos)
  if (/\d{7}/.test(s)) for (const m of s.matchAll(CNJ_RE)) {
    const numero = m.slice(1, 7).join("");
    spansCnj.push([m.index, m.index + m[0].length]);
    const tribInf = tribunalDoNumero(numero, siglasConhecidas.length ? siglasConhecidas : TRIBUNAIS_SIGLAS);
    adicionar({
      id: `CNJ:${numero}`,
      tipo: "processo",
      tribunal: tribInf || "",
      classe: "CNJ",
      numero,
      rotulo: processoBr(m[0]),
      confianca: "alta",
      indice: m.index,
    });
  }

  // 2) Processos no padrão estadual antigo (AAAA.NNNNNN-D): exige tribunal inequívoco no entorno
  if (/\d{4}\.\d{6}/.test(s)) for (const m of s.matchAll(ANTIGO_RE)) {
    const numero = m.slice(1, 4).join("");
    const trib = tribunalMaisProximo(s, m.index, m.index + m[0].length, 35);
    adicionar({
      id: trib ? `ANTIGO:${trib}:${numero}` : `ANTIGO:?:${numero}`,
      tipo: "processo",
      tribunal: trib,
      classe: "ANTIGO",
      numero,
      rotulo: trib ? `${trib} ${m[0]}` : m[0],
      confianca: trib ? "alta" : "baixa",
      indice: m.index,
    });
  }

  // 3) Processos de tribunais superiores e classes recursais (REsp, AREsp, EREsp, RE, ARE, HC, RHC, RMS, ADI, ADC, ADPF, AgInt/AgRg/EDcl...)
  if (/\d{3}/.test(s)) for (const m of s.matchAll(PROCESSO_SUPERIOR_RE)) {
    // Não captura trecho interno de número CNJ
    if (spansCnj.some(([a, b]) => m.index >= a && m.index < b)) continue;
    const classeTexto = m[1].replace(/\s+/g, " ").trim();
    const classeBase = normalizarClasseBase(classeTexto);
    const numero = algarismos(m[2]);
    const uf = m[3] ? `/${m[3]}` : "";
    if (!classeBase || numero.length < 3) continue;
    // Evita confundir "CC 2002" ou "CC 186" (Código Civil) com Conflito de Competência (números de CC no STJ têm >= 4 dígitos)
    if (classeBase === "CC" && numero.length < 5) continue;

    const tribExclusivo = TRIBUNAL_EXCLUSIVO[classeBase] ?? "";
    const tribContexto = tribunalMaisProximo(s, m.index, m.index + m[0].length, 35);
    // Classes exclusivas sempre resolvem para seu tribunal; classes compartilhadas (HC, RHC, MS, RMS, Rcl, CC) exigem tribunal explícito próximo
    const tribunal = tribExclusivo || tribContexto || "";
    const confianca = tribunal ? "alta" : "baixa";
    const id = tribunal ? `${tribunal}:${classeBase}:${numero}` : `?:${classeBase}:${numero}`;

    adicionar({
      id,
      tipo: "processo",
      tribunal,
      classe: classeBase,
      classeCompleta: classeTexto,
      numero,
      rotulo: `${classeTexto} ${numBr(numero)}${uf}`,
      confianca,
      indice: m.index,
    });
  }

  if (soProcessos) return saida;

  // 4) Súmulas Vinculantes (SV:N)
  if (/vinculante|\bsv\b/i.test(s)) for (const m of s.matchAll(SV_RE)) {
    const nums = [...m[0].matchAll(/\d{1,3}/g)].map((x) => String(Number(x[0]))).filter((n) => Number(n) > 0 && Number(n) <= 200);
    for (const n of nums) {
      adicionar({
        id: `SV:${n}`,
        tipo: "sumula_vinculante",
        tribunal: "STF",
        numero: n,
        rotulo: `Súmula Vinculante ${n}`,
        confianca: "alta",
        indice: m.index,
      });
    }
  }

  // 5) Súmulas (SUM:<TRIB>:<N>)
  if (/s[úu]mula/i.test(s)) for (const m of s.matchAll(SUMULA_RE)) {
    // Pula "Súmula Vinculante", já tratada acima
    if (/vinculante/i.test(s.slice(m.index, m.index + 24))) continue;
    const nums = [...m[1].matchAll(/\d{1,4}(?:\.\d{3})?/g)].map((x) => algarismos(x[0])).filter((n) => Number(n) > 0 && Number(n) <= 1500);
    const trib = normalizarTribunalTexto(m[2]);
    for (const n of nums) {
      adicionar({
        id: trib ? `SUM:${trib}:${n}` : `SUM:?:${n}`,
        tipo: "sumula",
        tribunal: trib,
        numero: n,
        rotulo: trib ? `Súmula ${n} do ${trib}` : `Súmula ${n}`,
        confianca: trib ? "alta" : "baixa",
        indice: m.index,
      });
    }
  }

  // 6) Temas Repetitivos / Repercussão Geral (TEMA:<TRIB>:<N>)
  if (/tema/i.test(s)) for (const m of s.matchAll(TEMA_RE)) {
    const qual = `${m[1] ?? ""} ${m[4] ?? ""}`.toLowerCase();
    const nums = [...m[2].matchAll(/\d{1,4}(?:\.\d{3})?/g)].map((x) => algarismos(x[0])).filter((n) => Number(n) > 0 && Number(n) <= 3000);
    let trib = normalizarTribunalTexto(m[3]);
    if (!trib) {
      if (/repercuss|rg/.test(qual)) trib = "STF";
      else if (/repetitiv/.test(qual)) trib = "STJ";
      else if (/irr/.test(qual)) trib = "TST";
    }
    for (const n of nums) {
      adicionar({
        id: trib ? `TEMA:${trib}:${n}` : `TEMA:?:${n}`,
        tipo: "tema",
        tribunal: trib,
        numero: n,
        rotulo: trib ? `Tema ${numBr(n)} do ${trib}` : `Tema ${numBr(n)}`,
        confianca: trib ? "alta" : "baixa",
        indice: m.index,
      });
    }
    // Continuação na mesma frase: "Temas 1.079 do STJ e 1.102 de Repercussão Geral"
    const apos = s.slice(m.index + m[0].length, m.index + m[0].length + 60);
    const mCont = /^\s+e\s+(?:n[.ºo°]*\s*)?(\d{1,4}(?:\.\d{3})?)(?:\s*(?:\/\s*|\s+d[oa]\s+)(STF|STJ|TST|TNU)|\s+(?:de\s+)?(Repercuss[ãa]o\s+Geral|Repetitivos?|RG|IRR))/i.exec(apos);
    if (mCont) {
      const n2 = algarismos(mCont[1]);
      let t2 = normalizarTribunalTexto(mCont[2]);
      if (!t2) {
        const q2 = (mCont[3] ?? "").toLowerCase();
        if (/repercuss|rg/.test(q2)) t2 = "STF";
        else if (/repetitiv/.test(q2)) t2 = "STJ";
        else if (/irr/.test(q2)) t2 = "TST";
      }
      if (n2 && t2) {
        adicionar({
          id: `TEMA:${t2}:${n2}`,
          tipo: "tema",
          tribunal: t2,
          numero: n2,
          rotulo: `Tema ${numBr(n2)} do ${t2}`,
          confianca: "alta",
          indice: m.index + m[0].length,
        });
      }
    }
  }

  return saida;
}
