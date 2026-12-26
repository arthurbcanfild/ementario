// Lê o índice do disco (testes) e conta quanto o navegador teria de baixar.
import fs from "node:fs/promises";
import path from "node:path";
export function fonteLocal(pasta) {
  const uso = { pedidos: 0, bytes: 0 };
  const arq = (n) => path.join(pasta, n.split("?")[0]);
  return { uso,
    async json(n) { const b = await fs.readFile(arq(n)); uso.pedidos++; uso.bytes += b.length; return JSON.parse(b); },
    async ler(n, ini = 0, tam) {
      const f = await fs.open(arq(n)); try { tam ??= (await f.stat()).size; const b = new Uint8Array(tam); await f.read(b, 0, tam, ini); uso.pedidos++; uso.bytes += tam; return b; } finally { await f.close(); }
    } };
}
