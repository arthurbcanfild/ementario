import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ranquearTemas, pesquisasRelacionadas } from "../site/pesquisa-inteligente.js";
import { retratoPesquisa, enderecoPesquisa, salvarColecao, salvarPesquisa, pesquisasDe, anotarColecao, lerColecoes, excluirPesquisa } from "../site/colecoes.js";
import { guardar, guardarTrecho, localizarTrecho, lerPasta, destaquesPessoais, excluirTrecho, atribuirColecao } from "../site/guardados.js";
import { blocosRelatorio, htmlBlocos, docxRelatorio } from "../site/relatorio.js";
import { ementaInteira } from "../site/pecas.js";
import { fonteNavegador } from "../site/fonte-navegador.js";

const temas=[{titulo:"Guarda compartilhada",pesquisa:"guarda compartilhada filhos",slug:"guarda",pergunta:"Como compartilhar a guarda?",busca:"guarda dos filhos poder familiar"},
{titulo:"Alimentos provisórios",pesquisa:"pensão alimentos provisórios",slug:"alimentos",busca:"alimentos filhos"},
{titulo:"Furto e insignificância",pesquisa:"furto princípio insignificância",slug:"furto",busca:"bagatela"}];
test("pesquisa inteligente ranqueia temas e propõe consultas sem trocar automaticamente a pesquisa",()=>{
  assert.equal(ranquearTemas("guarda compartilhada dos filhos",temas)[0].tema.slug,"guarda");
  assert.equal(ranquearTemas("bagatela",temas)[0].tema.slug,"furto");
  assert.equal(pesquisasRelacionadas("guarda compartilhada",temas)[0].q,"guarda compartilhada filhos");
  assert.deepEqual(pesquisasRelacionadas('"guarda compartilhada"',temas),[]);
  assert.deepEqual(pesquisasRelacionadas("guarda -filhos",temas),[]);
  assert.ok(!pesquisasRelacionadas("guarda compartilhada filhos",temas).some(x=>x.slug==="guarda"));
});
const m=new Map();
globalThis.localStorage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
globalThis.document={querySelectorAll:()=>[]};
const d={uid:"d1",tribunal:"STJ",processo:"REsp 1234",relator:"X",orgao:"Quinta Turma",julgado:"2025-01-02",resultado:"negou",link:"https://example.invalid/acordao",ementa:"EMENTA. A guarda é compartilhada. A guarda é compartilhada. Outro trecho."};
test("caderno mantém consultas, filtros e anotações ao renomear; repetição é atualizada",()=>{
  m.clear();
  const c=salvarColecao("Família").colecao;
  const p=retratoPesquisa({q:"guarda & filhos",t:["STJ"],filtros:{resultado:["negou"],de:"2025-01-01"},ordem:"recentes"},7,["STJ"],new Date("2026-12-27T12:00:00Z"));
  assert.ok(enderecoPesquisa(p).includes("q=guarda+%26+filhos&t=STJ&resultado=negou&de=2025-01-01&ordem=recentes"));
  assert.ok(salvarPesquisa(c.id,p).pesquisa);
  assert.ok(salvarPesquisa(c.id,{...p,total:9}).pesquisa);
  anotarColecao(c.id,"Preparar contestação");
  assert.ok(salvarColecao("Guarda",c.id).colecao);
  const atualizado=lerColecoes()[0]; assert.equal(atualizado.objetivo,"Preparar contestação"); assert.equal(pesquisasDe(atualizado).length,1);assert.equal(pesquisasDe(atualizado)[0].total,9);
  assert.ok(excluirPesquisa(c.id,pesquisasDe(atualizado)[0].id));assert.equal(pesquisasDe(lerColecoes()[0]).length,0);
});
test("destaque é fiel à ementa e respeita ocorrências repetidas e sobrepostas",()=>{
  m.clear();
  assert.ok(localizarTrecho(d.ementa,"A guarda é compartilhada.").erro);
  const inicio=d.ementa.lastIndexOf("A guarda"); assert.ok(guardarTrecho(d,"A guarda é compartilhada.","verde","Segunda ocorrência",inicio).trecho);
  assert.ok(guardarTrecho(d,"Outro trecho.","azul","nota").trecho);
  assert.ok(guardarTrecho(d,"guarda é compartilhada. Outro trecho.","amarelo","sobreposição").trecho);
  atribuirColecao(d.uid,"c1");guardar({...d,nota:"Nota da decisão"});
  const salvo=lerPasta()[0];assert.equal(salvo.ementa,d.ementa);assert.equal(salvo.colecao,"c1");assert.equal(salvo.trechos.length,3);
  const html=ementaInteira(d.ementa,[[inicio,inicio+10]],destaquesPessoais(d));assert.match(html,/marca-pessoal/);assert.equal(html.replace(/<[^>]+>/g,""),d.ementa);
  assert.ok(excluirTrecho(d.uid,salvo.trechos[0].id));assert.equal(lerPasta()[0].trechos.length,2);
});
test("relatório omite ementa completa por padrão, escapa conteúdo e gera docx íntegro",()=>{
  m.clear(); const c=salvarColecao("Família").colecao;
  salvarPesquisa(c.id,retratoPesquisa({q:"guarda",t:["STJ"],filtros:{}},2,["STJ"]));
  guardarTrecho(d,"Outro trecho.","azul","<script>texto</script>");
  const args={nome:"Família",caderno:lerColecoes()[0],docs:lerPasta(),agora:new Date("2026-12-27T12:00:00Z")};
  const b=blocosRelatorio(args);assert.ok(b.some(x=>x.texto==="Outro trecho."));assert.ok(b.some(x=>x.texto==="Referências em ABNT"));assert.ok(!b.some(x=>x.texto==="Ementa integral"));
  assert.ok(blocosRelatorio({...args,ementas:true}).some(x=>x.texto===d.ementa));
  assert.ok(htmlBlocos(b).includes("&#60;script&#62;"));assert.ok(!htmlBlocos(b).includes("<script>"));
  const zip=docxRelatorio(b);
  execFileSync("python3",["-c",`import zipfile, io, sys, xml.etree.ElementTree as ET
z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))
assert z.testzip() is None
for n in z.namelist(): ET.fromstring(z.read(n))
assert 'Relatório de jurisprudência' in z.read('word/document.xml').decode()
assert 'https://example.invalid/acordao' in z.read('word/_rels/document.xml.rels').decode()`],{input:zip});
});
test("pedidos simultâneos iguais compartilham a resposta de rede",async()=>{
  const anterior=globalThis.fetch;let n=0;
  globalThis.fetch=async()=>{n++;await new Promise(r=>setTimeout(r,20));return new Response(JSON.stringify({ok:true}));};
  try{const f=fonteNavegador("https://example.invalid/");assert.deepEqual(await Promise.all([f.json("a.json"),f.json("a.json")]),[{ok:true},{ok:true}]);assert.equal(n,1);await f.json("a.json");assert.equal(n,2);}finally{globalThis.fetch=anterior;}
});
test("página inicial não abre os índices de decisões antes de pesquisar",async()=>{
  const antigo=globalThis.fetch;let n=0;globalThis.fetch=async()=>{n++;return new Response('{"tribunais":[]}');};globalThis.location={search:""};
  try{await import("../site/base.js?sem-consulta");await new Promise(r=>setTimeout(r,10));assert.equal(n,0);}finally{delete globalThis.location;globalThis.fetch=antigo;}
});
