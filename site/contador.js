// Contador de visitas, sem cookies. Envia só o nome da página e o site de onde a pessoa veio.
// Nunca vão a pesquisa, o que a pessoa escreve, o título da página nem o resto do endereço, onde fica a pesquisa.
import { CONFIG } from "./config.js";
import { OFICIAL, CONTADOR } from "./oficial.js";

export function visita({ endereco, origem = "", oficial = OFICIAL, espelho = CONFIG.endereco }) {
  const u = new URL(endereco), casas = [oficial, espelho].map((x) => new URL(x)), casa = casas.find((c) => c.origin === u.origin && u.pathname.startsWith(c.pathname));
  if (!casa) return null; // cópia de teste não conta
  const pagina = u.pathname.slice(casa.pathname.length) || "index.html";
  if (!/^[a-z0-9-]+\.html$/.test(pagina)) return null;
  let de = ""; try { const o = new URL(origem); if (/^https?:$/.test(o.protocol) && !casas.some((c) => c.origin === o.origin)) de = o.hostname; } catch { /* veio direto */ }
  return { p: "/" + pagina, ...(de && { r: "https://" + de }) };
}
export function contar(conta = CONTADOR) {
  if (!/^[a-z0-9-]+$/.test(conta ?? "") || navigator.webdriver || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
  const v = visita({ endereco: location.href, origem: document.referrer }); if (!v) return;
  const i = new Image(); i.referrerPolicy = "no-referrer"; i.src = `https://${conta}.goatcounter.com/count?${new URLSearchParams({ ...v, rnd: Math.random().toString(36).slice(2, 8) })}`;
}
if (typeof document !== "undefined") contar();
