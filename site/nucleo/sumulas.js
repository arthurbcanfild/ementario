// Normalização e busca instantânea de súmulas, temas repetitivos, OJs e enunciados.
import { semAcento } from "./texto.js";

export const ORIGENS = Object.freeze(["STF", "STJ", "TST", "CJF", "FONAJE", "FONAJEF", "FONAVID", "Outras"]);
export const TIPOS = Object.freeze({
  sumula: "Súmulas",
  tema: "Temas e repetitivos",
  oj: "OJs do TST",
  enunciado: "Enunciados",
});

const NOME_STF = {
  RG: (n) => `Tema ${n} do STF (repercussão geral)`,
  SV: (n) => `Súmula Vinculante ${n} do STF`,
  ADI: (n) => `ADI ${n} do STF`,
};
const NOME_TST = {
  IRR: (n) => `Tema ${n} do TST (recurso repetitivo)`,
  SUM: (n) => `Súmula ${n} do TST`,
  OJ1: (n) => `OJ ${n} da SDI-1 do TST`,
  OJT: (n) => `OJ transitória ${n} da SDI-1 do TST`,
  OJ2: (n) => `OJ ${n} da SDI-2 do TST`,
  OJC: (n) => `OJ ${n} da SDC do TST`,
  OJP: (n) => `OJ ${n} do Pleno do TST`,
};

const limparAguardando = (t) => (/^\W*aguardando/i.test(t ?? "") ? "" : String(t ?? "").trim());
const ehCancelada = (x) => Boolean(x.cancelada) || /^\W*(?:cancelad|revogad|prejudicad)/i.test(x.situacao ?? "") || /^\W*(?:cancelad|revogad|prejudicad)/i.test(x.texto ?? "");
const norm = (s) => semAcento(String(s ?? "")).toLowerCase().replace(/\s+/g, " ").trim();

function itemBase(x) {
  const texto = String(x.texto ?? "").trim();
  const questao = String(x.questao ?? "").trim();
  const titulo = String(x.titulo ?? "").trim();
  const leis = String(x.leis ?? "").trim();
  return {
    id: x.id,
    origem: x.origem,
    tipo: x.tipo,
    subtipo: x.subtipo ?? "",
    colecao: x.colecao ?? "",
    serie: x.serie ?? "",
    assuntos: Array.isArray(x.assuntos) ? x.assuntos : [],
    editorial: Boolean(x.editorial),
    nota: x.nota ?? "",
    conferir: x.conferir ?? "",
    edicao: x.edicao ?? "",
    consultado: x.consultado ?? "",
    numero: x.numero != null ? String(x.numero) : "",
    titulo,
    texto: texto || questao,
    questao: texto && questao && texto !== questao ? questao : "",
    semTese: Boolean(x.semTese),
    cancelada: Boolean(x.cancelada),
    situacao: String(x.situacao ?? "").trim(),
    julgado: String(x.julgado ?? "").trim(),
    leis,
    link: String(x.link ?? "").trim(),
    busca: norm(`${x.origem} ${titulo} ${texto} ${questao} ${leis} ${x.subtipo ?? ""} ${x.serie ?? ""} ${(x.assuntos ?? []).join(" ")}`),
    tituloNorm: norm(`${titulo} ${x.origem}`),
  };
}

export function montarCatalogo({ stj = null, stf = null, tst = null, enunciados = null } = {}) {
  const itens = [];

  if (stf?.itens) {
    for (const x of stf.itens) {
      const fn = NOME_STF[x.tipo];
      if (!fn) continue;
      const tese = limparAguardando(x.tese);
      const tipo = x.tipo === "SV" ? "sumula" : "tema";
      itens.push(itemBase({
        id: `STF-${x.tipo}-${x.numero}`,
        origem: "STF",
        tipo,
        subtipo: x.tipo,
        numero: x.numero,
        titulo: fn(x.numero),
        texto: tese,
        questao: x.questao,
        semTese: tipo === "tema" && !tese,
        cancelada: ehCancelada(x),
        situacao: x.situacao,
        julgado: x.atualizado?.slice?.(0, 10) ?? "",
        link: x.link,
      }));
    }
  }

  if (stj) {
    for (const x of stj.sumulas ?? []) {
      itens.push(itemBase({
        id: `STJ-SUM-${x.numero}`,
        origem: "STJ",
        tipo: "sumula",
        subtipo: "SUM",
        numero: x.numero,
        titulo: `Súmula ${x.numero} do STJ`,
        texto: x.texto,
        cancelada: ehCancelada(x),
        situacao: x.cancelada ? "Cancelada" : "",
        julgado: x.julgado,
        link: x.link,
      }));
    }
    for (const x of stj.temas ?? []) {
      const tese = limparAguardando(x.tese);
      const titulo = x.tipo === "IAC"
        ? `IAC ${x.numero} do STJ`
        : x.relevancia
          ? `Tema ${x.numero} do STJ (relevância)`
          : `Tema repetitivo ${x.numero} do STJ`;
      itens.push(itemBase({
        id: `STJ-${x.tipo}-${x.numero}`,
        origem: "STJ",
        tipo: "tema",
        subtipo: x.tipo,
        numero: x.numero,
        titulo,
        texto: tese,
        questao: x.questao,
        semTese: !tese,
        cancelada: ehCancelada(x),
        situacao: !tese && /^\W*aguardando/i.test(x.tese ?? "") ? "Já julgado; tese por publicar" : x.situacao,
        julgado: x.julgado,
        leis: x.assuntos,
        link: x.link,
      }));
    }
  }

  if (tst?.itens) {
    for (const x of tst.itens) {
      const fn = NOME_TST[x.tipo];
      if (!fn) continue;
      const tese = limparAguardando(x.tese);
      const tipo = x.tipo === "SUM" ? "sumula" : x.tipo === "IRR" ? "tema" : "oj";
      itens.push(itemBase({
        id: `TST-${x.tipo}-${x.numero}`,
        origem: "TST",
        tipo,
        subtipo: x.tipo,
        numero: x.numero,
        titulo: fn(x.numero),
        texto: tese || x.titulo,
        questao: x.questao,
        semTese: tipo === "tema" && !tese,
        cancelada: ehCancelada(x),
        situacao: x.situacao || (x.cancelada ? "Cancelada" : ""),
        link: x.link,
      }));
    }
  }

  if (enunciados?.itens) {
    for (const x of enunciados.itens) {
      itens.push(itemBase({
        id: x.id,
        origem: x.origem,
        tipo: "enunciado",
        subtipo: x.jornada ?? "",
        colecao: x.colecao,
        serie: x.serie,
        assuntos: x.assuntos,
        editorial: x.editorial,
        nota: x.nota,
        conferir: x.conferir,
        edicao: x.edicao,
        consultado: x.consultado,
        numero: x.numero,
        titulo: x.titulo,
        texto: x.texto,
        cancelada: ehCancelada(x),
        situacao: x.situacao ?? "",
        leis: x.leis ?? "",
        link: x.link,
      }));
    }
  }

  return itens;
}

const ORDEM_TIPO = { sumula: 0, tema: 1, oj: 2, enunciado: 3 };
const ORDEM_ORIGEM = { STF: 0, STJ: 1, TST: 2, CJF: 3, FONAJE: 4, FONAJEF: 5, FONAVID: 6, Outras: 7 };

export function interpretarConsultaSumula(texto) {
  const q = norm(texto);
  if (!q) return { q: "", palavras: [], numero: "", tipoHint: "", origemHint: "" };
  const forum = /\b(fonaje|fonajef|fonavid)\b/.exec(q);
  if (forum) {
    const categoria = /\b(civ(?:el|eis|il)|criminal|criminais|fazenda(?: publica)?)\b/.exec(q);
    const apenasNumero = q.replace(forum[0], "").replace(categoria?.[0] ?? "", "")
      .replace(/[·\-–—/:,]+/g, " ")
      .replace(/\b(?:enunciado|enunc\.?|do|da|numero)\b/g, "").replace(/\bn[ºo°.]+\s*/g, "").trim();
    if (/^\d{1,5}$/.test(apenasNumero)) {
      const colecaoHint = categoria?.[0].startsWith("civ") ? "fonaje-civel" : categoria?.[0].startsWith("crim") ? "fonaje-criminal" : categoria?.[0].startsWith("fazenda") ? "fonaje-fazenda" : "";
      return { q, palavras: [], numero: String(Number(apenasNumero)), tipoHint: "enunciado", origemHint: forum[0].toUpperCase(), colecaoHint };
    }
  }
  const mNum = /^(?:(stf|stj|tst|cjf)\s+)?(?:(sumula vinculante|sv|sumula|sum\.?|tema repetitivo|tema|oj|orientacao jurisprudencial|enunciado|enunc\.?|iac|adi)\s*(?:n(?:[ºo°.]|\.?[ºo°]|umero)?\s*)?)?(\d{1,5})(?:\s*(?:d[oa]\s*)?(stf|stj|tst|cjf))?$/i.exec(q);
  const palavras = q.split(/\s+/).filter((p) => p.length > 1 || /^\d+$/.test(p));
  if (!mNum) return { q, palavras, numero: "", tipoHint: "", origemHint: "" };
  const pTipo = (mNum[2] ?? "").toLowerCase();
  const origemCapturada = mNum[4] || mNum[1] || "";
  const tipoHint = /^(sum|sv)/.test(pTipo) ? "sumula" : /^(tema|iac|adi)/.test(pTipo) ? "tema" : /^(oj|orientacao)/.test(pTipo) ? "oj" : /^enunc/.test(pTipo) ? "enunciado" : "";
  const origemHint = origemCapturada ? origemCapturada.toUpperCase() : pTipo === "sv" || pTipo === "sumula vinculante" || pTipo === "adi" ? "STF" : pTipo === "oj" || pTipo === "orientacao jurisprudencial" ? "TST" : "";
  return { q, palavras, numero: String(Number(mNum[3])), tipoHint, origemHint };
}

export function filtrarCatalogo(itens, { texto = "", origem = "", tipo = "", colecao = "", incluirCanceladas = false } = {}) {
  const info = interpretarConsultaSumula(texto);
  const buscaExataNumero = Boolean(info.numero);

  const candidatos = [];
  for (const item of itens) {
    if (origem && item.origem !== origem) continue;
    if (tipo && item.tipo !== tipo) continue;
    if (colecao && item.colecao !== colecao) continue;
    if (buscaExataNumero && info.origemHint && ["FONAJE", "FONAJEF", "FONAVID"].includes(info.origemHint) &&
      (item.origem !== info.origemHint || item.numero !== info.numero || (info.colecaoHint && item.colecao !== info.colecaoHint))) continue;
    if (item.cancelada && !incluirCanceladas && !(buscaExataNumero && item.numero === info.numero)) continue;

    let pontos = 0;
    if (info.q) {
      if (buscaExataNumero) {
        const mesmoNum = item.numero === info.numero;
        const bateTexto = info.palavras.every((w) => item.busca.includes(w));
        if (!mesmoNum && !bateTexto) continue;
        if (mesmoNum) {
          pontos += 100;
          if (!info.tipoHint || item.tipo === info.tipoHint) pontos += 50;
          if (!info.origemHint || item.origem === info.origemHint) pontos += 40;
          if (!item.cancelada) pontos += 10;
        } else {
          pontos += 15;
        }
      } else {
        if (!info.palavras.every((w) => item.busca.includes(w))) continue;
        if (item.tituloNorm.includes(info.q)) pontos += 80;
        else if (info.palavras.every((w) => item.tituloNorm.includes(w))) pontos += 50;
        if (item.busca.includes(info.q)) pontos += 30;
        if (!item.cancelada) pontos += 5;
      }
    }
    candidatos.push({ item, pontos });
  }

  candidatos.sort((a, b) =>
    b.pontos - a.pontos ||
    (ORDEM_ORIGEM[a.item.origem] ?? 9) - (ORDEM_ORIGEM[b.item.origem] ?? 9) ||
    (ORDEM_TIPO[a.item.tipo] ?? 9) - (ORDEM_TIPO[b.item.tipo] ?? 9) ||
    (Number(b.item.numero) || 0) - (Number(a.item.numero) || 0)
  );
  return candidatos.map((c) => c.item);
}

const cortarPrevia = (s, max = 96) => {
  const limpo = String(s ?? "").replace(/\s+/g, " ").trim();
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max);
  const ultimoEspaco = corte.lastIndexOf(" ");
  return (ultimoEspaco > max * 0.6 ? corte.slice(0, ultimoEspaco) : corte).replace(/[.,;:–—-]+$/, "") + "…";
};

export function previaSumula(item, max = 96, { foraDoFiltro = false } = {}) {
  const partes = [item.origem === "Outras" ? "CNJ / Outras" : item.origem];
  if (foraDoFiltro && TIPOS[item.tipo]) partes.push(`em ${TIPOS[item.tipo]}`);
  if (item.cancelada) partes.push(item.situacao || "Cancelada");
  else if (item.semTese) partes.push("Ainda sem tese");
  const corpo = item.texto || (item.assuntos?.length ? item.assuntos.join(" · ") : "");
  if (corpo) partes.push(cortarPrevia(corpo, max));
  return partes.join(" · ");
}

export function sugerirSumulas(itens, { texto = "", origem = "", tipo = "", colecao = "", incluirCanceladas = false } = {}, limite = 6) {
  const bruto = String(texto ?? "").trim();
  if (!bruto || (!/\d/.test(bruto) && bruto.length < 2)) {
    return { itens: [], total: 0, foraDoFiltro: false };
  }
  const info = interpretarConsultaSumula(bruto);
  const conflitoTipo = Boolean(tipo && info.tipoHint && info.tipoHint !== tipo);
  const conflitoOrigem = Boolean(origem && info.origemHint && info.origemHint !== origem);
  const conflitoColecao = Boolean(colecao && ((info.origemHint && info.origemHint !== origem) || (info.colecaoHint && info.colecaoHint !== colecao)));
  const dentro = filtrarCatalogo(itens, { texto: bruto, origem, tipo, colecao, incluirCanceladas });
  if (dentro.length && !conflitoTipo && !conflitoOrigem && !conflitoColecao) {
    return { itens: dentro.slice(0, limite).map((item) => ({ item, foraDoFiltro: false })), total: dentro.length, foraDoFiltro: false };
  }
  if (!origem && !tipo && !colecao) {
    return { itens: [], total: 0, foraDoFiltro: false };
  }
  const filtroAmplo = {
    texto: bruto,
    incluirCanceladas,
    tipo: conflitoTipo ? info.tipoHint : (dentro.length ? tipo : ""),
    origem: conflitoOrigem ? info.origemHint : (dentro.length ? origem : ""),
    colecao: (conflitoOrigem || conflitoColecao || !dentro.length) ? (info.colecaoHint ?? "") : colecao,
  };
  let fora = filtrarCatalogo(itens, filtroAmplo);
  if (!fora.length && (filtroAmplo.tipo || filtroAmplo.origem || filtroAmplo.colecao)) {
    fora = filtrarCatalogo(itens, { texto: bruto, incluirCanceladas });
  }
  if (fora.length) {
    return { itens: fora.slice(0, limite).map((item) => ({ item, foraDoFiltro: true })), total: fora.length, foraDoFiltro: true };
  }
  return { itens: dentro.slice(0, limite).map((item) => ({ item, foraDoFiltro: false })), total: dentro.length, foraDoFiltro: false };
}

const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const VAZIAS_DESTAQUE = new Set(["de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "ao", "aos", "ou", "por", "para", "com", "sem"]);

export function destacarTexto(texto, consulta) {
  const s = String(texto ?? "");
  const termos = [...new Set(norm(consulta).replace(/[·.,;:()\/\-–—]+/g, " ").split(/\s+/).filter((w) => (w.length >= 2 && !VAZIAS_DESTAQUE.has(w)) || /^\d+$/.test(w)))];
  if (!termos.length) return escHtml(s);
  const sNorm = semAcento(s).toLowerCase();
  const ehLetra = (ch) => /[a-z0-9]/.test(ch ?? "");
  const faixas = [];
  for (const w of termos) {
    const palavraInteira = /^\d+$/.test(w) || w.length <= 3;
    for (let pos = 0; (pos = sNorm.indexOf(w, pos)) >= 0; pos += w.length) {
      if (palavraInteira && (ehLetra(sNorm[pos - 1]) || ehLetra(sNorm[pos + w.length]))) continue;
      faixas.push([pos, pos + w.length]);
    }
  }
  if (!faixas.length) return escHtml(s);
  faixas.sort((a, b) => a[0] - b[0]);
  const unidas = [];
  for (const [ini, fim] of faixas) {
    const ult = unidas.at(-1);
    if (ult && ini <= ult[1]) ult[1] = Math.max(ult[1], fim);
    else unidas.push([ini, fim]);
  }
  let out = "", cursor = 0;
  for (const [ini, fim] of unidas) {
    out += escHtml(s.slice(cursor, ini)) + `<mark>${escHtml(s.slice(ini, fim))}</mark>`;
    cursor = fim;
  }
  return out + escHtml(s.slice(cursor));
}

export function consultaParaAcordaos(item) {
  const p = new URLSearchParams();
  let q = item.titulo;
  if (item.subtipo === "SV") q = `Súmula Vinculante ${item.numero}`;
  else if (item.tipo === "sumula") q = `Súmula ${item.numero} ${item.origem}`;
  else if (item.tipo === "tema") q = item.subtipo === "IAC" ? `IAC ${item.numero} ${item.origem}` : item.subtipo === "ADI" ? `ADI ${item.numero} STF` : `Tema ${item.numero} ${item.origem}`;
  else if (item.tipo === "oj") q = `OJ ${item.numero} TST`;
  else q = `Enunciado ${item.numero} ${["CJF", "FONAJE", "FONAJEF", "FONAVID"].includes(item.origem) ? item.origem : ""}`.trim();
  p.set("q", q);
  if (item.origem === "TST") p.append("t", "TST");
  return `./?${p}`;
}
