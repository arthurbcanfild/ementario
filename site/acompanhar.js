// Assuntos que a pessoa acompanha. Ficam só neste navegador (localStorage), sem aviso por e-mail: quem compara é a página inicial, quando a base muda.
// Cada um guarda as marcas dos acórdãos recentes que já estavam na base (`antes`) e as da última conferência (`agora`): novo é o que só está na segunda.
import { marcaDoDia } from "./nucleo/busca.js";
const CHAVE = "ementario.acompanho", MAXIMO = 10, MARCAS = 2000, DIAS = 180;
export function lerAcompanhados() { try { const l = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(l) ? l.filter(a => typeof a?.q === "string" && (a.q || a.filtros?.legislacao?.length) && a.id &&
    Array.isArray(a.t) && Array.isArray(a.onde) && a.filtros && typeof a.filtros === "object" &&
    Array.isArray(a.antes) && Array.isArray(a.agora)) : []; } catch { return []; } }
function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); return true; } catch { return false; } }
// a mesma pesquisa: texto, tribunais e filtros. A ordem da lista não conta
export const idDaPesquisa = ({ q, t = [], filtros = {} }) => JSON.stringify([q.trim().toLowerCase(), [...t].sort(), Object.keys(filtros).sort().map((k) => [k, [filtros[k]].flat().sort()])]);
export const acompanhado = (estado) => lerAcompanhados().find((a) => a.id === idDaPesquisa(estado));
export const largar = (id) => gravar(lerAcompanhados().filter((a) => a.id !== id));

// Só os meses recentes, e no máximo 2 mil: o tribunal às vezes publica semanas depois de julgar, e por isso não basta olhar a data do último.
export const desdeQuando = (hoje = new Date()) => marcaDoDia(new Date(hoje.getTime() - DIAS * 864e5).toISOString().slice(0, 10));
function cortar(marcas, desde) {
  const l = marcas.filter((m) => m.slice(0, 3) >= desde).sort().reverse();
  if (l.length <= MARCAS) return { marcas: l, desde };
  const dia = l[MARCAS].slice(0, 3), inteiros = l.filter((m) => m.slice(0, 3) > dia); // só dias inteiros
  return { marcas: inteiros, desde: (parseInt(dia, 36) + 1).toString(36).padStart(3, "0") };
}
// `onde`: os tribunais, um a um. Se outro passar a abrir sozinho, ele entra por `incluirTribunais`
export function acompanhar({ q, t = [], filtros = {} }, onde, marcas, base, desde = desdeQuando()) {
  const l = lerAcompanhados(), id = idDaPesquisa({ q, t, filtros }); if (l.some((a) => a.id === id)) return "ok"; if (l.length >= MAXIMO) return "cheio";
  const c = cortar(marcas, desde);
  return gravar([...l, { id, q: q.trim(), t, filtros, onde, base, desde: c.desde, antes: c.marcas, agora: c.marcas, novos: 0, visto: true }]) ? "ok" : "nao";
}
export function quantosNovos(antes, agora) { const m = new Map(); for (const x of antes) m.set(x, (m.get(x) ?? 0) + 1); let n = 0; for (const x of agora) { const k = m.get(x) ?? 0; if (k) m.set(x, k - 1); else n++; } return n; }
// A base mudou: o que a pessoa já viu passa a ser o ponto de partida; o que ela não abriu continua contando como novo.
export function conferir(a, marcas, base, desde = desdeQuando()) {
  const antes = a.visto ? a.agora : a.antes, inicio = desde > a.desde ? desde : a.desde, c = cortar(marcas, inicio), corta = (l) => l.filter((m) => m.slice(0, 3) >= c.desde);
  const novos = quantosNovos(corta(antes), c.marcas);
  return { ...a, base, desde: c.desde, antes: corta(antes), agora: c.marcas, novos, visto: !novos };
}
// Um tribunal passou a abrir sozinho: ele entra no assunto de quem não escolheu tribunal, e o que já estava lá não conta como novo.
export const incluirTribunais = (a, siglas, marcas) => ({ ...a, onde: [...a.onde, ...siglas], antes: [...a.antes, ...marcas], agora: [...a.agora, ...marcas] });
// troca só aquele assunto: enquanto a conferência rodava, a pessoa pode ter mexido nos outros
export const atualizar = (id, f) => { const l = lerAcompanhados(), i = l.findIndex((a) => a.id === id); if (i < 0) return false; l[i] = f(l[i]); return gravar(l); };
// muda quando entra ou sai acórdão, e não a cada publicação do site
export const retratoDaBase = (tribunais, onde) => tribunais.filter((t) => onde.includes(t.sigla)).map((t) => `${t.sigla}:${t.n}:${t.ate}`).join();
