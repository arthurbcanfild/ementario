// Servidor local só para testar (com Range e texto compactado, como a hospedagem faz).
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib";
const [site, dados, porta] = [path.resolve("site"), path.resolve(process.env.INDICE ?? "dados/publicar"), +(process.env.PORTA ?? 8080)];
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  if (/^\/tema-[a-z0-9-]+\.html$/.test(p)) p = "/tema.html"; // no ar, cada tema tem a própria página, feita na montagem
  if (/^\/peticao-[a-z0-9-]+\.html$/.test(p)) p = "/peticoes.html";
  const [raiz, rel] = p.startsWith("/dados/") ? [dados, p.slice(7)] : [site, p.slice(1)], arq = path.resolve(raiz, rel);
  if (!arq.startsWith(raiz + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()) { r.writeHead(404).end("não encontrado"); return; }
  const t = fs.statSync(arq).size, h = { "Content-Type": TIPOS[path.extname(arq)] ?? "application/octet-stream", "Accept-Ranges": "bytes" }, m = /bytes=(\d+)-(\d+)/.exec(q.headers.range ?? "");
  if (m) { const [a, b] = [+m[1], Math.min(+m[2], t - 1)]; r.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${b}/${t}`, "Content-Length": b - a + 1 }); fs.createReadStream(arq, { start: a, end: b }).pipe(r); }
  else if (/\.(html|js|css|json|svg)$/.test(arq) && /gzip/.test(q.headers["accept-encoding"] ?? "")) { r.writeHead(200, { ...h, "Content-Encoding": "gzip" }); fs.createReadStream(arq).pipe(zlib.createGzip()).pipe(r); }
  else { r.writeHead(200, { ...h, "Content-Length": t }); fs.createReadStream(arq).pipe(r); }
}).listen(porta, "127.0.0.1", () => console.log(`http://127.0.0.1:${porta}`));
