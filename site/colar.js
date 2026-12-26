// Janela "Pesquisar por um trecho": a pessoa cola um parágrafo e escolhe os assuntos encontrados nele.
// O texto colado fica só nesta janela: não é enviado, não entra no endereço e some ao sair da página.
import { prepararAssuntos, assuntosDoTrecho, temasDoTrecho } from "./trecho.js";
import { $ } from "./pecas.js";
import { esc, num } from "./formatar.js";

const LONGO = 160; // letras: acima disso, o que foi colado na pesquisa é um trecho, e não um assunto
export const ehTrecho = (t) => t.length > LONGO;

export function ligarTrecho({ carregar, temas, contar, pesquisar }) {
  const janela = $("folhaTrecho"), campo = $("trecho"), caixa = $("achadosTrecho"), ver = $("verTrecho");
  let por = null, achados = [], escolhidos = [], vez = 0, espera;
  const consulta = () => escolhidos.join(" ");
  async function atualizarBotao() {
    const n = ++vez, q = consulta(); ver.disabled = !q; ver.textContent = q ? "Ver os acórdãos" : "Escolha um assunto"; if (!q) return;
    try { const total = await contar(q); if (n !== vez) return; ver.disabled = !total; ver.textContent = total ? `Ver ${num(total)} ${total === 1 ? "acórdão" : "acórdãos"}` : "Nenhum com tudo isso"; } catch { /* sem a conta, o botão continua valendo */ }
  }
  function desenhar() {
    const texto = campo.value.trim();
    achados = por && texto ? assuntosDoTrecho(texto, por) : []; escolhidos = escolhidos.filter((x) => achados.some((a) => a.texto === x));
    const prontos = achados.length ? temasDoTrecho(texto, temas(), por) : [];
    caixa.innerHTML = !texto ? "" : !achados.length ? `<p class="nota">Nenhum assunto reconhecido. Cole um parágrafo com os fatos, os pedidos ou os fundamentos.</p>` :
      `<h3>Assuntos no seu trecho</h3><p class="nota">Toque nos que quer pesquisar. Com dois ou mais, aparecem primeiro os acórdãos que tratam de todos.</p>
      <div class="assuntos">${achados.map((a) => `<button type="button" data-t="${esc(a.texto)}" aria-pressed="${escolhidos.includes(a.texto)}">${esc(a.texto)}</button>`).join("")}</div>` +
      prontos.map((t) => `<a class="tema-pronto" data-area="${esc(t.area)}" href="tema.html?t=${esc(t.slug)}"><b>${esc(t.titulo)}</b>Tema pronto, com resumo e decisões dos dois lados</a>`).join("");
    atualizarBotao();
  }
  async function abrir(texto) {
    if (typeof texto === "string") { campo.value = texto; escolhidos = []; }
    if (!janela.open) janela.showModal();
    campo.focus();
    try { por ??= prepararAssuntos(await carregar()); desenhar(); } catch { caixa.innerHTML = `<p class="nota">Não carregou a lista de assuntos. Feche e tente de novo.</p>`; }
  }
  campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(desenhar, 200); });
  caixa.addEventListener("click", (e) => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    const t = b.dataset.t, ja = escolhidos.includes(t); escolhidos = ja ? escolhidos.filter((x) => x !== t) : [...escolhidos, t];
    b.setAttribute("aria-pressed", !ja); atualizarBotao();
  });
  ver.onclick = () => { janela.close(); pesquisar(consulta()); };
  $("abrirTrecho").onclick = () => abrir();
  // quem cola um parágrafo inteiro no campo da pesquisa também chega aqui
  $("q").addEventListener("paste", (e) => { const t = e.clipboardData?.getData("text") ?? ""; if (ehTrecho(t)) { e.preventDefault(); abrir(t); } });
  return abrir;
}
