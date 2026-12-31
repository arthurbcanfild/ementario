// Resumo de um tema em HTML. Puro: a página usa ao abrir, e a montagem deixa o mesmo texto já escrito em cada página, para os buscadores lerem.
import { outroEstado } from "./config.js";
import { num, dataBr, esc, processoBr, siglaBr, doTribunal } from "./formatar.js";

const CITAS = /\s*((?:\[[A-Z0-9]+-[\w-]+\]\s*)+)/g;
// "R$ 5.000,00" não pode quebrar entre o cifrão e o número
export const escRS = (s) => esc(s).replace(/R\$ (?=\d)/g, "R$\u00a0");
// Sem escolher tribunal, valem o STJ e o estado de base; os outros estados entram quando escolhidos.
export const principaisDe = (T) => T.dim.tribunal.filter((t) => !outroEstado(t));
export function citasDe(T) {
  // no meio da frase, o número único (20 algarismos) atrapalha a leitura: fica só na ementa, que abre ao toque
  // no lugar dele entra a sigla: "TJSC, 24/10/2024" diz de onde veio e é mais curto que "Agravo de Execução Penal, 24/10/2024"
  const porId = new Map(T.docs.map((d) => [d.uid, d]));
  const curto = (d) => (/ \d{7}-[\d.]+$/.test(d.processo) ? siglaBr(d.tribunal) : d.processo);
  const cita = (id, curta) => { const d = porId.get(id); return d ? `<a class="cita" data-uid="${esc(id)}" href="${esc(d.link)}" target="_blank" rel="noopener">${esc(processoBr(curta ? curto(d) : d.processo))}, <span>${dataBr(d.julgado)}</span></a>` : ""; };
  const comCitas = (t) => escRS(t).replace(CITAS, (_, g) => { const l = [...g.matchAll(/\[([^\]]+)\]/g)].map((m) => cita(m[1], true)).filter(Boolean); return l.length ? ` (${l.join("; ")})` : ""; }).replace(/\)(?=[A-ZÀ-Úa-zà-ú])/g, ") ");
  return { cita, comCitas };
}
// Cada tópico abre ao toque: aberto, o resumo sozinho dava cinco telas de celular. Os tópicos também começam fechados no computador.
export function resumoDoTema(T) {
  const R = T.texto, { comCitas } = citasDe(T);
  if (!R) return `<h2>Resumo</h2><p>Este tema ainda não tem resumo. Consulte as abas Números e Acórdãos.</p>`;
  return `<h2>Resumo</h2>
    ${T.mudou.length ? `<p class="aviso"><b>Novidade depois deste resumo:</b> ${esc(T.mudou.join("; "))}. O texto abaixo ainda não considera isso.</p>` : ""}
    ${T.leis?.length ? `<div class="aviso atencao">${T.leis.map((l, i) => `<p>${l.desde === T.leis[i - 1]?.desde ? "" : `<b>A ${/^Lei/.test(l.nome) ? "lei" : "regra"} mudou em ${dataBr(l.desde)}.</b> `}${escRS(l.texto)} <a href="${esc(l.link)}" target="_blank" rel="noopener">${/STF/.test(l.nome) ? "Ler a notícia do STF" : `Ler ${/^Decreto/.test(l.nome) ? "o" : "a"} ${esc(l.nome)}`}</a></p>`).join("")}</div>` : ""}
    <h3 class="principal">${esc(T.pergunta)}</h3><p class="frase">${escRS(R.frase)}</p>${R.conclusivo ? "" : `<p>Os acórdãos lidos não permitem uma conclusão única.</p>`}
    <p class="leitura">Leitura de ${num(R.lidos)} acórdãos${R.de?.length ? ` ${R.de.map((s) => esc(doTribunal(s))).join(", ").replace(/, (d[oa] [^,]+)$/, " e $1")}` : ""} em ${dataBr(R.feito)}. Abra uma citação para conferir a ementa e a fonte oficial.</p>
    ${R.pontos.length > 1 ? `<button class="botao texto" type="button" id="abrirPontos">Abrir todos os tópicos</button>` : ""}
    ${R.pontos.map((p) => `<details class="ponto"><summary><h3>${escRS(p.titulo)}</h3></summary><p>${comCitas(p.texto)}</p></details>`).join("")}`;
}
