// Monta o índice estático de cada tribunal a partir da base única.
// Uso: node indexador/montar.mjs [pasta_das_bases] [pasta_saida] [TRIBUNAL...]
// Base dividida por ano (TJSP-2024.sqlite) vira uma parte do tribunal. Tribunal publicado em outro repositório de dados
// leva "onde" em tribunais.json, com o endereço de lá: a montagem só lê a cobertura dele, e a pesquisa busca o resto lá.
import { DatabaseSync } from "node:sqlite";
import { deflateRawSync } from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { tokens, fimDoTitulo } from "../site/nucleo/texto.js";
import { chavesLegislacaoDoTexto, tokenLegislacao } from "../site/nucleo/legislacao.js";
import { identidadeDoProcesso, extrairCitacoes } from "../site/nucleo/citacoes.js";
import { grupoClasse, classeBr } from "./classes.mjs";
import { retirados } from "./remover.mjs";
import { juntar, nomeDoOrgao } from "./partes.mjs";
import { gravarIntermediariosParte, sha256Hex } from "./intermediarios.mjs";

const PARTE = 40e6;      // tamanho máximo de cada arquivo
const DOCS_BLOCO = 16;   // ementas por bloco comprimido
const TERMOS_BLOCO = 128;
const MAX_ARTS_CATALOGO = 400;
const MAX_CO_CATALOGO = 12;
export const DIA0 = Date.UTC(2015, 0, 1);

class Vetor { // bytes que crescem
  constructor() { this.b = new Uint8Array(12); this.n = 0; }
  byte(x) {
    if (this.n === this.b.length) { const c = new Uint8Array(this.n * 2); c.set(this.b); this.b = c; }
    this.b[this.n++] = x;
  }
  num(x) { while (x > 127) { this.byte((x & 127) | 128); x >>>= 7; } this.byte(x); }
  fim() { return this.b.subarray(0, this.n); }
}

class Pacote { // grava blocos em arquivos numerados; bloco nunca cruza arquivo
  constructor(pasta, nome) { Object.assign(this, { pasta, nome, parte: -1, pos: 0, total: 0, fd: null }); }
  por(buf) {
    if (this.fd === null || (this.pos && this.pos + buf.length > PARTE)) {
      if (this.fd !== null) fs.closeSync(this.fd);
      this.fd = fs.openSync(path.join(this.pasta, `${this.nome}-${++this.parte}.bin`), "w"); this.pos = 0;
    }
    fs.writeSync(this.fd, buf);
    const r = [this.parte, this.pos, buf.length];
    this.pos += buf.length; this.total += buf.length;
    return r;
  }
  fechar() { if (this.fd !== null) fs.closeSync(this.fd); }
}

function montar(db, tribunal, destino, maximo = 0, semSegredo = false) {
  const pasta = destino + ".novo";
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(pasta, { recursive: true });
  // pedidos de remoção atendidos: ficam fora de tudo (texto, busca, placar e contagem)
  const fora = retirados(db.prepare("SELECT uid FROM acordaos WHERE tribunal=?").all(tribunal).map((r) => r.uid));
  // há tribunal que só informa a publicação (TJBA): sem a data do julgamento, vale ela na ordem, no ano e no filtro, e o site diz qual é
  const semData = !!db.prepare("SELECT 1 FROM acordaos WHERE tribunal=? AND julgado='' LIMIT 1").get(tribunal), DATA = semData ? "coalesce(nullif(julgado,''),publicado)" : "julgado";
  // teto do tribunal: ficam os dias mais recentes que cabem, sempre inteiros
  let desde = "", cabe = maximo;
  if (maximo) for (const r of db.prepare(`SELECT ${DATA} dia, count(*) n FROM acordaos WHERE tribunal=? GROUP BY 1 ORDER BY 1 DESC`).all(tribunal)) { if ((cabe -= r.n) < 0 && desde) break; desde = r.dia; }
  // "segredo": false na ficha do tribunal: os processos que ele marca como segredo de justiça ficam de fora até alguém conferir uma amostra
  const ONDE = `WHERE tribunal=?${semSegredo ? " AND processo NOT LIKE '%em segredo de justiça'" : ""}${desde ? ` AND ${DATA}>='${desde}'` : ""}${fora.length ? ` AND uid NOT IN (${fora.map((u) => `'${u.replaceAll("'", "''")}'`)})` : ""}`;
  const N = db.prepare(`SELECT count(*) n FROM acordaos ${ONDE}`).get(tribunal).n;
  const listas = { materia: [], resultado: [], orgao: [], relator: [], classe: [] };
  const mapas = Object.fromEntries(Object.keys(listas).map((k) => [k, new Map()]));
  const cod = (k, v) => { v ||= "Não informado"; let i = mapas[k].get(v); if (i === undefined) { i = listas[k].length; listas[k].push(v); mapas[k].set(v, i); } return i; };
  const col = { materia: new Uint8Array(N), resultado: new Uint8Array(N), orgao: new Uint16Array(N), relator: new Uint16Array(N), classe: new Uint8Array(N), dia: new Uint16Array(N), tam: new Uint8Array(N) };
  const termos = new Map(); // raiz -> {df, ult, post, pos}
  const legDiplomas = new Map(); // codigo -> { n, anos: Map }
  const legArtigos = new Map(); // "DIP:ART" -> { n, anos: Map, co: Map }
  const citAlvos = new Map(); // processoId -> [[d, uid, processo, julgado, resultado], ...]
  const citArestas = []; // [d, uid, processoId, processo, julgado, resultado, [alvoId, ...]]
  const txt = new Pacote(pasta, "texto"), blocosTxt = [];
  let lote = [], d = 0, soma = 0;
  const descarregar = () => { if (lote.length) { blocosTxt.push(txt.por(deflateRawSync(JSON.stringify(lote), { level: 9 }))); lote = []; } };
  for (const r of db.prepare(`SELECT * FROM acordaos ${ONDE} ORDER BY ${DATA} DESC, uid`).iterate(tribunal)) {
    const classe = classeBr(r.classe); if (classe !== r.classe && r.processo.startsWith(r.classe)) r.processo = classe + r.processo.slice(r.classe.length);
    col.materia[d] = cod("materia", r.materia); col.resultado[d] = cod("resultado", r.resultado);
    col.orgao[d] = cod("orgao", nomeDoOrgao(r.orgao)); col.relator[d] = cod("relator", r.relator);
    col.classe[d] = Math.min(255, cod("classe", grupoClasse(tribunal, classe)));
    const dataDoc = r.julgado || r.publicado;
    col.dia[d] = Math.max(0, (Date.parse(dataDoc) - DIA0) / 864e5);
    const anoDoc = String(dataDoc || "").slice(0, 4);
    const num = r.processo.match(/[\d.\-]+$/)?.[0].replace(/\D/g, "") ?? "";
    const corte = fimDoTitulo(r.ementa), ocor = new Map();
    let q = 0;
    for (const k of tokens(r.ementa)) {
      if (k.vazia) continue;
      q++;
      for (const t of k.neg ? [k.t, k.neg] : [k.t]) {
        let o = ocor.get(t); if (!o) ocor.set(t, o = { ti: 0, co: 0, ps: [] });
        if (k.i < corte) o.ti++; else o.co++;
        o.ps.push(k.p);
      }
    }
    if (num && !ocor.has(num)) ocor.set(num, { ti: 1, co: 0, ps: [] });
    // Referências legislativas normalizadas e hierárquicas (~l:l11343, ~l:l11343:33, ~l:l11343:33:p4)
    const chavesLeg = chavesLegislacaoDoTexto(r.ementa);
    const artsDoc = [];
    for (const chave of chavesLeg) {
      const tk = tokenLegislacao(chave);
      if (!ocor.has(tk)) ocor.set(tk, { ti: 1, co: 0, ps: [] });
      const segs = chave.split(":");
      if (segs.length === 1) {
        let e = legDiplomas.get(chave); if (!e) legDiplomas.set(chave, e = { n: 0, anos: new Map() });
        e.n++; if (anoDoc) e.anos.set(anoDoc, (e.anos.get(anoDoc) ?? 0) + 1);
      } else if (segs.length === 2) {
        artsDoc.push(chave);
        let e = legArtigos.get(chave); if (!e) legArtigos.set(chave, e = { n: 0, anos: new Map(), co: new Map() });
        e.n++; if (anoDoc) e.anos.set(anoDoc, (e.anos.get(anoDoc) ?? 0) + 1);
      }
    }
    if (artsDoc.length > 1) {
      const lim = Math.min(artsDoc.length, 16);
      for (let i = 0; i < lim; i++) {
        const co = legArtigos.get(artsDoc[i]).co;
        for (let j = 0; j < lim; j++) if (i !== j) co.set(artsDoc[j], (co.get(artsDoc[j]) ?? 0) + 1);
      }
    }
    // Identidade processual e citações internas (já respeitando remoções e segredo de justiça)
    const proprioId = identidadeDoProcesso({ tribunal, processo: r.processo });
    if (proprioId) {
      let listaAlvo = citAlvos.get(proprioId);
      if (!listaAlvo) citAlvos.set(proprioId, listaAlvo = []);
      listaAlvo.push([d, r.uid, r.processo, dataDoc || "", r.resultado || "nao_identificado"]);
    }
    const citacoesDoc = extrairCitacoes(r.ementa, { proprioProcessoId: proprioId || "", proprioNumero: num, proprioTribunal: tribunal, soProcessos: true })
      .map((c) => c.id);
    if (citacoesDoc.length) {
      citArestas.push([d, r.uid, proprioId || "", r.processo, dataDoc || "", r.resultado || "nao_identificado", citacoesDoc]);
    }
    col.tam[d] = Math.min(255, Math.round(Math.sqrt(q) * 5)); soma += q;
    for (const [t, o] of ocor) {
      const semPos = t.startsWith("~l:");
      let e = termos.get(t); if (!e) termos.set(t, e = { df: 0, ult: -1, post: new Vetor(), pos: semPos ? null : new Vetor() });
      e.df++; e.post.num(d - e.ult - 1); e.ult = d;
      e.post.byte((Math.min(15, o.ti) << 4) | Math.min(15, o.co));
      if (e.pos) { e.pos.num(o.ps.length); let a = 0; for (const p of o.ps) { e.pos.num(p - a); a = p; } }
    }
    lote.push([r.uid, r.processo, r.publicado, r.ementa, r.decisao, r.link, ...(r.julgado ? [] : [1])]);
    if (lote.length === DOCS_BLOCO) descarregar();
    d++;
  }
  descarregar(); txt.fechar();

  const compactarBlocos = process.env.SEM_COMPACTAR_LISTAS !== "1";
  const gravarBloco = (pacote, dados) => {
    if (!dados || !dados.length) return [0, 0, 0];
    if (compactarBlocos && dados.length >= 64) {
      const z = deflateRawSync(dados, { level: 6 });
      if (z.length < dados.length) {
        const [p, o, n] = pacote.por(z);
        return [p, o, -n]; // sinal negativo indica DEFLATE bruto, lido nativamente por site/nucleo/busca.js
      }
    }
    return pacote.por(dados);
  };

  const post = new Pacote(pasta, "listas"), pos = new Pacote(pasta, "posicoes"), dic = new Pacote(pasta, "termos");
  const ordem = [...termos.keys()].sort((a, b) => (a < b ? -1 : 1)), blocosDic = [];
  for (let i = 0; i < ordem.length; i += TERMOS_BLOCO) {
    const linhas = {};
    for (const t of ordem.slice(i, i + TERMOS_BLOCO)) {
      const e = termos.get(t);
      linhas[t] = [e.df, ...gravarBloco(post, e.post.fim()), ...(e.pos ? gravarBloco(pos, e.pos.fim()) : [0, 0, 0])];
    }
    blocosDic.push([ordem[i], ...dic.por(deflateRawSync(JSON.stringify(linhas), { level: 9 }))]);
  }
  post.fechar(); pos.fechar(); dic.fechar();
  const colunas = {}, partes = []; let off = 0;
  for (const [k, v] of Object.entries(col)) {
    const z = deflateRawSync(Buffer.from(v.buffer), { level: 9 });
    colunas[k] = [off, z.length, v.BYTES_PER_ELEMENT]; off += z.length; partes.push(z);
  }
  fs.writeFileSync(path.join(pasta, "colunas.bin"), Buffer.concat(partes));
  const indiceCorpo = { tribunal, leg: 1, n: N, media: soma / N, docsBloco: DOCS_BLOCO, listas, colunas, termos: blocosDic, textos: blocosTxt };
  const versao = sha256Hex(Buffer.from(JSON.stringify(indiceCorpo))).slice(0, 12);
  // Resumo legislativo compacto por parte (para agregação no catálogo global de legislação)
  const porDiplomaArt = new Map();
  for (const [id, e] of legArtigos) {
    const dip = id.split(":")[0];
    if (!porDiplomaArt.has(dip)) porDiplomaArt.set(dip, []);
    porDiplomaArt.get(dip).push([id, e]);
  }
  const legResumo = {
    tribunal, versao,
    n: N,
    diplomas: [...legDiplomas.entries()]
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 120)
      .map(([codigo, e]) => ({
        codigo,
        n: e.n,
        anos: Object.fromEntries(e.anos),
        artigos: (porDiplomaArt.get(codigo) ?? [])
          .sort((a, b) => b[1].n - a[1].n)
          .slice(0, MAX_ARTS_CATALOGO)
          .map(([id, a]) => ({
            id,
            n: a.n,
            anos: Object.fromEntries(a.anos),
            co: Object.fromEntries([...a.co.entries()].sort((x, y) => y[1] - x[1]).slice(0, MAX_CO_CATALOGO)),
          })),
      })),
  };
  const legBuf = Buffer.from(JSON.stringify(legResumo));
  // Extração compacta de citações por parte (lida apenas no passo global em batch; nunca enviada ao navegador)
  const parteId = path.basename(destino);
  const citBuf = deflateRawSync(JSON.stringify({
    tribunal,
    parte: parteId, versao,
    n: N,
    alvos: Object.fromEntries(citAlvos),
    arestas: citArestas,
  }), { level: 9 });
  gravarIntermediariosParte({
    pastaPublicarParte: pasta,
    pastaIntermediarios: process.env.INTERMEDIARIOS || "",
    parteId,
    tribunal,
    versao,
    n: N,
    legBuf,
    citBuf,
  });
  const datas = db.prepare(`SELECT min(${DATA}) de, max(${DATA}) ate FROM acordaos ${ONDE}`).get(tribunal);
  fs.writeFileSync(path.join(pasta, "indice.json"), JSON.stringify({ ...indiceCorpo, versao }));
  fs.rmSync(destino, { recursive: true, force: true });
  fs.renameSync(pasta, destino);
  const MB = (x) => (x / 1e6).toFixed(1) + " MB";
  console.log(`${tribunal}: ${N} acórdãos, ${ordem.length} termos | textos ${MB(txt.total)}, listas ${MB(post.total)}, posições ${MB(pos.total)}, termos ${MB(dic.total)}, colunas ${MB(off)}`);
  const anos = Object.fromEntries(db.prepare(`SELECT substr(${DATA},1,4) a, count(*) n FROM acordaos ${ONDE} GROUP BY 1`).all(tribunal).map((r) => [r.a, r.n]));
  return { id: parteId, n: N, ...datas, versao, anos, ...(semData && { soPublicacao: true }) };
}

// Cada tribunal tem a própria base: dados/bases/STJ.sqlite
const [origem = "dados/bases", saida = "dados/publicar", ...so] = process.argv.slice(2);
const local = (n) => JSON.parse(fs.readFileSync(new URL(n, import.meta.url)));
const fichas = local("tribunais.json"), ordemFixa = Object.keys(fichas);
const bases = fs.statSync(origem).isDirectory() ? fs.readdirSync(origem).filter((f) => f.endsWith(".sqlite")).map((f) => path.join(origem, f)) : [origem];
fs.mkdirSync(saida, { recursive: true });
const arqCob = path.join(saida, "cobertura.json");
const cob = fs.existsSync(arqCob) ? JSON.parse(fs.readFileSync(arqCob)) : { tribunais: [] }, vistos = new Set();
const partes = new Map(cob.tribunais.map((t) => [t.sigla, t.partes ?? [{ id: t.sigla, n: t.n, de: t.de, ate: t.ate, versao: t.versao, anos: t.anos, atualizado: t.atualizado }]]));
for (const arq of bases) {
  const db = new DatabaseSync(arq, { readOnly: true });
  for (const { t } of db.prepare("SELECT DISTINCT tribunal t FROM acordaos").all()) {
    vistos.add(t);
    if (so.length && !so.includes(t)) continue;
    const nome = path.basename(arq, ".sqlite"), id = nome.startsWith(`${t}-`) ? nome : t, info = montar(db, t, path.join(saida, id), +(process.env.MAXIMO ?? fichas[t]?.maximo ?? 0), fichas[t]?.segredo === false || process.env.SEGREDO === "fora");
    info.atualizado = (db.prepare("SELECT max(em) e FROM arquivos").get()?.e ?? new Date().toISOString()).slice(0, 10);
    partes.set(t, [...(partes.get(t) ?? []).filter((p) => p.id !== id && fs.existsSync(path.join(saida, p.id))), info]);
  }
  db.close();
}
for (const [t, f] of Object.entries(fichas)) if (f.onde && (!so.length || so.includes(t))) {
  const l = [];
  for (const onde of f.onde) {
    const r = await fetch(`${onde}cobertura.json`, { cache: "no-store" }); if (!r.ok) throw new Error(`${t}: ${onde} respondeu ${r.status}`);
    const x = (await r.json()).tribunais.find((y) => y.sigla === t); if (!x) throw new Error(`${t}: não está em ${onde}`);
    l.push(...x.partes.map((p) => ({ ...p, onde })));
  }
  partes.set(t, l); vistos.add(t);
}
cob.tribunais = [...partes].map(([t, l]) => juntar(t, l));
const lugar = (s) => { const i = ordemFixa.indexOf(s); return i < 0 ? 999 : i; };
cob.tribunais = cob.tribunais.filter((x) => vistos.has(x.sigla)).map((x) => ({ ...x, ...fichas[x.sigla] })).sort((a, b) => lugar(a.sigla) - lugar(b.sigla));
cob.pendentes = local("pendentes.json");
fs.writeFileSync(arqCob, JSON.stringify(cob));
