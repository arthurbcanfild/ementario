// Prepara as páginas para publicar: cartão do link (WhatsApp, redes, buscadores) e um endereço próprio para cada tema.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { CONFIG } from "../site/config.js"; import { esc } from "../site/formatar.js";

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
  .replace(/(<meta name="description" content=")[^"]*/, (_, a) => `${a}${esc(t.pergunta)} Veja o resumo, os números por ano e decisões dos dois lados, com link oficial.`);

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const pasta = process.argv[2] ?? "dados/pronto", ler = (f) => fs.readFileSync(path.join(pasta, f), "utf8"), gravar = (f, h) => fs.writeFileSync(path.join(pasta, f), h);
  const modelo = ler("tema.html"), { temas } = JSON.parse(ler("dados/entendimentos/indice.json"));
  for (const t of temas) gravar(`tema-${t.slug}.html`, comCartao(paginaDoTema(modelo, t), `tema-${t.slug}.html`));
  for (const f of ["index.html", "entendimentos.html", "pasta.html", "tema.html", "cobertura.html", "sobre.html"]) gravar(f, comCartao(ler(f), f));
  // a hospedagem mostra esta página em qualquer endereço que não existe: os links precisam partir da raiz do site
  gravar("404.html", ler("404.html").replace("<head>", `<head>\n<base href="${new URL(CONFIG.endereco).pathname}">`));
  console.log(`páginas: ${temas.length} temas com endereço próprio`);
}
