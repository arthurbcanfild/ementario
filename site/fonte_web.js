// Lê pedaços dos arquivos do índice pela internet (cabeçalho Range). Endereço completo é de tribunal guardado em outro site de dados.
export function fonteWeb(raiz, espera = 5000) {
  const inteiros = new Map(), endereco = (n) => (/^https?:/.test(n) ? n : raiz + n);
  // A hospedagem às vezes deixa um pedido parado por mais de 40 s. Sem resposta em 5 s (e de novo 10 s depois), pede outra vez
  // sem largar o anterior: vale o primeiro que responder, e os outros são cortados. O "r" no endereço evita a fila do navegador.
  const pegar = (url, op) => new Promise((certo, errado) => {
    const vivos = new Set(); let pedidos = 0, fim = false, relogio;
    const pedir = async () => {
      if (fim) return;
      const corte = new AbortController(), vez = pedidos++; vivos.add(corte); clearTimeout(relogio);
      if (pedidos < 3) relogio = setTimeout(pedir, espera * pedidos);
      try {
        const r = await fetch(vez ? `${url}${url.includes("?") ? "&" : "?"}r=${vez}` : url, { ...op, signal: corte.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); if (fim) return;
        fim = true; clearTimeout(relogio); for (const c of vivos) if (c !== corte) c.abort(); certo(r);
      } catch (e) {
        vivos.delete(corte); if (fim || vivos.size) return; // ainda há outro pedido a caminho
        clearTimeout(relogio); if (pedidos === 3) { fim = true; errado(e); } else relogio = setTimeout(pedir, 400 * 2 ** vez);
      }
    };
    pedir();
  });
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
