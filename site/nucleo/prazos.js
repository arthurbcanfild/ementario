// Cálculo de prazos processuais (CPC, Juizados, CLT e CPP), com feriados nacionais móveis/fixos, recesso e suspensões locais.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dataValida(s) {
  const m = ISO.exec(String(s ?? ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const paraUtc = (s) => { const [, a, m, d] = ISO.exec(s); return Date.UTC(+a, +m - 1, +d); };
const deUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (iso, n) => deUtc(paraUtc(iso) + n * 86400000);
export const diaDaSemana = (iso) => new Date(paraUtc(iso)).getUTCDay(); // 0=dom, 6=sáb

// Algoritmo de Meeus/Jones/Butcher para a Páscoa gregoriana.
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function feriadosNacionais(ano, { incluirCarnaval = true, incluirCorpusChristi = true } = {}) {
  const mapa = new Map([
    [`${ano}-01-01`, "Confraternização Universal"],
    [`${ano}-04-21`, "Tiradentes"],
    [`${ano}-05-01`, "Dia do Trabalho"],
    [`${ano}-09-07`, "Independência do Brasil"],
    [`${ano}-10-12`, "Nossa Senhora Aparecida"],
    [`${ano}-11-02`, "Finados"],
    [`${ano}-11-15`, "Proclamação da República"],
    [`${ano}-12-25`, "Natal"],
  ]);
  if (ano >= 2024) mapa.set(`${ano}-11-20`, "Dia Nacional de Zumbi e da Consciência Negra");
  const p = pascoa(ano);
  mapa.set(somarDias(p, -2), "Sexta-feira Santa");
  if (incluirCarnaval) {
    mapa.set(somarDias(p, -48), "Carnaval (segunda-feira)");
    mapa.set(somarDias(p, -47), "Carnaval (terça-feira)");
  }
  if (incluirCorpusChristi) {
    mapa.set(somarDias(p, 60), "Corpus Christi");
  }
  return mapa;
}

export function emRecesso(iso) {
  const md = iso.slice(5);
  return md >= "12-20" || md <= "01-20";
}

export const RITOS = Object.freeze({
  cpc: { nome: "CPC / Cível", uteis: true, recesso: true, baseLegal: "Arts. 219, 220 e 224 do CPC" },
  jec: { nome: "Juizado Especial Cível", uteis: true, recesso: true, baseLegal: "Art. 12-A da Lei 9.099/1995 e art. 220 do CPC" },
  clt: { nome: "Trabalhista (CLT)", uteis: true, recesso: true, baseLegal: "Arts. 775 e 775-A da CLT" },
  cpp: { nome: "Penal (CPP)", uteis: false, recesso: false, baseLegal: "Art. 798 do CPP e Súmula 710 do STF" },
});

export function calcularPrazo({
  dataBase,
  dias,
  rito = "cpc",
  dobro = false,
  recesso,
  carnaval = true,
  corpusChristi = true,
  suspensoes = [],
} = {}) {
  if (!dataValida(dataBase)) return { erro: "Informe uma data válida de intimação ou publicação." };
  const nBase = Math.floor(Number(dias));
  if (!Number.isFinite(nBase) || nBase < 1 || nBase > 365) return { erro: "Informe um prazo entre 1 e 365 dias." };
  const cfg = RITOS[rito] ?? RITOS.cpc;
  const totalDias = dobro ? nBase * 2 : nBase;
  const usaRecesso = recesso ?? cfg.recesso;

  const extras = new Map();
  for (const item of suspensoes) {
    const data = typeof item === "string" ? item.trim() : String(item?.data ?? "").trim();
    const motivo = typeof item === "string" ? "Feriado ou suspensão local" : String(item?.motivo ?? "Feriado ou suspensão local").trim() || "Feriado ou suspensão local";
    if (dataValida(data)) extras.set(data, motivo);
  }

  const cacheFeriados = new Map();
  const feriadoDe = (iso) => {
    const ano = Number(iso.slice(0, 4));
    if (!cacheFeriados.has(ano)) cacheFeriados.set(ano, feriadosNacionais(ano, { incluirCarnaval: carnaval, incluirCorpusChristi: corpusChristi }));
    return cacheFeriados.get(ano).get(iso) ?? extras.get(iso) ?? "";
  };

  const motivoNaoUtil = (iso) => {
    const ds = diaDaSemana(iso);
    if (ds === 0) return "Domingo";
    if (ds === 6) return "Sábado";
    if (usaRecesso && emRecesso(iso)) return "Recesso forense (20/12 a 20/01)";
    const f = feriadoDe(iso);
    if (f) return f;
    return "";
  };

  const linhaTempo = [];
  // Dia do começo é excluído; o início da contagem é o primeiro dia útil seguinte (ou primeiro dia após recesso/feriado).
  let cursor = somarDias(dataBase, 1);
  let inicio = "";
  let contados = 0;
  let pulados = 0;
  const limitePassos = 1500;

  for (let passo = 0; passo < limitePassos && contados < totalDias; passo++) {
    const motivo = motivoNaoUtil(cursor);
    if (!inicio) {
      if (motivo) {
        linhaTempo.push({ data: cursor, conta: 0, motivo: `Início prorrogado: ${motivo}` });
        pulados++;
        cursor = somarDias(cursor, 1);
        continue;
      }
      inicio = cursor;
    }

    if (cfg.uteis) {
      if (motivo) {
        linhaTempo.push({ data: cursor, conta: 0, motivo });
        pulados++;
      } else {
        contados++;
        linhaTempo.push({ data: cursor, conta: contados, motivo: "" });
      }
    } else {
      // Dias corridos (CPP): se recesso estiver ligado (art. 798-A), suspende durante o recesso.
      if (usaRecesso && emRecesso(cursor)) {
        linhaTempo.push({ data: cursor, conta: 0, motivo: "Suspensão do recesso (art. 798-A do CPP)" });
        pulados++;
      } else {
        contados++;
        linhaTempo.push({ data: cursor, conta: contados, motivo: "" });
      }
    }

    if (contados < totalDias) cursor = somarDias(cursor, 1);
  }

  // Em dias corridos, se o vencimento cair em dia não útil, prorroga-se para o próximo dia útil (art. 798, § 3º, CPP).
  let vencimento = cursor;
  let prorrogado = false;
  if (!cfg.uteis) {
    while (motivoNaoUtil(vencimento)) {
      prorrogado = true;
      linhaTempo.push({ data: vencimento, conta: 0, motivo: `Vencimento prorrogado: ${motivoNaoUtil(vencimento)}` });
      vencimento = somarDias(vencimento, 1);
    }
    if (prorrogado) {
      linhaTempo.push({ data: vencimento, conta: totalDias, motivo: "Dia útil seguinte (vencimento)" });
    }
  }

  return {
    dataBase,
    inicio,
    vencimento,
    diasOriginais: nBase,
    totalDias,
    dobro,
    rito,
    nomeRito: cfg.nome,
    baseLegal: cfg.baseLegal,
    uteis: cfg.uteis,
    usaRecesso,
    prorrogado,
    diasPulados: pulados,
    linhaTempo,
  };
}
