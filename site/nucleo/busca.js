// Motor de busca. Não sabe de onde vêm os bytes: recebe um leitor
// ler(caminho, inicio, tamanho) -> Uint8Array e json(caminho) -> objeto.
import { tokens } from "./texto.js";
import { GRUPOS, CODIGOS, SO_NA_PESQUISA } from "./sinonimos.js";
import { interpretarConsultaLegislacao, tokenLegislacao, decomporIdLegislacao, diplomaPorId, extrairLegislacao, expandirHierarquia } from "./legislacao.js";
import { identidadeDoProcesso } from "./citacoes.js";
import { inflar } from "./inflar.js";

const DIA0 = Date.UTC(2015, 0, 1);
const K1 = 1.2, B = 0.5, PESO_TITULO = 3;

const paraTexto = (b) => new TextDecoder().decode(b);
const util = (texto) => tokens(texto).filter((k) => !k.vazia);
// palavras comuns na fala, que não ajudam a achar o assunto
export const FALA = new Set("negou nega negaram quero preciso consegue conseguir quer saber fui fiz fez estou tenho tive queria gostaria caso assunto jurisprudencia acordao acordaos decisao decisoes julgado julgados".split(" ").map((p) => tokens(p)[0].t));
const chaveDe = (texto) => util(texto).map((k) => k.t).join(" ");

const EXPRESSOES = new Map(); // "plano saud" -> [grupos]
let maiorExpressao = 1;
for (const g of [...GRUPOS, ...CODIGOS]) for (const e of g) {
  const c = chaveDe(e);
  if (!c) continue;
  if (!EXPRESSOES.has(c)) EXPRESSOES.set(c, []);
  EXPRESSOES.get(c).push(g);
  maiorExpressao = Math.max(maiorExpressao, c.split(" ").length);
}

function alternativa(texto) {
  const ts = util(texto), p0 = ts[0].p;
  return { ts: ts.map((k) => k.t), des: ts.map((k) => k.p - p0) };
}

// "Súmula 7", "Tema 1.069", "art. 14", "Lei 8.078/90": o número só vale junto da palavra, com ou sem "n." no meio.
const MEIO = { sumul: "vinculant", tema: "repetitiv", lei: "complementar" };
export function citacaoEm(ts, i, texto) {
  const a = ts[i].t; if (!["sumul", "tema", "art", "artig", "lei"].includes(a)) return null;
  const meio = MEIO[a] && ts[i + 1]?.t === MEIO[a] ? [MEIO[a]] : [], j = i + 1 + meio.length, n = ts[j]; if (!n || !/^\d+$/.test(n.t) || n.p - ts[i].p > 2 + meio.length) return null;
  const inicio = [a, ...meio], k = inicio.length, forma = (ini, salto) => ({ ts: [...ini, n.t], des: [...ini.keys(), ini.length + salto] });
  const alts = a === "art" || a === "artig" ? [forma([a], 0), forma([a === "art" ? "artig" : "art"], 0)] : [forma(inicio, 0), forma(inicio, 1)];
  if (a === "tema") { const outra = k === 1 ? ["tema", "repetitiv"] : ["tema"]; alts.push(forma(outra, 0), forma(outra, 1)); }
  if (a === "sumul" && k === 1) alts.push({ ts: ["enunciad", n.t, "sumul"], des: [0, 1, 3] }, { ts: ["enunciad", n.t, "sumul"], des: [0, 2, 4] });
  const ano = a === "lei" && texto[n.f] === "/" && ts[j + 1]?.i === n.f + 1; // "8.078/90": o ano não é outro termo
  return { rotulo: texto.slice(ts[i].i, n.f), alts, usado: j - i + 1 + (ano ? 1 : 0), n: n.t, i: ts[i].i, f: ano ? ts[j + 1].f : n.f };
}

// Número do processo escrito com pontos e traços: a base guarda só os algarismos. Com o número inteiro, o resto da frase não ajuda a achar.
const CNJ = /(?<!\d)(\d{7})-?(\d{2})\.?(\d{4})\.?(\d)\.?(\d{2})\.?(\d{4})(?!\d)/, ANTIGO = /(?<!\d)(\d{4})\.(\d{6})-(\d)(?!\d)/; // o antigo é o dos tribunais estaduais até 2013
const UF = /(\d)\/(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/g; // "REsp 2.160.810/SP": o estado não é outro termo
export const numeroDoProcesso = (texto) => (CNJ.exec(texto) ?? ANTIGO.exec(texto))?.slice(1).join("") ?? "";

// "dano moral OU dano material": cada lado é uma pesquisa, e vale o acórdão que servir a qualquer uma.
// Só em maiúsculas e fora das aspas; o sinal de menos vale para a pesquisa inteira.
export function interpretar(consulta, comSinonimos = true) {
  const bruto = String(consulta ?? "");
  const partes = bruto.split(/\s+OU\s+(?=(?:[^"“”]*["“”][^"“”]*["“”])*[^"“”]*$)/).map((c) => interpretarLado(numeroDoProcesso(c) || c.replace(UF, "$1"), comSinonimos));
  const lados = partes.filter((p) => p.grupos.length), junta = (k) => partes.flatMap((p) => p[k]);
  lados.forEach((p, i) => p.grupos.forEach((g) => { g.lado = i; }));
  const leg = lados.length <= 1 && !numeroDoProcesso(bruto) && !/["“”]/.test(bruto)
    ? interpretarConsultaLegislacao(bruto)
    : { refs: [], textoRestante: bruto };
  return { grupos: junta("grupos"), fora: junta("fora"), pares: junta("pares"), negados: junta("negados"), lados: Math.max(1, lados.length), legislacao: leg.refs, textoSemLeg: leg.textoRestante };
}

// "guarda compartilhada" -mãe  =>  { grupos:[{rotulo, alts, exata}], fora:[...] }
function interpretarLado(consulta, comSinonimos) {
  const grupos = [], fora = [], pares = [], negados = [];
  const partes = [...consulta.matchAll(/(-?)["“”]([^"“”]+)["“”]|([^"“”]+)/g)];
  for (const m of partes) {
    if (m[2]) {
      if (!util(m[2]).length) continue;
      (m[1] ? fora : grupos).push({ rotulo: `"${m[2]}"`, alts: [alternativa(m[2])], exata: true });
      continue;
    }
    let livre = m[3].replace(/(^|\s)-(\p{L}[\p{L}\d]*)/gu, (_, a, p) => { if (util(p).length) fora.push({ alts: [alternativa(p)] }); return a; });
    let ts = util(livre);
    if (ts.some((k) => !FALA.has(k.t))) ts = ts.filter((k) => !FALA.has(k.t));
    // palavras vizinhas na pergunta: vale mais quando aparecem juntas também na ementa
    for (let i = 1; i < ts.length && pares.length < 5; i++) if (ts[i].p - ts[i - 1].p <= 3) pares.push({ ts: [ts[i - 1].t, ts[i].t], des: [0, ts[i].p - ts[i - 1].p] });
    // "sem registro", "não contratado": sobem os que dizem isso, e não o contrário
    for (const k of ts) if (k.neg && negados.length < 2) negados.push([{ ts: [k.neg], des: [0] },
      ...(k.neg.startsWith("sem_") ? ["ausencia", "falta", "inexistencia"].map((x) => ({ ts: [tokens(x)[0].t, k.t], des: [0, 2] })) : [])]);
    for (let i = 0; i < ts.length;) {
      let usado = 0;
      if (comSinonimos) for (let n = Math.min(maiorExpressao, ts.length - i); n > 0; n--) {
        const gs = (EXPRESSOES.get(ts.slice(i, i + n).map((k) => k.t).join(" ")) ?? []).filter((g) => comSinonimos !== "temas" || !SO_NA_PESQUISA.has(g));
        if (!gs.length) continue;
        const proprio = livre.slice(ts[i].i, ts[i + n - 1].f), alts = new Map();
        for (const e of [proprio, ...gs.flat()]) { const a = alternativa(e); alts.set(a.ts.join(" "), alts.get(a.ts.join(" ")) ?? a); }
        // expressão de duas palavras: soltas também valem ("guarda deve ser compartilhada"), com peso menor
        const g = { rotulo: proprio, alts: [...alts.values()], sinonimos: [...new Set(gs.flat())] };
        if (n === 2) g.soltas = ts.slice(i, i + n).map((k) => k.t);
        grupos.push(g); usado = n; break;
      }
      const c = !usado && citacaoEm(ts, i, livre); if (c) { grupos.push({ rotulo: c.rotulo, alts: c.alts, citacao: true }); usado = c.usado; }
      if (!usado) { grupos.push({ rotulo: livre.slice(ts[i].i, ts[i].f), alts: [{ ts: [ts[i].t], des: [0] }] }); usado = 1; }
      i += usado;
    }
  }
  const vistos = new Set();
  const unicos = grupos.filter((g) => { const c = g.alts[0].ts.join(" "); if (vistos.has(c)) return false; vistos.add(c); return true; });
  // se a pessoa escreveu duas expressões, uma não vale como sinônimo da outra
  for (const g of unicos) if (!g.citacao) g.alts = g.alts.filter((a, i) => !i || !vistos.has(a.ts.join(" ")));
  return { grupos: unicos, fora, pares, negados };
}

// Guarda a promessa para não baixar duas vezes; se falhar, esquece, para a próxima tentativa valer.
const umaVez = (mapa, chave, f) => { if (!mapa.has(chave)) { const p = f(); mapa.set(chave, p); p.catch(() => mapa.delete(chave)); } return mapa.get(chave); };

// Um pedaço do índice. Tribunal grande vem em partes (por ano), e cada parte pode morar em outro endereço (`onde`).
class Tribunal {
  constructor(sigla, { id = sigla, versao, onde = "" }, fonte) { Object.assign(this, { sigla, id, versao, onde, fonte, dic: new Map(), listas: new Map(), lugares: new Map(), textos: new Map() }); }
  arq(nome) { return `${this.onde}${this.id}/${nome}?v=${this.versao}`; }
  // o cabeçalho já permite procurar as palavras, enquanto as colunas (data, resultado, órgão) chegam
  comecar() {
    return this.inicio ??= (async () => {
      // em outro endereço, a parte pode ter sido refeita depois deste site: vale a versão que está lá
      const ind = await (this.onde ? this.fonte.json(`${this.onde}${this.id}/indice.json`, true) : this.fonte.json(this.arq("indice.json")));
      if (ind.versao) this.versao = ind.versao;
      // As colunas pesam mais que o resto e só entram no fim da conta: vêm depois do índice, para não disputar a rede com ele e com as palavras.
      this.bin = this.fonte.ler(this.arq("colunas.bin")); this.bin.catch(() => {}); // o erro aparece em abrir()
      Object.assign(this, { n: ind.n, media: ind.media, docsBloco: ind.docsBloco, termos: ind.termos, listasNomes: ind.listas, textosIdx: ind.textos, temLeg: ind.leg === 1 });
      return ind;
    })().catch((e) => { this.inicio = null; throw e; });
  }
  abrir() {
    return this.pronto ??= (async () => {
      const ind = await this.comecar(), bin = await this.bin;
      this.col = {};
      await Promise.all(Object.entries(ind.colunas).map(async ([k, [o, n, w]]) => {
        const b = await inflar(bin.subarray(o, o + n));
        this.col[k] = w === 2 ? new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2) : b;
      }));
      // índice e colunas de versões diferentes (site publicado no meio da leitura): larga os dois, para não mostrar data ou resultado trocado
      if (Object.values(this.col).some((c) => c.length !== this.n)) { await this.fonte.esquecer?.(this.arq("")); throw Error(`${this.id}: índice e colunas não combinam`); }
      this.ano = Uint16Array.from(this.col.dia, (d) => new Date(DIA0 + d * 864e5).getUTCFullYear());
      return this;
    })().catch((e) => { this.pronto = this.inicio = null; throw e; });
  }
  async termo(t) { // [df, parte,pos,tam, parte,pos,tam] ou undefined
    let a = 0, b = this.termos.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (this.termos[m][0] <= t) a = m; else b = m - 1; }
    const [, p, o, n] = this.termos[a];
    const bl = await umaVez(this.dic, a, () => this.fonte.ler(this.arq(`termos-${p}.bin`), o, n).then(inflar).then((x) => JSON.parse(paraTexto(x))));
    return Object.hasOwn(bl, t) ? bl[t] : undefined;
  }
  async lerBloco(nome, parte, pos, tamanho) {
    // No pacote do Fly o tamanho negativo sinaliza um bloco em DEFLATE bruto.
    const bytes = await this.fonte.ler(this.arq(`${nome}-${parte}.bin`), pos, Math.abs(tamanho));
    return tamanho < 0 ? inflar(bytes) : bytes;
  }
  lista(t) { // {docs, tf} do termo
    return umaVez(this.listas, t, async () => {
      const e = await this.termo(t);
      if (!e) return null;
      const b = await this.lerBloco("listas", e[1], e[2], e[3]);
      const docs = new Uint32Array(e[0]), tf = new Uint8Array(e[0]);
      for (let i = 0, j = 0, d = -1; i < e[0]; i++) {
        let x = 0, s = 0, c; do { c = b[j++]; x |= (c & 127) << s; s += 7; } while (c > 127);
        d += x + 1; docs[i] = d; tf[i] = b[j++];
      }
      return { docs, tf };
    });
  }
  // Lista de documentos que citam uma referência legislativa canônica ("CPP:226", "L11343:33:P4", "CDC").
  // Em índices antigos (sem `leg: 1`), faz fallback aproximado pelas listas textuais existentes.
  async listaLegislacao(id) {
    const canon = String(id ?? "").toUpperCase().trim();
    if (!canon) return null;
    if (this.temLeg) return this.lista(tokenLegislacao(canon));
    const info = decomporIdLegislacao(canon);
    if (!info) return null;
    const dip = diplomaPorId(info.diploma);
    const altsDip = [];
    if (dip?.numeroLei) altsDip.push(alternativa(`lei ${dip.numeroLei}`));
    if (dip?.numeroLC) altsDip.push(alternativa(`lei complementar ${dip.numeroLC}`));
    if (dip?.numeroDL) altsDip.push(alternativa(`decreto lei ${dip.numeroDL}`));
    if (dip?.sigla && !/^Lei\b/i.test(dip.sigla)) altsDip.push(alternativa(dip.sigla));
    if (dip?.nome) altsDip.push(alternativa(dip.nome));
    const listasDip = (await Promise.all(altsDip.filter((a) => a.ts.length).map((a) => this.frase(a)))).filter(Boolean);
    if (!listasDip.length) return null;
    const setDip = new Set();
    for (const l of listasDip) for (const d of l.docs) setDip.add(d);
    if (!info.artigo) {
      const docs = Uint32Array.from([...setDip].sort((a, b) => a - b));
      return { docs, tf: new Uint8Array(docs.length).fill(16), aproximado: true };
    }
    const artNum = info.artigo.split("-")[0];
    const [l1, l2] = await Promise.all([
      this.frase({ ts: ["art", artNum], des: [0, 1] }),
      this.frase({ ts: ["artig", artNum], des: [0, 1] }),
    ]);
    const setArt = new Set();
    for (const l of [l1, l2]) if (l) for (const d of l.docs) if (setDip.has(d)) setArt.add(d);
    if (!setArt.size) return null;
    const docs = Uint32Array.from([...setArt].sort((a, b) => a - b));
    return { docs, tf: new Uint8Array(docs.length).fill(16), aproximado: true };
  }
  posicoes(t) { // índice -> início em b
    return umaVez(this.lugares, t, async () => {
      const e = await this.termo(t);
      if (!e || !e[6]) return { b: new Uint8Array(0), ini: new Uint32Array(0) };
      const b = await this.lerBloco("posicoes", e[4], e[5], e[6]);
      const ini = new Uint32Array(e[0]);
      let j = 0;
      const num = () => { let x = 0, s = 0, c; do { c = b[j++]; x |= (c & 127) << s; s += 7; } while (c > 127); return x; };
      for (let i = 0; i < ini.length; i++) { ini[i] = j; for (let n = num(); n > 0; n--) num(); }
      return { b, ini };
    });
  }
  async frase({ ts, des }) { // documentos onde os termos aparecem em sequência
    if (ts.length === 1) return this.lista(ts[0]);
    if ((await Promise.all(ts.map((t) => this.termo(t)))).some((e) => !e)) return null;
    // as posições vêm junto com as listas: uma ida e volta a menos
    const [ls, ps] = await Promise.all([Promise.all(ts.map((t) => this.lista(t))), Promise.all(ts.map((t) => this.posicoes(t)))]);
    if (ps.some((p) => !p || !p.ini.length)) return null;
    const ponteiros = ts.map(() => 0), docs = [], tf = [];
    const base = ls.reduce((m, l, i) => (l.docs.length < ls[m].docs.length ? i : m), 0);
    const lerPos = (k, i) => {
      const { b, ini } = ps[k]; let j = ini[i];
      const num = () => { let x = 0, s = 0, c; do { c = b[j++]; x |= (c & 127) << s; s += 7; } while (c > 127); return x; };
      const r = []; let a = 0; for (let n = num(); n > 0; n--) r.push(a += num());
      return r;
    };
    fora: for (let i = 0; i < ls[base].docs.length; i++) {
      const d = ls[base].docs[i]; let min = ls[base].tf[i];
      for (let k = 0; k < ts.length; k++) {
        if (k === base) { ponteiros[k] = i; continue; }
        const L = ls[k].docs; let p = ponteiros[k];
        while (p < L.length && L[p] < d) p++;
        ponteiros[k] = p;
        if (p === L.length) break fora;
        if (L[p] !== d) continue fora;
        const x = ls[k].tf[p]; min = (Math.min(min >> 4, x >> 4) << 4) | Math.min(min & 15, x & 15);
      }
      let cand = lerPos(0, ponteiros[0]);
      for (let k = 1; k < ts.length && cand.length; k++) { const s = new Set(lerPos(k, ponteiros[k])); cand = cand.filter((p) => s.has(p + des[k] - des[0])); }
      if (cand.length) { docs.push(d); tf.push(min || 1); }
    }
    return { docs, tf };
  }
  async texto(d) {
    const bl = Math.floor(d / this.docsBloco), [p, o, n] = this.textosIdx[bl];
    const lote = await umaVez(this.textos, bl, () => this.fonte.ler(this.arq(`texto-${p}.bin`), o, n).then(inflar).then((x) => JSON.parse(paraTexto(x))));
    const [uid, processo, publicado, ementa, decisao, link, soPublicacao] = lote[d % this.docsBloco];
    const c = this.col, L = this.listasNomes;
    return { uid, tribunal: this.sigla, processo, publicado, ementa, decisao, link, julgado: new Date(DIA0 + c.dia[d] * 864e5).toISOString().slice(0, 10), ...(soPublicacao && { soPublicacao: true }),
      materia: L.materia[c.materia[d]], resultado: L.resultado[c.resultado[d]], orgao: L.orgao[c.orgao[d]], relator: L.relator[c.relator[d]], classe: L.classe[c.classe[d]] };
  }
}

// Marca curta de um acórdão, feita só com as colunas (dia, relator e tamanho da ementa): diz se ele já estava na base sem baixar a ementa.
// As 3 primeiras letras são o dia, então dá para comparar e cortar por data.
export const marcaDoDia = (data) => Math.max(0, Math.floor((Date.parse(data) - DIA0) / 864e5)).toString(36).padStart(3, "0");
function marcaDe({ t, d }) {
  const c = t.col; let h = 2166136261;
  for (const x of `${t.sigla}|${t.listasNomes.relator[c.relator[d]]}|${c.tam[d]}`) h = Math.imul(h ^ x.codePointAt(0), 16777619) >>> 0;
  return c.dia[d].toString(36).padStart(3, "0") + h.toString(36);
}

export class Buscador {
  constructor(fonte) {
    this.fonte = fonte;
    this.tribunais = new Map();
    this.partesPorId = new Map();
    this.citContagens = new Map();
    this.citBlocos = new Map();
  }
  async cobertura() {
    return this.cob ??= this.fonte.json("cobertura.json").then((c) => {
      for (const t of c.tribunais) {
        const lista = (t.partes ?? [t]).map((p) => new Tribunal(t.sigla, p, this.fonte));
        this.tribunais.set(t.sigla, lista);
        for (const p of lista) this.partesPorId.set(p.id, p);
      }
      return c;
    });
  }
  async abrir(siglas, soComeco = false) {
    const c = await this.cobertura();
    // sem escolha, só os tribunais que abrem por padrão: com todos os estaduais juntos, pesaria demais no celular
    const ts = (siglas?.length ? siglas : c.tribunais.filter((t) => t.padrao !== false).map((t) => t.sigla)).flatMap((s) => this.tribunais.get(s) ?? []);
    await Promise.all(ts.map((t) => { const tudo = t.abrir(); if (!soComeco) return tudo; tudo.catch(() => {}); return t.comecar(); }));
    return ts;
  }

  // Metadados globais de citações (carregados sob demanda; retorna null se a base ainda não foi processada).
  metaCitacoes() {
    return this._metaCit ??= (async () => {
      const [cob, meta] = await Promise.all([this.cobertura(), this.fonte.json("citacoes/meta.json", true)]);
      if (!meta?.partes) return null;
      // Os offsets do grafo e das contagens pertencem a uma versão exata de cada parte.
      // O Fly só compacta listas: o sufixo -z1 não muda a posição dos documentos.
      const normalVersao = v => String(v ?? "").replace(/-z1$/, "");
      const partes = new Map(cob.tribunais.flatMap(t => (t.partes ?? [t]).map(p => [p.id ?? t.sigla, p])));
      for (const [id, m] of Object.entries(meta.partes)) {
        const p = partes.get(id);
        if (!p || !m.versao || normalVersao(p.versao) !== normalVersao(m.versao) || p.n !== m.n) return null;
      }
      // Um tribunal com só uma de suas partes migrada não tem cobertura integral.
      const tribunaisProcessados = cob.tribunais.filter(t => (t.partes ?? [t]).every(p => meta.partes[p.id ?? t.sigla])).map(t => t.sigla);
      return { ...meta, tribunaisProcessados, parcial: Object.keys(meta.partes).length < partes.size };
    })().catch(() => null);
  }
  // Coluna comprimida de contagens de citações de uma parte: { contagens: Uint32Array, decisoes: Uint8Array } ou null.
  async contagemParte(parteId) {
    const meta = await this.metaCitacoes();
    if (!meta?.partes?.[parteId]) return null;
    return umaVez(this.citContagens, parteId, async () => {
      const comp = await this.fonte.ler(`citacoes/contagem-${parteId}.bin?v=${meta.versao}`);
      const bruto = await inflar(comp);
      const n = meta.partes[parteId].n;
      const bytesU32 = n * 4;
      if (bruto.byteLength < bytesU32 + n) return null;
      const contagens = new Uint32Array(bruto.buffer, bruto.byteOffset, n);
      const decisoes = new Uint8Array(bruto.buffer, bruto.byteOffset + bytesU32, n);
      return { contagens, decisoes };
    }).catch(() => null);
  }
  // Consulta um processoId no grafo global de citações com apenas 1 requisição HTTP Range.
  async grafoCitacoes(processoId) {
    const chave = String(processoId ?? "").trim();
    if (!chave) return null;
    const meta = await this.metaCitacoes();
    if (!meta) return null;
    const idx = await (this._grafoIdx ??= this.fonte.json(`citacoes/grafo-idx.json?v=${meta.versao}`).catch(() => null));
    if (!idx?.blocos?.length) return null;
    let a = 0, b = idx.blocos.length - 1;
    if (chave < idx.blocos[0][0]) return null;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (idx.blocos[m][0] <= chave) a = m; else b = m - 1;
    }
    const [, parte, off, tam] = idx.blocos[a];
    const bloco = await umaVez(this.citBlocos, a, () =>
      this.fonte.ler(`citacoes/grafo-${parte}.bin?v=${meta.versao}`, off, tam).then(inflar).then((x) => JSON.parse(paraTexto(x)))
    ).catch(() => null);
    return bloco && Object.hasOwn(bloco, chave) ? bloco[chave] : null;
  }
  // Retorna citações recebidas para um acórdão, diferenciando ausência de citações de tribunal não processado.
  async citacoesRecebidas(doc) {
    const processoId = typeof doc === "string" ? doc : identidadeDoProcesso(doc);
    const meta = await this.metaCitacoes();
    const tribunal = typeof doc === "string" ? "" : doc?.tribunal ?? "";
    const processado = Boolean(meta && (!tribunal || meta.tribunaisProcessados?.includes(tribunal)));
    if (!processado) return { processado: false, processoId, n: null, escopo: null, decisoes: 0, alvos: [], citantes: [] };
    if (!processoId) return { processado: false, processoId: null, n: null, escopo: null, decisoes: 0, alvos: [], citantes: [] };
    const entry = await this.grafoCitacoes(processoId);
    if (!entry) return { processado: true, parcial: meta.parcial, processoId, n: 0, escopo: "acordao", decisoes: 1, alvos: [], citantes: [] };
    return { processado: true, parcial: meta.parcial, processoId, ...entry };
  }
  // Abre diretamente um acórdão conhecido por (parteId, d) sem precisar fazer uma busca textual.
  async abrirDecisao(parteId, d, uidEsperado = "") {
    await this.cobertura();
    const t = this.partesPorId.get(parteId);
    if (!t) return null;
    await t.abrir();
    if (d < 0 || d >= t.n) return null;
    const doc = await t.texto(d);
    if (uidEsperado && uidEsperado !== doc.uid) return null;
    const meta = await this.metaCitacoes();
    if (meta?.tribunaisProcessados?.includes(t.sigla)) {
      const col = await this.contagemParte(t.id);
      if (col) {
        doc.citacoes = {
          processado: true, parcial: meta.parcial,
          n: col.contagens[d] ?? 0,
          escopo: (col.decisoes[d] ?? 1) > 1 ? "processo" : "acordao",
          decisoes: col.decisoes[d] ?? 1,
        };
      }
    }
    return doc;
  }

  // Acórdãos que mais repetem um conjunto de palavras com peso ([[termo, peso], ...]), sem exigir todas. É a base de "Decisões parecidas".
  // `grupos` separa as listas por resultado: { aceitou: ["aceitou", "em_parte"], ... }; devolve os `n` melhores de cada uma.
  // `limiteBytes` segura o que é baixado: listas de palavras comuns demais ficam de fora.
  async parecidos(pesos, { tribunais = [], grupos = { todos: null }, n = 20, limiteBytes = 6e5 } = {}) {
    const ts = await this.abrir(tribunais, true), N = ts.reduce((s, t) => s + t.n, 0);
    // cada palavra é lida em todas as partes de cada tribunal: com muitas partes, menos palavras, para não pesar no celular
    const maximo = ts.length <= 4 ? 12 : ts.length <= 8 ? 10 : 8; pesos = pesos.slice(0, maximo + 3);
    const termos = (await Promise.all(pesos.map(async ([t, w]) => {
      const es = (await Promise.all(ts.map((x) => x.termo(t)))).filter(Boolean), df = es.reduce((s, e) => s + e[0], 0);
      return { t, w, df, bytes: es.reduce((s, e) => s + Math.abs(e[3]), 0), idf: Math.log(1 + (N - df + 0.5) / (df + 0.5)) };
    }))).filter((x) => x.df).sort((a, b) => b.w * b.idf - a.w * a.idf);
    const usados = []; let bytes = 0;
    for (const x of termos) if (usados.length < maximo && (bytes + x.bytes <= limiteBytes || !usados.length)) { usados.push(x); bytes += x.bytes; }
    const nomes = Object.keys(grupos), melhores = nomes.map(() => []);
    await Promise.all(ts.map(async (t) => {
      const [listas] = await Promise.all([Promise.all(usados.map((x) => t.lista(x.t))), t.abrir()]), s = new Float32Array(t.n), c = t.col;
      listas.forEach((l, k) => { if (l) for (let i = 0; i < l.docs.length; i++) {
        const d = l.docs[i], f = (l.tf[i] >> 4) * PESO_TITULO + (l.tf[i] & 15), q = c.tam[d] / 5;
        s[d] += usados[k].w * usados[k].idf * f * (K1 + 1) / (f + K1 * (1 - B + B * (q * q) / t.media));
      } });
      const res = t.listasNomes.resultado;
      nomes.forEach((nome, k) => {
        const serve = grupos[nome] ? res.map((r) => grupos[nome].includes(r)) : null, l = [];
        let corte = 0; // mantém só os n melhores desta parte, sem ordenar a base inteira
        for (let d = 0; d < t.n; d++) if (s[d] > corte && (!serve || serve[c.resultado[d]])) {
          l.push({ t, d, s: s[d] });
          if (l.length >= n * 4) { l.sort((a, b) => b.s - a.s); l.length = n; corte = l[n - 1].s; }
        }
        melhores[k].push(...l);
      });
    }));
    return Object.fromEntries(await Promise.all(nomes.map(async (nome, k) => [nome, await Promise.all(melhores[k].sort((a, b) => b.s - a.s).slice(0, n).map(async (h) => ({ ...(await h.t.texto(h.d)), pontos: h.s })))])));
  }

  // filtros: {tribunal:[], materia:[], resultado:[], orgao:[], relator:[], classe:[], legislacao:[], de:"AAAA-MM-DD", ate}
  async buscar(consulta, { tribunais = [], filtros = {}, sinonimos = true, ordem = "relevancia" } = {}) {
    const qBruta = interpretar(consulta, sinonimos), ts = await this.abrir(tribunais, true);
    const metaPendente = this.metaCitacoes();
    const filtrosLeg = [...new Set((filtros.legislacao ?? []).map((x) => String(x).toUpperCase().trim()).filter(Boolean))];
    // Referências legislativas explícitas na consulta (ex.: "CPP 226", "Dano moral + CDC 14"):
    // quando a consulta traz referência legislativa reconhecida, usa o índice legislativo preciso + texto restante.
    const usaLegConsulta = qBruta.legislacao.length > 0;
    const q = usaLegConsulta
      ? { ...(qBruta.textoSemLeg ? interpretar(qBruta.textoSemLeg, sinonimos) : { grupos: [], fora: qBruta.fora, pares: [], negados: [], lados: 1 }), legislacao: qBruta.legislacao, textoSemLeg: qBruta.textoSemLeg }
      : qBruta;
    const legObrigatorias = [...new Set([...filtrosLeg, ...(usaLegConsulta ? qBruta.legislacao.map((r) => r.id) : [])])];
    const alternativas = filtros.legModo === "qualquer" && filtrosLeg.length > 1 ? new Set(filtrosLeg) : null;
    const exigidas = new Set(legObrigatorias.filter(id => !alternativas?.has(id) || qBruta.legislacao.some(r => r.id === id)));
    q.referenciasLegislativas = legObrigatorias;
    const N = ts.reduce((s, t) => s + t.n, 0);
    // 1. documentos de cada grupo e referências legislativas obrigatórias, por tribunal
    const dados = await Promise.all(ts.map(async (t) => {
      const [grupos, pares, negados, fora, legListas] = await Promise.all([
        Promise.all(q.grupos.map(async (g) => ({
          alts: await Promise.all(g.alts.map((a) => t.frase(a))),
          soltas: g.soltas ? await Promise.all(g.soltas.map((x) => t.lista(x))) : null }))),
        Promise.all(q.pares.map(async (p) => {
          const e = await Promise.all(p.ts.map((x) => t.termo(x)));
          return e.every((x) => x && x[0] < 60000) ? t.frase(p) : null; })),
        Promise.all(q.negados.map((n) => Promise.all(n.map((a) => t.frase(a))))),
        Promise.all(q.fora.map((g) => t.frase(g.alts[0]))),
        Promise.all(legObrigatorias.map((id) => t.listaLegislacao(id))),
        t.abrir()]);
      return { t, grupos, pares, negados, fora, legListas };
    }));
    // 2. tf de cada grupo por documento: melhor alternativa; a escrita pela pessoa vale um pouco mais
    const df = q.grupos.map(() => 0);
    for (const x of dados) {
      x.tfs = x.grupos.map((g, gi) => {
        const v = new Float32Array(x.t.n);
        const soma = (l, peso) => { if (l) for (let i = 0; i < l.docs.length; i++) { const f = l.tf[i], w = peso * ((f >> 4) * PESO_TITULO + (f & 15)); if (w > v[l.docs[i]]) v[l.docs[i]] = w; } };
        if (g.soltas && g.soltas.every(Boolean)) {
          const c = new Uint8Array(x.t.n), m = new Float32Array(x.t.n).fill(99);
          for (const l of g.soltas) for (let i = 0; i < l.docs.length; i++) { const d = l.docs[i], f = l.tf[i]; c[d]++; m[d] = Math.min(m[d], (f >> 4) * PESO_TITULO + (f & 15)); }
          for (let d = 0; d < v.length; d++) if (c[d] === g.soltas.length) v[d] = 0.4 * m[d];
        }
        g.alts.forEach((l, i) => soma(l, i ? 0.75 : 1));
        for (let d = 0; d < v.length; d++) if (v[d]) df[gi]++;
        return v;
      });
    }
    for (const x of dados) {
      x.junto = new Float32Array(x.t.n);
      for (const l of x.pares) if (l) {
        const peso = 0.7 * Math.log(1 + x.t.n / (l.docs.length + 1));
        for (let i = 0; i < l.docs.length; i++) { const f = (l.tf[i] >> 4) * PESO_TITULO + (l.tf[i] & 15); x.junto[l.docs[i]] += peso * f / (f + 1); }
      }
    }
    for (const x of dados) for (const formas of x.negados) {
      const v = new Float32Array(x.t.n);
      for (const l of formas) if (l) for (let i = 0; i < l.docs.length; i++) { const f = (l.tf[i] >> 4) * PESO_TITULO + (l.tf[i] & 15); v[l.docs[i]] = Math.max(v[l.docs[i]], f); }
      const n = v.reduce((s, f) => s + (f > 0), 0), peso = 3 * Math.log(1 + x.t.n / (n + 1));
      for (let d = 0; d < v.length; d++) if (v[d]) x.junto[d] += peso * v[d] / (v[d] + 3);
    }
    const idf = df.map((n) => Math.log(1 + (N - n + 0.5) / (n + 0.5)));
    const achados = q.grupos.map((g, i) => df[i] > 0);
    const ng = achados.filter(Boolean).length;
    const soLegislacao = legObrigatorias.length > 0 && q.grupos.length === 0;
    // 3. exigência, em cada lado do OU: até 3 termos, todos; acima disso tolera faltar os menos importantes
    const lados = Array.from({ length: q.lados }, (_, l) => {
      const gs = q.grupos.flatMap((g, i) => (g.lado === l ? [i] : [])), bons = gs.filter((i) => achados[i]);
      return { gs, n: bons.length, total: bons.reduce((s, i) => s + idf[i], 0) };
    }).filter((l) => l.n);
    let r = null;
    const obrig = q.grupos.map((g) => !!g.exata);
    // Quando há filtro legislativo, nunca afrouxa a exigência legislativa; na pesquisa apenas legislativa não há ampliação.
    const tentativas = soLegislacao ? [0] : [0, 0.6, 0.35];
    for (const tentativa of tentativas) {
      for (const l of lados) l.minimo = l.total * (tentativa || (l.n <= 3 ? 0.999 : 0.8));
      r = this.#pontuar(dados, idf, lados, obrig, filtros, ng, legObrigatorias, soLegislacao, exigidas, alternativas);
      r.ampliada = tentativa !== 0;
      if (r.hits.length >= (ng > 2 ? 3 : 1) || (!ng && !soLegislacao) || r.barrados) break;
    }
    const contPorParte = new Map();
    const metaCit = await metaPendente;
    const citacoesDisponiveis = !!metaCit && ts.length > 0 && ts.every(t => metaCit.tribunaisProcessados.includes(t.sigla));
    if (ordem === "citacoes" && citacoesDisponiveis) {
      await Promise.all(ts.map(async (t) => { const c = await this.contagemParte(t.id); if (c) contPorParte.set(t.id, c); }));
      r.hits.sort((a, b) => {
        const ca = contPorParte.get(a.t.id)?.contagens[a.d] ?? -1;
        const cb = contPorParte.get(b.t.id)?.contagens[b.d] ?? -1;
        return cb - ca || b.s - a.s || b.t.col.dia[b.d] - a.t.col.dia[a.d];
      });
    } else if (ordem === "recentes") {
      r.hits.sort((a, b) => b.t.col.dia[b.d] - a.t.col.dia[a.d]);
    } else {
      r.hits.sort((a, b) => b.s - a.s || b.t.col.dia[b.d] - a.t.col.dia[a.d]);
    }
    const semTermo = q.grupos.filter((g, i) => !achados[i]).map((g) => g.rotulo);
    const lerCitDoc = async (t, d) => {
      const m = metaCit ?? await this.metaCitacoes();
      if (!m || !m.tribunaisProcessados?.includes(t.sigla)) return { processado: false };
      let col = contPorParte.get(t.id);
      if (!col) { col = await this.contagemParte(t.id); if (col) contPorParte.set(t.id, col); }
      if (!col) return { processado: false };
      const n = col.contagens[d] ?? 0;
      const decisoes = col.decisoes[d] ?? 1;
      return { processado: true, parcial: m.parcial, n, escopo: decisoes > 1 ? "processo" : "acordao", decisoes };
    };
    return { consulta: q, semTermo, citacoesDisponiveis, citacoesParciais: !!metaCit?.parcial, legislacaoAproximada: !!legObrigatorias.length && ts.some(t => !t.temLeg), total: r.hits.length, placar: r.placar, anos: r.anos, todosAnos: r.todosAnos, facetas: r.facetas, ampliada: r.ampliada,
      // assunto acompanhado: as marcas do que há desde aquele dia, e o que não estava na lista antiga sobe para o começo
      marcas: (desde) => r.hits.map(marcaDe).filter((m) => m.slice(0, 3) >= desde),
      novosNaFrente: (desde, antigas) => {
        const tinha = new Map(), novos = [], resto = []; for (const m of antigas) tinha.set(m, (tinha.get(m) ?? 0) + 1);
        for (const h of r.hits) { const m = marcaDe(h), n = tinha.get(m) ?? 0; if (n) tinha.set(m, n - 1); (h.novo = !n && m.slice(0, 3) >= desde) ? novos.push(h) : resto.push(h); }
        r.hits = [...novos, ...resto]; return novos.length; },
      pagina: (de, n) => Promise.all(r.hits.slice(de, de + n).map(async (h) => {
        const [doc, citacoes] = await Promise.all([h.t.texto(h.d), lerCitDoc(h.t, h.d)]);
        return { ...doc, pontos: h.s, ...(h.novo && { novo: true }), ...(citacoes?.processado && { citacoes }) };
      })) };
  }

  #pontuar(dados, idf, lados, obrig, filtros, ng, legObrigatorias = [], soLegislacao = false, exigidas = new Set(legObrigatorias), alternativas = null) {
    let barrados = 0;
    const hits = [], placar = {}, anos = {}, todosAnos = {}, facetas = { tribunal: {}, materia: {}, resultado: {}, orgao: {}, relator: {}, classe: {}, legislacao: {} };
    const dia = (s, padrao) => (s ? (Date.parse(s) - DIA0) / 864e5 : padrao);
    const de = dia(filtros.de, 0), ate = dia(filtros.ate, 65535), campos = ["materia", "resultado", "orgao", "relator", "classe"];
    for (const { t, tfs, fora, junto, legListas } of dados) {
      const c = t.col, L = t.listasNomes, veto = new Uint8Array(t.n);
      for (const l of fora) if (l) for (const d of l.docs) veto[d] = 1;
      // Referências da consulta são obrigatórias; os filtros escolhidos podem formar uma união.
      let legMask = null, legAny = null;
      if (legObrigatorias.length) {
        const contLeg = new Uint16Array(t.n);
        if (alternativas) legAny = new Uint8Array(t.n);
        for (let i = 0; i < legListas.length; i++) {
          const id = legObrigatorias[i], l = legListas[i];
          if (!l) continue;
          for (const d of l.docs) {
            if (exigidas.has(id)) contLeg[d]++;
            if (alternativas?.has(id)) legAny[d] = 1;
          }
        }
        legMask = contLeg;
        for (let i = 0; i < legObrigatorias.length; i++) {
          const id = legObrigatorias[i], l = legListas[i];
          if (l) facetas.legislacao[id] = (facetas.legislacao[id] ?? 0) + l.docs.length;
          else facetas.legislacao[id] = facetas.legislacao[id] ?? 0;
        }
      }
      const passa = campos.map((k) => filtros[k]?.length ? L[k].map((v) => filtros[k].includes(v)) : null);
      const conta = campos.map((k) => new Uint32Array(L[k].length)), outro = !!filtros.tribunal?.length && !filtros.tribunal.includes(t.sigla);
      for (let d = 0; d < t.n; d++) {
        if (veto[d]) continue;
        if (legMask && legMask[d] !== exigidas.size || legAny && !legAny[d]) continue;
        if (!ng && !soLegislacao) break; // nada do que foi escrito existe na base
        let s = 0;
        if (soLegislacao) {
          s = 1;
        } else {
          const q = c.tam[d] / 5, norma = K1 * (1 - B + B * (q * q) / t.media);
          for (const lado of lados) { // vale o lado que mais combina
            let massa = 0, x = 0;
            for (const g of lado.gs) {
              const f = tfs[g][d];
              if (f) { massa += idf[g]; x += idf[g] * f * (K1 + 1) / (f + norma); } else if (obrig[g]) { massa = -1; break; }
            }
            if (massa >= lado.minimo && x > s) s = x;
          }
        }
        if (!s) continue;
        // as contagens de um filtro ignoram o próprio filtro
        let falhas = outro ? 1 : 0, qual = -1;
        for (let k = 0; k < campos.length; k++) if (passa[k] && !passa[k][c[campos[k]][d]]) { falhas++; qual = k; }
        const a = t.ano[d], foraData = c.dia[d] < de || c.dia[d] > ate;
        if (!falhas) { const x = L.resultado[c.resultado[d]]; (todosAnos[a] ??= {})[x] = (todosAnos[a][x] ?? 0) + 1; }
        if (falhas || foraData) barrados++;
        if (falhas > 1 || foraData) continue;
        if (outro) { facetas.tribunal[t.sigla] = (facetas.tribunal[t.sigla] ?? 0) + 1; continue; }
        if (falhas === 1) { conta[qual][c[campos[qual]][d]]++; continue; }
        for (let k = 0; k < campos.length; k++) conta[k][c[campos[k]][d]]++;
        hits.push({ t, d, s: s + junto[d] });
        const res = L.resultado[c.resultado[d]];
        placar[res] = (placar[res] ?? 0) + 1;
        (anos[a] ??= {})[res] = (anos[a][res] ?? 0) + 1;
        facetas.tribunal[t.sigla] = (facetas.tribunal[t.sigla] ?? 0) + 1;
      }
      campos.forEach((k, i) => conta[i].forEach((n, j) => { if (n) facetas[k][L[k][j]] = (facetas[k][L[k][j]] ?? 0) + n; }));
    }
    return { hits, placar, anos, todosAnos, facetas, barrados };
  }
}

// Trechos a destacar: [[início, fim], ...] no texto
export function destaques(texto, consulta) {
  const tk = tokens(texto), porPos = new Map(tk.map((k) => [k.p, k])), marcas = [];
  const soltas = new Set(consulta.grupos.filter((g) => !g.exata).flatMap((g) => [...(g.soltas ?? []), ...(g.alts[0].ts.length === 1 ? g.alts[0].ts : [])]));
  for (const k of tk) {
    if (k.vazia) continue;
    if (soltas.has(k.t)) marcas.push([k.i, k.f]);
    for (const g of consulta.grupos) for (const a of g.alts) if (a.ts[0] === k.t && (a.ts.length > 1 || !soltas.has(k.t))) {
      let u = k; if (a.ts.every((t, i) => (u = porPos.get(k.p + a.des[i]))?.t === t)) marcas.push([k.i, u.f]);
    }
  }
  const referencias = new Set(consulta.referenciasLegislativas ?? consulta.legislacao?.map(r => r.id) ?? []);
  if (referencias.size) {
    const diplomas = [...referencias].some(id => !id.includes(":"));
    for (const r of extrairLegislacao(texto, { incluirDiplomasSoltos: diplomas, todasOcorrencias: true })) {
      if (expandirHierarquia(r.id).some(id => referencias.has(id))) marcas.push([r.inicio, r.fim]);
    }
  }
  marcas.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const r = []; for (const m of marcas) { const u = r.at(-1); if (u && m[0] <= u[1] + 1) u[1] = Math.max(u[1], m[1]); else r.push([...m]); }
  return r;
}
