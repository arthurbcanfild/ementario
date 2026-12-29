// Compartilha as leituras simultâneas iguais entre o buscador e os demais recursos da página.
// Usa a fonte original (cache, Range e recuperação de falhas), sem alterar a montagem da base.
import { fonteWeb } from "./fonte_web.js";
export function fonteNavegador(raiz, espera) {
  const fonte=fonteWeb(raiz,espera), emCurso=new Map();
  function umaVez(tipo,args,ler) {
    const chave=JSON.stringify([tipo,...args]);
    if(emCurso.has(chave))return emCurso.get(chave);
    const p=ler().finally(()=>emCurso.delete(chave));emCurso.set(chave,p);return p;
  }
  return {
    ...fonte,
    json:(n,novo=n==="cobertura.json")=>umaVez("json",[n,novo],()=>fonte.json(n,novo)),
    ler:(n,ini,tam)=>umaVez("ler",[n,ini,tam],()=>fonte.ler(n,ini,tam)),
  };
}
