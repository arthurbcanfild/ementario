import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { CONFIG } from "../site/config.js";
import { OFICIAL, GOOGLE } from "../site/oficial.js";
import { htmlInicio, htmlNumeros } from "../site/inicio.js";
import { PAGINAS_PUBLICAS, comCartao, paginaDoTema, mapaDoSite } from "../indexador/paginas.mjs";
import { trocar } from "../indexador/rapido.mjs";

const ld = h => JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(h)[1]);
const html = f => fs.readFileSync("site/" + f, "utf8");
const tema = { slug:"guarda-exemplo", titulo:'Guarda & "visitas" </script>', area:"Civil", pergunta:"Como fica a guarda?", assuntos:["Prova"], dim:{tribunal:["TJSC"]}, mudou:[], leis:[], docs:[], texto:{frase:"Resumo de teste.",conclusivo:true,lidos:1,de:["TJSC"],feito:"2026-12-01",pontos:[]} };

test("SEO: metadados próprios, dados estruturados seguros e trilha da página", () => {
  const f = "tema-guarda-exemplo.html", h = comCartao(paginaDoTema(html("tema.html"),tema),f,{tema});
  const { "@context": contexto, "@graph": g } = ld(h);
  assert.equal(contexto,"https://schema.org");
  assert.equal(g[0].url,OFICIAL);
  assert.equal(g[1].name,tema.titulo + ": jurisprudência");
  assert.equal(g[1].url,OFICIAL + f);
  assert.equal(g[1].description,"Como fica a guarda? Consulte julgados, dados por ano, resumo do tema e fontes oficiais.");
  assert.deepEqual(g[2].itemListElement.map(i => [i.position,i.name,i.item]),[[1,CONFIG.nome,OFICIAL],[2,"Temas",OFICIAL+"entendimentos.html"],[3,tema.titulo,OFICIAL+f]]);
  assert.match(h,/name="twitter:image" content="https:[^"]+cartao\.png"/);
  assert.match(h,/property="og:image:alt"/);
  assert.equal((h.match(/<\/script>/g) ?? []).length,(html("tema.html").match(/<\/script>/g) ?? []).length+1);
  assert.doesNotMatch(h,/name="robots" content="noindex"/);
  const privada = comCartao(html("pasta.html"),"pasta.html",{indexavel:false});
  assert.match(privada,/name="robots" content="noindex"/); assert.doesNotMatch(privada,/application\/ld\+json/);
  const calc = ld(comCartao(html("pensao.html"),"pensao.html"))["@graph"];
  assert.equal(calc[2].itemListElement[1].item,OFICIAL+"calculos.html");
});
test("SEO: página inicial já contém as mesmas ferramentas, links e números que o JS", () => {
  const h = htmlNumeros([{n:7,atualizado:"2026-12-26"}]) + htmlInicio([tema]);
  assert.match(h,/Temas por área/); assert.match(h,/7 acórdãos/); assert.match(h,/26\/12\/2026/);
  for (const f of ["entendimentos.html","sumulas.html","calculadora.html","pensao.html","juros.html","dano-moral.html","prazos.html","execucao-penal.html","varas.html","a-decidir.html","ia.html","cobertura.html"]) assert.ok(h.includes('href="'+f+'"'),f);
  assert.match(h.split("</details>")[1],/<a href="varas\.html">Como decide cada vara<\/a>/); assert.equal(h.split('href="varas.html"').length,2,"um atalho só, fora de Calculadoras");
});
test("SEO: publicação rápida gera todas as páginas, sitemap e canônicas coerentes", () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(),"seo-"));
  try {
    fs.mkdirSync(path.join(pasta,"dados/entendimentos"),{recursive:true});
    const gravar = (f,d) => fs.writeFileSync(path.join(pasta,f),JSON.stringify(d));
    gravar("dados/cobertura.json",{tribunais:[{n:10,atualizado:"2026-12-26"}]});
    gravar("dados/entendimentos/indice.json",{temas:[tema]});
    gravar("dados/entendimentos/guarda-exemplo.json",tema);
    trocar(pasta);
    const ler = f => fs.readFileSync(path.join(pasta,f),"utf8");
    const urls = [...ler("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
    assert.equal(urls.length,PAGINAS_PUBLICAS.length+1);
    assert.equal(new Set(urls).size,urls.length);
    assert.ok(urls.includes(OFICIAL+"calculos.html"));
    assert.ok(urls.includes(OFICIAL+"sumulas.html"));
    const enu = JSON.parse(ler("enunciados.json"));
    assert.ok(Array.isArray(enu.itens) && enu.itens.length > 780);
    assert.equal(enu.fontesForuns.length,5);
    const orientacoes = JSON.parse(ler("orientacoes-foruns.json"));
    assert.ok(orientacoes["medidas-protetivas"].some(x=>x.numero==="79" && x.origem==="FONAVID"));
    assert.deepEqual(JSON.parse(ler("dados/entendimentos/guarda-exemplo.json")),tema);
    const titulos=new Set(), descricoes=new Set();
    for (const url of urls) {
      const f=url.slice(OFICIAL.length)||"index.html", h=ler(f);
      assert.equal((h.match(/rel="canonical"/g)||[]).length,1);
      assert.ok(h.includes('rel="canonical" href="'+url+'"'));
      const pagina=ld(h)["@graph"][1]; assert.equal(pagina.url,url);
      assert.ok(pagina.name && pagina.description);
      titulos.add(pagina.name); descricoes.add(pagina.description);
      assert.doesNotMatch(h,/name="robots" content="noindex"/);
    }
    assert.equal(titulos.size,urls.length); assert.equal(descricoes.size,urls.length);
    assert.match(ler("index.html"),/Temas por área/); assert.match(ler("index.html"),/id="numerosBase"[^>]*><a href="cobertura.html">10 acórdãos/);
    for (const c of [GOOGLE,CONFIG.google].filter(Boolean)) assert.ok(ler("index.html").includes(`<meta name="google-site-verification" content="${c}">`));
    assert.match(ler("entendimentos.html"),/data-catalogo-estatico/);
    assert.match(ler("entendimentos.html"),/href="tema-guarda-exemplo.html"/);
    for(const f of ["pasta.html","tema.html","404.html"]) {
      assert.match(ler(f),/name="robots" content="noindex"/); assert.ok(!urls.includes(OFICIAL+f));
    }
    assert.doesNotMatch(ler("sitemap.xml"),/<lastmod>/);
    // as duas hospedagens apontam para o mesmo endereço; só a página de erro parte da raiz de cada cópia
    assert.ok(ler("config.js").includes(OFICIAL)); assert.ok(!ler("config.js").includes(CONFIG.endereco));
    assert.ok(ler("robots.txt").includes("Sitemap: "+OFICIAL+"sitemap.xml"));
    assert.ok(ler("404.html").includes(`<base href="${new URL(CONFIG.endereco).pathname}">`));
    assert.doesNotMatch(mapaDoSite([["sobre.html","inválido"]]),/<lastmod>/);
  } finally {fs.rmSync(pasta,{recursive:true,force:true});}
});
