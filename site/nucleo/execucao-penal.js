// Cálculo de execução penal (progressão de regime pelo art. 112 da LEP) e prescrição penal (arts. 109, 110 e 115 do CP).
import { dataValida, somarDias } from "./prazos.js";

export const FRACOES_LEP = Object.freeze([
  { id: "16", pct: 16, inciso: "I", rotulo: "16% — Primário, crime sem violência ou grave ameaça" },
  { id: "20", pct: 20, inciso: "II", rotulo: "20% — Reincidente, crime sem violência ou grave ameaça" },
  { id: "25", pct: 25, inciso: "III", rotulo: "25% — Primário, crime com violência ou grave ameaça" },
  { id: "30", pct: 30, inciso: "IV", rotulo: "30% — Reincidente, crime com violência ou grave ameaça" },
  { id: "40", pct: 40, inciso: "V", rotulo: "40% — Primário, crime hediondo ou equiparado" },
  { id: "50", pct: 50, inciso: "VI", rotulo: "50% — Hediondo com morte (primário), comando de organização criminosa, milícia ou feminicídio" },
  { id: "60", pct: 60, inciso: "VII", rotulo: "60% — Reincidente em crime hediondo ou equiparado" },
  { id: "70", pct: 70, inciso: "VIII", rotulo: "70% — Reincidente em crime hediondo ou equiparado com resultado morte" },
]);

export function penaEmDias({ anos = 0, meses = 0, dias = 0 } = {}) {
  const a = Math.max(0, Math.floor(Number(anos) || 0));
  const m = Math.max(0, Math.floor(Number(meses) || 0));
  const d = Math.max(0, Math.floor(Number(dias) || 0));
  return a * 365 + m * 30 + d;
}

export function formatarDiasPena(total) {
  const t = Math.max(0, Math.floor(total));
  const anos = Math.floor(t / 365);
  const restoA = t % 365;
  const meses = Math.floor(restoA / 30);
  const dias = restoA % 30;
  const partes = [];
  if (anos) partes.push(`${anos} ${anos === 1 ? "ano" : "anos"}`);
  if (meses) partes.push(`${meses} ${meses === 1 ? "mês" : "meses"}`);
  if (dias || !partes.length) partes.push(`${dias} ${dias === 1 ? "dia" : "dias"}`);
  return partes.join(", ");
}

export function calcularRemicao({ diasTrabalho = 0, horasEstudo = 0, concluiuCiclo = false, livros = 0 } = {}) {
  const trab = Math.floor(Math.max(0, Number(diasTrabalho) || 0) / 3);
  const estBase = Math.floor(Math.max(0, Number(horasEstudo) || 0) / 12);
  const bonusCiclo = concluiuCiclo ? Math.floor(estBase / 3) : 0;
  const leitura = Math.floor(Math.max(0, Number(livros) || 0)) * 4;
  return {
    trabalho: trab,
    estudo: estBase,
    bonusCiclo,
    leitura,
    total: trab + estBase + bonusCiclo + leitura,
  };
}

export function calcularProgressao({
  anos = 0,
  meses = 0,
  dias = 0,
  fracaoId = "16",
  dataBase = "",
  detracaoDias = 0,
  diasTrabalho = 0,
  horasEstudo = 0,
  concluiuCiclo = false,
  livros = 0,
} = {}) {
  const penaDias = penaEmDias({ anos, meses, dias });
  if (penaDias < 1) return { erro: "Informe a pena total (anos, meses ou dias)." };
  if (penaDias > 365 * 200) return { erro: "Pena acima do limite suportado pela calculadora." };
  const fracao = FRACOES_LEP.find((f) => f.id === String(fracaoId)) ?? FRACOES_LEP[0];
  if (dataBase && !dataValida(dataBase)) return { erro: "Informe uma data-base válida." };

  const detracao = Math.max(0, Math.floor(Number(detracaoDias) || 0));
  const remicao = calcularRemicao({ diasTrabalho, horasEstudo, concluiuCiclo, livros });

  // Conforme o art. 128 da LEP e jurisprudência do STJ, o tempo remido e a detração contam como pena cumprida.
  const cumpridoAntes = detracao + remicao.total;
  const penaBaseCalculo = Math.max(0, penaDias - detracao);
  // Fração sobre a pena total (com detração e remição abatendo do lapso necessário)
  const exigidoDias = Math.ceil((penaDias * fracao.pct) / 100);
  const faltamDias = Math.max(0, exigidoDias - cumpridoAntes);
  // Data provável: somar (faltamDias - 1) porque o primeiro dia da data-base já integra o cumprimento (ou 0 se já atingiu).
  const dataProvavel = dataBase ? (faltamDias > 0 ? somarDias(dataBase, faltamDias - 1) : dataBase) : "";

  return {
    penaDias,
    penaTexto: formatarDiasPena(penaDias),
    penaBaseCalculo,
    fracao,
    exigidoDias,
    exigidoTexto: formatarDiasPena(exigidoDias),
    detracao,
    remicao,
    cumpridoAntes,
    faltamDias,
    faltamTexto: formatarDiasPena(faltamDias),
    jaAtingiu: faltamDias === 0,
    dataBase,
    dataProvavel,
  };
}

// Tabela do art. 109 do Código Penal (redação atual pela Lei 12.234/2010).
export function prazoPrescricaoAnos(penaDias, { anterior2010 = false } = {}) {
  const anos = penaDias / 365;
  if (anos > 12) return 20;
  if (anos > 8) return 16;
  if (anos > 4) return 12;
  if (anos > 2) return 8;
  if (penaDias >= 365) return 4;
  return anterior2010 ? 2 : 3;
}

export function somarMesesExatos(iso, meses) {
  const [a, m, d] = iso.split("-").map(Number);
  const totalMeses = a * 12 + (m - 1) + meses;
  const novoAno = Math.floor(totalMeses / 12);
  const novoMes = (totalMeses % 12) + 1;
  const ultimoDia = new Date(Date.UTC(novoAno, novoMes, 0)).getUTCDate();
  const novoDia = Math.min(d, ultimoDia);
  return `${String(novoAno).padStart(4, "0")}-${String(novoMes).padStart(2, "0")}-${String(novoDia).padStart(2, "0")}`;
}

export function calcularPrescricao({
  anos = 0,
  meses = 0,
  dias = 0,
  dataMarco = "",
  reduzirMetade = false,
  reincidenteExecutoria = false,
  anterior2010 = false,
  hojeIso = "",
} = {}) {
  const penaDias = penaEmDias({ anos, meses, dias });
  if (penaDias < 1) return { erro: "Informe a pena (em abstrato ou em concreto)." };
  if (dataMarco && !dataValida(dataMarco)) return { erro: "Informe uma data válida para o marco inicial." };

  const baseAnos = prazoPrescricaoAnos(penaDias, { anterior2010 });
  // Trabalhamos em meses exatos para suportar metade (ex.: 3 anos / 2 = 1 ano e 6 meses) e +1/3 (ex.: 4 anos * 4/3 = 5 anos e 4 meses).
  let prazoMeses = baseAnos * 12;
  if (reincidenteExecutoria) prazoMeses = Math.round((prazoMeses * 4) / 3);
  if (reduzirMetade) prazoMeses = Math.floor(prazoMeses / 2);

  const pAnos = Math.floor(prazoMeses / 12);
  const pMeses = prazoMeses % 12;
  const prazoTexto = [
    pAnos ? `${pAnos} ${pAnos === 1 ? "ano" : "anos"}` : "",
    pMeses ? `${pMeses} ${pMeses === 1 ? "mês" : "meses"}` : "",
  ].filter(Boolean).join(" e ");

  // No direito penal (art. 10 do CP), inclui-se o dia do começo: o prazo termina na véspera do aniversário correspondente.
  const dataLimite = dataMarco ? somarDias(somarMesesExatos(dataMarco, prazoMeses), -1) : "";
  const prescrito = Boolean(dataLimite && hojeIso && dataValida(hojeIso) && hojeIso > dataLimite);

  return {
    penaDias,
    penaTexto: formatarDiasPena(penaDias),
    baseAnos,
    prazoMeses,
    prazoTexto,
    reduzirMetade,
    reincidenteExecutoria,
    anterior2010,
    dataMarco,
    dataLimite,
    prescrito,
  };
}
