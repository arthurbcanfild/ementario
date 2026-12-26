// Assuntos mais frequentes nos títulos das ementas ("NEGATIVA DE COBERTURA. DANO MORAL."), para sugerir
// a pesquisa a partir de um texto colado. Uso: node indexador/assuntos.mjs [pasta_das_bases] [pasta_saida]
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { tokens, fimDoTitulo } from "../site/nucleo/texto.js";

const MINIMO = 40, MAXIMO = 6000;
// andamento do recurso, nome de classe e fórmulas: aparecem em tudo e não dizem o assunto
const GERAL = /\b(?:recurs|apel|agrav|embarg|sentenc|acord|decis|insurg|irresign|inconform|provid|desprovid|provimento|improced|proced|conhec|reform|mantid|manutenc|preliminar|merito|autor|re[us]?\b|parte|deman|pedid|pleit|pretens|alega|tese|requer|acolh|rejeit|afast|cabiment|descabiment|possibilidade|impossibilidade|viabil|inviabil|ocorrenc|inocorrenc|admissib|prelimin|juizo|origem|instanc|recorr|unanim|precedent|jurisprud|sumula|tema|stj|stf|tjsc|art|lei|codigo|cpc|cpp|cdc|cf|incidenc|observanc|necessidade|desnecessidade|ausencia de|inexistencia de (?:omiss|vici)|omiss|contradic|obscurid|erro material|prequestion|rediscuss|dialetic|inova|reexame|revis\w+ de (?:fato|prova)|materia (?:fatic|de fato)|deserc|preparo|honorari\w+ recurs|fundament|regimental|interno|instrumento|declarac|habeas corpus|mandado de seguranca|ordem|writ|constrang|direito (?:civil|penal|processual|administrativo|tributario|do consumidor|previdenciario|privado|publico|constitucional|empresarial)|processual|penal|civil|administrativo|tributario|previdenciario|consumidor|acao|omitido|nome)/;

// palavras que sozinhas não dizem o assunto: a expressão precisa ter ao menos uma fora desta lista
const VAGAS = new Set(tokens(`insubsistência subsistência inexistência existência ausência presença inacolhimento desprovimento inaplicabilidade
  aplicabilidade aplicação irrelevância relevância indeferimento deferimento insuficiência suficiência nulidade validade vício constatado inexistente
  configuração configurada configurado caracterizada caracterizado comprovação comprovada comprovado demonstrada demonstrado requisitos reconhecimento
  indenização indenizatória cobrança execução revisão contratos contrato obrigações obrigação preclusão consumativa temporal intempestividade tempestividade
  contrarrazões impugnação específica genérica reconsideração suscitado suscitante conflito competência inadequação via eleita inadequada meio impróprio
  erro grosseiro expressa previsão legal decreto resp nº direito intertemporal comercial bancário obediência disposto parágrafos termo inicial final valor
  valores quantum minoração majoração redução fixação critérios razoabilidade proporcionalidade princípio causalidade ônus sucumbenciais sucumbência
  prova provas documental testemunhal pericial circunstâncias caso concreto fatos fato hipótese situação questão negativa seguimento prestação jurisdicional
  cumprimento extinção feito processo prazo multa crime delito conduta pessoa jurídica física ação resolução julgamento efeito efeitos direito legal ilegal
  regular irregular regularidade irregularidade correta correto adequada adequado indevida indevido devida devido parcial total necessária necessário
  gravidade concreta revolvimento fático probatório conjunto contexto modus operandi condições pessoais favoráveis risco sucumbenciais honorários cabível
  incabível viável inviável possível impossível plausível argumento argumentos insubsistente enfrentada adimplemento contratual interpretação
  pagamento meses valor condenação devolução benefício tratamento assinatura veículo devedor credor exequente executada executado beneficiários médico empresa
  imóvel bem bens conta cliente seguro pensão prisão pena defesa acusado cláusula restituição reparação compensação responsabilidade reclamação análise verificação
  quarenta dez salários mínimos por cento primeira segunda terceira fase exceções constitucionais segurança concedida via escolhida matéria moral morais configurado indevidos`).map((k) => k.t));
// estas só não servem quando estão sozinhas: "família" não diz nada, "bem de família" diz
const SOZINHAS = new Set(tokens(`quatro quinze trinta sessenta noventa vezes anos coisas motivo fração concessão conclusão índice natureza interesse elementos pressupostos documentos registro ementa discussão entendimento consequências limites modificação alteração inclusão exclusão suspensão indicação
  equívoco superação análoga vedação correção exigência utilização realização apresentação precede ausente aventada pretendida defendida reconhecida prejudicado prejuízo desnecessidade impossibilidade família testemunhas magistrado advogado consonância constatação demora`).map((k) => k.t));

export function assuntos(pasta) {
  const conta = new Map(); let n = 0;
  for (const arq of fs.statSync(pasta).isDirectory() ? fs.readdirSync(pasta).filter((a) => a.endsWith(".sqlite")).map((a) => path.join(pasta, a)) : [pasta]) {
    const db = new DatabaseSync(arq, { readOnly: true });
    for (const { ementa } of db.prepare("SELECT ementa FROM acordaos").iterate()) {
      n++; const vistos = new Set();
      const corte = fimDoTitulo(ementa), pedacos = ementa.slice(0, corte).replace(/\bc\/c\b/gi, ". ").split(/[.;:]\s+|\s[-–]\s|\s?\/\s?|[()"“”]/);
      if (corte === 300 && ementa.length > 300) pedacos.pop(); // título sem fim marcado: o corte pode cair no meio da palavra
      for (const s of pedacos) {
        if (s.length < 6 || s.length > 70 || /\d/.test(s)) continue;
        const ts = tokens(s), uteis = ts.filter((k) => !k.vazia); if (!uteis.length || uteis.length > 4 || uteis.every((k) => VAGAS.has(k.t)) || (uteis.length === 1 && (ts.length > 1 || SOZINHAS.has(uteis[0].t))) || ts.at(-1).vazia || !/^\s*\p{L}/u.test(s)) continue;
        const c = uteis.map((k) => k.t).join(" "); if (vistos.has(c)) continue; vistos.add(c);
        const x = conta.get(c) ?? { n: 0, f: new Map() }; x.n++; const t = s.trim().replace(/[.,;:\s]+$/, "").toLowerCase(); x.f.set(t, (x.f.get(t) ?? 0) + 1); conta.set(c, x);
      }
    }
    db.close();
  }
  const semAc = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return { n, l: [...conta].filter(([, x]) => x.n >= MINIMO).map(([, x]) => [[...x.f].sort((a, b) => b[1] - a[1])[0][0], x.n]).filter(([t]) => !GERAL.test(semAc(t))).sort((a, b) => b[1] - a[1]).slice(0, MAXIMO) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { n, l } = assuntos(process.argv[2] ?? "dados/bases"), sai = path.join(process.argv[3] ?? "dados/publicar", "assuntos.json");
  fs.writeFileSync(sai, JSON.stringify(l)); console.log(`${l.length} assuntos em ${n} acórdãos, ${(fs.statSync(sai).size / 1e3).toFixed(0)} KB`);
}
