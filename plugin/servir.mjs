// Servidor do plugin para testar no computador: node plugin/servir.mjs [porta]
import http from "node:http"; import { criar } from "./servidor.mjs";
const responder = criar(), porta = +(process.argv[2] ?? 8787);
http.createServer(async (q, s) => {
  const partes = []; for await (const p of q) partes.push(p);
  const r = await responder(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: q.headers, ...(["GET", "HEAD"].includes(q.method) ? {} : { body: Buffer.concat(partes) }) }));
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(porta, "127.0.0.1", () => console.log(`http://127.0.0.1:${porta}`));
