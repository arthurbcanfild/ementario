// Lê pedaços dos arquivos do índice pela internet (cabeçalho Range). Endereço completo é de tribunal guardado em outro site de dados.
// O índice de cada tribunal (endereço com "?v=", que muda quando a base muda) fica guardado no aparelho: na próxima visita, ele não é baixado de novo.
import { inflar } from "./nucleo/inflar.js";
const GAVETA = "ementario.indice", caminho = (url) => new URL(url, location.href).href.split("?")[0];
const doAparelho = (url) => Promise.race([(async () => (await caches.open(GAVETA)).match(url, { ignoreVary: true }))().catch(() => {}), new Promise((k) => setTimeout(k, 500))]); // navegador que não deixa guardar ou demora: baixa
async function noAparelho(url, r) {
  try {
    const g = await caches.open(GAVETA); await g.put(url, r);
    const este = new URL(url, location.href).href; for (const k of await g.keys()) if (k.url !== este && caminho(k.url) === caminho(url)) await g.delete(k); // só a versão nova
  } catch { /* sem espaço ou sem permissão: segue sem guardar */ }
}
// Junta a resposta aos poucos e avisa a cada pedaço que chega.
async function corpo(r, andou) {
  andou(); if (!r.body?.getReader) return new Uint8Array(await r.arrayBuffer());
  const l = [], leitor = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await leitor.read(); if (done) break; l.push(value); n += value.length; andou(); }
  const b = new Uint8Array(n); n = 0; for (const x of l) { b.set(x, n); n += x.length; } return b;
}
// O mesmo arquivo com o endereço escrito de outro jeito ("xy.bin" vira "xy%2Ebin", depois "%78y.bin", "x%79.bin"...).
export function outraEscrita(url, vez) {
  const [, pasta, nome, resto] = /^([^?]*\/)?([^?/]*)(.*)$/.exec(url); if (!vez || !nome) return url;
  const c = vez === 1 ? nome.lastIndexOf(".") : vez - 2; return c < 0 || c >= nome.length ? url : `${pasta ?? ""}${nome.slice(0, c)}%${nome.charCodeAt(c).toString(16).toUpperCase()}${nome.slice(c + 1)}${resto}`;
}
const ESCRITAS = 5;
export function fonteWeb(raiz, espera = 3000) {
  const inteiros = new Map(), endereco = (n) => (/^https?:/.test(n) ? n : raiz + n);
  // A hospedagem às vezes prende um arquivo inteiro por mais de um minuto enquanto o busca na origem: nesse tempo, ninguém recebe nada dele,
  // nem por outra conexão, nem com outro "?". Escrito de outro jeito, o endereço conta como outro arquivo e responde na hora. Por isso, se nada
  // chega em 3 s (e de novo a cada 6 s, até cinco escritas), pede outra vez com outra escrita, sem largar o anterior: vale o primeiro que chegar
  // inteiro, e os outros são cortados. Já aconteceu de três escritas ficarem presas juntas. Enquanto os dados vêm chegando, mesmo devagar, só espera.
  const pegar = (url, op) => new Promise((certo, errado) => {
    const vivos = new Set(); let pedidos = 0, fim = false, relogio;
    const acabar = (como, x) => { if (fim) return; fim = true; clearTimeout(relogio); for (const c of vivos) c.abort(); como(x); };
    const andou = () => { if (fim) return; clearTimeout(relogio); relogio = pedidos < ESCRITAS ? setTimeout(pedir, espera * Math.min(pedidos, 2)) : setTimeout(acabar, espera * 4, errado, new Error("a hospedagem não respondeu")); };
    const pedir = async () => {
      if (fim) return;
      const corte = new AbortController(), vez = pedidos++; vivos.add(corte); andou();
      try {
        const r = await fetch(outraEscrita(url, vez), { ...op, signal: corte.signal }); if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
        const b = await corpo(r, andou); vivos.delete(corte); acabar(certo, { status: r.status, b });
      } catch (e) {
        vivos.delete(corte); if (fim || vivos.size) return; // ainda há outro pedido a caminho
        if (pedidos >= 3 || e.status === 404) acabar(errado, e); else { clearTimeout(relogio); relogio = setTimeout(pedir, 400 * 2 ** vez); }
      }
    };
    pedir();
  });
  const comGaveta = async (url) => {
    if (typeof caches === "undefined" || !/[?&]v=/.test(url)) return (await pegar(url)).b;
    const tem = await doAparelho(url); if (tem) return new Uint8Array(await tem.arrayBuffer());
    const { b } = await pegar(url); noAparelho(url, new Response(b)); return b;
  };
  const semGuardar = async (n) => (await pegar(endereco(n), { cache: "no-cache" })).b, abrir = (b) => JSON.parse(new TextDecoder().decode(b));
  return {
    json: async (n, novo = n === "cobertura.json") => abrir(novo ? await semGuardar(n) : await comGaveta(endereco(n))),
    // A página pronta de um tema: compactada (.bin) ou, em publicação antiga, em .json. Sem nenhum dos dois, o erro é o 404 do .json.
    tema: async (slug) => {
      let b; try { b = await semGuardar(`entendimentos/${slug}.bin`); } catch (e) { if (e.status !== 404) throw e; return abrir(await semGuardar(`entendimentos/${slug}.json`)); }
      return abrir(await inflar(b));
    },
    // tira do aparelho o índice daquela pasta
    async esquecer(n) { try { const g = await caches.open(GAVETA), c = caminho(endereco(n)); for (const k of await g.keys()) if (k.url.startsWith(c)) await g.delete(k); } catch { /* não havia nada guardado */ } },
    async ler(n, ini, tam) {
      const url = endereco(n);
      if (tam === undefined) return comGaveta(url);
      if (inteiros.has(url)) return (await inteiros.get(url)).subarray(ini, ini + tam);
      // Cada pedaço com endereço próprio: no mesmo endereço, o navegador baixa um de cada vez, e um pedido parado segura todos os outros.
      const { status, b } = await pegar(`${url}${url.includes("?") ? "&" : "?"}p=${ini}-${tam}`, { headers: { Range: `bytes=${ini}-${ini + tam - 1}` } });
      if (status === 206) return b;
      inteiros.set(url, Promise.resolve(b)); // hospedagem sem Range: guarda o arquivo todo
      return b.subarray(ini, ini + tam);
    },
  };
}
