// Comparação entre tribunais num tema: as contas saem do cubo do tema e o texto, da leitura. Puro, para poder testar.
import { num, esc } from "./formatar.js";
import { faixa, porCento, NOMES_QUEM } from "./pecas.js";
import { CONFIG, outroEstado } from "./config.js";

export const NOMES_TRIBUNAL = { STJ: "Superior Tribunal de Justiça", TJSC: "Tribunal de Justiça de Santa Catarina", STF: "Supremo Tribunal Federal", TST: "Tribunal Superior do Trabalho", TJDFT: "Tribunal de Justiça do Distrito Federal e dos Territórios", TJPR: "Tribunal de Justiça do Paraná",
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

export function quadroTribunais(T, comCitas) {
  const todas = porTribunal(T), ordem = Object.keys(todas).sort((a, b) => (a === "STJ" ? -1 : b === "STJ" ? 1 : a < b ? -1 : 1)), X = T.texto?.tribunais;
  // o STJ e o estado de base abrem a página; os outros estados ficam guardados e não entram na comparação
  const siglas = ordem.filter((s) => !outroEstado(s)), outros = ordem.filter(outroEstado), contas = Object.fromEntries(siglas.map((s) => [s, todas[s]]));
  const diferem = outros.filter((s) => ["parte", "diferente"].includes(T.texto?.estados?.[s]?.relacao));
  if (siglas.length < 2) return outros.length ? `<h2>Tribunais</h2>${dosOutros()}` : "";
  const poucos = siglas.filter((s) => contas[s].total < MINIMO), quem = poucos.length ? [] : quemComparar(contas), nome = (q) => T.nomes?.[q] ?? NOMES_QUEM[q];
  if (T.semComparacao && !X) return `<h2>${siglas.join(" e ")} lado a lado</h2><p>${esc(T.semComparacao)} Por isso não há comparação.</p>${dosOutros()}`;
  const varios = siglas.length > 2;
  if (poucos.length && !X && !varios) return `<h2>${siglas.join(" e ")} lado a lado</h2><p>A base tem só ${poucos.map((s) => `${num(contas[s].total)} ${contas[s].total === 1 ? "acórdão" : "acórdãos"} do ${s}`).join(" e ")} neste assunto. É pouco para comparar.</p>${dosOutros()}`;
  function botao(s, c) { return `<button class="ler" type="button" data-tribunal="${esc(s)}">Ver os ${num(c.total)} acórdãos do ${esc(s)}, de ${c.de} a ${c.ate}</button>`; }
  function dosOutros() { return outros.length ? `<details class="dobra outros-estados"><summary>Ver outros estados: ${outros.map(esc).join(", ")}${emQue()}</summary><div class="tribunais-linhas">${outros.map(linha).join("")}</div></details>` : ""; }
  // fechado, já diz em que o estado difere; com muitos, manda abrir, e cada linha diz o seu
  function emQue() { return diferem.length > 2 ? ` <small>${diferem.slice(0, -1).map(esc).join(", ")} e ${esc(diferem.at(-1))} diferem do ${CONFIG.estado}. Abra para ver em quê.</small>` : diferem.map((s) => ` <small>${relacaoDe(T.texto.estados[s], `${esc(s)}: `)}</small>`).join(""); }
  function relacaoDe(e, antes = "") { const r = `${RELACAO_ESTADO[e.relacao]} ${CONFIG.estado}.`; return `<b>${antes}${antes ? r[0].toLowerCase() + r.slice(1) : r}</b>${e.comparacao ? ` ${esc(e.comparacao)}` : ""}`; }
  // três ou mais: uma linha por tribunal, que abre com o que ele decide
  function linha(s) {
    const e = T.texto?.estados?.[s], texto = e?.texto ?? X?.[s], c = todas[s], q = quemComparar({ [s]: c, _: c });
    return `<details class="linha-tribunal"><summary><b>${esc(s)}</b><small>${esc(NOMES_TRIBUNAL[s] ?? "")}</small><span class="aceitou">${c.total < MINIMO ? "poucos casos" : `<b>${porCento(aceitos(c.placar), c.total)}</b> aceitos`}</span><span class="de">de ${num(c.total)}</span>${faixa(c.placar)}${e?.relacao ? `<span class="relacao">${relacaoDe(e)}</span>` : ""}</summary>
      <div>${texto ? `<p>${comCitas(texto)}</p>` : `<p class="nota">Ainda sem resumo deste tribunal. Os números são da base.</p>`}${e ? `<p class="nota">Leitura de ${num(e.lidos)} acórdãos do ${esc(s)}.</p>` : ""}${q.length ? porQuem(c, q, true) : ""}${botao(s, c)}</div></details>`;
  }
  function porQuem(c, quem, titulo) { return `${titulo ? `<p class="titulo-quem">Aceitos, por quem recorreu</p>` : ""}<ul class="porquem">${quem.map((q) => `<li><span>${esc(nome(q))}</span><b>${porCento(aceitos(c.quem[q].placar), c.quem[q].total)}</b><small>de ${num(c.quem[q].total)}</small></li>`).join("")}</ul>`; }
  const folha = (s) => {
    const c = contas[s];
    return `<article class="tribunal"><h3>${esc(s)} <small>${esc(NOMES_TRIBUNAL[s] ?? "")}</small></h3>${X?.[s] ? `<p>${comCitas(X[s])}</p>` : ""}
      ${c.total < MINIMO ? `<p class="nota">Só ${num(c.total)} acórdãos na base.</p>` : `${faixa(c.placar)}<p class="conta"><b>${porCento(aceitos(c.placar), c.total)}</b> dos recursos ou pedidos aceitos, no todo ou em parte</p>${quem.length ? porQuem(c, quem) : ""}`}
      ${botao(s, c)}</article>`;
  };
  return `<h2>${varios ? "O que cada tribunal decide" : `${siglas.join(" e ")} lado a lado`}</h2>
    ${X ? `${RELACAO[X.relacao] ? `<p class="veredito">${desenho(X.relacao)}<b>${esc(RELACAO[X.relacao])}</b></p>` : ""}<p>${esc(X.comparacao)}</p>` : ""}
    ${varios ? `<div class="tribunais-linhas">${siglas.map(linha).join("")}</div>` : `<div class="tribunais-lado">${siglas.map(folha).join("")}</div>`}${dosOutros()}
    <p class="nota">O percentual mostra o que aconteceu com os recursos, não qual tribunal é mais favorável: o STJ recebe casos do país inteiro e, em regra, não reexamina provas.${quem.length || varios ? " Por quem recorreu, valem só os casos em que a ementa deixa claro." : ""}</p>`;
}
