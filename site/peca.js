// Lê a minuta colada: separa em tópicos e acha, em cada um, os assuntos, artigos, súmulas e temas citados.
// Só regras de texto, no navegador. Não entende a tese e não envia nada.
import { tokens } from "./nucleo/texto.js";
import { citacaoEm } from "./nucleo/busca.js";
import { assuntosDoTrecho, temasDoTrecho } from "./trecho.js";

const FIM = /[.:;!?]["”')\]]*$/, NUMERADO = /^(?:[IVXLC]{1,6}|\d{1,2}|[a-zA-Z])(?:\.\d{1,2}){0,3}\s*(?:[.)\-–—:]+\s*)+(?=\p{L})|^\d{1,2}(?:\.\d{1,2}){1,3}\s+(?=\p{Lu})|^\d{1,2}\s+(?=\p{Lu}{4})/u; // "II.1 –", "2.", "2.1 Do", "2 MÉRITO"
const LIXO = /^(?:\d{1,4}|p[áa]g(?:ina)?\.?\s*\d+(?:\s*(?:de|\/)\s*\d+)?|fls?\.\s*\d+|[-_–—*•.\s]+)$/i;
const ABRE = /^(?:preliminar(?:es|mente)?|m[ée]rito|d[aeo]s?|n[ao]s?|breve|s[íi]ntese|introdu[çc][ãa]o|conclus[ãa]o|pedidos?|fatos?|fundamenta[çc][ãa]o|direito|tutela)\b/i;
const palavras = (t) => t.split(/\s+/).filter(Boolean).length;
const emCaixaAlta = (t) => { const l = t.replace(/[^\p{L}]/gu, ""); return l.length > 3 && l.replace(/[^\p{Lu}]/gu, "").length / l.length > 0.85; };

// Título de tópico: linha curta, em maiúsculas, numerada ou que começa como título ("Do dano moral")
export function ehTitulo(linha) {
  const t = linha.trim(), sem = t.replace(NUMERADO, ""), n = palavras(sem), caixa = emCaixaAlta(sem);
  if (!/\p{L}{3}/u.test(sem) || t.length > 160 || /[;,]$/.test(t) || /["“”]/.test(t)) return false;
  if (caixa) return n <= 16 && (!/\.$/.test(t) || n <= 8);
  if (/[.!?]$/.test(t)) return false;
  return sem !== t ? n <= 14 && /^\p{Lu}/u.test(sem) : n <= 9 && ABRE.test(sem) && /^\p{Lu}/u.test(sem) && !/:$/.test(t);
}

// Texto copiado de PDF vem quebrado no meio da frase: junta de novo. Linha em branco e fim de frase separam parágrafos.
export function paragrafos(texto) {
  const saida = []; let aberto = false;
  for (const bruta of texto.replace(/\r\n?/g, "\n").split("\n")) {
    const l = bruta.replace(/\s+/g, " ").trim();
    if (!l) { aberto = false; continue; }
    if (LIXO.test(l)) continue;
    const titulo = ehTitulo(l), ant = saida.at(-1);
    // título comprido em maiúsculas continua na linha de baixo
    if (titulo && aberto && ant.titulo && emCaixaAlta(ant.texto) && emCaixaAlta(l) && !NUMERADO.test(l) && !FIM.test(ant.texto) && ant.texto.length > 45) { ant.texto += " " + l; continue; }
    if (!titulo && aberto && !ant.titulo && !FIM.test(ant.texto)) ant.texto = ant.texto.replace(/(\p{Ll})-$/u, "$1") + (/\p{Ll}-$/u.test(ant.texto) && /^\p{Ll}/u.test(l) ? "" : " ") + l;
    else saida.push({ texto: l, titulo });
    aberto = true;
  }
  return saida;
}

const MIUDO = 160, SEM_USO = /^(?:excelent[íi]ssim|egr[ée]gi|colend|ilustr[íi]ssim|meritíssim|ao ju[íi]zo|nestes termos|termos em que|valor da causa|rol de testemunhas)/i;
const bonito = (t) => { const s = t.replace(NUMERADO, "").replace(/[.:\s]+$/, ""); if (!emCaixaAlta(s)) return s; const m = s.toLowerCase().replace(/\b(cdc|cpc|cpp|cp|cf|clt|ctn|lep|eca|stj|stf|tjsc|tst|trf\d?|inss|anpp|bpc|loas|icms|iptu|itbi|sus|cda|pad|ivg?|iii?)\b/g, (x) => x.toUpperCase()); return m[0].toUpperCase() + m.slice(1); };
const comeco = (t) => { const p = t.split(" "); return p.length <= 9 ? t : p.slice(0, 9).join(" ").replace(/[,;:.]$/, "") + "…"; };

// [{ titulo, texto }]. Com títulos, cada título abre um tópico; sem títulos, cada parágrafo é um tópico.
export function separarTopicos(texto) {
  const ps = paragrafos(texto).filter((p) => !SEM_USO.test(p.texto)), nt = ps.filter((p) => p.titulo).length, r = [];
  if (nt >= 2 || (nt === 1 && ps.length > 3)) {
    let t = { titulo: "Começo da peça", texto: "" };
    for (const p of ps) if (p.titulo) { if (t.texto) r.push(t); t = { titulo: bonito(p.texto), texto: "", comTitulo: true }; } else t.texto += (t.texto ? "\n" : "") + p.texto;
    if (t.texto) r.push(t);
    return r;
  }
  for (const p of ps) { const u = r.at(-1); if (u && (p.texto.length < MIUDO / 2 || u.texto.length < MIUDO)) u.texto += "\n" + p.texto; else r.push({ texto: p.texto }); }
  return r.map((t) => ({ titulo: comeco(t.texto), texto: t.texto }));
}

const TRIBUNAL = /^\s*(?:,\s*)?(?:\/\s*|d[oa] (?:c\.?\s*|e\.?\s*|colendo |egr[ée]gio )?)(STJ|STF|TST|TSE|STM|TJSC|TNU|Superior Tribunal de Justi[çc]a|Supremo Tribunal Federal)\b/i;
const SIGLA = { "superior tribunal de justiça": "STJ", "supremo tribunal federal": "STF" };
const NORMAS = [["CDC", /^(?:CDC|C[óo]digo de Defesa do Consumidor)/i], ["CPC", /^(?:N?CPC|(?:Novo )?C[óo]digo de Processo Civil)/i], ["CPP", /^(?:CPP|C[óo]digo de Processo Penal)/i], ["LEP", /^(?:LEP|Lei de Execu[çc](?:[ãa]o|[õo]es) Pena(?:l|is))/i],
  ["CLT", /^(?:CLT|Consolida[çc][ãa]o das Leis do Trabalho)/i], ["CTN", /^(?:CTN|C[óo]digo Tribut[áa]rio Nacional)/i], ["CTB", /^(?:CTB|C[óo]digo de Tr[âa]nsito)/i], ["ECA", /^(?:ECA|Estatuto da Crian[çc]a)/i],
  ["Código Civil", /^(?:CC\b|C[óo]digo Civil)/i], ["Código Penal", /^(?:CP\b|C[óo]digo Penal)/i], ["Constituição", /^(?:CF\b|CRFB|Constitui[çc][ãa]o|Carta Magna|Lei Maior)/i]];
const NA_BUSCA = { "Constituição": "Constituição Federal" };

// Artigos, súmulas, temas e leis citados: [{ rotulo, q }]. `q` é o que vai para a pesquisa.
export function citacoesDoTexto(texto, quantos = 6) {
  const ts = tokens(texto).filter((k) => !k.vazia), por = new Map(), leis = new Set();
  // "Súmulas 718 e 719", "arts. 926 e 927": os outros números da lista
  const lista = (i, c) => { const l = [c.n]; let f = c.f; if (/s$/i.test(texto.slice(ts[i].i, ts[i].f))) for (let m; (m = /^(?:\s*,\s*|\s+e\s+)(\d{1,3}(?:\.\d{3})+|\d{1,4})(?![\d/])/.exec(texto.slice(f, f + 14))); f += m[0].length) l.push(m[1].replaceAll(".", "")); return { l, f }; };
  const por1 = (rotulo, q, peso) => { const x = por.get(rotulo) ?? { rotulo, q, n: 0, ordem: por.size, peso }; x.n++; por.set(rotulo, x); };
  for (let i = 0; i < ts.length; i++) {
    const c = citacaoEm(ts, i, texto); if (!c) continue;
    const { l, f } = lista(i, c), br = (x) => Number(x).toLocaleString("pt-BR"), n = br(c.n), tipo = ts[i].t, resto = texto.slice(f, f + 90);
    if (tipo === "sumul" || tipo === "tema") {
      const t = TRIBUNAL.exec(resto)?.[1].toLowerCase(), sig = t ? SIGLA[t.replace("justica", "justiça")] ?? t.toUpperCase() : "", vinc = tipo === "sumul" && ts[i + 1].t === "vinculant";
      const nome = tipo === "tema" ? "Tema" : vinc ? "Súmula Vinculante" : "Súmula"; for (const x of l) por1(`${nome} ${br(x)}${sig && !vinc ? ` ${sig === "TNU" ? "da" : "do"} ${sig}` : ""}`, `${nome} ${br(x)}${sig && !vinc && tipo === "sumul" ? ` ${sig}` : ""}`, 3);
    } else if (tipo === "lei") leis.add(n) && por1(`Lei ${n}`, `Lei ${n}`, 1);
    else {
      // "art. 14, § 3º, I, do CDC": pula parágrafo, inciso e alínea até a norma
      const m = /^(?:-[A-Z]\b)?[ºo°]?(?:\s*,?\s*(?:e|c\/c|caput|§+\s*\d*[ºo°]?(?:-[A-Z])?|[IVXLC]+\b|incisos?|al[íi]neas?|["“']?[a-z]["”']?(?=[,\s])|par[áa]grafo [úu]nico|\d+[ºo°]?|artigos?|arts?\.?))*\s*,?\s*(?:todos\s+)?d[oa]s?\s+/i.exec(resto), depois = m ? texto.slice(f + m[0].length) : "";
      const lei = /^Lei\s+(?:Complementar\s+|Federal\s+)?(?:n[.ºo°]*\s*)?(\d[\d.]*\d)/i.exec(depois), norma = lei ? `Lei ${Number(lei[1].replaceAll(".", "")).toLocaleString("pt-BR")}` : NORMAS.find(([, re]) => re.test(depois))?.[0];
      if (!norma) continue; // artigo sem a norma não diz nada: "art. 5º" pode ser de qualquer lei
      for (const x of l) por1(`art. ${br(x)}${x < 10 ? "º" : ""} ${lei ? "da" : norma === "Constituição" ? "da" : "do"} ${norma}`, `art. ${x} ${NA_BUSCA[norma] ?? norma}`, 2);
    }
  }
  // a lei já dita junto do artigo não precisa repetir
  return [...por.values()].filter((x) => !x.rotulo.startsWith("Lei ") || ![...por.keys()].some((r) => r.endsWith(`da ${x.rotulo}`))).sort((a, b) => b.peso - a.peso || b.n - a.n || a.ordem - b.ordem).slice(0, quantos).map(({ rotulo, q }) => ({ rotulo, q }));
}

// quem fala na peça e o nome dela aparecem em toda parte: não são assunto
const DA_PECA = /^(?:minist[ée]rio p[úu]blico|defensoria p[úu]blica|estado d|munic[íi]pio d|contesta[çc][ãa]o$|contrarraz|condenat[óo]ria$|declarat[óo]ria$|demandad|requerid|impugnad|impugnante$)/i;
// Os tópicos que têm o que pesquisar, com assuntos (o título vale mais), citações e tema pronto
export function lerPeca(texto, por, temas) {
  return separarTopicos(texto).map((t) => {
    const doTitulo = assuntosDoTrecho(t.titulo, por, 3), junto = `${t.titulo}. ${t.texto}`, tem = new Set(doTitulo.flatMap((a) => a.ts));
    const assuntos = [...doTitulo, ...assuntosDoTrecho(junto, por, 8).filter((a) => !a.ts.every((x) => tem.has(x)))].map((a) => a.texto).filter((a) => !DA_PECA.test(a)).slice(0, 6);
    return { ...t, assuntos, citacoes: citacoesDoTexto(junto), prontos: temasDoTrecho(junto, temas, por, 1) };
  }).filter((t) => t.assuntos.length || t.citacoes.length);
}

// Antes de levar a minuta para uma IA: esconde o que uma regra consegue achar. Nome de pessoa fica com quem usa.
const PESSOAIS = [["número do processo", /\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/g], ["CNPJ", /\b\d{2}\.?\d{3}\.?\d{3}\/\d{4}-?\d{2}\b/g], ["CPF", /\b\d{3}\.\d{3}\.\d{3}-?\d{2}\b|\b\d{9}-\d{2}\b/g], ["e-mail", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["telefone", /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]\d{4}(?!\d)/g], ["CEP", /\b\d{2}\.?\d{3}-\d{3}\b/g], ["RG", /(?<=\bRG\b[^\d\n]{0,20})\d[\d.]{4,}(?:-?[\dXx])?/g], ["OAB", /(?<=\bOAB[^\d\n]{0,12})\d[\d.]{2,}/g]];
export function esconderDados(texto) {
  let n = 0; for (const [nome, re] of PESSOAIS) texto = texto.replace(re, () => { n++; return `[${nome}]`; });
  return { texto, n };
}
