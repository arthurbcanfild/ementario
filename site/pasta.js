// Minha pasta: os acórdãos guardados, com a citação pronta. Lê só o que está neste navegador.
import { $, copiar, recado, itemAcordao, atosDoAcordao, abrirIa, copiarCitacoes, quantosAcordaos } from "./pecas.js";
import { lerPasta, tirar, esvaziar, anotar } from "./guardados.js";
import { esc, citacao, referenciasAbnt, perguntaIa } from "./formatar.js";

let docs = [];
function desenhar() {
  docs = lerPasta(); $("vazia").hidden = !!docs.length; $("cheia").hidden = !docs.length;
  $("total").textContent = quantosAcordaos(docs.length);
  $("lista").innerHTML = docs.map((d, i) => itemAcordao(d, [], i, { pasta: true, nota: `<label class="minha-nota"><span>Minha anotação</span><textarea class="campo" rows="1" maxlength="600" data-nota="${esc(d.uid)}" placeholder="Ex.: usar no pedido de danos morais">${esc(d.nota)}</textarea></label>` })).join("");
  for (const c of $("lista").querySelectorAll("[data-nota]")) if (c.value) crescer(c);
}
$("lista").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  if (b.dataset.a !== "guardar") return atosDoAcordao(b, (i) => docs[i], () => []);
  tirar(b.dataset.uid); desenhar(); recado("Tirado da pasta."); ($("lista").querySelector("button") ?? $("vazia").querySelector("a")).focus({ preventScroll: true });
});
// guarda enquanto a pessoa escreve; o campo cresce com o texto
const crescer = (c) => { c.style.height = "auto"; c.style.height = `${c.scrollHeight + 4}px`; };
$("lista").addEventListener("input", (e) => { const c = e.target.closest("[data-nota]"); if (!c) return; crescer(c); if (!anotar(c.dataset.nota, c.value)) recado("Seu navegador não deixou guardar a anotação."); });
$("citacoes").onclick = () => copiarCitacoes(docs);
$("ementas").onclick = () => copiar(docs.map((d) => `${d.ementa}\n${citacao(d)}`).join("\n\n"), "Ementas e citações copiadas.");
$("abnt").onclick = () => copiar(referenciasAbnt(docs), docs.length === 1 ? "Referência ABNT copiada." : `${docs.length} referências ABNT copiadas, em ordem alfabética.`);
$("ia").onclick = () => abrirIa(perguntaIa("", "", docs), `O texto leva ${docs.length === 1 ? "o acórdão" : `os ${docs.length} acórdãos`} da sua pasta e uma pergunta que proíbe citar julgado fora da lista.`);
$("esvaziar").onclick = () => { if (confirm(`Tirar ${quantosAcordaos(docs.length)} da pasta?`)) { esvaziar(); desenhar(); } };
$("folhaIa").addEventListener("click", (e) => { if (e.target === $("folhaIa") || e.target.closest("[data-fechar]")) $("folhaIa").close(); });
addEventListener("storage", desenhar); // guardou ou tirou em outra aba
desenhar();
