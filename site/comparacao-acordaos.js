import { esc, quando, processoBr, soEmenta, siglaBr } from "./formatar.js";
import { RESULTADOS } from "./config.js";
import { $, copiarCitacoes, recado, ementaInteira, tarjaDe } from "./pecas.js";

export const MAX_COMPARACAO = 3, CHAVE_COMPARACAO = "ementario.comparacao-v1";
const valido = d => typeof d?.uid === "string" && !!d.uid && typeof d.processo === "string" && typeof d.ementa === "string" && typeof d.tribunal === "string" && Object.hasOwn(RESULTADOS, d.resultado);
export function alternarComparacao(lista, d) {
  if (!valido(d)) return { lista, erro: "Esta decisão não está disponível para comparação." };
  if (lista.some(x => x.uid === d.uid)) return { lista: lista.filter(x => x.uid !== d.uid) };
  if (lista.length >= MAX_COMPARACAO) return { lista, erro: "Compare até 3 decisões por vez. Retire uma para selecionar outra." };
  const campos = ["uid","tribunal","processo","orgao","relator","julgado","publicado","soPublicacao","materia","resultado","decisao","ementa","link"];
  return { lista: [...lista, Object.fromEntries(campos.filter(k => d[k] !== undefined).map(k => [k,d[k]]))] };
}
function lerSelecao() {
  try {
    const l = JSON.parse(sessionStorage.getItem(CHAVE_COMPARACAO));
    return Array.isArray(l) ? l.filter(valido).filter((d,i,a) => a.findIndex(x => x.uid === d.uid) === i).slice(0, MAX_COMPARACAO) : [];
  } catch { return []; }
}
const guardarSelecao = l => { try { sessionStorage.setItem(CHAVE_COMPARACAO, JSON.stringify(l)); } catch {} };
export function botaoComparar(d, selecionado = false) {
  return `<button class="comparar-decisao" type="button" data-comparar data-uid="${esc(d.uid)}" aria-pressed="${selecionado}" aria-label="${selecionado ? "Retirar da comparação" : "Comparar"}: ${esc(d.processo)}"><span aria-hidden="true">${selecionado ? "✓" : "+"}</span> ${selecionado ? "Selecionado" : "Comparar"}</button>`;
}
export function cartaoComparacao(d, i, abrir = false) {
  const R = RESULTADOS[d.resultado], link = /^https?:\/\//i.test(d.link ?? "") ? d.link : "";
  return `<article class="comparacao-item">
    <header><div class="desfecho"><span class="sigla">${esc(siglaBr(d.tribunal))}</span><button class="botao texto" type="button" data-retirar="${esc(d.uid)}" aria-label="Retirar ${esc(d.processo)} da comparação">Retirar</button></div>
      <h3>${esc(processoBr(d.processo))}</h3><span class="tarja" style="background:${R.cor};color:var(--r-texto-${["aceitou","negou","nao_conheceu"].includes(d.resultado) ? "forte" : "suave"})">${esc(tarjaDe(d))}</span>
    </header>
    <dl class="comparacao-dados"><div><dt>Data</dt><dd>${esc(quando(d))}</dd></div><div><dt>Órgão julgador</dt><dd>${esc(d.orgao || "Não informado")}</dd></div><div><dt>Relator</dt><dd>${esc(d.relator || "Não informado")}</dd></div><div><dt>Matéria</dt><dd>${esc(d.materia || "Não informada")}</dd></div></dl>
    <div class="comparacao-acoes"><button type="button" class="botao leve" data-citar="${i}">Copiar citação</button>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${soEmenta(d) ? "Pesquisar" : "Fonte oficial"}</a>` : ""}</div>
    <details class="comparacao-ementa" ${abrir ? "open" : ""}><summary>Ementa integral</summary><div class="ementa">${ementaInteira(d.ementa, [])}</div></details>
  </article>`;
}
export function ligarComparacao(documentos) {
  let selecionados = lerSelecao();
  const barra = $("comparacaoBarra");
  barra.innerHTML = '<span id="quantosComparar" role="status"></span><div class="comparacao-acoes"><button type="button" id="abrirComparacao" class="botao cheio" aria-haspopup="dialog" aria-controls="comparacaoAcordaos">Comparar acórdãos</button><button type="button" id="limparComparacao" class="botao texto">Limpar</button></div>';
  const modal = document.createElement("dialog");
  modal.id = "comparacaoAcordaos"; modal.setAttribute("aria-labelledby", "tituloComparacao");
  modal.innerHTML = '<div class="folha comparacao-folha"><header><h2 id="tituloComparacao">Comparar acórdãos</h2><div class="leitura-acoes"><button class="botao leve" type="button" data-preferencias-leitura aria-haspopup="dialog">Aa Leitura</button><button class="botao leve" type="button" data-fechar>Fechar</button></div></header><div class="corpo"><p class="nota comparacao-nota">Compare os acórdãos selecionados, não o entendimento geral dos tribunais. Para isso, consulte <a href="entendimentos.html">Temas</a>. O resultado do recurso não indica, sozinho, quem ganhou a causa.</p><div id="colunasComparacao" class="comparacao-colunas"></div></div><footer><button type="button" class="botao cheio" id="copiarComparacao">Copiar citações</button></footer><div class="recado leitor-recado" role="status" hidden></div></div>';
  document.body.append(modal);
  const tem = d => selecionados.some(x => x.uid === d.uid);
  function atualizar() {
    barra.hidden = !selecionados.length;
    $("quantosComparar").textContent = `${selecionados.length} de ${MAX_COMPARACAO} selecionados${selecionados.length === 1 ? " · Escolha mais um" : ""}`;
    $("abrirComparacao").disabled = selecionados.length < 2;
    for (const b of document.querySelectorAll("[data-comparar]")) {
      const sim = selecionados.some(x => x.uid === b.dataset.uid), d = documentos().find(x => x?.uid === b.dataset.uid);
      b.setAttribute("aria-pressed", sim); if (d) b.setAttribute("aria-label", `${sim ? "Retirar da comparação" : "Comparar"}: ${d.processo}`);
      b.innerHTML = `<span aria-hidden="true">${sim ? "✓" : "+"}</span> ${sim ? "Selecionado" : "Comparar"}`;
    }
    guardarSelecao(selecionados);
  }
  function desenhar() {
    $("colunasComparacao").style.setProperty("--comparacao-n", selecionados.length);
    $("colunasComparacao").dataset.quantidade = selecionados.length;
    $("colunasComparacao").innerHTML = selecionados.map((d,i) => cartaoComparacao(d,i,matchMedia(selecionados.length === 3 ? "(min-width: 65rem)" : "(min-width: 50rem)").matches)).join("");
    $("copiarComparacao").disabled = !selecionados.length;
  }
  function alternar(d) {
    const r = alternarComparacao(selecionados,d);
    if (r.erro) return recado(r.erro);
    selecionados = r.lista; atualizar();
  }
  $("lista").addEventListener("click", e => {
    const b = e.target.closest("[data-comparar]"); if (!b) return;
    alternar(documentos().find(x => x?.uid === b.dataset.uid));
  });
  $("abrirComparacao").onclick = () => { desenhar(); modal.showModal(); };
  const focarComparacao = () => { const b = document.querySelector("[data-comparar]"); (b?.closest("details:not([open])")?.querySelector("summary") ?? b)?.focus({preventScroll:true}); };
  $("limparComparacao").onclick = () => { selecionados = []; atualizar(); focarComparacao(); };
  $("copiarComparacao").onclick = () => copiarCitacoes(selecionados);
  modal.addEventListener("click", e => {
    if (e.target === modal || e.target.closest("[data-fechar]")) return modal.close();
    const b = e.target.closest("[data-retirar]"); if (b) {
      selecionados = selecionados.filter(d => d.uid !== b.dataset.retirar); atualizar();
      if (selecionados.length < 2) { modal.close(); focarComparacao(); } else { desenhar(); modal.querySelector("[data-fechar]").focus(); }
    }
    const c = e.target.closest("[data-citar]"); if (c && selecionados[Number(c.dataset.citar)]) copiarCitacoes([selecionados[Number(c.dataset.citar)]]);
  });
  atualizar();
  return { botao: d => botaoComparar(d,tem(d)), atualizar, alternar };
}
