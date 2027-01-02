// Janela "Pesquisar pela minuta": a pessoa cola a peça inteira e marca os tópicos, ou cola um parágrafo e vê decisões parecidas.
// Um botão só, que diz o que vai acontecer: decisões parecidas, acórdãos dos assuntos escolhidos ou acórdãos dos tópicos.
// O texto colado fica só nesta página: não é enviado, não entra no endereço e some ao sair.
import { prepararAssuntos, assuntosDoTrecho, temasDoTrecho } from "./trecho.js";
import { lerPeca } from "./peca.js";
import { extrairJulgadosCitados } from "./conferir-citacoes.js";
import { $ } from "./pecas.js";
import { esc, num, paginaTema } from "./formatar.js";

const LONGO = 160; // letras: acima disso, o que foi colado na pesquisa é um trecho, e não um assunto
const PECA = 900; // letras: acima disso, ou com títulos, o texto é lido como peça, tópico por tópico
export const ehTrecho = (t) => t.length > LONGO;
// Fatos, pedidos, nome da peça e endereçamento raramente têm tese para pesquisar: começam desmarcados
const SEM_TESE = /^(?:d?[ao]s? ?)?(?:breve |s[íi]ntese |resumo )*(?:d[ao]s? )?(?:fatos?|pedidos?|requerimentos?(?: finais)?|come[çc]o da pe[çc]a|relat[óo]rio|conclus[ãa]o|tempestividade|alega[çc][õo]es finais|(?:contra)?raz[õo]es|contesta[çc][ãa]o|memoriais|r[ée]plica)\b/i;

export function ligarTrecho({ carregar, temas, contar, pesquisar, verMinuta, verCitacoes, verParecidas, siglas = () => [] }) {
  const janela = $("folhaTrecho"), campo = $("trecho"), caixa = $("achadosTrecho"), ver = $("verTrecho"), conferir = $("conferirTrecho");
  const arq = $("arquivoTrecho"), lendo = $("lendoTrecho"), lendoTexto = $("lendoTrechoTexto"), lendoQuanto = $("lendoTrechoQuanto");
  let por = null, achados = [], escolhidos = [], topicos = [], citados = [], vez = 0, espera;
  const consulta = () => escolhidos.join(" "), marcados = () => topicos.filter((t) => t.marcado);
  async function atualizarBotao() {
    const n = ++vez;
    if (conferir) {
      conferir.hidden = !citados.length;
      conferir.textContent = citados.length === 1 ? "Conferir 1 julgado citado" : `Conferir ${citados.length} julgados citados`;
    }
    if (topicos.length) { const m = marcados().length; ver.disabled = !m; ver.textContent = m ? `Ver acórdãos de ${m} ${m === 1 ? "tópico" : "tópicos"}` : "Marque um tópico"; return; }
    const q = consulta(); if (!q) { ver.disabled = !ehTrecho(campo.value.trim()); ver.textContent = "Ver decisões parecidas"; return; }
    ver.disabled = false; ver.textContent = "Ver os acórdãos";
    try { const total = await contar(q); if (n !== vez) return; ver.disabled = !total; ver.textContent = total ? `Ver ${num(total)} ${total === 1 ? "acórdão" : "acórdãos"}` : "Nenhum com tudo isso"; } catch { /* sem a conta, o botão continua valendo */ }
  }
  const linhaTopico = (t, i) => `<li><label><input type="checkbox" data-i="${i}" ${t.marcado ? "checked" : ""}><span><b>${esc(t.titulo)}</b><small>${esc([...t.assuntos, ...t.citacoes.map((c) => c.rotulo)].slice(0, 6).join(", "))}</small></span></label></li>`;
  function desenhar() {
    const texto = campo.value.trim(), lidos = por && ehTrecho(texto) ? lerPeca(texto, por, temas()) : [];
    citados = texto ? extrairJulgadosCitados(texto, siglas()) : [];
    topicos = lidos.length > 1 && (texto.length > PECA || lidos.some((t) => t.comTitulo)) ? lidos : [];
    campo.rows = topicos.length ? 3 : 6;
    if (topicos.length) {
      for (const t of topicos) t.marcado = !SEM_TESE.test(t.titulo); if (!marcados().length) topicos[0].marcado = true;
      caixa.innerHTML = `<h3>${topicos.length} tópicos com assunto para pesquisar</h3><p class="nota">Marque os que interessam. Embaixo de cada um está o que o site reconheceu no texto.</p><ul class="topicos">${topicos.map(linhaTopico).join("")}</ul>`;
      return atualizarBotao();
    }
    achados = por && texto ? assuntosDoTrecho(texto, por) : []; escolhidos = escolhidos.filter((x) => achados.some((a) => a.texto === x));
    const prontos = achados.length ? temasDoTrecho(texto, temas(), por) : [];
    caixa.innerHTML = !texto ? "" : !achados.length ? `<p class="nota">${citados.length ? `Encontramos ${citados.length} ${citados.length === 1 ? "julgado citado" : "julgados citados"} no texto. Toque em Conferir abaixo para verificar na base.` : "Nenhum assunto reconhecido. Cole uma parte com os fatos, os pedidos ou os fundamentos."}</p>` :
      `${ehTrecho(texto) ? "" : '<p class="nota">Cole pelo menos duas frases para ver decisões parecidas, ou escolha um assunto.</p>'}
      <details class="por-assunto"${!ehTrecho(texto) || escolhidos.length || caixa.querySelector(".por-assunto")?.open ? " open" : ""}><summary>Prefiro pesquisar por assunto</summary>
      <p class="nota">Estes são os assuntos do seu texto. Escolha um ou mais.</p>
      <div class="assuntos">${achados.map((a) => `<button type="button" data-t="${esc(a.texto)}" aria-pressed="${escolhidos.includes(a.texto)}">${esc(a.texto)}</button>`).join("")}</div></details>` +
      prontos.map((t) => `<a class="tema-pronto" href="${paginaTema(esc(t.slug))}"><b>${esc(t.titulo)}</b>Tema pronto, com resumo e decisões dos dois lados</a>`).join("");
    atualizarBotao();
  }
  async function abrir(texto) {
    if (typeof texto === "string") { campo.value = texto; escolhidos = []; topicos = []; }
    if (!janela.open) janela.showModal();
    atualizarBotao(); // as decisões parecidas não dependem da lista de assuntos
    campo.focus();
    try { por ??= prepararAssuntos(await carregar()); desenhar(); if (typeof texto === "string" && topicos.length) { campo.blur(); caixa.scrollIntoView(); } } catch (e) { console.error(e); caixa.innerHTML = `<p class="nota">Não carregou a lista de assuntos. Feche e tente de novo.</p>`; }
  }
  if (arq) {
    arq.onchange = async () => {
      const arquivos = [...(arq.files ?? [])];
      arq.value = "";
      if (!arquivos.length) return;
      lendo.hidden = false; lendoTexto.textContent = "Lendo arquivo no seu aparelho…"; lendoQuanto.value = 0;
      try {
        const { lerArquivos } = await import("./leitor.js");
        const texto = await lerArquivos(arquivos, (p) => { lendoQuanto.value = p; lendoTexto.textContent = p >= 1 ? "Pronto." : `Lendo arquivo… ${Math.round(p * 100)}%`; });
        campo.value = texto.trim();
        escolhidos = [];
        desenhar();
        if (topicos.length) caixa.scrollIntoView();
      } catch (e) {
        console.error(e);
        lendoTexto.textContent = "Não foi possível ler este arquivo. Tente colar o texto manualmente.";
        return;
      }
      lendo.hidden = true;
    };
  }
  campo.addEventListener("input", (e) => { clearTimeout(espera); const colou = e.inputType === "insertFromPaste";
    espera = setTimeout(() => { desenhar(); if (colou && topicos.length) { campo.blur(); caixa.scrollIntoView(); } }, 200); }); // colou a peça: o teclado do celular sai da frente dos tópicos
  caixa.addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    const t = b.dataset.t, ja = escolhidos.includes(t); escolhidos = ja ? escolhidos.filter((x) => x !== t) : [...escolhidos, t];
    b.setAttribute("aria-pressed", !ja); atualizarBotao();
  });
  caixa.addEventListener("change", (e) => { const i = e.target.dataset.i; if (i !== undefined) { topicos[i].marcado = e.target.checked; atualizarBotao(); } });
  ver.onclick = () => { janela.close(); if (topicos.length) verMinuta(campo.value.trim(), marcados()); else if (consulta()) pesquisar(consulta()); else verParecidas(campo.value.trim()); };
  if (conferir) conferir.onclick = () => { janela.close(); verCitacoes?.(campo.value.trim(), citados); };
  $("abrirTrecho").onclick = () => abrir();
  // quem cola um parágrafo inteiro no campo da pesquisa também chega aqui
  $("q").addEventListener("paste", (e) => { const t = e.clipboardData?.getData("text") ?? ""; if (ehTrecho(t)) { e.preventDefault(); abrir(t); } });
  return abrir;
}
