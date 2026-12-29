import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { acharTema } from "../indexador/temas.mjs";
import { temaDaPesquisa, sugerir, filtrarTemas } from "../site/sugestoes.js";
import { resumoDoTema } from "../site/resumo.js";
import { textoDaPagina } from "../indexador/temas.mjs";
import { modoPublicacao } from "../indexador/rapido.mjs";

const todos=JSON.parse(fs.readFileSync(new URL("../temas/temas.json",import.meta.url)));
const t=todos.find(t=>t.slug==="reforma-tributaria"), notas=JSON.parse(fs.readFileSync(new URL("../temas/notas/reforma-tributaria.json",import.meta.url)));
const catalogo=todos.map(t=>({...t,assuntos:t.recortes.map(r=>r.nome),busca:`${t.apelidos ?? ""}, ${t.recortes.map(r=>r.nome).join(", ")}`}));

test("reforma: tema descobrível por sigla, nomes e legislação",()=>{
  for(const q of ["nova reforma tributária","reforma tributária","IBS","CBS","IVA dual","imposto seletivo","comitê gestor do IBS"]) {
    assert.equal(temaDaPesquisa(q,catalogo)?.slug,t.slug,q);
    assert.equal(sugerir(q,catalogo).temas[0]?.slug,t.slug,q);
    assert.ok(filtrarTemas(catalogo,{texto:q}).some(x=>x.slug===t.slug),q);
  }
  for(const q of ["EC 132/2023","LC 214/2025","LC 227/2026"]){
    assert.ok(sugerir(q,catalogo).temas.some(x=>x.slug===t.slug),q);
    assert.ok(filtrarTemas(catalogo,{texto:q}).some(x=>x.slug===t.slug),q);
  }
  assert.notEqual(temaDaPesquisa("ICMS",catalogo)?.slug,t.slug);
});
test("reforma: mantém decisões específicas e exclui simples menções e casos do regime anterior",async()=>{
  const docs=[
    {uid:"STF-sjur582289",tribunal:"STF",processo:"ADI 7779",julgado:"2026-08-03",ementa:"DIREITO CONSTITUCIONAL E TRIBUTÁRIO. REFORMA TRIBUTÁRIA. LEI COMPLEMENTAR 214/2025. REDUÇÃO A ZERO DAS ALÍQUOTAS DO IBS E DA CBS. 1. "+notas.notas["STF-sjur582289"].trecho+".",resultado:"em_parte",link:"https://jurisprudencia.stf.jus.br/pages/search/sjur582289/false"},
    {uid:"STF-sjur559682",tribunal:"STF",processo:"ADI 7755",julgado:"2025-12-18",ementa:"Direito tributário. Ação direta de inconstitucionalidade. Incentivos fiscais. Agrotóxicos. ICMS. IPI. Emenda Constitucional 132/2023. Imposto sobre Bens e Serviços (IBS). Contribuição sobre Bens e Serviços (CBS). Seletividade tributária. Proteção ao meio ambiente. Improcedência. I. Caso em exame 1. "+notas.notas["STF-sjur559682"].trecho+".",resultado:"negou",link:"https://jurisprudencia.stf.jus.br/pages/search/sjur559682/false"},
    {uid:"TJSC-321765909120362596989727689394",tribunal:"TJSC",processo:"Agravo de Instrumento 5069849-57.2025.8.24.0000",julgado:"2025-12-16",ementa:"AGRAVO DE INSTRUMENTO - LIMINAR - TRIBUTÁRIO - ICMS - CREDITAMENTO SOBRE INSUMOS - "+notas.notas["TJSC-321765909120362596989727689394"].trecho+" - RECURSO DESPROVIDO. 1. Ausência de urgência.",resultado:"negou",link:"https://eprocwebcon.tjsc.jus.br/"},
    {uid:"STF-igf",tribunal:"STF",processo:"ADO 55",julgado:"2025-11-06",ementa:"Direito constitucional e tributário. Imposto sobre grandes fortunas. Omissão inconstitucional reconhecida. 1. Reforma tributária.",resultado:"outro"},
    {uid:"STJ-antigo",tribunal:"STJ",processo:"REsp 1234",julgado:"2025-02-01",ementa:"TRIBUTÁRIO. ICMS. EXECUÇÃO FISCAL. 1. O crédito tributário anterior à reforma tributária.",resultado:"negou"}
  ];
  const b={cobertura:async()=>({tribunais:t.tribunais.map(sigla=>({sigla,partes:[]}))}),buscar:async()=>({total:docs.length,pagina:async()=>docs.map(d=>({...d}))})};
  const r=await acharTema(b,t,notas.notas);
  assert.deepEqual(new Set(r.docs.map(d=>d.uid)),new Set(Object.keys(notas.notas)));
  assert.ok(r.docs.every(d=>d.mascara>0));
  assert.equal(notas.resumo.conclusivo,false);
  assert.ok(notas.resumo.pontos.every(p=>[...p.texto.matchAll(/\[([^\]]+)\]/g)].every(([,uid])=>r.docs.some(d=>d.uid===uid))));
  const html=resumoDoTema({...t,docs:r.docs,dim:{tribunal:["STF","TJSC"]},mudou:[],texto:textoDaPagina(notas,["STF","TJSC"])});
  assert.match(html,/Plenário presencial, ainda sem data; até lá, o adiamento continua valendo/);
  assert.match(html,/Os acórdãos lidos não permitem uma conclusão única/);
  assert.match(html,/data-uid="STF-sjur582289"/);
  assert.equal(modoPublicacao(["temas/temas.json","temas/notas/reforma-tributaria.json","testes/reforma-tributaria.test.mjs"]),"temas");
});
