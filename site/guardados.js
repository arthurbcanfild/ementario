// Minha pasta: acórdãos que a pessoa guardou. Ficam só neste navegador (localStorage), nada é enviado, e saem quando ela tirar ou limpar os dados do site.
const CHAVE = "ementario.pasta", CAMPOS = ["uid", "tribunal", "processo", "orgao", "relator", "julgado", "publicado", "soPublicacao", "materia", "resultado", "decisao", "ementa", "link"];
export function lerPasta() { try { const l = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(l) ? l.filter((d) => d?.uid && d.ementa && d.processo) : []; } catch { return []; } }
// devolve se deu para gravar: navegador sem espaço ou em modo que não guarda diz não
function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { return false; } contar(); return true; }
export const naPasta = (uid) => lerPasta().some((d) => d.uid === uid);
export function guardar(d) { const l = lerPasta().filter((x) => x.uid !== d.uid); return gravar([...l, Object.fromEntries(CAMPOS.filter((k) => d[k] !== undefined && d[k] !== null).map((k) => [k, d[k]]))]); }
export const tirar = (uid) => gravar(lerPasta().filter((d) => d.uid !== uid));
export const esvaziar = () => gravar([]);
// Estado que a pessoa escolheu ver ao lado do STJ nos temas. Também fica só neste navegador; vazio é o de base.
const ESTADO = "ementario.estado";
export function lerEstado() { try { return /^TJ[A-Z]{2,3}$/.exec(localStorage.getItem(ESTADO) ?? "")?.[0] ?? ""; } catch { return ""; } }
export function guardarEstado(s) { try { s ? localStorage.setItem(ESTADO, s) : localStorage.removeItem(ESTADO); } catch { /* sem espaço ou sem permissão: vale só nesta página */ } }
// número ao lado de "Minha pasta", em todas as páginas
function contar() { const n = lerPasta().length; for (const x of document.querySelectorAll("[data-pasta]")) { x.textContent = n || ""; x.hidden = !n; } }
if (typeof document !== "undefined") { contar(); addEventListener("storage", (e) => { if (e.key === CHAVE) contar(); }); }
