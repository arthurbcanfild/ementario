// Sugestões enquanto a pessoa digita: temas prontos e expressões jurídicas conhecidas. Tudo no navegador, nada é enviado.
import { semAcento, radical, tokens, VAZIAS } from "./nucleo/texto.js";
import { FALA } from "./nucleo/busca.js";
import { GRUPOS } from "./nucleo/sinonimos.js";
import { DIPLOMAS, sugerirLegislacao, interpretarConsultaLegislacao } from "./nucleo/legislacao.js";
import { esc, num, paginaTema } from "./formatar.js";
import { ranquearTemas, temasPorNome, consultaTematica, siglaGenerica } from "./pesquisa-inteligente.js";

// Busca apenas os diplomas que o índice já reconhece. Não confunde siglas exatas
// (CP x CPP) nem as versões históricas dos códigos.
const normalLei = (s) => semAcento(String(s ?? "")).replace(/(\d)\.(?=\d)/g, "$1").replace(/[^a-z0-9]+/g, " ").trim();
export const rotuloDiploma = d => d.nome === d.sigla ? d.nome : d.sigla + " — " + d.nome;
function nomesDiploma(d) {
    const numero = d.numeroLei ?? d.numeroLC ?? d.numeroDL;
    const ano = d.ano ? String(d.ano) : "";
    const nomes = [d.codigo, d.sigla, d.nome, d.lei, rotuloDiploma(d), ...(d.aliases ?? []), numero,
      numero && ano ? numero + "/" + ano : "", numero && ano ? numero + "/" + ano.slice(-2) : "",
      numero && ano ? "lei " + numero + "/" + ano.slice(-2) : ""].map(normalLei).filter(Boolean);
    return nomes;
}
export function diplomaExato(texto, diplomas = DIPLOMAS) {
  const q = normalLei(texto);
  if (!q) return null;
  const exatos = diplomas.filter(d => nomesDiploma(d).includes(q));
  return exatos.length === 1 ? exatos[0] : null;
}
export function buscarDiplomas(texto, diplomas = DIPLOMAS) {
  const q = normalLei(texto), termos = q.split(" ").filter(Boolean);
  return diplomas.flatMap(d => {
    const nomes = nomesDiploma(d);
    const conjunto = nomes.join(" ");
    const pontos = !q ? 1 : nomes.includes(q) ? 4 : nomes.some(n => n.startsWith(q)) ? 3 :
      termos.every(t => conjunto.includes(t)) ? 2 : 0;
    return pontos ? [{ d, pontos }] : [];
  }).sort((a,b) => b.pontos - a.pontos || Number(!!a.d.revogada) - Number(!!b.d.revogada) || a.d.nome.localeCompare(b.d.nome, "pt-BR")).map(x => x.d);
}

const palavras = (t) => semAcento(t).split(/[^a-z0-9]+/).filter(Boolean);
const TERMOS = [...new Set(GRUPOS.flat().map((x) => x.trim()).filter((x) => x.includes(" ") || x.length > 8))].map((t) => [t, palavras(t)]);
// cada palavra escrita precisa abrir alguma palavra do alvo
const casa = (escritas, alvo) => escritas.length > 0 && escritas.every((x) => alvo.some((y) => y.startsWith(x)));

export function sugerir(texto, temas, catalogoLeg = null) {
  // O formulário encaminha textos longos ao leitor de minutas.
  if (texto.length > 160) return { temas: [], termos: [] };
  const ps = palavras(texto).filter((x) => !VAZIAS.has(x));
  const legislacao = sugerirLegislacao(texto, catalogoLeg, 3);
  if (ps.join("").length < 3) return { temas: [], termos: [], ...(legislacao.length ? { legislacao } : {}) };
  const ranqueados=ranquearTemas(texto, temas, true).map(x=>x.tema);
  const outros=temas.filter(t=>!ranqueados.includes(t) && (siglaGenerica(texto) ? palavras(`${t.titulo} ${t.pergunta} ${t.pesquisa ?? ""} ${t.busca ?? ""}`).includes(ps[0]) : casa(ps,palavras(`${t.titulo} ${t.pergunta} ${t.pesquisa ?? ""} ${t.area} ${t.busca ?? ""}`))));
  return {
    temas: [...ranqueados,...outros].slice(0,3),
    termos: TERMOS.filter(([, alvo]) => casa(ps, alvo)).map(([t]) => t).filter((t) => semAcento(t) !== semAcento(texto.trim())).sort((a, b) => a.length - b.length).slice(0, 4),
    ...(legislacao.length ? { legislacao } : {}),
  };
}
// Filtro da página de Temas: por área e pelo que a pessoa digita. Acha pelo título, pela pergunta, pelos recortes e por outros nomes do assunto.
// `estado`: o que a pessoa escolheu no lugar do de base; aí a diferença é dele com o de base
export const difere = (t, estado = "") => ["parte", "diferente"].includes(estado ? t.estados?.[estado] : t.relacao);
export function filtrarTemas(temas, { texto = "", dif = false, estado = "" } = {}) {
  const ps = palavras(texto).filter((x) => !VAZIAS.has(x)).map((x) => (x.length > 4 ? x.replace(/s$/, "") : x));
  const exatos = temasPorNome(texto, temas);
  return temas.filter((t) => (!dif || difere(t, estado)) && (!ps.length || exatos.includes(t) || casa(ps, palavras(`${t.titulo} ${t.pergunta} ${t.pesquisa ?? ""} ${t.area} ${t.busca ?? ""}`))));
}
// Tema pronto sobre o que foi pesquisado, se houver. Todas as palavras precisam estar no tema; uma palavra só serve se apontar para um tema único.
export const temaDaPesquisa = (q, temas) => {
  if (!consultaTematica(q) || siglaGenerica(q)) return null;
  const exatos = temasPorNome(q, temas);
  if (exatos.length) return exatos.length === 1 ? exatos[0] : null;
  const ps = palavras(q).filter((x) => !VAZIAS.has(x)).map((x) => x.slice(0, 7)); if (ps.join("").length < 5) return null;
  const l = temas.filter((t) => casa(ps, palavras(`${t.titulo} ${t.pesquisa ?? ""}`)));
  if (ps.length === 1) return l.length === 1 ? l[0] : null;
  if (l.length > 2) return null; // não aponta um tema para uma expressão vaga.
  const titulos = l.filter(t => casa(ps, palavras(t.titulo)));
  if (titulos.length === 1) return titulos[0];
  return l.length === 1 ? l[0] : l.length ? null : temaDaFrase(q, temas);
};
// "meu voo atrasou, quero indenização": frase do dia a dia, com palavras a mais. A palavra rara no conjunto dos temas pesa mais
// que a comum, e só vale o tema que cobre a maior parte da frase, com ao menos duas palavras e folga sobre o segundo.
// Se a palavra que ficou de fora dá nome a outro tema ("ICMS energia elétrica"), não serve.
const raiz = (x) => x.slice(0, 5);
function temaDaFrase(q, temas) {
  const ps = [...new Set(palavras(q).filter((x) => x.length > 2 && !VAZIAS.has(x) && !FALA.has(radical(x))).map(raiz))]; if (ps.length < 2) return null;
  const alvos = temas.map((t) => [new Set(palavras(`${t.titulo} ${t.pesquisa ?? ""}`).map(raiz)), new Set(palavras(`${t.pergunta} ${t.busca ?? ""}`).map(raiz))]);
  const peso = new Map(ps.map((p) => [p, Math.log(1 + temas.length / (1 + alvos.filter(([a, b]) => a.has(p) || b.has(p)).length))])), tudo = ps.reduce((s, p) => s + peso.get(p), 0);
  const notas = temas.map((t, i) => { const [a, b] = alvos[i], achou = ps.filter((p) => a.has(p) || b.has(p)); return { t, n: achou.length, titulo: achou.some((p) => a.has(p)), fora: ps.some((p) => !achou.includes(p) && alvos.some(([x]) => x.has(p))), nota: achou.reduce((s, p) => s + peso.get(p) * (a.has(p) ? 1 : 0.8), 0) / tudo }; })
    .filter((x) => x.n > 1 && x.titulo && !x.fora).sort((x, y) => y.nota - x.nota);
  return notas[0]?.nota >= 0.6 && notas[0].nota - (notas[1]?.nota ?? 0) >= 0.08 ? notas[0].t : null;
}

// Súmula ou tese já fixada que fala de tudo o que foi pesquisado, contando os sinônimos. Pesquisa vaga serve a muitas: aí não mostra nenhuma.
export function tesesDaPesquisa(grupos, teses) {
  const gs = grupos.filter((g) => !g.citacao); if (gs.length !== grupos.length || !gs.length || new Set(gs.flatMap((g) => g.alts[0].ts)).size < 2) return [];
  const l = teses.filter((x) => { const ts = new Set((x.ts ??= tokens(x.texto).map((k) => k.t))); return gs.every((g) => g.alts.some((a) => a.ts.every((t) => ts.has(t)))); });
  return l.length <= 2 ? l : [];
}

// Palavra que não existe na base: procura uma parecida entre as dos assuntos conhecidos. Uma letra de diferença, ou duas nas palavras longas.
export function corrigir(palavra, conhecidas) {
  const p = semAcento(palavra), max = p.length > 7 ? 2 : 1; if (p.length < 4 || /\d/.test(p)) return "";
  let melhor = "", nota = 99;
  for (const [c, n] of conhecidas) { const s = semAcento(c); if (Math.abs(s.length - p.length) > max || s === p) continue; const d = distancia(p, s, max); if (d <= max && d - Math.min(n, 1e6) / 1e7 < nota) { nota = d - Math.min(n, 1e6) / 1e7; melhor = c; } }
  return melhor;
}
function distancia(a, b, max) { // letras trocadas, a mais, a menos ou invertidas
  let ante = [], linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i]; for (let j = 1; j <= b.length; j++) { nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nova[j] = Math.min(nova[j], ante[j - 2] + 1); }
    if (Math.min(...nova) > max) return 99; ante = linha; linha = nova;
  }
  return linha[b.length];
}
// lista de assuntos ([texto, vezes]) e termos jurídicos -> palavras com o número de vezes
export function palavrasConhecidas(assuntos) {
  const m = new Map(); for (const [t, n] of [...assuntos, ...TERMOS.map(([t]) => [t, 1])]) for (const p of t.toLowerCase().split(/[^\p{L}]+/u)) if (p.length > 3) m.set(p, (m.get(p) ?? 0) + n);
  return m;
}

// Assunto da Justiça do Trabalho: quem julga é o TST, que não abre sozinho na pesquisa.
const TRABALHO = /\b(?:horas? extras?|clt|demissao|demitid[oa]s?|reclama(?:nte|da|cao trabalhista)|verbas? rescisori\w*|vinculo (?:de emprego|empregaticio)|justa causa|aviso previo|adicional (?:de insalubridade|noturno|de periculosidade)|insalubridade|intervalo intrajornada|jornada de trabalho|equiparacao salarial|acumulo de funcao|terceirizacao|rescisao indireta|estabilidade (?:da )?gestante|banco de horas|13o? salario|assedio moral no trabalho|empregad[oa]s?|empregador\w*)\b/;
export const assuntoDeTrabalho = (q) => TRABALHO.test(semAcento(q).replace(/\s+/g, " "));

// O mesmo para a Justiça Eleitoral.
const ELEITORAL = /\b(?:eleitora(?:l|is)|propaganda (?:eleitoral|antecipada)|(?:registro|registros) de candidatura|inelegib\w+|cota de genero|captacao ilicita de sufragio|compra de votos?|conduta vedada|abuso de poder (?:politico|economico)|contas de campanha|prestacao de contas (?:de campanha|eleitora\w+|partidaria)|filiacao partidaria|fundo partidario|desincompatibilizacao|domicilio eleitoral|ficha limpa|aije|aime|quitacao eleitoral|candidat[oa]s? a (?:vereador|prefeit|deputad|governador|senador)\w*)/;
export const assuntoEleitoral = (q) => ELEITORAL.test(semAcento(q).replace(/\s+/g, " "));

export function destinoLegislativo(texto, id) {
  const { refs } = interpretarConsultaLegislacao(texto);
  // Uma referência já interpretada mantém também o assunto, os operadores e os demais artigos.
  return refs.some(r => r.id === id) ? { q: texto.trim() } : { leg: id };
}
export function ligarSugestoes(campo, caixa, temas, pesquisar, { catalogoLeg = () => null, aoEscolherLeg = null } = {}) {
  let opcoes = [], n = -1;
  const fechar = () => { caixa.hidden = true; n = -1; campo.setAttribute("aria-expanded", "false"); campo.removeAttribute("aria-activedescendant"); };
  const marcar = (i) => {
    n = i; opcoes.forEach((o, j) => o.setAttribute("aria-selected", j === n));
    if (n >= 0) { campo.setAttribute("aria-activedescendant", opcoes[n].id); opcoes[n].scrollIntoView({ block: "nearest" }); } else campo.removeAttribute("aria-activedescendant");
  };
  const abrir = () => {
    const s = sugerir(campo.value, temas(), catalogoLeg());
    const legs = s.legislacao ?? [];
    if (!s.temas.length && !s.termos.length && !legs.length) return fechar();
    let i = 0;
    caixa.innerHTML =
      legs.map((l) => `<a role="option" id="sug${i++}" class="sug-leg" href="?${esc(new URLSearchParams(destinoLegislativo(campo.value, l.id)).toString())}" data-leg="${esc(l.id)}"><b>${esc(l.rotulo)}</b><small>Legislação${l.n != null ? ` · ${num(l.n)} decisões na base` : l.subtitulo ? ` · ${esc(l.subtitulo)}` : ""}</small></a>`).join("") +
      s.termos.map((t) => `<a role="option" id="sug${i++}" href="?q=${encodeURIComponent(t)}" data-q="${esc(t)}">${esc(t)}</a>`).join("") +
      s.temas.map((t) => `<a role="option" id="sug${i++}" class="tema" href="${paginaTema(esc(t.slug))}"><b>${esc(t.titulo)}</b><small>Tema pronto, ${num(t.total)} acórdãos</small></a>`).join("");
    opcoes = [...caixa.children]; caixa.hidden = false; campo.setAttribute("aria-expanded", "true"); marcar(-1);
  };
  campo.addEventListener("input", abrir);
  campo.addEventListener("keydown", (e) => {
    if (caixa.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); return fechar(); } // sem isto o navegador apagaria o que foi escrito
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const t = opcoes.length + 1; marcar(((n + 1 + (e.key === "ArrowDown" ? 1 : t - 1)) % t) - 1); }
    if (e.key === "Enter" && n >= 0) { e.preventDefault(); opcoes[n].click(); }
  });
  caixa.addEventListener("click", (e) => {
    const leg = e.target.closest("[data-leg]");
    if (leg && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); fechar();
      const destino = destinoLegislativo(campo.value, leg.dataset.leg);
      if (destino.q) pesquisar(destino.q);
      else if (aoEscolherLeg) aoEscolherLeg(leg.dataset.leg);
      else pesquisar(leg.dataset.leg);
      return;
    }
    const o = e.target.closest("[data-q]");
    if (o && !e.ctrlKey && !e.metaKey) { e.preventDefault(); fechar(); pesquisar(o.dataset.q); }
  });
  document.addEventListener("click", (e) => { if (!caixa.contains(e.target) && e.target !== campo) fechar(); });
  fechar.atualizar = () => { if (document.activeElement === campo && !caixa.hidden) abrir(); };
  return fechar;
}
