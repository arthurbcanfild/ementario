// Minha pasta: acórdãos que a pessoa guardou. Ficam só neste navegador (localStorage), nada é enviado, e saem quando ela tirar ou limpar os dados do site.
const CHAVE = "ementario.pasta", CAMPOS = ["uid", "tribunal", "processo", "orgao", "relator", "julgado", "publicado", "soPublicacao", "materia", "resultado", "decisao", "ementa", "link", "nota", "colecao", "trechos"];
// Nos temas, nota é um objeto editorial. Só texto pessoal entra no caderno.
// Também normaliza registros guardados antes desta distinção.
function pessoal(d) {
  if (d.nota === undefined || typeof d.nota === "string") return d;
  const { nota, ...semNota } = d;
  return semNota;
}
export function lerPasta() {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE));
    return Array.isArray(l) ? l.filter(d => d?.uid && typeof d.ementa === "string" && d.ementa && typeof d.processo === "string" && d.processo).map(pessoal) : [];
  } catch { return []; }
}
export function confirmarRetirada(uid) {
  const d = lerPasta().find(x => x.uid === uid);
  return !(d?.nota || trechosDe(d).length) || confirm("Retirar a decisão da pasta? As anotações e os destaques desta decisão também serão apagados.");
}
// devolve se deu para gravar: navegador sem espaço ou em modo que não guarda diz não
function gravar(l) { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch { return false; } contar(); return true; }
export const naPasta = (uid) => lerPasta().some((d) => d.uid === uid);
export function guardar(d) { const anterior = lerPasta(), antigo = anterior.find(x => x.uid === d.uid); const l = anterior.filter(x => x.uid !== d.uid), novo = { ...antigo, ...pessoal(d) }; return gravar([...l, Object.fromEntries(CAMPOS.filter(k => novo[k] !== undefined && novo[k] !== null).map(k => [k, novo[k]]))]); }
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
if (typeof document !== "undefined") {
  contar();
  addEventListener("storage", (e) => { if (e.key === CHAVE) contar(); });
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator && /^https?:$/.test(globalThis.location?.protocol ?? "")) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}), { once: true });
  }
}

// Destaques ficam ao lado da decisão original, sem editar uma letra da ementa.
export const CORES_TRECHO = Object.freeze({ amarelo:"Amarelo", verde:"Verde", azul:"Azul" });
export const trechosDe = d => Array.isArray(d?.trechos) ? d.trechos.filter(t=>typeof t?.id==="string" && typeof t.texto==="string" && t.texto && Object.hasOwn(CORES_TRECHO,t.cor)) : [];
// Aceita whitespace introduzido pela seleção de parágrafos. Nunca inventa nem escolhe entre ocorrências ambíguas.
export function localizarTrecho(ementa, selecao, inicio) {
  const q=String(selecao ?? "").trim(); if(q.length<3 || q.length>2000)return {erro:"Selecione um trecho de 3 a 2.000 caracteres."};
  if(Number.isInteger(inicio) && inicio>=0 && ementa.slice(inicio,inicio+q.length)===q) return {inicio,fim:inicio+q.length,texto:q};
  const partes=q.split(/\s+/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
  // A segunda ocorrência pode começar dentro da primeira ("ana" em "banana").
  const padrao=new RegExp(partes.join("\\s+"),"gu"), a=padrao.exec(ementa);
  if(a)padrao.lastIndex=a.index+(ementa.codePointAt(a.index)>0xffff?2:1);
  const b=a && padrao.exec(ementa);
  if(!a)return {erro:"O trecho precisa corresponder ao texto original da ementa."};
  if(b)return {erro:"Este trecho aparece mais de uma vez. Inclua mais palavras para identificar a passagem."};
  return {inicio:a.index,fim:a.index+a[0].length,texto:a[0]};
}
export function guardarTrecho(d, selecao, cor="amarelo", nota="", inicio) {
  if(!d?.uid || typeof d.ementa!=="string" || !Object.hasOwn(CORES_TRECHO,cor))return {erro:"Não foi possível identificar a decisão ou a cor."};
  const a=localizarTrecho(d.ementa,selecao,inicio); if(a.erro)return a;
  const lista=lerPasta(), anterior=lista.find(x=>x.uid===d.uid), existentes=trechosDe(anterior);
  const igual=existentes.find(t=>t.texto===a.texto && t.inicio===a.inicio);
  if(existentes.length>=50 && !igual)return {erro:"Esta decisão já tem 50 destaques."};
  const trecho={...a,cor,nota:String(nota ?? "").trim().slice(0,300),id:igual?.id ?? crypto.randomUUID()};
  const novo={...anterior,...d,nota:anterior ? anterior.nota : pessoal(d).nota,colecao:anterior ? anterior.colecao : d.colecao,trechos:[...existentes.filter(t=>t.id!==trecho.id),trecho]};
  const registro=Object.fromEntries(CAMPOS.filter(k=>novo[k]!==undefined && novo[k]!==null).map(k=>[k,novo[k]]));
  const proxima=anterior?lista.map(x=>x.uid===d.uid?registro:x):[...lista,registro];
  return gravar(proxima)?{trecho}:{erro:"Seu navegador não deixou guardar o destaque."};
}
export function excluirTrecho(uid,id) {
  return gravar(lerPasta().map(d=>d.uid===uid?{...d,trechos:trechosDe(d).filter(t=>t.id!==id)}:d));
}
// Só pinta a passagem se a ementa continuar igual no intervalo, ou se o texto ainda for único.
export function destaquesPessoais(d, salvos=trechosDe(lerPasta().find(x=>x.uid===d.uid))) {
  return salvos.flatMap(t=>{
    const a=localizarTrecho(d.ementa,t.texto,t.inicio);
    return a.erro?[]:[{...a,cor:t.cor}];
  });
}
