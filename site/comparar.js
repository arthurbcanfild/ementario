// Comparação entre tribunais num tema: as contas saem do cubo do tema e o texto, da leitura. Puro, para poder testar.
import { num, esc, siglaBr, doTribunal } from "./formatar.js";
import { faixa, porCento, NOMES_QUEM } from "./pecas.js";
import { CONFIG, LUGAR, outroEstado } from "./config.js";

export const NOMES_TRIBUNAL = { STJ: "Superior Tribunal de Justiça", TJSC: "Tribunal de Justiça de Santa Catarina", STF: "Supremo Tribunal Federal", TST: "Tribunal Superior do Trabalho", TRT12: "Tribunal Regional do Trabalho da 12ª Região (Santa Catarina)", TSE: "Tribunal Superior Eleitoral", STM: "Superior Tribunal Militar", TRESC: "Tribunal Regional Eleitoral de Santa Catarina", OABSC: "Tribunal de Ética e Disciplina da OAB de Santa Catarina", TJDFT: "Tribunal de Justiça do Distrito Federal e dos Territórios", TJPR: "Tribunal de Justiça do Paraná", TJBA: "Tribunal de Justiça da Bahia", TJRR: "Tribunal de Justiça de Roraima", TJMS: "Tribunal de Justiça de Mato Grosso do Sul", TJMT: "Tribunal de Justiça de Mato Grosso", TJCE: "Tribunal de Justiça do Ceará", TJPE: "Tribunal de Justiça de Pernambuco", TJRO: "Tribunal de Justiça de Rondônia", TJRN: "Tribunal de Justiça do Rio Grande do Norte", TJES: "Tribunal de Justiça do Espírito Santo", TJPA: "Tribunal de Justiça do Pará", TJPI: "Tribunal de Justiça do Piauí", TJAC: "Tribunal de Justiça do Acre",
  TRF2: "Justiça Federal: RJ e ES", TRF4: "Justiça Federal: PR, SC e RS", TRF6: "Justiça Federal: MG" };
export const RELACAO = { igual: "Aplicam a mesma regra", parte: "Diferem em um ponto", diferente: "Decidem de forma diferente" };
// como outro estado se compara com o de base
export const RELACAO_ESTADO = { igual: "Mesma regra do", parte: "Difere em um ponto do", diferente: "Decide diferente do" };
// menos que isto não representa o tribunal: o quadro diz que é pouco em vez de mostrar percentual
export const MINIMO = 30;
const aceitos = (p) => (p.aceitou ?? 0) + (p.em_parte ?? 0);

export function porTribunal({ dim, cubo }) {
  const r = {};
  for (const [t, , a, x, k, , n] of cubo) {
    const d = (r[dim.tribunal[t]] ??= { total: 0, placar: {}, de: "9999", ate: "0", quem: {} }), ano = dim.ano[a], res = dim.resultado[x], q = dim.quem[k];
    d.total += n; d.placar[res] = (d.placar[res] ?? 0) + n; if (ano < d.de) d.de = ano; if (ano > d.ate) d.ate = ano;
    if (q) { const y = (d.quem[q] ??= { total: 0, placar: {} }); y.total += n; y.placar[res] = (y.placar[res] ?? 0) + n; }
  }
  return r;
}
// só compara quem recorreu quando os dois lados da conta têm casos que bastem
export const quemComparar = (contas) => { const l = Object.values(contas); return ["defesa", "mp", "autor", "reu"].filter((q) => l.length > 1 && l.every((d) => d.quem[q]?.total >= MINIMO)); };

// Duas folhas: juntas quando a regra é a mesma, uma fora do lugar quando há diferença, separadas quando divergem.
const DESENHO = { igual: [0, 0], parte: [0, 5], diferente: [0, 11] };
const desenho = (r) => (DESENHO[r] ? `<svg viewBox="0 0 34 16" width="34" height="16" aria-hidden="true"><rect x="0" y="0" width="22" height="6.500" fill="var(--r-aceitou)"/><rect x="${DESENHO[r][1]}" y="9" width="22" height="6.500" fill="var(--r-nc)"/></svg>` : "");

// STJ, o estado de base e os demais em ordem alfabética
const POSICAO = { STJ: 0, TSE: 0, TST: 0, [CONFIG.estado]: 1, TRESC: 1, TRT12: 1 };
export const emOrdem = (siglas) => [...siglas].sort((a, b) => (POSICAO[a] ?? 2) - (POSICAO[b] ?? 2) || (a < b ? -1 : 1));
// Sem escolha da pessoa, o STJ e o estado de base. Com um estado escolhido (`meu`), ele entra no lugar do de base, se o tema tiver.
export const padraoDe = (siglas, meu = "") => emOrdem(meu && siglas.includes(meu) ? siglas.filter((s) => s === meu || !s.startsWith("TJ")) : siglas.filter((s) => !outroEstado(s)));
// Os tribunais que entram nas contas, na comparação e na lista. Os de base e os já escolhidos são botões; os outros estados ficam numa lista pelo nome, que só abre quando a pessoa pede.
export function botoesTribunais(siglas, escolhidos) {
  if (siglas.length < 2) return "";
  const naLista = siglas.filter((s) => outroEstado(s) && !escolhidos.includes(s)), nome = (s) => LUGAR[s] ?? s;
  const botao = (s) => `<button type="button" data-comparar="${esc(s)}" aria-pressed="${escolhidos.includes(s)}" title="${esc(nome(s))}">${esc(siglaBr(s))}</button>`;
  const lista = naLista.sort((a, b) => nome(a).localeCompare(nome(b), "pt-BR")).map((s) => `<li><button type="button" data-comparar="${esc(s)}" aria-label="Comparar com ${esc(nome(s))}, ${esc(siglaBr(s))}">${esc(nome(s))} <small>${esc(siglaBr(s))}</small></button></li>`).join("");
  return `<div class="marcar" role="group" aria-label="Tribunais que aparecem nesta página"><span>Comparar</span>${emOrdem(siglas.filter((s) => !naLista.includes(s))).map(botao).join("")}${lista ? `<details class="mais-estados"><summary>Outro estado</summary><ul>${lista}</ul></details>` : ""}</div>`;
}

export function quadroTribunais(T, comCitas, escolhidos = padraoDe(T.dim.tribunal)) {
  const todas = porTribunal(T), ordem = emOrdem(Object.keys(todas)), estados = T.texto?.estados ?? {}, daBase = padraoDe(ordem);
  if (ordem.length < 2) return "";
  // os escolhidos abrem a página; os estados que ficaram de fora vão para uma lista guardada e não entram na comparação
  const siglas = ordem.filter((s) => escolhidos.includes(s)), outros = ordem.filter((s) => s.startsWith("TJ") && !siglas.includes(s)), contas = Object.fromEntries(siglas.map((s) => [s, todas[s]]));
  // o texto que compara o STJ com o estado de base só vale quando os dois estão na tela
  const X = T.texto?.tribunais, inteiro = daBase.length > 1 && daBase.every((s) => siglas.includes(s)), textoDe = (s) => estados[s]?.texto ?? X?.[s];
  const diferem = outros.filter((s) => ["parte", "diferente"].includes(estados[s]?.relacao)), marcar = botoesTribunais(ordem, siglas);
  const nome = (q) => T.nomes?.[q] ?? NOMES_QUEM[q];
  if (siglas.length < 2) return `<h2>Comparar tribunais</h2>${marcar}<p class="nota">Marque mais um tribunal para comparar.</p><div class="tribunais-lado">${siglas.map((s) => folha(s, quemComparar({ [s]: contas[s], _: contas[s] }))).join("")}</div>${dosOutros()}`;
  const poucos = siglas.filter((s) => contas[s].total < MINIMO), quem = poucos.length ? [] : quemComparar(contas);
  if (T.semComparacao && !X && siglas.join() === daBase.join()) return `<h2>${siglas.map(siglaBr).join(" e ")} lado a lado</h2>${marcar}<p>${esc(T.semComparacao)} Por isso não há comparação.</p>${dosOutros()}`;
  const varios = siglas.length > 2, superior = ["STJ", "TSE", "TST"].find((s) => siglas.includes(s));
  if (poucos.length && !siglas.some(textoDe) && !varios) return `<h2>${siglas.map(siglaBr).join(" e ")} lado a lado</h2>${marcar}<p>A base tem só ${poucos.map((s) => `${num(contas[s].total)} ${contas[s].total === 1 ? "acórdão" : "acórdãos"} ${doTribunal(s)}`).join(" e ")} neste assunto. É pouco para comparar.</p>${dosOutros()}`;
  function botao(s, c) { return `<button class="ler" type="button" data-tribunal="${esc(s)}">Ver os ${num(c.total)} acórdãos ${esc(doTribunal(s))}, de ${c.de} a ${c.ate}</button>`; }
  function dosOutros() { return outros.length ? `<details class="dobra outros-estados"><summary>${outros.length > 4 ? `Ver os outros ${outros.length} estados` : `Ver outros estados: ${outros.map(esc).join(", ")}`}${emQue()}</summary><div class="tribunais-linhas">${outros.map(linha).join("")}</div></details>` : ""; }
  // fechado, já diz em que o estado difere; com muitos, manda abrir, e cada linha diz o seu
  function emQue() { return diferem.length > 2 ? ` <small>${diferem.slice(0, -1).map(esc).join(", ")} e ${esc(diferem.at(-1))} diferem do ${CONFIG.estado}. Abra para ver em quê.</small>` : diferem.map((s) => ` <small>${relacaoDe(estados[s], `${esc(s)}: `)}</small>`).join(""); }
  function relacaoDe(e, antes = "") { const r = `${RELACAO_ESTADO[e.relacao]} ${CONFIG.estado}.`; return `<b>${antes}${antes ? r[0].toLowerCase() + r.slice(1) : r}</b>${e.comparacao ? ` ${esc(e.comparacao)}` : ""}`; }
  // três ou mais: uma linha por tribunal, que abre com o que ele decide
  function linha(s) {
    const e = estados[s], texto = textoDe(s), c = todas[s], q = quemComparar({ [s]: c, _: c });
    return `<details class="linha-tribunal"><summary><b>${esc(siglaBr(s))}</b><small>${esc(NOMES_TRIBUNAL[s] ?? "")}</small><span class="aceitou">${c.total < MINIMO ? "poucos casos" : `<b>${porCento(aceitos(c.placar), c.total)}</b> aceitos`}</span><span class="de">de ${num(c.total)}</span>${faixa(c.placar)}${e?.relacao ? `<span class="relacao">${relacaoDe(e)}</span>` : ""}</summary>
      <div>${oQueDecide(s)}${q.length ? porQuem(c, q, true) : ""}${botao(s, c)}</div></details>`;
  }
  function oQueDecide(s) { const e = estados[s], texto = textoDe(s); return `${texto ? `<p>${comCitas(texto)}</p>` : `<p class="nota">Ainda sem resumo deste tribunal. Os números são da base.</p>`}${e ? `<p class="nota">Leitura de ${num(e.lidos)} acórdãos ${esc(doTribunal(s))}.</p>` : ""}`; }
  function porQuem(c, quem, titulo) { return `${titulo ? `<p class="titulo-quem">Aceitos, por quem recorreu</p>` : ""}<ul class="porquem">${quem.map((q) => `<li><span>${esc(nome(q))}</span><b>${porCento(aceitos(c.quem[q].placar), c.quem[q].total)}</b><small>de ${num(c.quem[q].total)}</small></li>`).join("")}</ul>`; }
  function folha(s, quem) {
    const c = contas[s];
    return `<article class="tribunal"><h3>${esc(siglaBr(s))} <small>${esc(NOMES_TRIBUNAL[s] ?? "")}</small></h3>${X || estados[s] || outroEstado(s) ? oQueDecide(s) : ""}
      ${c.total < MINIMO ? `<p class="nota">Só ${num(c.total)} acórdãos na base.</p>` : `<div class="proporcao" aria-hidden="true"><i style="width:${100 * aceitos(c.placar) / c.total}%"></i></div><p class="conta"><b>${porCento(aceitos(c.placar), c.total)}</b> dos recursos ou pedidos aceitos, no todo ou em parte</p>${quem.length ? `<details class="por-parte"><summary>Quem recorreu?</summary>${porQuem(c, quem, true)}</details>` : ""}`}
      ${botao(s, c)}</article>`;
  }
  // o que já foi escrito sobre os que estão na tela: o STJ com o estado de base, ou o de base com outro estado
  function veredito() {
    const V = (r, texto, antes = "") => `<div class="sintese ${r === "igual" ? "acordo" : RELACAO[r] ? "divergencia" : ""}">${RELACAO[r] ? `<p class="veredito">${desenho(r)}<b>${antes}${esc(antes ? RELACAO[r].toLowerCase() : RELACAO[r])}</b></p>` : ""}${texto ? `<p>${esc(texto)}</p>` : ""}</div>`;
    if (X && inteiro) return V(X.relacao, X.comparacao, siglas.length > daBase.length ? `${daBase.map(siglaBr).join(" e ")}: ` : "");
    if (varios) return "";
    const e = siglas.includes(CONFIG.estado) && estados[siglas.find(outroEstado)]; if (e?.relacao) return V(e.relacao, e.comparacao);
    return siglas.every(textoDe) ? `<p class="nota">Ainda não há texto comparando ${siglas.map(siglaBr).join(" e ")}. Abaixo, o que cada um decide.</p>` : "";
  }
  return `<h2>${varios ? "O que cada tribunal decide" : `${siglas.map(siglaBr).join(" e ")} lado a lado`}</h2>
    ${marcar}${veredito()}
    ${varios ? `<div class="tribunais-linhas">${siglas.map(linha).join("")}</div>` : `<div class="tribunais-lado">${siglas.map((s) => folha(s, quem)).join("")}</div>`}${dosOutros()}
    <p class="nota">O percentual mostra o que aconteceu com os recursos, não qual tribunal é mais favorável${superior ? `: o ${superior} recebe casos do país inteiro e, em regra, não reexamina provas` : ""}.${siglas.includes("TRT12") && siglas.includes("TST") ? " No TRT-12, o resultado é o do recurso inteiro; no TST, só o deste assunto." : ""}${quem.length || varios ? " Por quem recorreu, valem só os casos em que a ementa deixa claro." : ""}</p>`;
}
