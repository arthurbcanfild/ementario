// Minha pasta: os acórdãos guardados, com a citação pronta. Lê só o que está neste navegador.
import { formatarLegislacao } from "./nucleo/legislacao.js";
import { $, copiar, recado, itemAcordao, atosDoAcordao, abrirIa, copiarCitacoes, quantosAcordaos } from "./pecas.js";
import { lerPasta, tirar, esvaziar, anotar, atribuirColecao, trechosDe, excluirTrecho, confirmarRetirada } from "./guardados.js";
import { esc, referenciasAbnt, perguntaIa } from "./formatar.js"; import { citacao, comSigla } from "./nucleo/citar.js";
import { lerColecoes, salvarColecao, excluirColecao, colecaoDe, filtrarColecao, pesquisasDe, excluirPesquisa, anotarColecao, enderecoPesquisa } from "./colecoes.js";
import { blocosRelatorio, htmlRelatorio, htmlBlocos, docxRelatorio, filtrosRelatorio } from "./relatorio.js";
import { exportarBackup, importarBackupLocal, resumoImportacao, nomeArquivoBackup } from "./backup.js";
import { ligarComparacao } from "./comparacao-acordaos.js";
import { OFICIAL, ANTIGO } from "./oficial.js";

const selecaoCaderno=()=>colecoes.find(c=>c.id===filtro);
const focoPasta=()=>colecoes.length ? $("colecaoFiltro") : $("opcoesPasta");
let docs = [], todos = [], colecoes = [], filtro = "*", editando = "";
const comparacao = ligarComparacao(() => todos);
const opcao = (id,nome,atual) => `<option value="${esc(id)}" ${id === atual ? "selected" : ""}>${esc(nome)}</option>`;
const opcoes = (atual, todas = false) => (todas ? opcao("*","Todas as decisões",atual) : "") + opcao("","Sem caderno",atual) + colecoes.map(c => opcao(c.id,c.nome,atual)).join("");
function htmlTrechos(d) {
  const t=trechosDe(d);
  return t.length?`<details class="trechos-salvos"><summary>${t.length} ${t.length===1?"destaque":"destaques"}</summary><ul>${t.map(x=>`<li><blockquote class="marca-pessoal" data-cor="${esc(x.cor)}">${esc(x.texto)}</blockquote>${x.nota?`<p>${esc(x.nota)}</p>`:""}<button class="botao texto" type="button" data-retirar-trecho="${esc(x.id)}" data-doc="${esc(d.uid)}">Retirar destaque</button></li>`).join("")}</ul></details>`:"";
}
function desenharCaderno() {
  const c=selecaoCaderno(), painel=$("painelCaderno"); painel.hidden=!c;
  if(!c){ $("relatorioPasta").disabled=!docs.length; return; }
  $("objetivoCaderno").value=c.objetivo??"";
  const l=pesquisasDe(c); $("totalPesquisas").textContent=`Consultas registradas (${l.length})`;
  $("consultasCaderno").innerHTML=l.length?`<ul class="consultas-salvas">${l.map(p=>`<li><div><a href="${esc(enderecoPesquisa(p))}">${esc(p.q || p.filtros.legislacao.map(id => formatarLegislacao(id, { curto: true })).join(" + "))}</a><p class="nota">${Number.isInteger(p.total)?quantosAcordaos(p.total)+" na data da consulta · ":""}${esc(p.escopo?.join(", ")||"Tribunais da consulta")}${filtrosRelatorio(p.filtros)?` · ${esc(filtrosRelatorio(p.filtros))}`:""}</p></div><button type="button" class="botao texto" data-retirar-pesquisa="${esc(p.id)}">Retirar</button></li>`).join("")}</ul>`:'<p class="nota">Use Salvar pesquisa na página de resultados para registrar uma consulta neste caderno.</p>';
  $("relatorioPasta").disabled=!docs.length&&!l.length&&!(typeof c.objetivo==="string" && c.objetivo.trim());
}
function desenhar() {
  todos = lerPasta(); colecoes = lerColecoes();
  if (filtro !== "*" && filtro !== "" && !colecoes.some(c => c.id === filtro)) filtro = "*";
  docs = filtrarColecao(todos,colecoes,filtro);
  $("colecaoFiltro").innerHTML = opcoes(filtro,true);
  $("selecaoCaderno").hidden = !colecoes.length;
  $("gerirColecao").hidden = filtro === "*" || !filtro;
  $("vazia").hidden = !!todos.length || filtro !== "*"; $("cheia").hidden = !todos.length && filtro === "*";
  $("doAntigo").hidden = location.origin !== new URL(OFICIAL).origin || (!!todos.length && location.hash !== "#trazer");
  $("vaziaColecao").hidden = !!docs.length || filtro === "*";
  $("total").textContent = quantosAcordaos(docs.length) + (docs.length === 1 ? " salvo" : " salvos"); desenharCaderno();
  $("total").hidden = !todos.length && filtro === "*";
  $("citacoes").hidden = !docs.length;
  $("esvaziar").hidden = filtro !== "*" || !docs.length;
  $("exportarPasta").hidden = !docs.length;
  $("exportarBackup").disabled = filtro === "*" ? (!todos.length && !colecoes.length) : (!docs.length && !selecaoCaderno());
  $("lista").innerHTML = docs.map((d, i) => itemAcordao(d, [], i, { pasta: true, comparar: comparacao.botao(d), nota: `<div class="pasta-organizar"><label class="pasta-colecao"><span>Caderno</span><select class="campo" data-colecao="${esc(d.uid)}" aria-label="Caderno de ${esc(d.processo)}">${opcoes(colecaoDe(d,colecoes))}</select></label><label class="minha-nota"><span>Minha anotação</span><textarea class="campo" rows="1" maxlength="600" data-nota="${esc(d.uid)}" placeholder="Ex.: usar no pedido de danos morais">${esc(d.nota)}</textarea></label></div><div data-trechos-doc="${esc(d.uid)}">${htmlTrechos(d)}</div>` })).join("");

}
$("lista").addEventListener("click", e => {
  const retirar=e.target.closest("[data-retirar-trecho]");
  if(retirar){
    if(!excluirTrecho(retirar.dataset.doc,retirar.dataset.retirarTrecho))return recado("Não foi possível retirar o destaque.");
    desenhar(); recado("Destaque retirado."); focoPasta().focus({preventScroll:true}); return;
  }
  const b = e.target.closest("button[data-a]"); if (!b) return;
  if (b.dataset.a !== "guardar") return atosDoAcordao(b, i => docs[i], () => []);
  if (!confirmarRetirada(b.dataset.uid)) return;
  if (!tirar(b.dataset.uid)) return recado("Seu navegador não deixou retirar a decisão.");
  desenhar(); ($("lista").querySelector(".atos [data-a=ementa]") ?? focoPasta()).focus({ preventScroll: true });
});
$("lista").addEventListener("toggle", e => { if (e.target.matches("details[data-organizar]") && e.target.open) crescer(e.target.querySelector("[data-nota]")); }, true);
const crescer = c => { c.style.height = "auto"; c.style.height = `${c.scrollHeight + 4}px`; };
document.addEventListener("ementario:destaque",e=>{
  const d=lerPasta().find(x=>x.uid===e.detail.uid); if(!d)return;
  const caixa=[...$("lista").querySelectorAll("[data-trechos-doc]")].find(x=>x.dataset.trechosDoc===d.uid);
  if(caixa)caixa.innerHTML=htmlTrechos(d);
  docs=docs.map(x=>x.uid===d.uid?d:x); todos=todos.map(x=>x.uid===d.uid?d:x);
});
$("objetivoCaderno").addEventListener("input",e=>{
  if(!anotarColecao(filtro,e.target.value))return recado("Seu navegador não deixou guardar a observação.");
  colecoes=lerColecoes(); const c=selecaoCaderno(); $("relatorioPasta").disabled=!docs.length&&!pesquisasDe(c).length&&!e.target.value.trim();
});
$("consultasCaderno").addEventListener("click",e=>{
  const b=e.target.closest("[data-retirar-pesquisa]"); if(!b)return;
  if(!excluirPesquisa(filtro,b.dataset.retirarPesquisa))return recado("Não foi possível retirar a consulta.");
  desenhar(); $("totalPesquisas").focus({preventScroll:true});recado("Consulta retirada do caderno.");
});
$("lista").addEventListener("input", e => { const c = e.target.closest("[data-nota]"); if (!c) return; crescer(c); if (!anotar(c.dataset.nota,c.value)) recado("Seu navegador não deixou guardar a anotação."); });
$("lista").addEventListener("change", e => {
  const c = e.target.closest("[data-colecao]"); if (!c) return;
  const uid = c.dataset.colecao, id = c.value, nome = colecoes.find(x => x.id === id)?.nome;
  if (!atribuirColecao(uid,id)) { c.value = colecaoDe(docs.find(x => x.uid === uid),colecoes); return recado("Seu navegador não deixou mover a decisão."); }
  desenhar(); const foco = [...$("lista").querySelectorAll("[data-colecao]")].find(x => x.dataset.colecao === uid) ?? focoPasta();
  if (foco.matches("[data-colecao]")) foco.closest("details").open = true;
  foco.focus({preventScroll:true}); recado(nome ? `Decisão movida para ${nome}.` : "Decisão removida do caderno.");
});
$("colecaoFiltro").onchange = e => { filtro = e.target.value; desenhar(); };
function abrirColecao(id = "") {
  editando = id; $("tituloColecao").textContent = id ? "Renomear caderno" : "Novo caderno";
  $("nomeColecao").value = colecoes.find(c => c.id === id)?.nome ?? "";
  $("erroColecao").hidden = true; $("editarColecao").showModal(); $("nomeColecao").focus();
}
$("novaColecao").onclick = () => abrirColecao();
$("renomearColecao").onclick = () => abrirColecao(filtro);
$("formColecao").onsubmit = e => {
  e.preventDefault(); const r = salvarColecao($("nomeColecao").value, editando);
  if (r.erro) { $("erroColecao").textContent = r.erro; $("erroColecao").hidden = false; return; }
  // Ao criar, abre o novo caderno para incluir observações e pesquisas.
  $("editarColecao").close(); if (!editando) filtro = r.colecao.id; desenhar(); recado(editando ? "Caderno renomeado." : "Caderno criado. Use Todas as decisões para atribuir acórdãos.");
};
$("excluirColecao").onclick = () => {
  const c = colecoes.find(c => c.id === filtro); if (!c || !confirm(`Excluir o caderno “${c.nome}”? As consultas e observações gerais serão apagadas. As decisões, anotações e destaques de cada decisão continuarão em Minha pasta.`)) return;
  if (!excluirColecao(c.id)) return recado("Seu navegador não deixou excluir o caderno.");
  filtro = "*"; desenhar(); focoPasta().focus(); recado("Caderno excluído. As decisões foram preservadas.");
};
const dlgRel=$("dialogRelatorio"); let blocos=[],urlPdf="";
function montarRelatorio() {
  const cs=lerColecoes(), c=cs.find(x=>x.id===filtro), ds=filtrarColecao(lerPasta(),cs,filtro);
  blocos=blocosRelatorio({nome:c?.nome??(filtro===""?"Sem caderno":"Todas as decisões"),caderno:c,docs:ds,ementas:$("relatorioEmentas").checked});
  $("previaRelatorio").innerHTML=htmlBlocos(blocos);
  if(urlPdf)URL.revokeObjectURL(urlPdf);
  urlPdf=URL.createObjectURL(new Blob([htmlRelatorio(blocos)],{type:"text/html;charset=utf-8"}));
  $("imprimirRelatorio").href=urlPdf;
}
function abrirRelatorio(){ $("relatorioEmentas").checked=false;montarRelatorio();dlgRel.showModal(); }
$("relatorioPasta").onclick=abrirRelatorio;
$("relatorioEmentas").onchange=montarRelatorio;
$("baixarRelatorio").onclick=()=>{
  const url=URL.createObjectURL(new Blob([docxRelatorio(blocos)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
  const a=Object.assign(document.createElement("a"),{href:url,download:"relatorio-jurisprudencia.docx"});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
dlgRel.addEventListener("click",e=>{if(e.target===dlgRel||e.target.closest("[data-fechar]"))dlgRel.close();});
dlgRel.addEventListener("close",()=>{if(urlPdf){const u=urlPdf;urlPdf="";setTimeout(()=>URL.revokeObjectURL(u),60000);}});
$("citacoes").onclick = () => copiarCitacoes(docs);
$("ementas").onclick = () => copiar(docs.map(d => `${d.ementa}\n${citacao(d)}`).join("\n\n"), "Ementas e citações copiadas.");
$("abnt").onclick = () => copiar(referenciasAbnt(docs.map(comSigla)), docs.length === 1 ? "Referência ABNT copiada." : `${docs.length} referências ABNT copiadas, em ordem alfabética.`);
$("ia").onclick = () => abrirIa(perguntaIa("", "", docs), `O texto leva ${docs.length === 1 ? "o acórdão" : `os ${docs.length} acórdãos`} desta seleção e uma pergunta que proíbe citar julgado fora da lista.`);
$("esvaziar").onclick = () => { if (confirm(`Tirar ${quantosAcordaos(todos.length)} da pasta? As anotações e os destaques dessas decisões também serão apagados.`)) { if (esvaziar()) desenhar(); else recado("Seu navegador não deixou esvaziar a pasta."); } };
$("exportarBackup").onclick = () => {
  const c = selecaoCaderno(), dados = exportarBackup({ filtro, colecoes, docs: todos });
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: nomeArquivoBackup(c?.nome ?? (filtro === "" ? "sem-caderno" : "")) });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  recado(c ? `Cópia do caderno “${c.nome}” salva.` : "Cópia da pasta salva.");
};
function juntar(dados, semNada) {
  const r = importarBackupLocal(dados);
  if (r.erro) return recado(semNada ?? r.erro);
  desenhar();
  window.dispatchEvent(new StorageEvent("storage", { key: "ementario.pasta" }));
  recado(resumoImportacao(r.resumo));
}
// A página do endereço antigo (deploy/fly/antigo/pasta.html) devolve o que está guardado lá, neste mesmo navegador. Só vale a resposta que vem dele, e só depois do toque.
$("trazer").onclick = () => {
  const outra = window.open(ANTIGO + "pasta.html");
  if (!outra) return recado("Seu navegador bloqueou a janela do endereço antigo. Permita janelas neste site e toque de novo.");
  addEventListener("message", function chegou(e) {
    if (e.origin !== new URL(ANTIGO).origin || e.source !== outra) return;
    removeEventListener("message", chegou);
    if (location.hash === "#trazer") history.replaceState(null, "", location.pathname);
    juntar(e.data, "Não havia nada guardado no endereço antigo neste navegador.");
  });
};
$("importarBackup").onchange = async (e) => {
  const arquivo = e.target.files?.[0];
  e.target.value = "";
  e.target.closest("details").open = false;
  if (!arquivo) return;
  try {
    juntar(await arquivo.text());
  } catch {
    recado("Não foi possível ler o arquivo selecionado.");
  }
};
for (const d of [$("folhaIa"), $("editarColecao")]) d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
for (const menu of document.querySelectorAll(".pasta-menu")) {
  menu.addEventListener("click", e => {
    if (e.target.closest("button") && !e.target.closest("summary")) {
      const resumo = menu.querySelector("summary");
      if (!document.querySelector("dialog[open]")) resumo.focus({preventScroll:true});
      menu.open = false;
    }
  });
  menu.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); }
  });
}
document.addEventListener("click", e => {
  for (const menu of document.querySelectorAll(".pasta-menu[open]")) if (!menu.contains(e.target)) menu.open = false;
});
addEventListener("storage", e => { if (e.key === "ementario.pasta" || e.key === "ementario.colecoes-v1" || e.key === null) desenhar(); });
desenhar();
