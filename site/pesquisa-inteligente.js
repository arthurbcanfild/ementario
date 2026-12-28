// Sugestões explícitas baseadas nos temas reais, não em respostas geradas nem em novos pedidos à base.
import { semAcento, radical, VAZIAS } from "./nucleo/texto.js";
import { numeroDoProcesso } from "./nucleo/busca.js";
const termos = s => [...new Set(semAcento(String(s ?? "")).split(/[^a-z0-9]+/).filter(p=>p.length>2 && !VAZIAS.has(p)).map(radical))];
const normal = s => semAcento(String(s ?? "")).replace(/[^a-z0-9]+/g," ").trim();
// Reconhece nomes e apelidos inteiros, sem tratar palavras vagas ou diplomas como siglas de um tema.
const chaveNome = s => normal(s).split(" ").map(radical).join(" ");
const siglasGenericas = new Set("CF CP CPP CC CPC CDC CLT CTN CTB ECA LEP LMP STF STJ TST TJSC TRF4 CNJ INSS SUS ANS SPC OAB CNH IPTU EPI BMG IV VIII".toLowerCase().split(" "));
export const siglaGenerica = texto => siglasGenericas.has(normal(texto));
const apelidosUnivocos = new Set(["bagatela"]);
export const consultaTematica = s => s.length <= 500 && !numeroDoProcesso(s) && !/["|]/.test(s) && !/(?:^|\s)-\S/.test(s) && !/\bOU\b/.test(s);
const algum = (p, a, prefixo) => a.some(x => x===p || (prefixo && p.length>=3 && x.startsWith(p)));
// Os temas de um catálogo são imutáveis. Evita tokenizar tudo a cada tecla.
const cache = new WeakMap();
function preparar(t) {
  if (!cache.has(t)) {
    const titulo=termos(t.titulo), base=termos(t.pesquisa);
    const extras=termos([t.pergunta,t.busca,...(t.assuntos ?? [])].join(" "));
    const sufixo=", "+(t.assuntos ?? []).join(", ");
    const busca=String(t.busca ?? "");
    const aliases=String(t.apelidos ?? ((t.assuntos?.length && busca.endsWith(sufixo)) ? busca.slice(0,-sufixo.length) : busca)).split(",").map(x=>x.trim()).filter(Boolean);
    // Os catálogos publicados reúnem apelidos e recortes em "busca". Só apelidos específicos
    // ou siglas cadastradas podem resolver um tema com poucas palavras.
    const nomes=aliases.filter(x=>{
      const k=normal(x);
      return (/^[A-Z]{2,10}$/.test(x) && !siglasGenericas.has(k)) ||
        apelidosUnivocos.has(k) || (termos(x).length>=2 && !/\d/.test(x));
    }).map(chaveNome);
    cache.set(t,{t,titulo,base,extras,todos:[...titulo,...base,...extras],nomes,nomeTitulo:chaveNome(t.titulo),nomePesquisa:chaveNome(t.pesquisa)});
  }
  return cache.get(t);
}
// Retorna todos os homônimos, nunca escolhe um tema por ordem do catálogo.
export function temasPorNome(texto, temas) {
  if (!consultaTematica(texto) || siglaGenerica(texto)) return [];
  const k=chaveNome(texto);
  if (!k) return [];
  const titulo=temas.filter(t=>preparar(t).nomeTitulo===k);
  if (titulo.length) return titulo;
  const pesquisa=temas.filter(t=>preparar(t).nomePesquisa===k);
  if (pesquisa.length) return pesquisa;
  return temas.filter(t=>preparar(t).nomes.includes(k));
}
export function ranquearTemas(texto, temas, prefixo = false) {
  if (!consultaTematica(texto)) return [];
  const q=termos(texto);
  const exatos = temasPorNome(texto, temas);
  if (siglaGenerica(texto)) prefixo=false;
  if (!q.length && !exatos.length) return [];
  const dados=temas.map(preparar);
  const pesos=q.map(p=>Math.log(1+dados.length/(1+dados.filter(x=>algum(p,x.todos,prefixo)).length)));
  const soma=pesos.reduce((s,x)=>s+x,0) || 1;
  return dados.map(x=>{
    let n=0, fortes=0, pontos=0;
    for (let i=0;i<q.length;i++){
      const p=q[i], peso=pesos[i], tit=algum(p,x.titulo,prefixo), base=algum(p,x.base,prefixo), extra=algum(p,x.extras,prefixo);
      if(tit||base||extra){n++; if(tit||base) fortes++; pontos+=peso*(tit ? 1 : base ? .87 : .55);}
    }
    const exato=normal(texto)===normal(x.t.titulo) ? .25 : 0;
    return {tema:x.t,n,fortes,nota:pontos/soma+exato+(exatos.includes(x.t) ? 2 : 0)};
  }).filter(x=>exatos.includes(x.tema) || (x.fortes>0 || (x.n===q.length && q.every(p=>p.length>=5))) && (prefixo ? x.n===q.length : x.n>=Math.min(2,q.length)) && x.n/q.length>=.5)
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
