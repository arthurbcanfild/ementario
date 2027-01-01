// Exportação e importação local (JSON) dos cadernos e decisões de Minha pasta, com mesclagem segura.
import { lerPasta, CORES_TRECHO, trechosDe } from "./guardados.js";
import { CHAVE_COLECOES, lerColecoes, pesquisasDe, enderecoPesquisa } from "./colecoes.js";
import { RESULTADOS } from "./config.js";

export const FORMATO_BACKUP = "ementario-pasta", VERSAO_BACKUP = 1;
const CHAVE_PASTA = "ementario.pasta";
const CAMPOS_DOC = ["uid", "tribunal", "processo", "orgao", "relator", "julgado", "publicado", "soPublicacao", "materia", "resultado", "decisao", "ementa", "link", "nota", "colecao", "trechos"];
const normal = (s) => String(s ?? "").trim().normalize("NFKC").toLocaleLowerCase("pt-BR");

// O arquivo pode vir de outra pessoa: data, link e resultado fora do formato não entram.
const DATA = /^(?:\d{4}-\d{2}-\d{2})?$/;
const FORMATOS = { julgado: (v) => DATA.test(v), publicado: (v) => DATA.test(v), link: (v) => /^https?:\/\//i.test(v), resultado: (v) => Object.hasOwn(RESULTADOS, v) };

const limparDoc = (d) => {
  if (!d || typeof d !== "object" || typeof d.uid !== "string" || !d.uid || typeof d.processo !== "string" || !d.processo || typeof d.ementa !== "string" || !d.ementa) return null;
  const limpo = {};
  for (const k of CAMPOS_DOC) {
    if (d[k] === undefined || d[k] === null) continue;
    if (k === "nota" && typeof d[k] !== "string") continue;
    if (FORMATOS[k] && !(typeof d[k] === "string" && FORMATOS[k](d[k]))) continue;
    if (k === "trechos") {
      const ts = trechosDe(d).slice(0, 50).map((t) => ({
        id: t.id, texto: t.texto.slice(0, 2000), cor: t.cor,
        ...(Number.isInteger(t.inicio) && t.inicio >= 0 ? { inicio: t.inicio, fim: Number.isInteger(t.fim) ? t.fim : t.inicio + t.texto.length } : {}),
        ...(typeof t.nota === "string" && t.nota.trim() ? { nota: t.nota.trim().slice(0, 300) } : {})
      }));
      if (ts.length) limpo.trechos = ts;
    } else if (k === "soPublicacao") {
      limpo[k] = Boolean(d[k]);
    } else if (typeof d[k] === "string") {
      limpo[k] = k === "nota" ? d[k].slice(0, 600) : d[k];
    }
  }
  return limpo;
};

const limparColecao = (c) => {
  if (!c || typeof c !== "object" || typeof c.id !== "string" || !c.id || typeof c.nome !== "string" || !c.nome.trim()) return null;
  const nome = c.nome.trim().slice(0, 60);
  const objetivo = typeof c.objetivo === "string" && c.objetivo.trim() ? c.objetivo.slice(0, 2000) : undefined;
  const pesquisas = pesquisasDe(c).slice(0, 50);
  return { id: c.id, nome, ...(objetivo ? { objetivo } : {}), ...(pesquisas.length ? { pesquisas } : {}) };
};

export function exportarBackup({ filtro = "*", colecoes = lerColecoes(), docs = lerPasta(), agora = new Date() } = {}) {
  const todasColecoes = colecoes.map(limparColecao).filter(Boolean);
  const todosDocs = docs.map(limparDoc).filter(Boolean);
  let escopo = "tudo", cols = todasColecoes, decs = todosDocs;
  if (filtro === "") {
    escopo = "sem_caderno";
    cols = [];
    decs = todosDocs.filter((d) => !todasColecoes.some((c) => c.id === d.colecao));
  } else if (filtro !== "*") {
    const alvo = todasColecoes.find((c) => c.id === filtro);
    escopo = "caderno";
    cols = alvo ? [alvo] : [];
    decs = alvo ? todosDocs.filter((d) => d.colecao === alvo.id) : [];
  }
  return {
    formato: FORMATO_BACKUP,
    versao: VERSAO_BACKUP,
    exportado: agora.toISOString(),
    escopo,
    colecoes: cols,
    decisoes: decs,
  };
}

export function validarBackup(entrada) {
  let dados = entrada;
  if (typeof entrada === "string") {
    try { dados = JSON.parse(entrada); } catch { return { erro: "O arquivo não é um JSON válido." }; }
  }
  if (!dados || typeof dados !== "object" || dados.formato !== FORMATO_BACKUP || dados.versao !== VERSAO_BACKUP) {
    return { erro: "Este arquivo não é um backup válido do Ementário." };
  }
  if (!Array.isArray(dados.colecoes) || !Array.isArray(dados.decisoes)) {
    return { erro: "O arquivo de backup está incompleto." };
  }
  const colecoes = dados.colecoes.map(limparColecao).filter(Boolean);
  const decisoes = dados.decisoes.map(limparDoc).filter(Boolean);
  if (!colecoes.length && !decisoes.length) {
    return { erro: "O arquivo não contém cadernos nem decisões válidas para importar." };
  }
  return { dados: { colecoes, decisoes } };
}

export function mesclarBackup(entrada, atual = { colecoes: lerColecoes(), decisoes: lerPasta() }) {
  const validado = validarBackup(entrada);
  if (validado.erro) return validado;
  const { colecoes: impCols, decisoes: impDocs } = validado.dados;
  const colecoes = atual.colecoes.map((c) => ({ ...c, pesquisas: pesquisasDe(c) }));
  const decisoes = atual.decisoes.map((d) => ({ ...d, ...(trechosDe(d).length ? { trechos: trechosDe(d) } : {}) }));
  const mapaIds = new Map();
  let colecoesNovas = 0, pesquisasNovas = 0, decisoesNovas = 0, decisoesAtualizadas = 0;

  for (const c of impCols) {
    let destino = colecoes.find((x) => x.id === c.id) ?? colecoes.find((x) => normal(x.nome) === normal(c.nome));
    if (!destino) {
      destino = { id: c.id || crypto.randomUUID(), nome: c.nome, ...(c.objetivo ? { objetivo: c.objetivo } : {}), pesquisas: [] };
      colecoes.push(destino);
      colecoesNovas++;
    } else if (!destino.objetivo?.trim() && c.objetivo?.trim()) {
      destino.objetivo = c.objetivo;
    }
    mapaIds.set(c.id, destino.id);
    const urls = new Set((destino.pesquisas ?? []).map(enderecoPesquisa));
    for (const p of c.pesquisas ?? []) {
      if ((destino.pesquisas?.length ?? 0) >= 50) break;
      const u = enderecoPesquisa(p);
      if (!urls.has(u)) {
        destino.pesquisas = [...(destino.pesquisas ?? []), { ...p, id: p.id || crypto.randomUUID() }];
        urls.add(u);
        pesquisasNovas++;
      }
    }
  }

  for (const d of impDocs) {
    const colMapeada = d.colecao ? (mapaIds.get(d.colecao) ?? (colecoes.some((c) => c.id === d.colecao) ? d.colecao : undefined)) : undefined;
    const novoDoc = { ...d, ...(colMapeada ? { colecao: colMapeada } : {}) };
    if (!colMapeada) delete novoDoc.colecao;
    const existente = decisoes.find((x) => x.uid === d.uid);
    if (!existente) {
      decisoes.push(novoDoc);
      decisoesNovas++;
    } else {
      let mudou = false;
      if (!existente.nota && novoDoc.nota) { existente.nota = novoDoc.nota; mudou = true; }
      if (!existente.colecao && novoDoc.colecao) { existente.colecao = novoDoc.colecao; mudou = true; }
      const atuais = trechosDe(existente);
      for (const t of trechosDe(novoDoc)) {
        if (atuais.length >= 50) break;
        if (!Object.hasOwn(CORES_TRECHO, t.cor)) continue;
        if (!atuais.some((x) => x.texto === t.texto && x.inicio === t.inicio)) {
          atuais.push({ ...t, id: t.id || crypto.randomUUID() });
          mudou = true;
        }
      }
      if (atuais.length) existente.trechos = atuais;
      if (mudou) decisoesAtualizadas++;
    }
  }

  return { colecoes, decisoes, resumo: { colecoesNovas, pesquisasNovas, decisoesNovas, decisoesAtualizadas } };
}

export function importarBackupLocal(entrada) {
  const r = mesclarBackup(entrada);
  if (r.erro) return r;
  try {
    localStorage.setItem(CHAVE_COLECOES, JSON.stringify(r.colecoes));
    localStorage.setItem(CHAVE_PASTA, JSON.stringify(r.decisoes));
    return { resumo: r.resumo };
  } catch {
    return { erro: "Seu navegador não deixou salvar os dados importados." };
  }
}

export function resumoImportacao({ colecoesNovas, pesquisasNovas, decisoesNovas, decisoesAtualizadas }) {
  const partes = [];
  if (colecoesNovas) partes.push(`${colecoesNovas} ${colecoesNovas === 1 ? "caderno novo" : "cadernos novos"}`);
  if (decisoesNovas) partes.push(`${decisoesNovas} ${decisoesNovas === 1 ? "decisão nova" : "decisões novas"}`);
  if (decisoesAtualizadas) partes.push(`${decisoesAtualizadas} ${decisoesAtualizadas === 1 ? "decisão atualizada" : "decisões atualizadas"}`);
  if (pesquisasNovas) partes.push(`${pesquisasNovas} ${pesquisasNovas === 1 ? "consulta nova" : "consultas novas"}`);
  return partes.length ? `Importado: ${partes.join(", ")}.` : "Tudo o que estava no arquivo já estava na sua pasta.";
}

export function nomeArquivoBackup(nome = "") {
  const base = normal(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return base ? `ementario-${base}.json` : "ementario-minha-pasta.json";
}
