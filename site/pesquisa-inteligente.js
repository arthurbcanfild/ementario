// Sugestões explícitas baseadas nos temas reais, não em respostas geradas nem em novos pedidos à base.
import { semAcento, radical, VAZIAS } from "./nucleo/texto.js";
import { numeroDoProcesso } from "./nucleo/busca.js";
const termos = s => [...new Set(semAcento(String(s ?? "")).split(/[^a-z0-9]+/).filter(p=>p.length>2 && !VAZIAS.has(p)).map(radical))];
const normal = s => semAcento(String(s ?? "")).replace(/[^a-z0-9]+/g," ").trim();
const algum = (p, a, prefixo) => a.some(x => x===p || (prefixo && p.length>=3 && x.startsWith(p)));
// Os temas de um catálogo são imutáveis. Evita tokenizar tudo a cada tecla.
const cache = new WeakMap();
function preparar(t) {
  if (!cache.has(t)) {
    const titulo=termos(t.titulo), base=termos(t.pesquisa);
    const extras=termos([t.pergunta,t.busca,...(t.assuntos ?? [])].join(" "));
    cache.set(t,{t,titulo,base,extras,todos:[...titulo,...base,...extras]});
  }
  return cache.get(t);
}
export function ranquearTemas(texto, temas, prefixo = false) {
  if (texto.length > 500) return [];
  const q=termos(texto);
  if (!q.length || numeroDoProcesso(texto) || /["|]/.test(texto) || /(?:^|\s)-\S/.test(texto) || /\b(?:OU|E|NÃO)\b/.test(texto)) return [];
  const dados=temas.map(preparar);
  const pesos=q.map(p=>Math.log(1+dados.length/(1+dados.filter(x=>algum(p,x.todos,prefixo)).length)));
  const soma=pesos.reduce((s,x)=>s+x,0);
  return dados.map(x=>{
    let n=0, fortes=0, pontos=0;
    for (let i=0;i<q.length;i++){
      const p=q[i], peso=pesos[i], tit=algum(p,x.titulo,prefixo), base=algum(p,x.base,prefixo), extra=algum(p,x.extras,prefixo);
      if(tit||base||extra){n++; if(tit||base) fortes++; pontos+=peso*(tit ? 1 : base ? .87 : .55);}
    }
    const exato=normal(texto)===normal(x.t.titulo) ? .25 : 0;
    return {tema:x.t,n,fortes,nota:pontos/soma+exato};
  }).filter(x=>(x.fortes>0 || (x.n===q.length && q.every(p=>p.length>=5))) && (prefixo ? x.n===q.length : x.n>=Math.min(2,q.length)) && x.n/q.length>=.5)
    .sort((a,b)=>b.nota-a.nota || b.fortes-a.fortes || a.tema.titulo.localeCompare(b.tema.titulo,"pt-BR"));
}
export function pesquisasRelacionadas(q, temas, limite=3) {
  const usada=new Set([normal(q)]), lista=[];
  for(const {tema:t,nota} of ranquearTemas(q,temas)){
    if(nota<.42 || typeof t.pesquisa!=="string" || !t.pesquisa.trim() || usada.has(normal(t.pesquisa))) continue;
    usada.add(normal(t.pesquisa)); lista.push({titulo:t.titulo,q:t.pesquisa,slug:t.slug});
    if(lista.length>=limite) break;
  }
  return lista;
}
