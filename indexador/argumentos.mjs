// Argumentos que aparecem nas sentenças de primeiro grau e com que resultado, por assunto. Lê a base temporária de coleta/varas.py (com --texto).
// Sai só a contagem: site/varas/argumentos/N.json, N = nº do assunto em site/varas/indice.json.
// Uso: node indexador/argumentos.mjs BASE [site/varas]
import { DatabaseSync } from "node:sqlite"; import fs from "node:fs"; import zlib from "node:zlib"; import { pathToFileURL } from "node:url";
import { SIGNIFICADO } from "./significados.mjs"; import { extrairLegislacao, formatarLegislacao } from "../site/nucleo/legislacao.js";

// Teses, escritas para completar "Quando se discutiu ..." (as que começam com "cita", "Quando a sentença cita ..."). Dizem só o assunto discutido, nunca que o juiz concordou.
export const TESES = [
  ["falha na prestação do serviço", /(?:falha|defeito|v[íi]cio) (?:na|da|de) presta[çc][ãa]o d[oe]s? servi[çc]os?/i],
  ["culpa só da vítima ou de terceiro", /culpa exclusiva/i],
  ["caso fortuito ou força maior", /(?:caso fortuito|fortuito externo|for[çc]a maior)/i],
  ["risco da própria atividade (fortuito interno)", /fortuito interno/i],
  ["se foi dano moral ou só mero aborrecimento", /mer[oa]s? (?:aborrecimento|dissabor|contratempo)/i],
  ["dano moral presumido", /in re ipsa|dan[oa] moral presumid/i],
  ["tempo perdido pelo consumidor (desvio produtivo)", /desvio produtivo|perda do tempo [úu]til/i],
  ["a inversão do ônus da prova", /invers[ãa]o do [ôo]nus (?:da prova|probat[óo]rio)/i],
  ["falta de prova de quem pediu", /\bautora?(?: da a[çc][ãa]o)? n[ãa]o (?:se desincumbiu|comprovou|demonstrou|provou|logrou)(?! (?:a |sua )?(?:insufici|hipossufici))|n[ãa]o (?:comprovad|demonstrad)[oa]s? pel[ao] (?:parte )?autora?\b|n[ãa]o (?:se desincumbiu|comprovou|demonstrou|provou)[^.]{0,40}fatos? constitutivos?|(?:aus[êe]ncia|falta) de (?:prova|comprova[çc][ãa]o) (?:do fato constitutivo|m[íi]nima)/i],
  ["falta de prova do réu", /\b(?:r[ée]u?|requerid[oa]|demandad[oa]|banco|empresa|companhia)(?: ré| requerida)? n[ãa]o (?:se desincumbiu|comprovou|demonstrou|provou|logrou|(?:apresentou|juntou|trouxe)(?! (?:a |sua |qualquer |nenhuma )?(?:contesta|defesa|resposta)))/i],
  ["a falta de defesa do réu (revelia)", /\brevel\b|(?<!à )\brevelia\b/i],
  ["boa-fé ou dever de informar", /dever de informa[çc][ãa]o|boa-f[ée] objetiva/i],
  ["comportamento contraditório", /venire contra factum|comportamento contradit[óo]rio/i],
  ["a demora para reclamar ou para reduzir o prejuízo", /duty to mitigate|dever de mitigar|supressio/i],
  ["cláusula abusiva", /(?:abusividade|cl[áa]usulas? abusivas?)/i],
  ["a diferença entre os juros e a taxa média do mercado", /taxa m[ée]dia (?:de mercado|do mercado|praticada|divulgada)/i],
  ["juros sobre juros (capitalização)", /capitaliza[çc][ãa]o (?:mensal |di[áa]ria )?d[eo]s? juros|anatocismo/i],
  ["venda casada", /venda casada/i],
  ["contratação digital (selfie, biometria, assinatura eletrônica)", /biometria|selfie|assinatura eletr[ôo]nica|contrata[çc][ãa]o (?:digital|eletr[ôo]nica)/i],
  ["assinatura falsa ou perícia da assinatura", /grafot[ée]cnic|falsidade da assinatura|assinatura falsa/i],
  ["golpe ou fraude de terceiro", /golpe d[oae]|fraude (?:praticada|perpetrada|cometida) por terceir|engenharia social/i],
  ["devolução em dobro", /(?:repeti[çc][ãa]o|restitui[çc][ãa]o|devolu[çc][ãa]o)(?: do ind[ée]bito| dos valores)?,? (?:em dobro|na forma dobrada)|repeti[çc][ãa]o em dobro/i],
  ["anotação anterior no nome (Súmula 385 do STJ)", /s[úu]mula (?:n[.º°]* ?)?385|preexist[êe]ncia de (?:leg[íi]tima )?(?:inscri[çc]|anota[çc])/i],
  ["falta de incapacidade ou de redução da capacidade", /(?:aus[êe]ncia|inexist[êe]ncia) de (?:incapacidade|redu[çc][ãa]o da capacidade)|n[ãa]o h[áa] (?:incapacidade|redu[çc][ãa]o)/i],
  ["direito à saúde", /direito (?:fundamental )?[àa] sa[úu]de/i],
  ["remédio ou tratamento fora da lista do SUS ou do plano", /n[ãa]o (?:incorporad|padronizad|constante|previst)[oa]s?[^.]{0,40}(?:SUS|RENAME|lista|rol)/i],
  ["separação dos poderes", /separa[çc][ãa]o (?:dos|de) poderes/i],
  ["falta de previsão em lei ou princípio da legalidade", /(?:aus[êe]ncia|falta|inexist[êe]ncia) de (?:previs[ãa]o|amparo|autoriza[çc][ãa]o) legal|princ[íi]pio da legalidade/i],
  ["verba indenizatória ou remuneratória", /natureza (?:indenizat[óo]ria|remunerat[óo]ria)/i],
  ["responsabilidade sem precisar de culpa (objetiva)", /responsabilidade (?:civil )?(?:[ée] )?objetiva/i],
  ["culpa dos dois lados (concorrente)", /culpa concorrente|concorr[êe]ncia de culpas?/i],
  ["cita o boletim de ocorrência", /boletim de ocorr[êe]ncia/i],
  ["o descumprimento do contrato por um dos lados", /exce[çc][ãa]o (?:de|do) contrato n[ãa]o cumprido|exceptio non|inadimplemento contratual (?:d[ao]s?|por parte d[ao]s?|pel[ao]s?) (?:parte )?(?:r[ée]us?|requerid|demandad|vendedor|construtora|promitente|empresa|companhia|fornecedor|locat[áa]ri|comprador)/i],
  ["posse como dono ou de boa-fé", /posse (?:mansa|de boa-f[ée])|animus domini/i],
  // criminais
  ["falta de provas ou dúvida a favor do réu", /in dubio pro reo|insufici[êe]ncia (?:de provas?|probat[óo]ria)|aus[êe]ncia de provas? (?:suficiente|judicial|segura)|386, (?:inciso )?VII/i, "crime"],
  ["cita a palavra da vítima", /palavras? da v[íi]tima|(?:relato|depoimento|declara[çc][õo]es) d[ao]s? (?:v[íi]tima|ofendid)/i, "crime"],
  ["cita a palavra dos policiais", /(?:palavras?|depoimentos?|relatos?|testemunhos?|declara[çc][õo]es) d[oe]s? (?:agentes )?(?:polici(?:ais|al)|agentes p[úu]blicos)/i, "crime"],
  ["confissão", /confiss[ãa]o/i, "crime"], ["insignificância", /insignific[âa]ncia|bagatela/i, "crime"], ["legítima defesa", /leg[íi]tima defesa/i, "crime"],
  ["a desclassificação do crime", /desclassifica/i, "crime"], ["falta de intenção (dolo) ou fato que não é crime", /aus[êe]ncia de dolo|atipicidade/i, "crime"], ["tráfico privilegiado", /tr[áa]fico privilegiado|33, ?§ ?4/i, "crime"], ["busca pessoal ou prova ilícita", /prova il[íi]cita|ilicitude da prova|busca pessoal|viola[çc][ãa]o de domic[íi]lio|fundada suspeita/i, "crime"],
];
// Regras do andamento, custas, honorários, juros e correção: vêm depois de decidir quem tem razão, não são argumento
const FORA_ARTIGO = /^(?:cpc|cpp)[:|/-]|^(?:lei-)?(?:9099|12153|11419|14905|9494|1060)\b/i;
const FICA = /^Art\. (?:373|674|700|561|311)\b.* CPC$/; // ônus da prova, embargos de terceiro, monitória, posse e tutela de evidência pesam no resultado
const CONSEQUENCIA = /^Art\. (?:389|395|397|404|405|406|407|944)\b.* CC$|EC 113|EC 136|Lei (?:9\.099|12\.153|11\.419|14\.905|9\.494|1\.060|8\.952)|Lei 17\.654|LC 156|Art\. 129\b.* Lei 8\.213|Art\. (?:59|68|33, § 2º|33, § 3º|44|49|60|77|804|387)\b.* C(?:P|PP)$/;
// Só diz que é relação de consumo, garante o acesso à Justiça ou trata de precatório, juros, perdas e danos e pena
const BASE = /^Art\. (?:2º|3º)(?:, § [12]º)?,? do CDC$|^Art\. (?:5º, (?:XXXV|LXXVIII|LIV|LV)|100(?:, § \d+º)?|15, III|93, IX) da CF$|^Art\. (?:182|368|369|398|402|403|884, .*)\b.* CC$|^Art\. (?:33, § [23]º.*|50|61.*|65.*|69|71|91.*) do CP$|^Art\. (?:42|43|63.*|72) da Lei de Drogas$|^Art\. 41-A\b|^Art\. 3º, § 1º do DL 911$|^Art\. 43 do CTN$|^Art\. 42 do CDC$/;
const MUNICIPAL = / da LC (?!87$|101$|116$|123$|142$|150$|173$)\d{1,3}$/; // o mesmo número existe em várias cidades: não dá para juntar
const NUM_FORA = new Set(["súmula 7", "tema 1368", "tema 1044", "súmula vinculante 10", "tema 810", "tema 905", "tema 1170", "tema 1059", "tema 1076", "tema 872", "tema 1361", "súmula 14", "súmula 43", "súmula 54", "súmula 59", "súmula 111", "súmula 303", "súmula 326", "súmula 362", "súmula 105", "súmula 204", "súmula 148", "súmula 519", "súmula 231", "súmula 444"]);

// Só o que vem depois do relatório: antes dele está o que cada parte alegou
export function fundamentacao(t) {
  const m = /(?:é o (?:breve |sucinto |necess[áa]rio )?relat[óo]rio|\bdecido\b|passo a decidir|fundamento e decido|FUNDAMENTA[ÇC][ÃA]O|relat[óo]rio dispensado|dispensad[oa] o relat[óo]rio)/i.exec(t);
  return m && m.index < t.length * 0.7 ? t.slice(m.index) : t;
}
export function argumentos(texto, crime = false) {
  const t = fundamentacao(texto), s = new Set();
  for (const [nome, re, lado] of TESES) if ((lado === "crime") === crime || (!crime && !lado)) if (re.test(t)) s.add(nome);
  for (const l of extrairLegislacao(t)) { const r = formatarLegislacao(l.id, { curto: true }); if (!r || !/^Art\./.test(r) || CONSEQUENCIA.test(r) || BASE.test(r) || MUNICIPAL.test(r) || (/ CPC$| CPP$/.test(r) && !FICA.test(r)) || FORA_ARTIGO.test(l.id)) continue; s.add(r); }
  for (const x of t.matchAll(/\b(s[úu]mula(?: vinculante)?|tema)s? (?:repetitivos? )?(?:n[.º°]* ?)?(\d{1,4}|\d\.\d{3})\b(?:[\s,/()-]*(?:do |da )?(STJ|STF|TJSC|Superior|Supremo|TNU))?/gi)) {
    const vinc = /vinculante/i.test(x[1]), tipo = /^s/i.test(x[1]) ? "Súmula" : "Tema", n = x[2].replace(".", ""), tribunal = vinc ? "" : /^superior/i.test(x[3] ?? "") ? "STJ" : /^supremo/i.test(x[3] ?? "") ? "STF" : (x[3] ?? "").toUpperCase();
    if (NUM_FORA.has(`${tipo}${vinc ? " vinculante" : ""} ${n}`.toLowerCase()) || (!vinc && !tribunal)) continue; s.add(`${tipo}${vinc ? " vinculante" : ""} ${n}${tribunal ? ` do ${tribunal}` : ""}`);
  }
  return s;
}
const LADO = { procedente: 0, "procedente em parte": 1, improcedente: 2, condenou: 0, "condenou em parte": 1, absolveu: 2 };

export function contar(linhas) { // linhas: { vara, assunto, resultado, texto }. Devolve Map assunto -> { nome: { nome da vara: [aceito, em parte, negado] } }
  const m = new Map(); for (const l of linhas) { const i = LADO[l.resultado]; if (i == null) continue; const crime = /condenou|absolveu/.test(l.resultado);
    for (const k of argumentos(l.texto, crime)) { const a = m.get(l.assunto) ?? m.set(l.assunto, new Map()).get(l.assunto), chave = `${crime ? "c" : "v"}|${k}`, g = a.get(chave) ?? a.set(chave, new Map()).get(chave), v = g.get(l.vara) ?? g.set(l.vara, [0, 0, 0]).get(l.vara); v[i]++; } }
  return m;
}
export const MIN_SENTENCAS = 15, MIN_VARAS = 3; // no estado: menos que isso, ou texto repetido de uma vara só, não vira linha

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [, , base, saida = "site/varas"] = process.argv, ligacao = JSON.parse(fs.readFileSync(`${base}.ligacao.json`, "utf8")), c = new DatabaseSync(base, { readOnly: true }), le = c.prepare("SELECT texto FROM sentencas WHERE id=?");
  const m = contar((function* () { for (const [id, vara, assunto, resultado] of ligacao) { if (LADO[resultado] == null) continue; yield { vara, assunto, resultado, texto: zlib.inflateSync(le.get(id).texto).toString() }; } })());
  fs.rmSync(`${saida}/argumentos`, { recursive: true, force: true }); fs.mkdirSync(`${saida}/argumentos`, { recursive: true }); const com = []; let total = 0;
  for (const [a, g] of m) { const lista = []; for (const [k, vs] of g) { const n = [...vs.values()].flat().reduce((x, y) => x + y, 0); if (n < MIN_SENTENCAS || vs.size < MIN_VARAS) continue; lista.push([k.slice(2), k[0] === "c" ? 1 : 0, [...vs].map(([v, q]) => [v, ...q]), ...(SIGNIFICADO[k.slice(2)] ? [SIGNIFICADO[k.slice(2)]] : [])]); }
    if (lista.length) { com.push(a); total += lista.length; fs.writeFileSync(`${saida}/argumentos/${a}.json`, JSON.stringify(lista)); } }
  const arq = `${saida}/indice.json`, d = JSON.parse(fs.readFileSync(arq, "utf8")); d.argumentos = com.sort((x, y) => x - y); fs.writeFileSync(arq, JSON.stringify(d)); console.log(`${total} argumentos em ${com.length} assuntos`);
}
