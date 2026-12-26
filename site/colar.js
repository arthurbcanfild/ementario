// Janela "Pesquisar pela minuta": a pessoa cola a peça inteira e marca os tópicos, ou cola um parágrafo e marca os assuntos.
// O texto colado fica só nesta página: não é enviado, não entra no endereço e some ao sair.
import { prepararAssuntos, assuntosDoTrecho, temasDoTrecho } from "./trecho.js";
import { lerPeca } from "./peca.js";
import { $ } from "./pecas.js";
import { esc, num, paginaTema } from "./formatar.js";

const LONGO = 160; // letras: acima disso, o que foi colado na pesquisa é um trecho, e não um assunto
const PECA = 900; // letras: acima disso, ou com títulos, o texto é lido como peça, tópico por tópico
export const ehTrecho = (t) => t.length > LONGO;
// Fatos, pedidos, nome da peça e endereçamento raramente têm tese para pesquisar: começam desmarcados
const SEM_TESE = /^(?:d?[ao]s? ?)?(?:breve |s[íi]ntese |resumo )*(?:d[ao]s? )?(?:fatos?|pedidos?|requerimentos?(?: finais)?|come[çc]o da pe[çc]a|relat[óo]rio|conclus[ãa]o|tempestividade|alega[çc][õo]es finais|(?:contra)?raz[õo]es|contesta[çc][ãa]o|memoriais|r[ée]plica)\b/i;

export function ligarTrecho({ carregar, temas, contar, pesquisar, verMinuta }) {
  const janela = $("folhaTrecho"), campo = $("trecho"), caixa = $("achadosTrecho"), ver = $("verTrecho");
  let por = null, achados = [], escolhidos = [], topicos = [], vez = 0, espera;
  const consulta = () => escolhidos.join(" "), marcados = () => topicos.filter((t) => t.marcado);
  async function atualizarBotao() {
    const n = ++vez;
    if (topicos.length) { const m = marcados().length; ver.disabled = !m; ver.textContent = m ? `Ver acórdãos de ${m} ${m === 1 ? "tópico" : "tópicos"}` : "Marque um tópico"; return; }
    const q = consulta(); ver.disabled = !q; ver.textContent = q ? "Ver os acórdãos" : achados.length ? "Escolha um assunto" : "Cole o texto"; if (!q) return;
    try { const total = await contar(q); if (n !== vez) return; ver.disabled = !total; ver.textContent = total ? `Ver ${num(total)} ${total === 1 ? "acórdão" : "acórdãos"}` : "Nenhum com tudo isso"; } catch { /* sem a conta, o botão continua valendo */ }
  }
  const linhaTopico = (t, i) => `<li><label><input type="checkbox" data-i="${i}" ${t.marcado ? "checked" : ""}><span><b>${esc(t.titulo)}</b><small>${esc([...t.assuntos, ...t.citacoes.map((c) => c.rotulo)].slice(0, 6).join(", "))}</small></span></label></li>`;
  function desenhar() {
    const texto = campo.value.trim(), lidos = por && ehTrecho(texto) ? lerPeca(texto, por, temas()) : [];
    topicos = lidos.length > 1 && (texto.length > PECA || lidos.some((t) => t.comTitulo)) ? lidos : [];
    campo.rows = topicos.length ? 3 : 6;
    if (topicos.length) {
      for (const t of topicos) t.marcado = !SEM_TESE.test(t.titulo); if (!marcados().length) topicos[0].marcado = true;
      caixa.innerHTML = `<h3>${topicos.length} tópicos com assunto para pesquisar</h3><p class="nota">Marque os que interessam. Embaixo de cada um está o que o site reconheceu no texto.</p><ul class="topicos">${topicos.map(linhaTopico).join("")}</ul>`;
      return atualizarBotao();
    }
    achados = por && texto ? assuntosDoTrecho(texto, por) : []; escolhidos = escolhidos.filter((x) => achados.some((a) => a.texto === x));
    const prontos = achados.length ? temasDoTrecho(texto, temas(), por) : [];
    caixa.innerHTML = !texto ? "" : !achados.length ? `<p class="nota">Nenhum assunto reconhecido. Cole uma parte com os fatos, os pedidos ou os fundamentos.</p>` :
      `<h3>Assuntos no seu trecho</h3><p class="nota">Toque nos que quer pesquisar. Com dois ou mais, aparecem primeiro os acórdãos que tratam de todos.</p>
      <div class="assuntos">${achados.map((a) => `<button type="button" data-t="${esc(a.texto)}" aria-pressed="${escolhidos.includes(a.texto)}">${esc(a.texto)}</button>`).join("")}</div>` +
      prontos.map((t) => `<a class="tema-pronto" data-area="${esc(t.area)}" href="${paginaTema(esc(t.slug))}"><b>${esc(t.titulo)}</b>Tema pronto, com resumo e decisões dos dois lados</a>`).join("");
    atualizarBotao();
  }
  async function abrir(texto) {
    if (typeof texto === "string") { campo.value = texto; escolhidos = []; }
    if (!janela.open) janela.showModal();
    campo.focus();
    try { por ??= prepararAssuntos(await carregar()); desenhar(); if (typeof texto === "string" && topicos.length) { campo.blur(); caixa.scrollIntoView(); } } catch (e) { console.error(e); caixa.innerHTML = `<p class="nota">Não carregou a lista de assuntos. Feche e tente de novo.</p>`; }
  }
  campo.addEventListener("input", (e) => { clearTimeout(espera); const colou = e.inputType === "insertFromPaste";
    espera = setTimeout(() => { desenhar(); if (colou && topicos.length) { campo.blur(); caixa.scrollIntoView(); } }, 200); }); // colou a peça: o teclado do celular sai da frente dos tópicos
  caixa.addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    const t = b.dataset.t, ja = escolhidos.includes(t); escolhidos = ja ? escolhidos.filter((x) => x !== t) : [...escolhidos, t];
    b.setAttribute("aria-pressed", !ja); atualizarBotao();
  });
  caixa.addEventListener("change", (e) => { const i = e.target.dataset.i; if (i !== undefined) { topicos[i].marcado = e.target.checked; atualizarBotao(); } });
  ver.onclick = () => { janela.close(); if (topicos.length) verMinuta(campo.value.trim(), marcados()); else pesquisar(consulta()); };
  $("abrirTrecho").onclick = () => abrir();
  // quem cola um parágrafo inteiro no campo da pesquisa também chega aqui
  $("q").addEventListener("paste", (e) => { const t = e.clipboardData?.getData("text") ?? ""; if (ehTrecho(t)) { e.preventDefault(); abrir(t); } });
  return abrir;
}
