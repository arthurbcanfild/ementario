// Minha pasta: os acórdãos guardados, com a citação pronta. Lê só o que está neste navegador.
import { $, copiar, recado, itemAcordao, atosDoAcordao, abrirIa, copiarCitacoes, quantosAcordaos } from "./pecas.js";
import { lerPasta, tirar, esvaziar, anotar, atribuirColecao } from "./guardados.js";
import { esc, citacao, referenciasAbnt, perguntaIa } from "./formatar.js";
import { lerColecoes, salvarColecao, excluirColecao, colecaoDe, filtrarColecao } from "./colecoes.js";
import { ligarComparacao } from "./comparacao-acordaos.js";

let docs = [], todos = [], colecoes = [], filtro = "*", editando = "";
const comparacao = ligarComparacao(() => todos);
const opcao = (id,nome,atual) => `<option value="${esc(id)}" ${id === atual ? "selected" : ""}>${esc(nome)}</option>`;
const opcoes = (atual, todas = false) => (todas ? opcao("*","Todas as decisões",atual) : "") + opcao("","Sem coleção",atual) + colecoes.map(c => opcao(c.id,c.nome,atual)).join("");
function desenhar() {
  todos = lerPasta(); colecoes = lerColecoes();
  if (filtro !== "*" && filtro !== "" && !colecoes.some(c => c.id === filtro)) filtro = "*";
  docs = filtrarColecao(todos,colecoes,filtro);
  $("colecaoFiltro").innerHTML = opcoes(filtro,true);
  $("gerirColecao").hidden = filtro === "*" || !filtro;
  $("vazia").hidden = !!todos.length || filtro !== "*"; $("cheia").hidden = !todos.length && filtro === "*";
  $("vaziaColecao").hidden = !!docs.length;
  $("total").textContent = quantosAcordaos(docs.length);
  $("esvaziar").hidden = filtro !== "*" || !docs.length;
  $("exportarPasta").hidden = !docs.length;
  $("lista").innerHTML = docs.map((d, i) => itemAcordao(d, [], i, { pasta: true, comparar: comparacao.botao(d), nota: `<div class="pasta-organizar"><label class="pasta-colecao"><span>Coleção</span><select class="campo" data-colecao="${esc(d.uid)}" aria-label="Coleção de ${esc(d.processo)}">${opcoes(colecaoDe(d,colecoes))}</select></label><label class="minha-nota"><span>Minha anotação</span><textarea class="campo" rows="1" maxlength="600" data-nota="${esc(d.uid)}" placeholder="Ex.: usar no pedido de danos morais">${esc(d.nota)}</textarea></label></div>` })).join("");
  for (const c of $("lista").querySelectorAll("[data-nota]")) if (c.value) crescer(c);
}
$("lista").addEventListener("click", e => {
  const b = e.target.closest("button[data-a]"); if (!b) return;
  if (b.dataset.a !== "guardar") return atosDoAcordao(b, i => docs[i], () => []);
  if (!tirar(b.dataset.uid)) return recado("Seu navegador não deixou retirar a decisão.");
  desenhar(); recado("Tirado da pasta."); ($("lista").querySelector("button") ?? $("colecaoFiltro")).focus({ preventScroll: true });
});
const crescer = c => { c.style.height = "auto"; c.style.height = `${c.scrollHeight + 4}px`; };
$("lista").addEventListener("input", e => { const c = e.target.closest("[data-nota]"); if (!c) return; crescer(c); if (!anotar(c.dataset.nota,c.value)) recado("Seu navegador não deixou guardar a anotação."); });
$("lista").addEventListener("change", e => {
  const c = e.target.closest("[data-colecao]"); if (!c) return;
  const uid = c.dataset.colecao, id = c.value, nome = colecoes.find(x => x.id === id)?.nome;
  if (!atribuirColecao(uid,id)) { c.value = colecaoDe(docs.find(x => x.uid === uid),colecoes); return recado("Seu navegador não deixou mover a decisão."); }
  desenhar(); const foco = [...$("lista").querySelectorAll("[data-colecao]")].find(x => x.dataset.colecao === uid) ?? $("colecaoFiltro");
  foco.focus({preventScroll:true}); recado(nome ? `Decisão movida para ${nome}.` : "Decisão removida da coleção.");
});
$("colecaoFiltro").onchange = e => { filtro = e.target.value; desenhar(); };
function abrirColecao(id = "") {
  editando = id; $("tituloColecao").textContent = id ? "Renomear coleção" : "Nova coleção";
  $("nomeColecao").value = colecoes.find(c => c.id === id)?.nome ?? "";
  $("erroColecao").hidden = true; $("editarColecao").showModal(); $("nomeColecao").focus();
}
$("novaColecao").onclick = () => abrirColecao();
$("renomearColecao").onclick = () => abrirColecao(filtro);
$("formColecao").onsubmit = e => {
  e.preventDefault(); const r = salvarColecao($("nomeColecao").value, editando);
  if (r.erro) { $("erroColecao").textContent = r.erro; $("erroColecao").hidden = false; return; }
  // Ao criar, mantém Todas as decisões para que já seja possível atribuí-las.
  $("editarColecao").close(); if (!editando) filtro = "*"; desenhar(); recado(editando ? "Coleção renomeada." : "Coleção criada. Escolha-a no campo Coleção de uma decisão.");
};
$("excluirColecao").onclick = () => {
  const c = colecoes.find(c => c.id === filtro); if (!c || !confirm(`Excluir a coleção “${c.nome}”? As decisões continuarão em Minha pasta.`)) return;
  if (!excluirColecao(c.id)) return recado("Seu navegador não deixou excluir a coleção.");
  filtro = "*"; desenhar(); $("colecaoFiltro").focus(); recado("Coleção excluída. As decisões foram preservadas.");
};
$("citacoes").onclick = () => copiarCitacoes(docs);
$("ementas").onclick = () => copiar(docs.map(d => `${d.ementa}\n${citacao(d)}`).join("\n\n"), "Ementas e citações copiadas.");
$("abnt").onclick = () => copiar(referenciasAbnt(docs), docs.length === 1 ? "Referência ABNT copiada." : `${docs.length} referências ABNT copiadas, em ordem alfabética.`);
$("ia").onclick = () => abrirIa(perguntaIa("", "", docs), `O texto leva ${docs.length === 1 ? "o acórdão" : `os ${docs.length} acórdãos`} desta seleção e uma pergunta que proíbe citar julgado fora da lista.`);
$("esvaziar").onclick = () => { if (confirm(`Tirar ${quantosAcordaos(todos.length)} da pasta?`)) { if (esvaziar()) desenhar(); else recado("Seu navegador não deixou esvaziar a pasta."); } };
for (const d of [$("folhaIa"), $("editarColecao")]) d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
addEventListener("storage", e => { if (e.key === "ementario.pasta" || e.key === "ementario.colecoes-v1" || e.key === null) desenhar(); });
desenhar();
