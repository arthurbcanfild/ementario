import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { CONFIG } from "../site/config.js";
import { OFICIAL, GOOGLE, CONTADOR } from "../site/oficial.js";
import { htmlInicio, htmlNumeros } from "../site/inicio.js";
import { PAGINAS_PUBLICAS, comCartao, paginaDoTema, mapaDoSite } from "../indexador/paginas.mjs";
import { esc } from "../site/formatar.js";
import { visita } from "../site/contador.js";
import { trocar } from "../indexador/rapido.mjs";

const ld = h => JSON.parse(/<script type="application\/ld\+json">([^<]*)<\/script>/.exec(h)[1]);
const html = f => fs.readFileSync("site/" + f, "utf8");
const tema = { slug:"guarda-exemplo", titulo:'Guarda & "visitas" </script>', area:"Civil", pergunta:"Como fica a guarda?", assuntos:["Prova"], dim:{tribunal:["TJSC"]}, mudou:[], leis:[], docs:[], texto:{frase:"Resumo de teste.",conclusivo:true,lidos:1,de:["TJSC"],feito:"2026-12-01",pontos:[]} };

test("SEO: metadados próprios, dados estruturados seguros e trilha da página", () => {
  const f = "tema-guarda-exemplo.html", h = comCartao(paginaDoTema(html("tema.html"),tema),f,{tema,contador:""});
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
    const modelos = JSON.parse(fs.readFileSync("site/peticoes/indice.json","utf8"));
    assert.equal(urls.length,PAGINAS_PUBLICAS.length+1+modelos.length);
    for (const m of modelos) {
      const f=`peticao-${m.slug}.html`, h=ler(f), completo=JSON.parse(fs.readFileSync(`site/peticoes/${m.slug}.json`,"utf8"));
      assert.ok(urls.includes(OFICIAL+f),f); assert.ok(h.includes(`data-peticao="${m.slug}"`)); assert.ok(h.includes(`<h1 id="titulo">${esc(m.titulo)}</h1>`));
      for (const k of ["autor","reu"]) for (const a of completo[k].argumentos) assert.ok(h.includes(`<b>${esc(a.titulo)}</b>`),a.titulo);
      assert.deepEqual(ld(h)["@graph"][2].itemListElement.map(i=>i.name),[CONFIG.nome,"Petições",m.titulo]);
      assert.doesNotMatch(h,/href="tema-/); // este site de teste só tem um tema, e nenhum modelo pode apontar para página que não existe
    }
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

test("contador: nunca leva a pesquisa, só conta no site publicado e vem desligado sem conta", () => {
  const v = (endereco, origem) => visita({ endereco, origem });
  assert.deepEqual(v(OFICIAL + "?q=guarda+de+fulano#pesquisa", "https://www.google.com/search?q=segredo"), { p: "/index.html", r: "https://www.google.com" });
  assert.deepEqual(v(CONFIG.endereco + "peticao-atraso-de-voo.html?lado=reu"), { p: "/peticao-atraso-de-voo.html" });
  assert.deepEqual(v(OFICIAL + "pensao.html", OFICIAL + "?q=segredo"), { p: "/pensao.html" }); assert.deepEqual(v(OFICIAL + "pensao.html", "javascript:x"), { p: "/pensao.html" });
  assert.equal(v("http://127.0.0.1:8080/index.html"), null); assert.equal(v(OFICIAL + "nome-de-alguem/%3Cx%3E"), null);
  const pagina = (contador) => comCartao(html("pensao.html"), "pensao.html", { contador });
  assert.doesNotMatch(pagina(""), /contador\.js/); assert.match(pagina("teste"), /<script type="module" src="contador\.js"><\/script>/);
  assert.match(html("sobre.html"), /id="avisoContador" hidden/);
  // com a conta preenchida, a política de segurança precisa deixar sair só para ela
  if (CONTADOR) assert.ok(/img-src ([^;]+)/.exec(fs.readFileSync("deploy/fly/nginx.conf", "utf8"))[1].includes(`https://${CONTADOR}.goatcounter.com`));
});
