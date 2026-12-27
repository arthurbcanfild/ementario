// Minha pasta: acórdãos que a pessoa guardou. Ficam só neste navegador (localStorage), nada é enviado, e saem quando ela tirar ou limpar os dados do site.
const CHAVE = "ementario.pasta", CAMPOS = ["uid", "tribunal", "processo", "orgao", "relator", "julgado", "publicado", "soPublicacao", "materia", "resultado", "decisao", "ementa", "link", "nota", "colecao"];
export function lerPasta() { try { const l = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(l) ? l.filter((d) => d?.uid && d.ementa && d.processo) : []; } catch { return []; } }
// devolve se deu para gravar: navegador sem espaço ou em modo que não guarda diz não
function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { return false; } contar(); return true; }
export const naPasta = (uid) => lerPasta().some((d) => d.uid === uid);
export function guardar(d) { const anterior = lerPasta(), antigo = anterior.find(x => x.uid === d.uid); const l = anterior.filter(x => x.uid !== d.uid), novo = { ...antigo, ...d }; return gravar([...l, Object.fromEntries(CAMPOS.filter(k => novo[k] !== undefined && novo[k] !== null).map(k => [k, novo[k]]))]); }
export const tirar = (uid) => gravar(lerPasta().filter((d) => d.uid !== uid));
export const anotar = (uid, nota) => gravar(lerPasta().map((d) => (d.uid === uid ? { ...d, nota: nota.trim() ? nota : undefined } : d)));
export const esvaziar = () => gravar([]);
export const atribuirColecao = (uid, colecao) => gravar(lerPasta().map(d => d.uid === uid ? { ...d, colecao: colecao || undefined } : d));
// Estado que a pessoa escolheu ver ao lado do STJ nos temas. Também fica só neste navegador; vazio é o de base.
const ESTADO = "ementario.estado";
export function lerEstado() { try { return /^TJ[A-Z]{2,3}$/.exec(localStorage.getItem(ESTADO) ?? "")?.[0] ?? ""; } catch { return ""; } }
export function guardarEstado(s) { try { s ? localStorage.setItem(ESTADO, s) : localStorage.removeItem(ESTADO); } catch { /* sem espaço ou sem permissão: vale só nesta página */ } }
// Últimas pesquisas, só as palavras e só neste navegador. A mais nova vem primeiro.
const RECENTES = "ementario.recentes", QUANTAS = 6;
export function lerRecentes() { try { const l = JSON.parse(localStorage.getItem(RECENTES)); return Array.isArray(l) ? l.filter((q) => typeof q === "string" && q) : []; } catch { return []; } }
export function lembrar(q) { q = q.trim(); if (!q || q.length > 120) return; try { localStorage.setItem(RECENTES, JSON.stringify([q, ...lerRecentes().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, QUANTAS))); } catch { /* sem espaço ou sem permissão: não lembra */ } }
export function esquecerRecentes() { try { localStorage.removeItem(RECENTES); } catch { /* idem */ } }
// número ao lado de "Minha pasta", em todas as páginas
function contar() { const n = lerPasta().length; for (const x of document.querySelectorAll("[data-pasta]")) { x.textContent = n || ""; x.hidden = !n; } }
if (typeof document !== "undefined") { contar(); addEventListener("storage", (e) => { if (e.key === CHAVE) contar(); }); }
