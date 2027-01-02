// Prepara as páginas para publicar: cartão do link (WhatsApp, redes, buscadores), um endereço próprio para cada tema, com o resumo já escrito, e o mapa do site.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import { inflateRawSync } from "node:zlib";
import { CONFIG } from "../site/config.js"; import { OFICIAL, GOOGLE, CONTADOR } from "../site/oficial.js"; import { dividirResumos } from "../site/resumo-decisao.js"; import { esc, assuntos, paginaTema } from "../site/formatar.js"; import { resumoDoTema } from "../site/resumo.js"; import { listaTemas } from "../site/pecas.js"; import { htmlModelos, htmlResumoModelo, paginaPeticao } from "../site/modelos.js"; import { htmlInicio, htmlNumeros } from "../site/inicio.js";

// Mesma lista de páginas públicas para a montagem e o sitemap. Pasta e modelo de tema não são indexáveis.
export const PAGINAS_PUBLICAS = Object.freeze(["index.html", "entendimentos.html", "peticoes.html", "sumulas.html", "calculos.html", "calculadora.html", "pensao.html", "juros.html", "dano-moral.html", "prazos.html", "execucao-penal.html", "varas.html", "a-decidir.html", "cobertura.html", "sobre.html", "ia.html"]);
const COLECOES = new Set(["index.html", "entendimentos.html", "peticoes.html", "sumulas.html", "calculos.html"]);
const CALCULOS = new Set(["calculadora.html", "pensao.html", "juros.html", "dano-moral.html", "prazos.html", "execucao-penal.html", "varas.html"]);
const endereco = (f) => OFICIAL + (f === "index.html" ? "" : f);
const decodificar = (s) => s.replace(/&#(\d+);|&(amp|quot|apos|lt|gt);/g, (m, n, nome) => n ? String.fromCodePoint(Number(n)) : ({amp:"&",quot:'"',apos:"'",lt:"<",gt:">"})[nome] ?? m);
const titulo = (h) => decodificar(/<title>([^<]*)<\/title>/.exec(h)[1]);
const descricao = (h) => decodificar(/<meta name="description" content="([^"]*)">/.exec(h)?.[1] ?? "");
// JSON em HTML: mesmo se algum título tiver "<" ou "</script>", não pode fechar o elemento.
const jsonLd = (objeto) => JSON.stringify(objeto).replace(/[<>&]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4,"0"));
export function dadosEstruturados(arquivo, nome, resumo, tema = null, peticao = null) {
  const url = endereco(arquivo), siteId = OFICIAL + "#site";
  const grafo = [{ "@type": "WebSite", "@id": siteId, url: OFICIAL, name: CONFIG.nome, inLanguage: "pt-BR" },
    { "@type": COLECOES.has(arquivo) ? "CollectionPage" : "WebPage", "@id": url + "#pagina", url, name: nome, description: resumo, inLanguage: "pt-BR", isPartOf: { "@id": siteId }, isAccessibleForFree: true }];
  if (arquivo !== "index.html") {
    const caminho = [[CONFIG.nome, "index.html"]];
    if (tema || arquivo === "a-decidir.html" || arquivo === "sumulas.html") caminho.push(["Temas", "entendimentos.html"]);
    else if (CALCULOS.has(arquivo)) caminho.push(["Cálculos", "calculos.html"]);
    else if (peticao) caminho.push(["Petições", "peticoes.html"]);
    caminho.push([tema?.titulo ?? peticao?.titulo ?? nome, arquivo]);
    const id = url + "#caminho";
    grafo[1].breadcrumb = { "@id": id };
    grafo.push({ "@type": "BreadcrumbList", "@id": id, itemListElement: caminho.map(([name, f], i) => ({ "@type": "ListItem", position: i + 1, name, item: endereco(f) })) });
  }
  return { "@context": "https://schema.org", "@graph": grafo };
}
export function comCartao(html, arquivo, { tema = null, peticao = null, indexavel = true, contador = CONTADOR } = {}) {
  const url = endereco(arquivo), t = titulo(html).replace(` | ${CONFIG.nome}`, ""), d = descricao(html), imagem = endereco("cartao.png");
  return html.replace("</head>", () => `<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(CONFIG.nome)}"><meta property="og:locale" content="pt_BR"><meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}">
<meta property="og:image" content="${esc(imagem)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Ementário — pesquisa de jurisprudência">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(t)}"><meta name="twitter:description" content="${esc(d)}"><meta name="twitter:image" content="${esc(imagem)}"><meta name="twitter:image:alt" content="Ementário — pesquisa de jurisprudência">
${indexavel ? `<script type="application/ld+json">${jsonLd(dadosEstruturados(arquivo,t,d,tema,peticao))}</script>` : '<meta name="robots" content="noindex">'}${contador ? '\n<script type="module" src="contador.js"></script>' : ""}
</head>`);
}
// A pergunta é útil para a busca, sem inventar uma conclusão jurídica ou prometer resultado.
export const descricaoDoTema = (t) => `${t.pergunta || `Jurisprudência: ${t.titulo}.`} Consulte julgados, dados por ano${t.texto || t.resumo ? ", resumo do tema" : ""} e fontes oficiais.`;
export const paginaDoTema = (modelo, t) => modelo.replace('<html lang="pt-BR">', () => `<html lang="pt-BR" data-tema="${esc(t.slug)}">`)
  .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(t.titulo)}: jurisprudência | ${esc(CONFIG.nome)}</title>`)
  .replace(/(<meta name="description" content=")[^"]*/, (_, a) => `${a}${esc(descricaoDoTema(t))}`);

// O buscador lê o HTML antes de rodar o JavaScript, e às vezes só ele: título, assuntos e resumo já vão escritos. A página troca pelo mesmo texto quando abre.
const trocar = (html, de, para) => { if (html.split(de).length !== 2) throw new Error(`a página mudou e a montagem não achou: ${de}`); return html.replace(de, () => para); };
export function comResumo(html, T) {
  return [['id="titulo"></h1>', `id="titulo">${esc(T.titulo)}</h1>`], ['id="assuntos"></p>', `id="assuntos">Assuntos: ${esc(assuntos(T.assuntos))}.</p>`],
    // o que fica acima do resumo já vem à vista, para o texto não pular
    ['id="area" hidden', 'id="area"'], ['id="compartilhar" hidden', 'id="compartilhar"'], ['aria-label="Partes desta página" hidden', 'aria-label="Partes desta página"'],
    ['<div id="carregando" class="carregando" role="status">', '<div id="carregando" class="carregando" role="status" hidden>'], ['<div id="tudo" hidden>', '<div id="tudo" class="so-resumo">'],
    ['<section id="resumo"></section>', `<section id="resumo">${resumoDoTema(T)}</section>`]].reduce((h, [de, para]) => trocar(h, de, para), html);
}
// Links nativos, recolhidos por área. O catálogo interativo os substitui ao terminar de carregar;
// sem JavaScript ou se o carregamento falhar, os links continuam navegáveis.
export const comTemas = (html, temas) => trocar(html, '<div id="temas"><p class="carregando">Carregando…</p></div>', `<div id="temas">${[...new Set(temas.map(t => t.area))].sort((a,b) => a.localeCompare(b,"pt-BR")).map(area =>
  `<details class="dobra" data-catalogo-estatico><summary>${esc(area)}</summary>${listaTemas(temas.filter(t => t.area === area), true)}</details>`).join("")}</div>`);
export const comModelos = (html, modelos) => trocar(html, '<div id="modelos"><p class="carregando">Carregando…</p></div>', `<div id="modelos">${htmlModelos(modelos)}</div>`);
// Cada modelo de petição em página própria: título, descrição e os argumentos dos dois lados já escritos.
export const paginaDaPeticao = (modelo, m, tema = "") => [['<html lang="pt-BR">', `<html lang="pt-BR" data-peticao="${esc(m.slug)}">`], ['<h1 id="titulo">Petições</h1>', `<h1 id="titulo">${esc(m.titulo)}</h1>`],
  ['<div id="modelos"><p class="carregando">Carregando…</p></div>', `<div id="modelos">${htmlResumoModelo(m, tema)}</div>`], ['id="voltar" hidden', 'id="voltar"']].reduce((h, [de, para]) => trocar(h, de, para), modelo)
  .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(m.titulo)}: modelo de petição | ${esc(CONFIG.nome)}</title>`)
  .replace(/(<meta name="description" content=")[^"]*/, (_, a) => `${a}${esc(`${m.frase} Modelo grátis de petição inicial e de contestação, com lei e decisões, para baixar em Word.`)}`)
  .replace(/(<p id="descricao">)[^<]*/, (_, a) => a + esc(m.frase));
export const comInicio = (html, temas, cobertura) => trocar(trocar(html, '<section id="inicio"></section>', `<section id="inicio">${htmlInicio(temas)}</section>`),
  '<p id="numerosBase" class="numeros-base"></p>', `<p id="numerosBase" class="numeros-base">${htmlNumeros(cobertura.tribunais)}</p>`);
// Sitemap: datas opcionais, somente quando representam a mudança da página; a data global da base não é lastmod de todos os temas.
export const mapaDoSite = (paginas) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paginas.map(([f, dia]) => `<url><loc>${esc(endereco(f))}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(dia ?? "") ? `<lastmod>${dia}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
const provaDoGoogle = (html) => html.replace("</head>", () => `${[GOOGLE, CONFIG.google].filter(Boolean).map((c) => `<meta name="google-site-verification" content="${esc(c)}">\n`).join("")}</head>`);

// Enunciados de fóruns (FONAJE/CNJ, FONAJEF/AJUFE, FONAVID/TJSE): texto oficial público, não vinculante.
export function montarForuns(foruns) {
  const itens = [], fontes = [], ids = new Set();
  for (const c of foruns?.colecoes ?? []) {
    fontes.push({ codigo: c.codigo, origem: c.origem, serie: c.serie, fonte: c.fonte, edicao: c.edicao, consultado: c.consultado });
    for (const x of c.itens ?? []) {
      const id = `${c.codigo}-${x.numero}`;
      if (ids.has(id) || !Number.isInteger(x.numero) || x.numero < 1 || !Array.isArray(x.assuntos) || (!x.texto && !x.assuntos.length && !x.situacao)) throw Error(`Enunciado inválido: ${id}`);
      ids.add(id);
      const texto = x.texto || x.resumo || "";
      itens.push({ id, origem: c.origem, colecao: c.codigo, serie: c.serie, numero: String(x.numero),
        titulo: `Enunciado ${x.numero} do ${c.origem}${c.origem === "FONAJE" ? " · " + c.serie : ""}`,
        assuntos: x.assuntos, texto, editorial: !x.texto,
        situacao: x.situacao ?? "", cancelada: Boolean(x.situacao), nota: x.nota ?? "", conferir: x.conferir ?? "",
        link: x.link ?? c.fonte, edicao: c.edicao, consultado: c.consultado, temas: x.temas ?? [] });
    }
  }
  return { itens, fontes };
}

export function montarOrientacoesForuns(foruns) {
  const porTema = Object.create(null);
  for (const x of montarForuns(foruns).itens) {
    if (x.cancelada || !x.texto || !x.temas.length) continue;
    for (const slug of new Set(x.temas)) {
      (porTema[slug] ??= []).push({ nome: x.titulo, texto: x.texto, link: x.link, editorial: x.editorial, origem: x.origem,
        consultado: x.consultado, colecao: x.colecao, numero: x.numero, edicao: x.edicao });
    }
  }
  return porTema;
}

export function montarEnunciados(cjf, outras, foruns = null) {
  const itens = [];
  for (const [id, x] of Object.entries(cjf?.itens ?? {})) {
    if (!x?.texto) continue;
    itens.push({
      id: `CJF-${id}`,
      origem: "CJF",
      numero: String(x.numero ?? id),
      jornada: x.jornada ?? "",
      titulo: `Enunciado ${x.numero} da ${x.jornada} do CJF`,
      texto: x.texto,
      leis: x.leis ?? "",
      link: (cjf.fonte ?? "") + id,
    });
  }
  for (const [codigo, d] of Object.entries(outras ?? {})) {
    for (const [n, x] of Object.entries(d?.itens ?? {})) {
      if (!x?.texto) continue;
      itens.push({
        id: `${codigo}-${n}`,
        origem: "Outras",
        numero: String(n),
        jornada: d.de ?? "",
        titulo: (d.nome ?? "Enunciado {}").replace("{}", n),
        texto: x.texto,
        leis: "",
        link: d.link ?? "",
      });
    }
  }
  const novos = montarForuns(foruns);
  return { atualizado: [cjf?.atualizado, ...Object.values(outras ?? {}).map((o) => o?.atualizado)].filter(Boolean).sort().at(-1) ?? "", fontesForuns: novos.fontes, itens: itens.concat(novos.itens) };
}

// A página pronta de um tema, compactada (indexador/compactar_temas.mjs) ou não.
export function lerTema(dados, slug) {
  const f = path.join(dados, "entendimentos", slug), b = fs.existsSync(f + ".bin") ? inflateRawSync(fs.readFileSync(f + ".bin")) : fs.readFileSync(f + ".json");
  return JSON.parse(b.toString("utf8"));
}

export function publicarPaginas(pasta = "dados/pronto") {
  const ler = (f) => fs.readFileSync(path.join(pasta, f), "utf8"), gravar = (f, h) => fs.writeFileSync(path.join(pasta, f), h);
  const modelo = ler("tema.html"), { temas } = JSON.parse(ler("dados/entendimentos/indice.json")), cobertura = JSON.parse(ler("dados/cobertura.json")), modelos = JSON.parse(ler("peticoes/indice.json"));
  const mapa = [], lidos = [];
  for (const t of temas) {
    const f = paginaTema(t.slug), T = lerTema(path.join(pasta, "dados"), t.slug);
    lidos.push({ slug: t.slug, titulo: T.titulo, docs: (T.docs ?? []).filter((d) => d.nota) });
    gravar(f, comCartao(comResumo(paginaDoTema(modelo, T), T), f, { tema: T }));
    mapa.push([f]);
  }
  fs.mkdirSync(path.join(pasta, "resumos"), { recursive: true });
  dividirResumos(lidos).forEach((x, i) => gravar(`resumos/${i}.json`, JSON.stringify(x)));
  const daPeticao = ler("peticoes.html"), comTema = new Set(temas.map((t) => t.slug));
  for (const { slug } of modelos) {
    const f = paginaPeticao(slug), m = JSON.parse(ler(`peticoes/${slug}.json`)), t = m.tema ?? slug;
    gravar(f, comCartao(paginaDaPeticao(daPeticao, m, comTema.has(t) ? paginaTema(t) : ""), f, { peticao: m }));
    mapa.push([f]);
  }
  for (const f of PAGINAS_PUBLICAS) {
    let html = ler(f);
    if (f === "index.html") html = provaDoGoogle(comInicio(html, temas, cobertura));
    else if (f === "entendimentos.html") html = comTemas(html, temas);
    else if (f === "peticoes.html") html = comModelos(html, modelos);
    else if (f === "sobre.html" && CONTADOR) html = trocar(html, 'id="avisoContador" hidden', 'id="avisoContador"');
    gravar(f, comCartao(html, f));
  }
  for (const f of ["pasta.html", "tema.html"]) gravar(f, comCartao(ler(f), f, { indexavel: false }));
  const cjf = JSON.parse(fs.readFileSync(new URL("../coleta/enunciados_cjf.json", import.meta.url), "utf8"));
  const outras = JSON.parse(fs.readFileSync(new URL("../coleta/orientacoes.json", import.meta.url), "utf8"));
  const foruns = JSON.parse(fs.readFileSync(new URL("../coleta/enunciados_foruns.json", import.meta.url), "utf8"));
  gravar("enunciados.json", JSON.stringify(montarEnunciados(cjf, outras, foruns)));
  gravar("orientacoes-foruns.json", JSON.stringify(montarOrientacoesForuns(foruns)));
  gravar("sitemap.xml", mapaDoSite([...PAGINAS_PUBLICAS.map(f => [f]), ...mapa]));
  // na publicação, os links de compartilhar e dos relatórios levam ao endereço principal, em qualquer hospedagem
  gravar("config.js", ler("config.js").replaceAll(CONFIG.endereco, OFICIAL));
  // a hospedagem mostra esta página em qualquer endereço que não existe: os links precisam partir da raiz desta cópia do site
  gravar("404.html", ler("404.html").replace("<head>", `<head>\n<base href="${new URL(CONFIG.endereco).pathname}">`));
  console.log(`páginas: ${temas.length} temas e ${modelos.length} petições com endereço próprio e ${mapa.length + PAGINAS_PUBLICAS.length} endereços no mapa do site`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) publicarPaginas(process.argv[2]);
