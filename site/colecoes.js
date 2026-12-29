import { formatarLegislacao } from "./nucleo/legislacao.js";
// Coleções locais: o acórdão continua em Minha pasta, mesmo se a coleção for excluída.
export const CHAVE_COLECOES = "ementario.colecoes-v1";
export function lerColecoes() {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE_COLECOES));
    return Array.isArray(l) ? l.filter(x => typeof x?.id === "string" && x.id && typeof x.nome === "string" && x.nome.trim()) : [];
  } catch { return []; }
}
const gravar = lista => { try { localStorage.setItem(CHAVE_COLECOES, JSON.stringify(lista)); return true; } catch { return false; } };
const normal = s => s.trim().normalize("NFKC").toLocaleLowerCase("pt-BR");
export function nomeValido(nome, lista, id = "") {
  if (!nome.trim() || nome.trim().length > 60) return "Escolha um nome de até 60 caracteres.";
  if (lista.some(x => x.id !== id && normal(x.nome) === normal(nome))) return "Já existe um caderno com esse nome.";
  return "";
}
export function salvarColecao(nome, id = "") {
  const lista = lerColecoes(), erro = nomeValido(nome, lista, id);
  if (erro) return { erro };
  if (id && !lista.some(x => x.id === id)) return { erro: "O caderno não existe mais." };
  const nova = { ...lista.find(x => x.id === id), id: id || crypto.randomUUID(), nome: nome.trim() };
  const alterada = id ? lista.map(x => x.id === id ? nova : x) : [...lista, nova];
  return gravar(alterada) ? { colecao: nova } : { erro: "Seu navegador não deixou salvar o caderno." };
}
export const excluirColecao = id => gravar(lerColecoes().filter(x => x.id !== id));
export const colecaoDe = (d, lista) => lista.some(x => x.id === d.colecao) ? d.colecao : "";
export const filtrarColecao = (docs, lista, filtro) => filtro === "*" ? docs : docs.filter(d => colecaoDe(d, lista) === filtro);

// Cada pesquisa é um retrato da consulta no momento de salvar; reabrir consulta a base atual.
const CAMPOS_FILTRO = ["legislacao","tribunal","materia","resultado","orgao","relator","classe","de","ate"];
export function retratoPesquisa(e, total, escopo = [], data = new Date()) {
  if (typeof e?.q !== "string" || e.q.length > 500) return null;
  const t = Array.isArray(e.t) ? e.t.filter(x => typeof x === "string" && /^[A-Z0-9]{2,8}$/.test(x)) : [];
  const filtros = {};
  for (const k of CAMPOS_FILTRO) {
    const v = e.filtros?.[k];
    if (k === "de" || k === "ate") { if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) filtros[k] = v; }
    else if (Array.isArray(v)) { const l=v.filter(x => typeof x === "string" && x.length <= 200).slice(0,50); if (l.length) filtros[k] = l; }
  }
  if (filtros.legislacao?.length > 1 && e.filtros?.legModo === "qualquer") filtros.legModo = "qualquer";
  if (!e.q.trim() && !filtros.legislacao?.some(x => x.trim())) return null;
  return { q:e.q.trim(), t, filtros, ordem:["recentes", "citacoes"].includes(e.ordem) ? e.ordem : "relevancia", total:Number.isInteger(total) && total >= 0 ? total : null, escopo:Array.isArray(escopo) ? escopo.filter(x=>typeof x==="string").slice(0,50) : [], quando:data.toISOString() };
}
export function enderecoPesquisa(p) {
  const u = new URLSearchParams(); if (p.q) u.set("q",p.q);
  for (const t of p.t?.length ? p.t : p.escopo ?? []) u.append("t",t);
  for (const k of CAMPOS_FILTRO) for (const v of [p.filtros?.[k]].flat()) if (v) u.append(k === "legislacao" ? "leg" : k,v);
  if (p.filtros?.legislacao?.length > 1 && p.filtros.legModo === "qualquer") u.set("legModo", "qualquer");
  if (["recentes", "citacoes"].includes(p.ordem)) u.set("ordem",p.ordem);
  return "./?" + u;
}
export function tituloPesquisa(p) {
  const leis = (p.filtros?.legislacao ?? []).map(id => formatarLegislacao(id, { curto: true })).join(p.filtros?.legModo === "qualquer" ? " ou " : " + ");
  return [p.q, leis].filter(Boolean).join(" · ");
}
export const pesquisasDe = c => Array.isArray(c?.pesquisas) ? c.pesquisas.flatMap(p => {
  if(typeof p?.id !== "string") return [];
  const data=new Date(p.quando), r=retratoPesquisa(p,p.total,p.escopo,Number.isNaN(+data)?new Date(0):data);
  return r ? [{...r,id:p.id,quando:Number.isNaN(+data)?"":r.quando}] : [];
}) : [];
export function salvarPesquisa(id, p) {
  if (!p?.q && !p?.filtros?.legislacao?.length) return { erro:"Não há pesquisa para guardar." };
  const lista=lerColecoes(), c=lista.find(x=>x.id===id);
  if(!c) return {erro:"Este caderno não existe mais."};
  const anteriores=pesquisasDe(c), url=enderecoPesquisa(p), igual=anteriores.find(x=>enderecoPesquisa(x)===url);
  if(anteriores.length>=50 && !igual) return {erro:"O caderno já tem 50 pesquisas. Retire uma para guardar outra."};
  const nova={...p,id:igual?.id ?? crypto.randomUUID()};
  const pesquisas=[nova,...anteriores.filter(x=>x.id!==nova.id)];
  return gravar(lista.map(x=>x.id===id?{...x,pesquisas}:x))?{pesquisa:nova}:{erro:"Seu navegador não deixou guardar a pesquisa."};
}
export function excluirPesquisa(id, pesquisa) {
  return gravar(lerColecoes().map(c=>c.id===id?{...c,pesquisas:pesquisasDe(c).filter(p=>p.id!==pesquisa)}:c));
}
export function anotarColecao(id, nota) {
  const l=lerColecoes(); if(!l.some(c=>c.id===id)) return false;
  return gravar(l.map(c=>c.id===id?{...c,objetivo:nota.slice(0,2000)}:c));
}
