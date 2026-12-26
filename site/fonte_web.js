// Lê pedaços dos arquivos do índice pela internet (cabeçalho Range).
export function fonteWeb(raiz) {
  const inteiros = new Map();
  const pegar = async (url, op) => {
    for (let i = 0; ; i++) {
      try { const r = await fetch(url, op); if (r.ok) return r; throw new Error(`HTTP ${r.status}`); }
      catch (e) { if (i === 2) throw e; await new Promise((k) => setTimeout(k, 400 * 2 ** i)); }
    }
  };
  return {
    json: async (n) => (await pegar(raiz + n, n === "cobertura.json" ? { cache: "no-cache" } : {})).json(),
    async ler(n, ini, tam) {
      const url = raiz + n;
      if (tam === undefined) return new Uint8Array(await (await pegar(url)).arrayBuffer());
      if (inteiros.has(url)) return (await inteiros.get(url)).subarray(ini, ini + tam);
      const r = await pegar(url, { headers: { Range: `bytes=${ini}-${ini + tam - 1}` } });
      const b = new Uint8Array(await r.arrayBuffer());
      if (r.status === 206) return b;
      inteiros.set(url, Promise.resolve(b)); // hospedagem sem Range: guarda o arquivo todo
      return b.subarray(ini, ini + tam);
    },
  };
}
