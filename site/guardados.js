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
import { retratoPesquisa, enderecoPesquisa } from "./colecoes.js";
const RECENTES = "ementario.recentes", QUANTAS = 6;
export function lerRecentes() { try { const l = JSON.parse(localStorage.getItem(RECENTES)); return Array.isArray(l) ? l.filter((q) => typeof q === "string" && q) : []; } catch { return []; } }
export function lembrar(q) { q = q.trim(); if (!q || q.length > 120) return; try { localStorage.setItem(RECENTES, JSON.stringify([q, ...lerRecentes().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, QUANTAS))); } catch { /* sem espaço ou sem permissão: não lembra */ } }
const HISTORICO = "ementario.historico-v2";
export function lerHistorico() {
  try {
    const l = JSON.parse(localStorage.getItem(HISTORICO));
    if (Array.isArray(l)) return l.flatMap(p => {
      const quando = new Date(p?.quando ?? 0);
      const r = retratoPesquisa(p, p?.total, p?.escopo, Number.isNaN(+quando) ? new Date(0) : quando);
      return r ? [r] : [];
    }).slice(0, QUANTAS);
  } catch {}
  return lerRecentes().flatMap(q => { const p = retratoPesquisa({ q }, null); return p ? [p] : []; });
}
export function lembrarPesquisa(p) {
  if (!p) return;
  try {
    const url = enderecoPesquisa(p);
    localStorage.setItem(HISTORICO, JSON.stringify([p, ...lerHistorico().filter(x => enderecoPesquisa(x) !== url)].slice(0, QUANTAS)));
  } catch {}
}
export function esquecerRecentes() { try { localStorage.removeItem(HISTORICO); localStorage.removeItem(RECENTES); } catch { /* idem */ } }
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

// Ajuda sob demanda (mouse, teclado e toque).
export function iniciarAjuda(doc = document, win = window) {
  let alvo, dica, fixada = false;
  const botao = el => el?.closest?.("button[data-ajuda]");
  const fechar = () => {
    alvo?.removeAttribute("aria-describedby");
    dica?.remove(); alvo = dica = null; fixada = false;
  };
  const posicionar = () => {
    if (!alvo?.isConnected) return fechar();
    const r = alvo.getBoundingClientRect(), w = doc.documentElement.clientWidth, h = doc.documentElement.clientHeight;
    const d = dica.getBoundingClientRect();
    dica.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - d.width / 2, w - d.width - 8))}px`;
    dica.style.top = `${r.bottom + d.height + 12 <= h ? r.bottom + 6 : Math.max(8, r.top - d.height - 6)}px`;
  };
  const mostrar = b => {
    if (alvo === b) return;
    fechar(); alvo = b;
    dica = doc.createElement("span"); dica.className = "ajuda-dica"; dica.id = "dicaContextual";
    dica.setAttribute("role", "tooltip"); dica.textContent = b.dataset.ajuda;
    (b.closest("dialog[open]") ?? doc.body).append(dica);
    b.setAttribute("aria-describedby", dica.id); posicionar();
  };
  doc.addEventListener("pointerover", e => { const b = botao(e.target); if (b && e.pointerType === "mouse" && !fixada) mostrar(b); });
  doc.addEventListener("pointerout", e => { if (botao(e.target) === alvo && alvo && !fixada && !alvo.contains(e.relatedTarget) && doc.activeElement !== alvo) fechar(); });
  doc.addEventListener("focusin", e => { const b = botao(e.target); if (b) mostrar(b); else if (alvo) fechar(); });
  doc.addEventListener("focusout", e => { if (botao(e.target) === alvo && alvo && !fixada) fechar(); });
  doc.addEventListener("click", e => {
    const b = botao(e.target);
    if (!b) { if (alvo) fechar(); return; }
    e.preventDefault(); e.stopPropagation();
    if (alvo === b && fixada) fechar(); else { mostrar(b); fixada = true; }
  }, true);
  doc.addEventListener("keydown", e => { if (e.key === "Escape" && alvo) { fechar(); e.preventDefault(); e.stopPropagation(); } }, true);
  win.addEventListener("resize", () => { if (alvo) posicionar(); });
  win.addEventListener("scroll", () => { if (alvo) fechar(); }, true);
}
if (typeof document !== "undefined" && document.body && typeof document.addEventListener === "function" && typeof window !== "undefined") iniciarAjuda();
