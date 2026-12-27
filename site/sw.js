// Service Worker leve: mantém calculadoras, índices/taxas e Minha pasta funcionando offline.
// Nunca intercepta os índices pesados de jurisprudência (/dados/) nem pedidos com Range.
const CACHE = "ementario-offline-v1";
const ESSENCIAIS = [
  "./",
  "calculos.html",
  "calculadora.html",
  "pensao.html",
  "juros.html",
  "dano-moral.html",
  "prazos.html",
  "execucao-penal.html",
  "sumulas.html",
  "pasta.html",
  "estilo.css",
  "cor.js",
  "preferencias-leitura.js",
  "config.js",
  "formatar.js",
  "guardados.js",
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
  "sumulas.js",
  "pasta.js",
  "nucleo/calculo.js",
  "nucleo/pensao.js",
  "nucleo/juros.js",
  "nucleo/danomoral.js",
  "nucleo/prazos.js",
  "nucleo/execucao-penal.js",
  "nucleo/sumulas.js",
  "nucleo/texto.js",
  "nucleo/quem.js",
  "indices.json",
  "taxas.json",
  "dano-moral-tjsc.json",
  "juros-tjsc.json",
  "icone.svg",
  "site.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.allSettled(ESSENCIAIS.map((u) => c.add(u)))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((chaves) => Promise.all(chaves.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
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
      .catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" }))
  );
});
