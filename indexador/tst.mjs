// A ementa do TST julga vários assuntos em sequência, cada um com título em caixa alta e conclusão própria
// ("INTERVALO INTRAJORNADA. ... Recurso de revista conhecido e provido."). Aqui se separa o que é do assunto do tema.
import { semAcento } from "../site/nucleo/texto.js";
import { quemCivel } from "../site/nucleo/quem.js";

const TITULO = /(?:^|(?<=[.\s–\-—:;)]))[^a-zà-ú]{14,}/g, letras = (s) => (s.match(/\p{L}/gu) ?? []).length;
// divisões do modelo de ementa do CNJ: não abrem outro assunto
const DIVISAO = /(?:\b[ivx]+[ .\-–)]+)?(?:caso em exame|questao em discussao|razoes de decidir|dispositivo e tese|tese de julgamento|dispositivos relevantes|jurisprudencia relevante)|\b[ivx]+[ .\-–)]+dispositivo\b/;
const RECURSO = /\b(?:agravos?|recursos?|embargos|apelos?)\b/;
// a palavra que fecha o julgamento: não conheceu, em parte, negou, deu
const FIM = /\b(?:(nao (?:se )?(?:conhec(?!\w* d[eo]s? conflito)|merec\w+ conhec)|nao conhecid)|((?:parcial(?:mente)? |em parte )(?:provi|(?:conhecid[oa]s?,? )?e,?(?: nessa parte,)? provi)|\bprovid[oa]s? (?:parcialmente|em parte)|parcial provimento)|(neg(?:a|ar|ado|ou|o)(?:-se|-lhe)?(?: se)?(?: lhe)? (?:seguimento|provimento)|(?:nao|e nao|des|im) ?provi(?:d|m)|desprovi|nao merec\w+ provimento|retratacao nao exercid|embargos (?:de declaracao |declaratorios )?(?:(?:de que se conhece|conhecidos)(?: e|,? mas)? )?(?:rejeitados|nao acolhidos))|(provid[oa]s?\b|d(?:a|ar|ado|ou|eu)(?:-se|-lhe)?(?: se)?(?: lhe)? (?:integral )?provimento))/g;
// "prejudicado o exame da transcendência" é jeito de negar, não de deixar sem julgar
const NAO_JULGOU = /(?<!transcendencia[ .:–-]{1,4})(?:analise|exame) prejudicad|prejudicad[oa]s? [oa]s? (?:analise|exame)(?! d[aeo]s? (?:\w+ d[aeo] )?transcendencia)|nao se analisa/;
// "RECURSOS DE REVISTA DO RECLAMANTE E DA RECLAMADA. ANÁLISE CONJUNTA"
const DOS_DOIS = /\b(?:agravos|recursos|embargos)\b[^.;:]{0,60}? d[oa]s? [^.;:]{3,60}? e d[oa]s? |analise conjunta/;
const conclusoes = (t) => [...t.matchAll(FIM)].map((f) => (f[1] ? "nao_conheceu" : f[2] ? "em_parte" : f[3] ? "negou" : "aceitou"));

export function secoes(ementa) {
  const t = semAcento(ementa), l = [];
  for (const m of ementa.matchAll(TITULO)) {
    const s = t.slice(m.index, m.index + m[0].length), corte = s.search(DIVISAO), titulo = corte < 0 ? s : s.slice(0, corte);
    if (letras(titulo) < 12) continue;
    // "NORMA COLETIVA (1º.1.2020 a 31.12.2021)": uma palavrinha minúscula não acaba o título
    const p = l.at(-1), meio = p ? t.slice(p.de + p.titulo.length, m.index) : "";
    if (p && /^\s*[a-z]{1,3}\s*$/.test(meio)) p.titulo += meio + titulo; else l.push({ de: m.index, titulo });
  }
  if (!l.length || l[0].de > 0) l.unshift({ de: 0, titulo: l.length ? "" : t });
  return l.map((s, i) => ({ ...s, ate: l[i + 1]?.de ?? t.length }));
}

// noTitulo e foraDoTitulo: as regras do tema. Devolve null se nenhum título da ementa é do assunto.
// texto: só os trechos do assunto; resultado: o do assunto (null se a ementa não diz); quem: de quem é o recurso que o trouxe.
export function doAssunto(classe, ementa, noTitulo, foraDoTitulo, partes) {
  const S = secoes(ementa), t = semAcento(ementa), meus = S.map((s, i) => i).filter((i) => noTitulo.test(S[i].titulo) && !foraDoTitulo?.test(S[i].titulo));
  if (!meus.length) return null;
  let resultado = null;
  for (const i of meus) {
    const corpo = t.slice(S[i].de + S[i].titulo.length, S[i].ate), disp = corpo.search(/\biv[ .\-–]+dispositivo|\bdispositivo(?: e tese)?\b[ .:]/);
    // sem conclusão no próprio trecho, vale a próxima: assuntos em seguida podem ter uma só. Assunto que ficou prejudicado não tem nenhuma.
    const r = (disp >= 0 ? conclusoes(corpo.slice(disp))[0] : null) ?? conclusoes(corpo).at(-1) ?? (NAO_JULGOU.test(S[i].titulo + corpo) ? null : conclusoes(t.slice(S[i].ate, S[i].ate + 8000))[0]);
    if (r) resultado = r;   // aberto o caminho pelo agravo, o último é o do recurso de revista
  }
  const fim = meus.at(-1), dono = S.slice(0, fim + 1).findLast((s) => RECURSO.test(s.titulo));
  // o caso voltou para a turma rever o que já tinha decidido, e ela manteve
  if (/retratacao nao exercid/.test(meus.map((i) => S[i].titulo).join(" ") + (dono?.titulo ?? ""))) resultado = "negou";
  const trechos = []; let antes = -1;
  for (const i of meus) { const r = S.slice(0, i + 1).findLastIndex((s) => RECURSO.test(s.titulo)); if (r >= 0 && r !== i && r !== antes) trechos.push(ementa.slice(S[r].de, S[r].de + S[r].titulo.length).trim()); antes = r; trechos.push(ementa.slice(S[i].de, S[i].ate).trim()); }
  return { texto: trechos.join(" [...] "), resultado, quem: dono && !DOS_DOIS.test(dono.titulo) ? quemCivel(classe, dono.titulo, partes) : null };
}
