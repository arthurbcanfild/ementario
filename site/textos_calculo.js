// Textos que as calculadoras dividem: dinheiro, datas, a regra por extenso, índices que faltam e exportação Word (.docx).
import { CONFIG } from "./config.js";
import { docxRelatorio } from "./relatorio.js";

export const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " "), numero = (v) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), solto = (v) => v ? numero(v) : "";
export const br = (d) => d ? d.split("-").reverse().join("/") : "", hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const porcento = (v, casas = 4) => `${(v * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: casas })}%`;
export const NOMES = { INPC: "INPC", IPCA: "IPCA", IPCAE: "IPCA-E", IGPM: "IGP-M", SELIC: "Selic", LEGAL: "taxa legal" };
export const explicar = (r) => {
  const i = r.indice ? NOMES[r.indice] : "", t = `${String(r.taxa).replace(".", ",")}% ao mês`;
  if (r.tipo === "titulo") return `${i ? `Correção pelo ${i}` : "Sem correção"} e juros simples de ${t} em todo o período, como está na decisão.`;
  if (r.tipo === "mista") return `Até 29/08/2024: ${i ? `correção pelo ${i}` : "sem correção"} e juros simples de ${t}. Desde 30/08/2024: correção pelo IPCA e juros pela taxa legal (Lei 14.905/2024).`;
  return `Correção pelo ${i || "índice nenhum"} enquanto não há juros. Com juros, até 29/08/2024: só a Selic, em soma simples, que já inclui a correção (Tema 1.368 do STJ). Desde 30/08/2024: correção pelo IPCA e juros pela taxa legal (Lei 14.905/2024).${r.antes ? " Antes de a correção começar, a Selic entrou com o IPCA descontado." : ""}`;
};
export const passo = (x) => `${br(x.de)} a ${br(x.ate)}: ${NOMES[x.oque] ?? x.oque} ${x.modo === "x" ? porcento(x.valor - 1) : porcento(x.valor)}`;
export const mesPor = (s) => { const [a, m] = s.split("-"); return `${m}/${a}`; };
export function notaIndices(r, p) {
  const falta = {}; for (const f of r.faltas) { const [s, m] = f.split(" "); (falta[s] ??= []).push(m); }
  return Object.entries(falta).map(([s, m]) => { m.sort(); return s === "LEGAL" || s === "SELIC" ? `A ${NOMES[s]} de ${mesPor(m[0])}${m.length > 1 ? ` a ${mesPor(m.at(-1))}` : ""} ainda não está no site: esses juros não entraram.` : `O ${NOMES[s]} de ${mesPor(m[0])}${m.length > 1 ? " em diante" : ""} ainda não entrou no site: a correção para no mês anterior.`; });
}

export function blocosMemoria(texto, titulo = "Memória de cálculo") {
  const linhas = String(texto ?? "").split(/\r?\n/);
  const blocos = [{ tipo: "h1", texto: titulo }];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].trimEnd();
    if (!l.trim()) continue;
    if (i === 0 && /^[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ0-9 :\-()ºª.,/]+$/.test(l.trim())) continue;
    if (/^(?:PARCELAS DO RITO|TOTAL:|PRESCRIÇÃO|PROGRESSÃO|CONTAGEM|RESUMO)/.test(l.trim())) {
      blocos.push({ tipo: "h2", texto: l.trim() });
    } else {
      blocos.push({ tipo: "p", texto: l });
    }
  }
  blocos.push({ tipo: "p", texto: "Sugestão de cálculo gerada localmente no Ementário. Confira sempre os parâmetros com a decisão e a legislação vigente." });
  blocos.push({ tipo: "link", texto: `${CONFIG.nome} — ${CONFIG.endereco}`, url: CONFIG.endereco });
  return blocos;
}

export function baixarMemoriaDocx(texto, titulo = "Memória de cálculo", arquivo = "memoria-de-calculo.docx") {
  const bytes = docxRelatorio(blocosMemoria(texto, titulo));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: arquivo });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
