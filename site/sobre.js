import { CONFIG } from "./config.js";
const p = document.getElementById("contato");
if (CONFIG.contato) { const a = document.createElement("a"); a.className = "botao cheio"; a.href = CONFIG.contato.includes("@") ? `mailto:${CONFIG.contato}?subject=${encodeURIComponent("Pedido de remoção")}` : CONFIG.contato; a.textContent = "Enviar pedido de remoção"; p.append(a); if (CONFIG.contato.includes("@")) p.insertAdjacentText("afterend", `Ou escreva para ${CONFIG.contato}.`); }
else p.textContent = "O canal de pedidos será aberto antes da publicação do site.";
