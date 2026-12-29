// Petições: a pessoa escolhe o caso e o lado, preenche os fatos e marca os argumentos; a peça se monta aqui, no aparelho, sem IA.
import { fonteWeb } from "./fonte_web.js";
import { CONFIG } from "./config.js";
import { esc, dataBr, processoBr, paginaTema, num } from "./formatar.js";
import { $, recado, copiar } from "./pecas.js";
import { docxPeca } from "./relatorio.js";
import { montarPeca, textoDaPeca, lacunas, camposAtivos, camposDasPartes, camposDoJuizo, marcadosDeInicio, contagem, fraseDaContagem, valorDaCausa, emReais, lerValor, PRIORIDADES } from "./nucleo/peticao.js";
import { htmlModelos, abasDoLado } from "./modelos.js";
import "./guardados.js";

const url = new URL(location.href), slug = (url.searchParams.get("t") ?? "").replace(/[^a-z0-9-]/g, ""), ficha = $("ficha"), folha = $("folha");
const DECISOES = 4; // quantas decisões aparecem antes do "ver todas"
let lado = url.searchParams.get("lado") === "reu" ? "reu" : "autor", M, fontes, docs = new Map(), blocos = [], est;

const lerJson = async (f) => { const r = await fetch(f); if (!r.ok) throw Object.assign(new Error(`${f}: ${r.status}`), { status: r.status }); return r.json(); };

// ---------- rascunho: nome, CPF e endereço valem só enquanto a aba estiver aberta; o resto fica neste aparelho
const PESSOAIS = "ementario.peticao.partes", pessoal = (id) => /^(autor|reu)_|^advogado$|^processo$/.test(id), chave = () => `ementario.peticao.${slug}.${lado}`;
const ler = (onde, k) => { try { return JSON.parse(onde.getItem(k)) ?? {}; } catch { return {}; } }, gravar = (onde, k, x) => { try { onde.setItem(k, JSON.stringify(x)); } catch { /* sem espaço ou sem permissão: vale só nesta página */ } };
function abrirEstado() {
  const g = ler(localStorage, chave()), L = M[lado], ids = new Set(L.argumentos.map((a) => a.id));
  est = {
    v: { ...(g.v ?? {}), ...ler(sessionStorage, PESSOAIS) }, marcados: new Set((g.marcados ?? [...marcadosDeInicio(L)]).filter((x) => ids.has(x))), semResposta: new Set(g.semResposta ?? []),
    citar: new Map(Object.entries(g.citar ?? {}).filter(([k]) => ids.has(k))),
    op: { juizo: M.juizo, empresa: { ...M.empresa }, gratuidade: false, prioridade: "", advogado: M.juizo === "vara", conciliacao: true, citacao: "trecho", lista: true, ...(g.op ?? {}) },
  };
}
function guardarEstado() {
  const partes = Object.entries(est.v).filter(([, x]) => x);
  gravar(sessionStorage, PESSOAIS, { ...ler(sessionStorage, PESSOAIS), ...Object.fromEntries(Object.entries(est.v).filter(([k]) => pessoal(k))) });
  gravar(localStorage, chave(), { v: Object.fromEntries(partes.filter(([k]) => !pessoal(k))), marcados: [...est.marcados], semResposta: [...est.semResposta], citar: Object.fromEntries(est.citar), op: est.op });
}

// ---------- formulário
function campo(c) {
  const v = est.v[c.id] ?? "", comum = `name="${c.id}" ${c.ex ? `placeholder="Ex.: ${esc(c.ex)}"` : ""}`;
  const entrada = c.tipo === "longo" ? `<textarea ${comum} rows="2" maxlength="3000">${esc(v)}</textarea>` : c.tipo === "data" ? `<input type="date" name="${c.id}" value="${esc(v)}">`
    : c.tipo === "valor" ? `<input type="text" name="${c.id}" inputmode="decimal" placeholder="0,00" value="${esc(v)}">` : `<input type="text" ${comum} maxlength="400" ${c.teclado ? `inputmode="${c.teclado}"` : ""} value="${esc(v)}">`;
  return `<label class="campo-${c.tipo}"><span>${esc(c.nome)}${c.tipo === "valor" ? " (R$)" : ""}</span>${entrada}${c.ajuda ? `<small>${esc(c.ajuda)}</small>` : ""}</label>`;
}
const VALOR_CAUSA = { id: "valor_causa", nome: "Valor da causa", tipo: "valor", ajuda: "Em branco, o site soma os valores pedidos." };
function desenharFatos() { $("camposFatos").innerHTML = camposAtivos(M[lado], est.marcados, est.semResposta).map(campo).join(""); }
function desenharPartes() {
  const { op } = est, vara = op.juizo === "vara"; if (vara) op.advogado = true;
  const caixa = (n, texto, on, mais = "") => `<label class="confere"><input type="checkbox" data-op="${n}" ${on ? "checked" : ""} ${mais}><span>${texto}</span></label>`, partes = camposDasPartes(op, lado);
  const parte = (l) => (partes[l].length > 1 ? `<fieldset class="parte"><legend>${l === "autor" ? "Parte autora" : "Parte ré"}</legend><div class="ordem" role="group" aria-label="Pessoa ou empresa"><button type="button" data-empresa="${l}" data-valor="" aria-pressed="${!op.empresa[l]}">Pessoa</button><button type="button" data-empresa="${l}" data-valor="1" aria-pressed="${!!op.empresa[l]}">Empresa</button></div>${partes[l].map(campo).join("")}</fieldset>` : `<fieldset class="parte"><legend>${l === "autor" ? "Parte autora" : "Parte ré"}</legend>${partes[l].map(campo).join("")}</fieldset>`);
  $("camposPartes").innerHTML = `<div class="ordem" role="group" aria-label="Onde o processo corre"><button type="button" data-juizo="jec" aria-pressed="${!vara}">Juizado Especial</button><button type="button" data-juizo="vara" aria-pressed="${vara}">Vara cível</button></div>
    ${M.avisoJuizo && !vara ? `<p class="nota">${esc(M.avisoJuizo)}</p>` : ""}
    <div class="campos inteira">${camposDoJuizo(op, lado).map(campo).join("")}${lado === "autor" ? campo(VALOR_CAUSA) : ""}</div>
    ${caixa("advogado", vara ? "Assinada por advogado(a): na vara cível é obrigatório" : "Tenho advogado(a)", op.advogado, vara ? "disabled" : "")}
    ${caixa("gratuidade", "Pedir justiça gratuita", op.gratuidade)}
    ${lado === "autor" && vara ? caixa("conciliacao", "Tenho interesse em audiência de conciliação", op.conciliacao) : ""}
    <div class="campos inteira"><label><span>Prioridade na tramitação</span><select data-op="prioridade"><option value="">Não pedir</option>${Object.entries(PRIORIDADES).map(([k, [n]]) => `<option value="${k}" ${op.prioridade === k ? "selected" : ""}>${n}</option>`).join("")}</select></label></div>
    ${lado === "autor" ? parte("autor") + parte("reu") : parte("reu") + parte("autor")}
    <p class="nota">Nome, CPF e endereço somem quando você fecha a página. O resto do rascunho fica guardado só neste aparelho.</p>`;
}
const citadas = (a) => est.citar.get(a.id) ?? a.cite;
function decisao(uid, marcada) {
  const d = docs.get(uid); if (!d) return "";
  const texto = `<b>${esc(d.tribunal)}, ${esc(processoBr(d.processo))}</b> <small>${dataBr(d.julgado)}</small><span>${esc(d.nota?.texto ?? "")}</span>`;
  return `<li>${marcada === undefined ? `<div>${texto}</div>` : `<label class="confere no-alto"><input type="checkbox" data-cita="${esc(uid)}" ${marcada ? "checked" : ""}><span>${texto}</span></label>`}<a href="${esc(d.link)}" target="_blank" rel="noopener">Abrir no tribunal</a></li>`;
}
function detalhe(a) {
  const minhas = citadas(a), ordem = [...a.cite, ...a.aceitou.filter((x) => !a.cite.includes(x))].filter((x) => docs.has(x)), contra = a.recusou.filter((x) => docs.has(x));
  const lista = (l, f) => (l.length > DECISOES ? `<ul class="decisoes">${l.slice(0, DECISOES).map(f).join("")}</ul><details class="mais-decisoes"><summary>Ver mais ${l.length - DECISOES}</summary><ul class="decisoes">${l.slice(DECISOES).map(f).join("")}</ul></details>` : `<ul class="decisoes">${l.map(f).join("")}</ul>`);
  return `${a.contra ? `<h4>O que pesa contra</h4><p>${esc(a.contra)}</p>` : ""}${a.rebate?.length ? `<label class="confere"><input type="checkbox" data-resposta ${est.semResposta.has(a.id) ? "" : "checked"}><span>Já responder a isso na petição</span></label>` : ""}
    <h4>Lei e súmulas</h4><ul class="leis-peticao">${a.fontes.map((k) => fontes[k]).filter(Boolean).map((f) => `<li><details><summary>${esc(f.nome)}</summary><blockquote>${esc(f.texto)}</blockquote><a href="${esc(f.link)}" target="_blank" rel="noopener">Ver na fonte oficial</a></details></li>`).join("")}</ul>
    <h4>Decisões para citar</h4>${ordem.length ? lista(ordem, (x) => decisao(x, minhas.includes(x))) : "<p>As decisões não carregaram. Recarregue a página para citá-las.</p>"}
    ${contra.length ? `<h4>${contra.length === 1 ? "Decisão contrária" : "Decisões contrárias"}</h4>${lista(contra, (x) => decisao(x))}` : ""}`;
}
function argumento(a) {
  const { sim, nao } = contagem(a);
  return `<article class="argumento" data-arg="${a.id}"><label class="confere no-alto"><input type="checkbox" data-marca ${est.marcados.has(a.id) ? "checked" : ""}><span>${esc(a.titulo)}</span></label>
    <p class="quando">${esc(a.quando)}</p>
    <p class="peso"><span class="faixa" aria-hidden="true"><i style="flex:${sim};background:var(--r-aceitou)"></i>${nao ? `<i style="flex:${nao};background:var(--r-negou)"></i>` : ""}</span>${esc(fraseDaContagem(a))}</p>
    <details><summary>Lei, decisões${a.contra ? " e o que pesa contra" : ""}</summary><div class="detalhe"></div></details></article>`;
}
function desenharFicha() {
  const L = M[lado], lidas = new Set(L.argumentos.flatMap((a) => [...a.aceitou, ...a.recusou])).size;
  $("argumentos").innerHTML = `${M.avisos?.length ? `<div class="aviso"><div><p>${esc(M.avisos[0])}</p>${M.avisos.length > 1 ? `<details><summary>${M.avisos.length > 2 ? `Mais ${M.avisos.length - 1} avisos` : "Mais um aviso"} sobre este caso</summary>${M.avisos.slice(1).map((x) => `<p>${esc(x)}</p>`).join("")}</details>` : ""}</div></div>` : ""}
    <h2 id="hArg">Argumentos</h2><p class="nota">Marque só o que combina com o seu caso. A contagem vem de ${num(lidas)} decisões do STJ e do TJSC lidas para este tema. Ela mostra o que já foi aceito, não o que vai acontecer.</p>${L.argumentos.map(argumento).join("")}<p><a href="${paginaTema(slug)}">Ver o tema completo, com números e todas as decisões</a></p>${seguinte("argumentos")}`;
  $("fatos").innerHTML = `<h2 id="hFatos">Fatos</h2><p class="nota">Deixe em branco o que não souber. O espaço sai marcado em amarelo no Word.</p><div class="campos inteira" id="camposFatos"></div>${seguinte("fatos")}`;
  $("partes").innerHTML = `<h2 id="hPartes">Partes, cidade e juízo</h2><div id="camposPartes"></div>${seguinte("partes")}`;
  $("peticao").innerHTML = `<h2>Documentos para juntar</h2><ul class="provas">${L.provas.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <h2>Como citar as decisões</h2><div class="campos inteira"><label><span>Cada decisão aparece com</span><select data-op="citacao">${[["trecho", "Trecho da ementa que decide o ponto"], ["ementa", "Ementa inteira"], ["referencia", "Só a referência"]].map(([k, n]) => `<option value="${k}" ${est.op.citacao === k ? "selected" : ""}>${n}</option>`).join("")}</select></label><label class="confere"><input type="checkbox" data-op="lista" ${est.op.lista ? "checked" : ""}><span>Lista em ABNT no fim, com o link oficial de cada decisão</span></label></div>
    <button class="botao texto" type="button" id="apagar">Apagar o que escrevi</button>`;
  desenharFatos(); desenharPartes(); mostrarPasso();
}

// ---------- quatro passos, um de cada vez; o passo fica no endereço, para o "voltar" do celular funcionar
const PASSOS = ["argumentos", "fatos", "partes", "peticao"], passoAtual = () => (PASSOS.includes(location.hash.slice(1)) ? location.hash.slice(1) : PASSOS[0]);
const irPara = { argumentos: () => "Ir para os fatos", fatos: () => "Ir para as partes", partes: () => (lado === "autor" ? "Ver a petição" : "Ver a contestação") };
function seguinte(p) { return `<button type="button" class="botao cheio seguinte" data-ir-para="${PASSOS[PASSOS.indexOf(p) + 1]}">${irPara[p]()}</button>`; }
function mostrarPasso(rolar = false) {
  const p = passoAtual(); document.body.dataset.passo = p;
  for (const s of ficha.children) s.classList.toggle("fora-da-leitura", s.id !== p);
  for (const a of $("passos").querySelectorAll("a")) { if (a.hash === `#${p}`) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); }
  if (irPara[p]) { $("seguir").textContent = irPara[p](); $("seguir").dataset.irPara = PASSOS[PASSOS.indexOf(p) + 1]; }
  if (rolar) $("oficina").scrollIntoView();
}
function abrirPasso(p, rolar = true) { if (p !== passoAtual()) history.pushState(null, "", `#${p}`); mostrarPasso(rolar); }
addEventListener("hashchange", () => slug && M && mostrarPasso(true));
document.addEventListener("click", (e) => { const p = e.target.closest("[data-ir-para]")?.dataset.irPara; if (p) abrirPasso(p); });

// ---------- a peça
const TAG = { enderecamento: "p", acao: "p", h2: "h3", h3: "h4" };
function pedaco(x) {
  if (x.campo) return x.vazio ? `<a class="lacuna" href="#ficha" data-ir="${x.campo}">${esc(x.t)}</a>` : `<span class="feito" data-ir="${x.campo}">${esc(x.t)}</span>`;
  if (x.italico) return `<em>${esc(x.t)}</em>`;
  return esc(x.t).replace(/https?:\/\/[^\s]+?(?=[.,]?(?:\s|$))/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
}
function desenharPeca() {
  blocos = montarPeca({ modelo: M, lado, valores: est.v, marcados: est.marcados, citar: est.citar, semResposta: est.semResposta, docs, fontes, op: est.op });
  folha.innerHTML = blocos.map((b) => { const t = TAG[b.tipo] ?? "p"; return `<${t} class="b-${b.tipo}${b.solto ? " solto" : ""}${b.forte ? " forte" : ""}${b.quebra ? " quebra" : ""}">${b.pedacos.map(pedaco).join("")}</${t}>`; }).join("");
  const faltam = lacunas(blocos), n = faltam.size, partes = [...faltam].filter((x) => !M[lado].campos.some((c) => c.id === x)).length;
  $("faltam").textContent = n ? `${n === 1 ? "Falta 1 espaço" : `Faltam ${n} espaços`}. Toque no trecho amarelo para preencher.` : "Todos os espaços preenchidos. Leia inteira antes de usar.";
  $("barra").querySelector("small").textContent = n ? (n === 1 ? "Falta" : "Faltam") : $("tituloPeca").textContent; $("barraTexto").textContent = n ? (n === 1 ? "1 espaço" : `${n} espaços`) : "Tudo preenchido";
  for (const [p, q] of [["fatos", n - partes], ["partes", partes]]) { const a = $("passos").querySelector(`[href="#${p}"]`); a.querySelector("span")?.remove(); if (q) a.insertAdjacentHTML("beforeend", `<span class="falta">${q}<span class="so-leitor"> em branco</span></span>`); }
  const soma = ficha.elements.valor_causa, total = valorDaCausa(M[lado], est.marcados, est.v, est.semResposta); if (soma && lerValor(est.v.valor_causa) === null) soma.placeholder = total === null ? "0,00" : emReais(total).replace("R$ ", "");
}
let relogio; const mudou = (ja = false) => { clearTimeout(relogio); relogio = setTimeout(() => { guardarEstado(); desenharPeca(); }, ja ? 0 : 180); };

ficha.addEventListener("submit", (e) => e.preventDefault());
ficha.addEventListener("input", (e) => {
  const c = e.target, a = c.closest(".argumento")?.dataset.arg;
  if (c.dataset.op) { est.op[c.dataset.op] = c.type === "checkbox" ? c.checked : c.value; if (c.dataset.op === "advogado") { desenharPartes(); ficha.querySelector('[data-op="advogado"]').focus(); } return mudou(true); }
  if ("marca" in c.dataset) { c.checked ? est.marcados.add(a) : est.marcados.delete(a); desenharFatos(); return mudou(true); }
  if ("resposta" in c.dataset) { c.checked ? est.semResposta.delete(a) : est.semResposta.add(a); desenharFatos(); return mudou(true); }
  if (c.dataset.cita) { const arg = M[lado].argumentos.find((x) => x.id === a), l = citadas(arg).filter((x) => x !== c.dataset.cita); est.citar.set(a, c.checked ? [...l, c.dataset.cita] : l); return mudou(true); }
  if (c.name) { est.v[c.name] = c.value; mudou(); }
});
ficha.addEventListener("toggle", (e) => { const d = e.target.closest(".argumento > details"); if (d?.open && e.target === d) { const cx = d.querySelector(".detalhe"); if (!cx.innerHTML) cx.innerHTML = detalhe(M[lado].argumentos.find((x) => x.id === d.closest(".argumento").dataset.arg)); } }, true);
ficha.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.juizo) { est.op.juizo = b.dataset.juizo; if (b.dataset.juizo === "jec") est.op.advogado = false; desenharPartes(); ficha.querySelector(`[data-juizo="${b.dataset.juizo}"]`).focus(); return mudou(true); }
  if (b.dataset.empresa) { est.op.empresa[b.dataset.empresa] = !!b.dataset.valor; desenharPartes(); ficha.querySelector(`[data-empresa="${b.dataset.empresa}"][data-valor="${b.dataset.valor}"]`).focus(); return mudou(true); }
  if (b.id === "apagar") {
    if (!confirm("Apagar tudo o que você escreveu nesta petição?")) return;
    clearTimeout(relogio); try { localStorage.removeItem(chave()); sessionStorage.removeItem(PESSOAIS); } catch { /* nada guardado */ }
    abrirEstado(); desenharFicha(); desenharPeca(); recado("Rascunho apagado."); $("titulo").scrollIntoView();
  }
});
// tocar na lacuna leva ao campo; estar no campo mostra onde ele cai na folha
folha.addEventListener("click", (e) => {
  const id = e.target.closest("[data-ir]")?.dataset.ir, c = id && ficha.elements[id]; if (!c) return;
  e.preventDefault();
  abrirPasso(c.closest("section").id, false);
  c.scrollIntoView({ block: "center" }); c.focus({ preventScroll: true });
});
const largo = matchMedia("(min-width: 60rem)");
ficha.addEventListener("focusin", (e) => { if (!largo.matches || !e.target.name) return; const x = folha.querySelector(`[data-ir="${e.target.name}"]`), cx = $("peca"); if (x) cx.scrollTo({ top: cx.scrollTop + x.getBoundingClientRect().top - cx.getBoundingClientRect().top - cx.clientHeight / 2 }); });

$("copiar").onclick = () => copiar(textoDaPeca(blocos), "Texto copiado.");
$("imprimir").onclick = () => print();
$("baixar").onclick = () => {
  const u = URL.createObjectURL(new Blob([docxPeca(blocos)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })), a = Object.assign(document.createElement("a"), { href: u, download: `${lado === "autor" ? "peticao" : "contestacao"}-${slug}.docx` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); recado("Baixado. O que falta está marcado em amarelo.");
};

function abrirLado() {
  $("lados").innerHTML = abasDoLado(lado, (k) => M[k].quem);
  $("tituloPeca").textContent = lado === "autor" ? "Sua petição" : "Sua contestação";
  abrirEstado(); desenharFicha(); desenharPeca();
}
const guardarLado = () => { url.searchParams.set("lado", lado); url.hash = location.hash; history.replaceState(null, "", url); $("voltar").href = `peticoes.html?lado=${lado}`; };
$("modelos").addEventListener("click", (e) => {
  const l = e.target.closest("button[data-lado]")?.dataset.lado; if (!l || l === lado) return;
  lado = l; guardarLado();
  for (const b of $("modelos").querySelectorAll("button[data-lado]")) b.setAttribute("aria-pressed", b.dataset.lado === l);
  for (const u of $("modelos").querySelectorAll("[data-casos]")) u.hidden = u.dataset.casos !== l;
});
$("lados").addEventListener("click", (e) => {
  const l = e.target.closest("[data-lado]")?.dataset.lado; if (!l || l === lado) return;
  guardarEstado(); lado = l; guardarLado(); abrirLado(); $("lados").querySelector(`[data-lado="${l}"]`).focus();
});

try {
  if (!slug) $("modelos").innerHTML = htmlModelos(await lerJson("peticoes/indice.json"), lado);
  else {
    let T; [M, fontes, T] = await Promise.all([lerJson(`peticoes/${slug}.json`), lerJson("peticoes/fontes.json"), fonteWeb(CONFIG.dados).json(`entendimentos/${slug}.json`, true).catch((e) => { console.error(e); return null; })]);
    if (T) docs = new Map(T.docs.map((d) => [d.uid, d]));
    document.body.classList.add("com-total"); $("voltar").href = `peticoes.html?lado=${lado}`; document.title = `${M.titulo}: modelo de petição | ${CONFIG.nome}`;
    $("titulo").textContent = M.titulo; $("descricao").textContent = M.frase; $("voltar").hidden = $("lados").hidden = $("oficina").hidden = $("barra").hidden = $("passos").hidden = false; $("catalogo").hidden = true;
    abrirLado(); if (!T) recado("As decisões não carregaram. A petição sai sem elas: recarregue a página.");
  }
} catch (e) {
  console.error(e); $("catalogo").hidden = false; $("oficina").hidden = true;
  $("modelos").innerHTML = `<div class="aviso erro"><p>${e.status === 404 && slug ? 'Ainda não há modelo de petição para este tema. <a href="peticoes.html">Veja os que já existem</a>.' : "Não consegui carregar os modelos. Confira a internet e recarregue a página."}</p></div>`;
}
