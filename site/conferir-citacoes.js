// Extração e conferência em lote de julgados citados em uma peça jurídica.
import { tribunalDoNumero, comJuizados, processoBr } from "./formatar.js";

const MAX_CITADOS = 30;
const CNJ_G = /(?<!\d)(\d{7})-?(\d{2})\.?(\d{4})\.?(\d)\.?(\d{2})\.?(\d{4})(?!\d)/g;
const SUPERIOR_G = /\b(AgInt(?:\s+nos?\s+(?:EDcl|AREsp|REsp|RMS|RHC|HC|AgRg))?|AgRg(?:\s+nos?\s+(?:AREsp|REsp|HC|RHC|RMS|EDcl))?|EDcl(?:\s+nos?\s+(?:AgInt|AREsp|REsp|RMS|HC|RHC))?|EREsp|AREsp|REsp|RHC|RMS|ARE|ADPF|ADI|ADC|AIRR|E-RR|RR|Rcl|HC|MS|RE)\s*(?:n[.ºo°]*\s*)?(\d{1,3}(?:\.\d{3})+|\d{4,8})(?:\/([A-Z]{2}))?\b/g;

const TRIBUNAL_POR_CLASSE = {
  REsp: "STJ", AREsp: "STJ", EREsp: "STJ", RMS: "STJ",
  RE: "STF", ARE: "STF", ADI: "STF", ADC: "STF", ADPF: "STF", Rcl: "STF",
  RR: "TST", AIRR: "TST", "E-RR": "TST",
};
const TRIBUNAL_PROXIMO = /\b(STF|STJ|TST|TJSC|TJPR|TJDFT|TJBA|TJRR|TRF2|TRF4|TRF6)\b/;
const algarismos = (s) => String(s ?? "").replace(/\D/g, "");

export function extrairJulgadosCitados(texto, siglasConhecidas = []) {
  const s = String(texto ?? "");
  const achados = [];
  const vistos = new Set();

  const adicionar = (numero, rotulo, tribunal, indice) => {
    if (!numero || numero.length < 4 || vistos.has(numero)) return;
    vistos.add(numero);
    const trecho = s.slice(Math.max(0, indice - 50), Math.min(s.length, indice + rotulo.length + 70)).replace(/\s+/g, " ").trim();
    achados.push({ numero, rotulo, tribunal, trecho });
  };

  for (const m of s.matchAll(CNJ_G)) {
    const numero = m.slice(1, 7).join("");
    const rotulo = processoBr(numero);
    const tribunal = siglasConhecidas.length ? tribunalDoNumero(numero, siglasConhecidas) : null;
    adicionar(numero, rotulo, tribunal, m.index);
    if (achados.length >= MAX_CITADOS) return achados;
  }

  for (const m of s.matchAll(SUPERIOR_G)) {
    const classe = m[1].replace(/\s+/g, " ").trim();
    const numBruto = m[2];
    const uf = m[3] ? `/${m[3]}` : "";
    const numero = algarismos(numBruto);
    // Evita confundir ano ou número dentro de CNJ já capturado
    if (numero.length < 4) continue;
    const janela = s.slice(Math.max(0, m.index - 30), Math.min(s.length, m.index + m[0].length + 40));
    const classeBase = classe.split(/\s+/).at(-1);
    const tribunal = TRIBUNAL_POR_CLASSE[classeBase] ?? TRIBUNAL_PROXIMO.exec(janela)?.[1] ?? null;
    adicionar(numero, `${classe} ${numBruto}${uf}`, tribunal, m.index);
    if (achados.length >= MAX_CITADOS) return achados;
  }

  return achados;
}

export function correspondeAoNumero(doc, numero) {
  const alvo = algarismos(numero);
  if (!alvo) return false;
  const doProcesso = algarismos(/[\d.\-]+$/.exec(doc?.processo ?? "")?.[0] ?? "");
  if (doProcesso === alvo) return true;
  return algarismos(doc?.processo ?? "") === alvo;
}

export async function conferirJulgados(citados, { buscador, cobertura, tribunaisSelecionados = [], aoAvancar = () => {} }) {
  const todosTribunais = cobertura?.tribunais ?? [];
  const siglas = todosTribunais.map((t) => t.sigla);
  const resultados = [];

  for (let i = 0; i < citados.length; i++) {
    const item = citados[i];
    const inferido = item.tribunal !== undefined ? item.tribunal : tribunalDoNumero(item.numero, siglas);
    let situacao = "nao_encontrado", docs = [], alvoTribunais = [];

    if (inferido === "") {
      situacao = "fora_da_base";
    } else {
      alvoTribunais = inferido && siglas.includes(inferido)
        ? comJuizados(inferido, todosTribunais)
        : tribunaisSelecionados;
      try {
        const r = await buscador.buscar(item.numero, { tribunais: alvoTribunais });
        const pagina = await r.pagina(0, 15);
        docs = pagina.filter((d) => correspondeAoNumero(d, item.numero)).slice(0, 3);
        situacao = docs.length ? "encontrado" : "nao_encontrado";
      } catch {
        situacao = "erro";
      }
    }

    resultados.push({ ...item, situacao, docs, tribunalBuscado: inferido || "" });
    aoAvancar(i + 1, citados.length, resultados[resultados.length - 1]);
  }
  return resultados;
}
