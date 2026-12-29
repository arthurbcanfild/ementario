// Extração e conferência em lote de julgados citados em uma peça jurídica.
import { tribunalDoNumero, comJuizados } from "./formatar.js";
import { extrairCitacoes } from "./nucleo/citacoes.js";

const MAX_CITADOS = 30;
const algarismos = (s) => String(s ?? "").replace(/\D/g, "");

export function extrairJulgadosCitados(texto, siglasConhecidas = []) {
  const s = String(texto ?? "");
  const achados = [];
  const vistos = new Set();

  const brutos = extrairCitacoes(s, {
    siglasConhecidas,
    incluirBaixaConfianca: true,
    limite: MAX_CITADOS * 2,
  });

  for (const item of brutos) {
    if (item.tipo !== "processo") continue;
    const numero = item.numero;
    if (!numero || numero.length < 4 || vistos.has(numero)) continue;
    vistos.add(numero);
    const tribunal = item.classe === "CNJ"
      ? (siglasConhecidas.length ? tribunalDoNumero(numero, siglasConhecidas) : null)
      : (item.tribunal || null);
    const indice = item.indice ?? 0;
    const trecho = s.slice(Math.max(0, indice - 50), Math.min(s.length, indice + item.rotulo.length + 70)).replace(/\s+/g, " ").trim();
    achados.push({ id: item.id, numero, rotulo: item.rotulo, tribunal, trecho, confianca: item.confianca });
    if (achados.length >= MAX_CITADOS) break;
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
