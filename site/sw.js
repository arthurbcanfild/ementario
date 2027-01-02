// Service Worker leve: mantém calculadoras, índices/taxas e Minha pasta funcionando offline.
// Nunca intercepta os índices pesados de jurisprudência (/dados/) nem pedidos com Range.
const PREFIXO_CACHE = "ementario-offline-";
const CACHE = PREFIXO_CACHE + "v23";
const ESSENCIAIS = [
  "./",
  "calculos.html",
  "calculadora.html",
  "pensao.html",
  "juros.html",
  "dano-moral.html",
  "prazos.html",
  "execucao-penal.html",
  "varas.html",
  "sumulas.html",
  "peticoes.html",
  "pasta.html",
  "estilo.css",
  "cor.js",
  "preferencias-leitura.js",
  "config.js",
  "formatar.js",
  "icones.js",
  "guardados.js",
  "pecas.js",
  "comparacao-acordaos.js",
  "colecoes.js",
  "backup.js",
  "relatorio.js",
  "textos_calculo.js",
  "leitura.js",
  "ajustes.js",
  "calculadora.js",
  "pensao.js",
  "juros.js",
  "dano-moral.js",
  "prazos.js",
  "execucao-penal.js",
  "varas.js",
  "escolher.js",
  "sumulas.js",
  "peticoes.js",
  "modelos.js",
  "fonte_web.js",
  "pasta.js",
  "nucleo/calculo.js",
  "nucleo/pensao.js",
  "nucleo/juros.js",
  "nucleo/danomoral.js",
  "nucleo/prazos.js",
  "nucleo/execucao-penal.js",
  "nucleo/varas.js",
  "nucleo/sumulas.js",
  "nucleo/peticao.js", "nucleo/citar.js",
  "nucleo/texto.js",
  "nucleo/legislacao.js",
  "nucleo/citacoes.js",
  "legislacao-catalogo.js",
  "relacionados.js",
  "nucleo/quem.js",
  "nucleo/desfecho.js",
  "indices.json",
  "taxas.json",
  "dano-moral-tjsc.json",
  "juros-tjsc.json",
  "peticoes/indice.json",
  "peticoes/fontes.json",
  "varas/temas.json",
  "icone.svg",
  "site.webmanifest",
];

// Evita que a primeira visita dispute dezenas de conexões com a pesquisa.
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE), fila = [...ESSENCIAIS];
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (fila.length) {
        const u = fila.shift();
        try { await c.add(u); } catch { /* um arquivo ausente não impede o modo offline */ }
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chaves) => Promise.all(chaves.filter((k) => k.startsWith(PREFIXO_CACHE) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/dados/") || url.pathname.endsWith(".bin")) return;

  // Rede primeiro com fallback para cache: online sempre atualizado, offline continua abrindo.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
        }
        return res;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: req.mode === "navigate" }))
        // sem internet, um modelo nunca aberto usa a página geral, que lê o assunto pelo endereço
        ?? (/\/peticao-[a-z0-9-]+\.html$/.test(url.pathname) ? caches.match("peticoes.html") : undefined) ?? Response.error())
  );
});
