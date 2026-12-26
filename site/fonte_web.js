// Lê pedaços dos arquivos do índice pela internet (cabeçalho Range). Endereço completo é de tribunal guardado em outro site de dados.
export function fonteWeb(raiz, espera = 5000) {
  const inteiros = new Map(), endereco = (n) => (/^https?:/.test(n) ? n : raiz + n);
  const pegar = async (url, op) => {
    // A hospedagem às vezes deixa um pedido parado por mais de 40 s. Sem resposta em 5 s (depois 10 s), larga e pede de novo.
    for (let i = 0; ; i++) {
      const corte = new AbortController(), relogio = i < 2 ? setTimeout(() => corte.abort(), espera * (i + 1)) : 0;
      try { const r = await fetch(url, { ...op, signal: corte.signal }); if (r.ok) return r; throw new Error(`HTTP ${r.status}`); }
      catch (e) { if (i === 2) throw e; if (!corte.signal.aborted) await new Promise((k) => setTimeout(k, 400 * 2 ** i)); }
      finally { clearTimeout(relogio); }
    }
  };
  return {
    json: async (n, novo = n === "cobertura.json") => (await pegar(endereco(n), novo ? { cache: "no-cache" } : {})).json(),
    async ler(n, ini, tam) {
      const url = endereco(n);
      if (tam === undefined) return new Uint8Array(await (await pegar(url)).arrayBuffer());
      if (inteiros.has(url)) return (await inteiros.get(url)).subarray(ini, ini + tam);
      // Cada pedaço com endereço próprio: no mesmo endereço, o navegador baixa um de cada vez, e um pedido parado segura todos os outros.
      const r = await pegar(`${url}${url.includes("?") ? "&" : "?"}p=${ini}-${tam}`, { headers: { Range: `bytes=${ini}-${ini + tam - 1}` } });
      const b = new Uint8Array(await r.arrayBuffer());
      if (r.status === 206) return b;
      inteiros.set(url, Promise.resolve(b)); // hospedagem sem Range: guarda o arquivo todo
      return b.subarray(ini, ini + tam);
    },
  };
}
