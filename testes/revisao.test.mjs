import test from "node:test";
import assert from "node:assert/strict";
import { guardar, lerPasta, guardarTrecho, anotar, atribuirColecao, localizarTrecho, confirmarRetirada } from "../site/guardados.js";
import { blocosRelatorio, docxRelatorio } from "../site/relatorio.js";
import { enderecoPesquisa, retratoPesquisa } from "../site/colecoes.js";
import { ligarLeitor } from "../site/leitor-acordao.js";
import { lerAcompanhados } from "../site/acompanhar.js";
import { sugerir } from "../site/sugestoes.js";
import { excedeParcelas } from "../site/ajustes.js";
import { somarMeses } from "../site/nucleo/calculo.js";
import { fonteNavegador } from "../site/fonte-navegador.js";

const dados = new Map();
globalThis.localStorage = { getItem:k=>dados.get(k) ?? null, setItem:(k,v)=>dados.set(k,v) };
globalThis.document = {querySelectorAll:()=>[]};
const tema = {uid:"tema1", tribunal:"TJSC", resultado:"negou", processo:"Apelação 1234",
  ementa:"EMENTA. Texto original.", orgao:"Câmara", relator:"Exemplo", julgado:"2025-01-02",
  link:"https://example.invalid/fonte", nota:{texto:"Nota editorial", trecho:"Texto original."}};

test("uma decisão com nota editorial pode ser guardada e exportada sem virar anotação pessoal",()=>{
  dados.clear();
  guardar(tema);
  assert.equal(lerPasta()[0].nota, undefined);
  assert.ok(guardarTrecho(tema, "Texto original.").trecho);
  assert.equal(lerPasta()[0].nota, undefined);
  anotar(tema.uid,"Minha observação");
  guardar(tema);
  const blocos=blocosRelatorio({docs:lerPasta()});
  assert.ok(blocos.some(b=>b.texto==="Minha observação"));
  assert.ok(!blocos.some(b=>b.texto.includes("Nota editorial")));
  assert.ok(docxRelatorio(blocos).length>0);
});

test("a pasta antiga com notas de temas continua utilizável e não perde destaques",()=>{
  dados.clear();
  dados.set("ementario.pasta", JSON.stringify([{...tema,colecao:"a",trechos:[{id:"t",texto:"Texto original.",cor:"azul"}]}]));
  assert.equal(lerPasta()[0].colecao,"a");
  assert.equal(lerPasta()[0].nota,undefined);
  assert.ok(blocosRelatorio({docs:lerPasta()}).some(b=>b.tipo==="quote"));
  assert.doesNotThrow(()=>blocosRelatorio({docs:[tema]}));
  globalThis.confirm=()=>false;
  try { assert.equal(confirmarRetirada(tema.uid),false); } finally { delete globalThis.confirm; }
});

test("o leitor habilita Próximo quando a próxima vaga chega sem redesenhar a ementa",()=>{
  dados.clear();
  const docs=[tema,undefined], campos={};
  const elemento=()=>({addEventListener(){},focus(){},showModal(){},before(){},querySelector(){return elemento();}});
  document.getElementById=id=>campos[id]??=elemento();
  const leitor=ligarLeitor(()=>docs,()=>[]);
  leitor.abrir({closest:()=>({dataset:{i:"0"}}),setAttribute(){}});
  assert.ok(campos.proximoLeitor.disabled);
  campos.corpoLeitor.scrollTop=112;
  docs[1]={...tema,uid:"tema2"}; leitor.atualizarNavegacao();
  assert.equal(campos.proximoLeitor.disabled,false);
  assert.equal(campos.corpoLeitor.scrollTop,112);
  campos.proximoLeitor.onclick();
  assert.equal(campos.anteriorLeitor.disabled,false);
  assert.equal(campos.proximoLeitor.disabled,true);
  delete document.getElementById;
});

test("o link da consulta mantém os tribunais originais mesmo se a seleção padrão mudar",()=>{
  const p=retratoPesquisa({q:"guarda",t:[],filtros:{materia:["Civil"]}},25,["STJ","TJSC"]);
  const url=new URL(enderecoPesquisa(p),"https://example.invalid/");
  assert.deepEqual(url.searchParams.getAll("t"),["STJ","TJSC"]);
  assert.equal(url.searchParams.get("materia"),"Civil");
});
test("um acompanhamento corrompido não derruba o início",()=>{
  dados.clear();dados.set("ementario.acompanho",JSON.stringify([{q:"guarda",id:"1",antes:[],agora:[]}]));
  assert.deepEqual(lerAcompanhados(),[]);
});
test("o campo de sugestão ignora minutas extensas antes de ler o catálogo",()=>{
  assert.deepEqual(sugerir("guarda ".repeat(3000),null),{temas:[],termos:[]});
});
test("a seleção ambígua inclui ocorrências sobrepostas e aceita uma posição exata",()=>{
  assert.ok(localizarTrecho("banana","ana").erro);
  assert.equal(localizarTrecho("banana","ana",3).inicio,3);
  assert.equal(localizarTrecho("📌 nota","📌 nota").inicio,0);
});
test("os limites de parcelas respeitam o último mês inclusive",()=>{
  assert.equal(excedeParcelas("2000-01","2024-12",300,somarMeses),false);
  assert.equal(excedeParcelas("2000-01","2025-01",300,somarMeses),true);
  assert.equal(excedeParcelas("1996-02-29","2046-02-27",600,somarMeses),false);
  assert.equal(excedeParcelas("1996-02-29","2046-02-28",600,somarMeses),true);
});
test("falha em um bloco libera a tentativa seguinte e não mistura faixas de bytes",async()=>{
  const anterior=globalThis.fetch;const chamadas=[];
  globalThis.fetch=async(url,op)=>{
    chamadas.push(op.headers.Range);
    return chamadas.length===1?new Response(null,{status:404}):new Response(op.headers.Range,{status:206});
  };
  try{
    const f=fonteNavegador("https://example.invalid/");
    await assert.rejects(f.ler("teste.bin",0,4),/404/);
    const resultados=await Promise.all([f.ler("teste.bin",0,4),f.ler("teste.bin",4,4),f.ler("teste.bin",0,4)]);
    assert.deepEqual(resultados.map(x=>new TextDecoder().decode(x)),["bytes=0-3","bytes=4-7","bytes=0-3"]);
    assert.equal(chamadas.length,3);
  }finally{globalThis.fetch=anterior;}
});

test("destacar um trecho não restaura a nota apagada nem o caderno removido",()=>{
  dados.clear();
  guardar({...tema,nota:"Minha anotação",colecao:"a"});
  const [aberto]=lerPasta();
  anotar(tema.uid,"");
  atribuirColecao(tema.uid,"");
  assert.ok(guardarTrecho(aberto,"Texto original.").trecho);
  const [atual]=lerPasta();
  assert.equal(atual.nota,undefined);
  assert.equal(atual.colecao,undefined);
});
