// Resumo de um tema em HTML. Puro: a página usa ao abrir, e a montagem deixa o mesmo texto já escrito em cada página, para os buscadores lerem.
import { outroEstado } from "./config.js";
import { num, dataBr, esc, processoBr } from "./formatar.js";

const CITAS = /\s*((?:\[[A-Z0-9]+-[\w-]+\]\s*)+)/g;
// "R$ 5.000,00" não pode quebrar entre o cifrão e o número
export const escRS = (s) => esc(s).replace(/R\$ (?=\d)/g, "R$\u00a0");
// Sem escolher tribunal, valem o STJ e o estado de base; os outros estados entram quando escolhidos.
export const principaisDe = (T) => T.dim.tribunal.filter((t) => !outroEstado(t));
export function citasDe(T) {
  // no meio da frase, o número único (20 algarismos) atrapalha a leitura: fica só na ementa, que abre ao toque
  // com vários tribunais, "Apelação Cível" não diz de onde veio: entra a sigla
  const porId = new Map(T.docs.map((d) => [d.uid, d])), varios = principaisDe(T).length > 2;
  const curto = (d) => (varios && / \d{7}-[\d.]+$/.test(d.processo) ? d.tribunal : d.processo.replace(/ \d{7}-[\d.]+$/, ""));
  const cita = (id, curta) => { const d = porId.get(id); return d ? `<a class="cita" data-uid="${esc(id)}" href="${esc(d.link)}" target="_blank" rel="noopener">${esc(processoBr(curta ? curto(d) : d.processo))}, <span>${dataBr(d.julgado)}</span></a>` : ""; };
  const comCitas = (t) => escRS(t).replace(CITAS, (_, g) => { const l = [...g.matchAll(/\[([^\]]+)\]/g)].map((m) => cita(m[1], true)).filter(Boolean); return l.length ? ` (${l.join("; ")})` : ""; }).replace(/\)(?=[A-ZÀ-Úa-zà-ú])/g, ") ");
  return { cita, comCitas };
}
export function resumoDoTema(T) {
  const R = T.texto, { comCitas } = citasDe(T);
  if (!R) return `<h2>Resumo</h2><p>Este tema ainda não tem resumo. Os números e os acórdãos abaixo já estão prontos.</p>`;
  return `<h2>Resumo</h2>
    <p class="leitura">Leitura de ${num(R.lidos)} acórdãos${R.de?.length ? ` do ${R.de.map(esc).join(", do ").replace(/, (do [^,]+)$/, " e $1")}` : ""} em ${dataBr(R.feito)}. Toque em uma citação para ver a ementa e o link oficial.</p>
    ${T.mudou.length ? `<p class="aviso"><b>Novidade depois deste resumo:</b> ${esc(T.mudou.join("; "))}. O texto abaixo ainda não considera isso.</p>` : ""}
    ${T.leis?.length ? `<div class="aviso atencao">${T.leis.map((l, i) => `<p>${l.desde === T.leis[i - 1]?.desde ? "" : `<b>A ${/^Lei/.test(l.nome) ? "lei" : "regra"} mudou em ${dataBr(l.desde)}.</b> `}${escRS(l.texto)} <a href="${esc(l.link)}" target="_blank" rel="noopener">${/STF/.test(l.nome) ? "Ler a notícia do STF" : `Ler ${/^Decreto/.test(l.nome) ? "o" : "a"} ${esc(l.nome)}`}</a></p>`).join("")}</div>` : ""}
    <h3 class="principal">${esc(T.pergunta)}</h3><p class="frase">${escRS(R.frase)}</p>${R.conclusivo ? "" : `<p>Os acórdãos lidos não permitem uma conclusão única.</p>`}
    ${R.pontos.map((p) => `<h3>${escRS(p.titulo)}</h3><p>${comCitas(p.texto)}</p>`).join("")}`;
}
