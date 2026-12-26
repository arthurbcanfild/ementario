// Sugere a pesquisa a partir de um trecho colado (petição, sentença, denúncia). Tudo no navegador:
// o texto não é enviado, não vai para o endereço da página e não fica guardado.
import { tokens } from "./nucleo/texto.js";
import { GRUPOS } from "./nucleo/sinonimos.js";

const LONGE = 4; // até quantas palavras podem separar os termos do assunto no trecho

// lista: [["negativa de cobertura", 836], ...]  =>  índice pronto para comparar
export function prepararAssuntos(lista) {
  const por = new Map(), uso = new Map(), todos = [], tem = new Set();
  // as expressões jurídicas conhecidas entram mesmo quando não aparecem como título
  for (const [texto, n] of [...lista, ...GRUPOS.flat().filter((x) => x.includes(" ")).map((x) => [x.trim(), 200])]) {
    const ts = [...new Set(tokens(texto).filter((k) => !k.vazia).map((k) => k.t))], c = [...ts].sort().join(" "); if (!ts.length || tem.has(c)) continue; tem.add(c);
    if (!/^\p{L}/u.test(texto) || (ts.length === 1 && /\s/.test(texto.trim()))) continue; // "sem razão", "poder de polícia": uma palavra só não basta para achar
    const a = { texto, n, ts }; todos.push(a);
    for (const t of ts) { uso.set(t, (uso.get(t) ?? 0) + n); if (!por.has(t)) por.set(t, []); por.get(t).push(a); }
  }
  // vale mais o assunto que os tribunais usam muito como título e cujas palavras não servem para tudo
  const maior = Math.max(...uso.values());
  for (const a of todos) a.peso = Math.log(a.n) ** 1.5 * a.ts.reduce((s, t) => s + Math.log(1 + maior / uso.get(t)), 0) / a.ts.length * (a.ts.length > 1 ? 1 : 0.4);
  return por;
}

// Assuntos do trecho, do mais para o menos característico, sem repetir a mesma ideia
export function assuntosDoTrecho(trecho, por, quantos = 8) {
  const onde = new Map(), vistos = new Set(), achados = [];
  for (const k of tokens(trecho)) if (!k.vazia) { if (!onde.has(k.t)) onde.set(k.t, []); onde.get(k.t).push(k.p); }
  for (const t of onde.keys()) for (const a of por.get(t) ?? []) {
    if (vistos.has(a)) continue; vistos.add(a);
    if (!a.ts.every((x) => onde.has(x))) continue;
    const base = a.ts.reduce((m, x) => (onde.get(x).length < onde.get(m).length ? x : m));
    const alcance = LONGE * (a.ts.length - 1), vezes = onde.get(base).filter((p) => a.ts.every((x) => onde.get(x).some((q) => Math.abs(q - p) <= alcance))).length;
    if (vezes) achados.push({ ...a, vezes, nota: a.peso * (1 + 0.3 * Math.log(vezes)) });
  }
  achados.sort((a, b) => b.nota - a.nota);
  const saida = [], usados = new Set();
  for (const a of achados) {
    if (saida.length >= quantos) break;
    const novos = a.ts.filter((x) => !usados.has(x)).length; if (novos <= (a.ts.length - 1) / 2) continue;
    a.ts.forEach((x) => usados.add(x)); saida.push(a);
  }
  return saida;
}

// Temas prontos sobre o trecho: quase todas as palavras do título precisam estar nele
const lidos = new WeakMap(); // as palavras de cada tema só precisam ser contadas uma vez
function palavrasDosTemas(temas, por) {
  if (lidos.has(temas)) return lidos.get(temas);
  const peso = (t) => (por.has(t) ? 1 / (1 + Math.log(1 + por.get(t).reduce((s, a) => s + a.n, 0))) : 0.03); // "pessoa", "pediu": não dizem o assunto
  const ler = (texto) => { const ts = [...new Set(tokens(texto).filter((k) => !k.vazia).map((k) => k.t))].map((t) => [t, peso(t)]); return ts.length < 2 ? null : { ts, soma: ts.reduce((s, [, p]) => s + p, 0) }; };
  const l = temas.map((t) => [[ler(t.titulo), ler(t.pesquisa ?? "")].filter(Boolean), t]); lidos.set(temas, l); return l;
}
export function temasDoTrecho(trecho, temas, por, quantos = 2) {
  const tem = new Set(tokens(trecho).filter((k) => !k.vazia).map((k) => k.t)), nota = ({ ts, soma }) => ts.reduce((s, [t, p]) => s + (tem.has(t) ? p : 0), 0) / soma;
  return palavrasDosTemas(temas, por).map(([l, t]) => [Math.max(0, ...l.map(nota)), t]).filter(([n]) => n >= 0.75).sort((a, b) => b[0] - a[0]).slice(0, quantos).map(([, t]) => t);
}
