// Prepara as páginas para publicar: cartão do link (WhatsApp, redes, buscadores), um endereço próprio para cada tema, com o resumo já escrito, e o mapa do site.
import fs from "node:fs"; import path from "node:path"; import { deflateRawSync, inflateRawSync } from "node:zlib"; import { pathToFileURL } from "node:url";
import { CONFIG } from "../site/config.js"; import { esc, assuntos, paginaTema } from "../site/formatar.js"; import { resumoDoTema } from "../site/resumo.js"; import { temasPorArea } from "../site/pecas.js";

const titulo = (h) => /<title>([^<]*)<\/title>/.exec(h)[1], descricao = (h) => /<meta name="description" content="([^"]*)">/.exec(h)?.[1] ?? "";
export function comCartao(html, arquivo) {
  const url = CONFIG.endereco + (arquivo === "index.html" ? "" : arquivo), t = titulo(html).replace(` | ${CONFIG.nome}`, "");
  return html.replace("</head>", `<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${CONFIG.nome}"><meta property="og:locale" content="pt_BR"><meta property="og:url" content="${url}">
<meta property="og:title" content="${t}"><meta property="og:description" content="${descricao(html)}">
<meta property="og:image" content="${CONFIG.endereco}cartao.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
</head>`);
}
export const paginaDoTema = (modelo, t) => modelo.replace('<html lang="pt-BR">', `<html lang="pt-BR" data-tema="${esc(t.slug)}">`)
  .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(t.titulo)} | ${CONFIG.nome}</title>`)
  .replace(/(<meta name="description" content=")[^"]*/, (_, a) => `${a}Como os tribunais decidem: ${esc(assuntos(t.assuntos, 110))}. Resumo, números por ano e decisões dos dois lados, com link oficial.`);

// O buscador lê o HTML antes de rodar o JavaScript, e às vezes só ele: título, assuntos e resumo já vão escritos. A página troca pelo mesmo texto quando abre.
const trocar = (html, de, para) => { if (html.split(de).length !== 2) throw new Error(`a página mudou e a montagem não achou: ${de}`); return html.replace(de, () => para); };
export function comResumo(html, T) {
  return [['<body>', `<body data-area="${esc(T.area)}">`], ['id="titulo"></h1>', `id="titulo">${esc(T.titulo)}</h1>`], ['id="assuntos"></p>', `id="assuntos">Assuntos: ${esc(assuntos(T.assuntos))}.</p>`],
    // o que fica acima do resumo já vem à vista, para o texto não pular
    ['id="area" hidden', 'id="area"'], ['id="compartilhar" hidden', 'id="compartilhar"'], ['aria-label="Partes desta página" hidden', 'aria-label="Partes desta página"'],
    ['<div id="carregando" class="carregando" role="status">', '<div id="carregando" class="carregando" role="status" hidden>'], ['<div id="tudo" hidden>', '<div id="tudo" class="so-resumo">'],
    ['<section id="resumo"></section>', `<section id="resumo">${resumoDoTema(T)}</section>`]].reduce((h, [de, para]) => trocar(h, de, para), html);
}
export const comTemas = (html, temas) => trocar(html, '<div id="temas"><p class="carregando">Carregando…</p></div>', `<div id="temas">${temasPorArea(temas)}</div>`);
// Mapa do site: a lista que se entrega ao Google. `paginas`: [arquivo, data da última mudança ou ""]
export const mapaDoSite = (paginas) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paginas.map(([f, dia]) => `<url><loc>${esc(CONFIG.endereco + f)}</loc>${dia ? `<lastmod>${dia}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
const semBuscador = (html) => html.replace("</head>", '<meta name="robots" content="noindex">\n</head>'); // pasta da pessoa e molde dos temas: vazios para quem chega pelo Google
const provaDoGoogle = (html) => (CONFIG.google ? html.replace("</head>", `<meta name="google-site-verification" content="${esc(CONFIG.google)}">\n</head>`) : html);

// A página pronta de cada tema vai comprimida para o site: aberta, passa de 1 MB, e com mais de 200 temas não caberia. Na publicação rápida, já vem assim.
export function temaPronto(pasta, slug) {
  const aberto = path.join(pasta, `${slug}.json`), z = path.join(pasta, `${slug}.bin`);
  if (!fs.existsSync(aberto)) return JSON.parse(inflateRawSync(fs.readFileSync(z)));
  const b = fs.readFileSync(aberto); fs.writeFileSync(z, deflateRawSync(b, { level: 9 })); fs.rmSync(aberto); return JSON.parse(b);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const pasta = process.argv[2] ?? "dados/pronto", ler = (f) => fs.readFileSync(path.join(pasta, f), "utf8"), gravar = (f, h) => fs.writeFileSync(path.join(pasta, f), h);
  const modelo = ler("tema.html"), { temas } = JSON.parse(ler("dados/entendimentos/indice.json"));
  const mapa = [], dias = [];
  for (const t of temas) {
    const f = paginaTema(t.slug), T = temaPronto(path.join(pasta, "dados/entendimentos"), t.slug); gravar(f, comCartao(comResumo(paginaDoTema(modelo, t), T), f));
    mapa.push([f, T.atualizado]); dias.push(T.atualizado);
  }
  const ultimo = dias.filter(Boolean).sort().at(-1) ?? "";
  gravar("index.html", provaDoGoogle(comCartao(ler("index.html"), "index.html"))); gravar("entendimentos.html", comCartao(comTemas(ler("entendimentos.html"), temas), "entendimentos.html"));
  for (const f of ["calculadora.html", "pensao.html", "juros.html", "dano-moral.html", "a-decidir.html", "cobertura.html", "sobre.html", "ia.html"]) gravar(f, comCartao(ler(f), f));
  for (const f of ["pasta.html", "tema.html"]) gravar(f, semBuscador(comCartao(ler(f), f)));
  gravar("sitemap.xml", mapaDoSite([["", ultimo], ["entendimentos.html", ultimo], ["calculadora.html", ""], ["pensao.html", ""], ["juros.html", ""], ["dano-moral.html", ""], ["a-decidir.html", ultimo], ["cobertura.html", ultimo], ["sobre.html", ""], ["ia.html", ""], ...mapa]));
  // a hospedagem mostra esta página em qualquer endereço que não existe: os links precisam partir da raiz do site
  gravar("404.html", ler("404.html").replace("<head>", `<head>\n<base href="${new URL(CONFIG.endereco).pathname}">`));
  console.log(`páginas: ${temas.length} temas com endereço próprio e ${mapa.length + 10} endereços no mapa do site`);
}
