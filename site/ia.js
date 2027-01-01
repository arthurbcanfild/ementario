import { copiar } from "./pecas.js";
const guias = [...document.querySelectorAll("[role=tab]")], abrir = (g, foco) => { for (const x of guias) { const e = x === g; x.setAttribute("aria-selected", e); x.tabIndex = e ? 0 : -1; document.getElementById(x.getAttribute("aria-controls")).hidden = !e; } if (foco) g.focus(); };
abrir(guias[0]);
guias.forEach((g, i) => {
  g.onclick = () => abrir(g);
  g.onkeydown = e => {
    const p = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (p) { e.preventDefault(); abrir(guias[(i + p + guias.length) % guias.length], true); }
  };
});
document.getElementById("copiarEndereco").onclick = () => copiar(document.getElementById("endereco").textContent, "Endereço copiado.");
