import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { recado, atosDoAcordao } from "../site/pecas.js";
import { lerPasta, iniciarAjuda } from "../site/guardados.js";
const html = n => fs.readFileSync(new URL("../site/" + n, import.meta.url), "utf8");

test("guardar e retirar confirma no botão e contador, sem aviso ou barra fixa", () => {
  const map = new Map(), aviso = { hidden: true, replaceChildren(...x) { this.children = x; } };
  const el = () => ({ hidden: false, setAttribute(k,v) { this[k] = v; } });
  const contador = { hidden: true, textContent: "" };
  const salvar = { ...el(), dataset: { a:"guardar" }, closest: () => ({dataset:{i:"0"}}) };
  map.set("recado", aviso);
  const storage = new Map();
  globalThis.localStorage = {getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)};
  globalThis.CSS = { escape: s => s };
  globalThis.document = {
    body: { append: b => map.set(b.id,b) },
    createElement: el, getElementById: id => map.get(id), querySelector: () => null,
    querySelectorAll: s => s === ".recado" ? [aviso] : s === "[data-pasta]" ? [contador] : s.startsWith("[data-a=guardar]") ? [salvar] : []
  };
  try {
    const d = { uid: "a", processo: "REsp 1", tribunal: "STJ", ementa: "Decisão de teste." };
    atosDoAcordao(salvar, () => d, () => []);
    assert.equal(lerPasta().length,1);
    assert.equal(salvar.textContent,"Salvo");
    assert.equal(salvar["aria-pressed"],true);
    assert.equal(contador.textContent,1);
    assert.equal(aviso.hidden,true);
    assert.equal(map.has("barraPasta"),false);
    atosDoAcordao(salvar, () => d, () => []);
    assert.equal(lerPasta().length,0);
    assert.equal(salvar.textContent,"Guardar");
    assert.equal(contador.hidden,true);
    assert.equal(aviso.hidden,true);
    recado("Tudo certo."); assert.equal(aviso.hidden,false); aviso.children[1].onclick();
    assert.equal(aviso.hidden,true);
    // Falhas ainda mostram aviso acionável.
    localStorage.setItem=()=>{throw Error("sem espaço");};
    atosDoAcordao(salvar, () => d, () => []);
    assert.equal(lerPasta().length,0);
    assert.equal(aviso.hidden,false); aviso.children[1].onclick();
  } finally { delete globalThis.document; delete globalThis.localStorage; delete globalThis.CSS; }
});

test("ajuda contextual abre no mouse e no toque e fecha por Escape", () => {
  const handlers = {}, attrs = {};
  const b = { dataset:{ajuda:"Texto da dica"}, isConnected:true, closest:s=>s.startsWith("button")?b:null,
    setAttribute:(k,v)=>attrs[k]=v, removeAttribute:k=>delete attrs[k],
    getBoundingClientRect:()=>({left:20,width:30,bottom:40,top:10}), contains:()=>false };
  const doc = { documentElement:{clientWidth:320,clientHeight:500}, body:{append:x=>{doc.dica=x;}},
    createElement:()=>({style:{},setAttribute(){},remove(){doc.dica=null;},getBoundingClientRect:()=>({width:180,height:60})}),
    addEventListener:(n,f)=>handlers[n]=f };
  iniciarAjuda(doc,{addEventListener(){}});
  handlers.pointerover({target:b,pointerType:"mouse"});
  assert.equal(doc.dica.textContent,"Texto da dica");
  assert.equal(attrs["aria-describedby"],"dicaContextual");
  handlers.keydown({key:"Escape",preventDefault(){},stopPropagation(){}});
  assert.equal(doc.dica,null);
  handlers.click({target:b,preventDefault(){},stopPropagation(){}});
  assert.equal(doc.dica.textContent,"Texto da dica");
  handlers.click({target:b,preventDefault(){},stopPropagation(){}});
  assert.equal(doc.dica,null);
});

test("pasta preserva todas as ações, agrupadas; guias têm etapas visuais", () => {
  const pagina = html("pasta.html"), js = html("pasta.js");
  for (const id of ["colecaoFiltro","novaColecao","renomearColecao","excluirColecao","exportarBackup","importarBackup","relatorioPasta","citacoes","ementas","abnt","ia","esvaziar","objetivoCaderno","totalPesquisas","baixarRelatorio"]) assert.equal((pagina.match(new RegExp('id="'+id+'"','g'))??[]).length,1,id);
  assert.match(html("pecas.js"),/<details class="pasta-detalhe"/);
  assert.match(html("pecas.js"),/<p class="links"><button type="button" data-a="citar">Copiar citação<\/button>/);
  assert.match(html("pecas.js"),/<div class="atos"><button class="botao \$\{pasta \? "leve" : "cheio"\}" type="button" data-a="ementa">\$\{painel \? .+? : "Copiar ementa"\}<\/button>/);
  assert.match(html("estilo.css"),/\.lista \[data-a="ementa"\] \{ --icone:/);
  assert.match(pagina,/id="selecaoCaderno"[^>]*hidden/);
  assert.equal((pagina.match(/class="pasta-menu"/g)??[]).length,1);
  assert.match(js,/\$\("selecaoCaderno"\)\.hidden = !colecoes\.length/);
  assert.match(pagina,/class="pasta-menu"/);
  assert.match(html("index.html"),/class="guia-visual"/);
  assert.match(html("ia.html"),/id="sem-conexao"/);
  assert.equal((html("calculos.html").match(/data-ajuda=/g)??[]).length,7);
});

test("impressão das calculadoras oculta disclaimers, formulários e controles de tela", () => {
  const css = html("estilo.css");
  assert.match(css, /@media print \{[^}]*\.calculo form[^}]*\.calculo \.guias[^}]*\.topo-conta[^}]*\.sem-impressao[^}]*display:\s*none !important/);
  for (const arq of ["calculadora.js", "pensao.js", "prazos.js", "execucao-penal.js", "juros.js", "dano-moral.js"]) {
    assert.match(html(arq), /sem-impressao/, arq);
  }
});
