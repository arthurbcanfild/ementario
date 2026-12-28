import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { recado, atosDoAcordao } from "../site/pecas.js";
import { lerPasta, iniciarAjuda } from "../site/guardados.js";
const html = n => fs.readFileSync(new URL("../site/" + n, import.meta.url), "utf8");

test("fechar aviso e barra de decisões guardadas não apaga a pasta", () => {
  const map = new Map(), classes = new Set(), aviso = { hidden: true, replaceChildren(...x) { this.children = x; } };
  const el = () => ({ hidden: false, setAttribute(k,v) { this[k] = v; }, addEventListener(k,v) { this[k] = v; } });
  map.set("recado", aviso);
  const storage = new Map();
  globalThis.localStorage = {getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)};
  globalThis.CSS = { escape: s => s };
  globalThis.document = {
    body: { append: b => map.set(b.id,b), classList: { toggle: (c, sim) => sim ? classes.add(c) : classes.delete(c), remove: c => classes.delete(c) } },
    createElement: el, getElementById: id => map.get(id), querySelector: () => null, querySelectorAll: s => s === ".recado" ? [aviso] : []
  };
  try {
    const d = { uid: "a", processo: "REsp 1", tribunal: "STJ", ementa: "Decisão de teste." };
    const salvar = { dataset: { a:"guardar" }, closest: () => ({dataset:{i:"0"}}) };
    atosDoAcordao(salvar, () => d, () => []);
    assert.equal(lerPasta().length,1);
    assert.equal(aviso.hidden,false);
    assert.equal(aviso.children[1]["aria-label"],"Fechar aviso");
    aviso.children[1].onclick();
    assert.equal(aviso.hidden,true);
    const barra = map.get("barraPasta");
    assert.match(barra.innerHTML,/data-fechar-barra/);
    barra.click({target:{closest:s=>s==="[data-fechar-barra]"}});
    assert.equal(barra.hidden,true);
    assert.equal(classes.has("com-barra"),false);
    assert.equal(lerPasta().length,1);
    recado("Tudo certo."); aviso.children[1].onclick();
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
  assert.match(js,/<details class="pasta-detalhe"/);
  assert.match(pagina,/class="pasta-menu"/);
  assert.match(html("index.html"),/class="guia-visual"/);
  assert.match(html("ia.html"),/id="sem-conexao"/);
  assert.equal((html("calculos.html").match(/data-ajuda=/g)??[]).length,6);
});
