// Liga cada tema ao assunto das sentenças de primeiro grau do TJSC e grava site/varas/temas.json, que o tema e a página das varas leem.
// Só entra assunto que é mesmo o do tema. Quando o do tribunal é mais amplo, a nota diz isso na tela.
// Uso, depois de indexador/varas.py: node indexador/temas-varas.mjs
import fs from "node:fs"; import { fileURLToPath } from "node:url";
import { abrir, filtrar, resumo, MINIMO } from "../site/nucleo/varas.js";

const JUROS = ["Revisão de Juros Remuneratórios, Capitalização/Anatocismo"], SEGURO = ["Seguro", "todos os tipos de seguro"], TRAFICO = ["Tráfico de Drogas e Condutas Afins", "todos os casos de tráfico"];
export const ASSUNTO_DO_TEMA = {
  "nome-negativado": ["Inclusão Indevida em Cadastro de Inadimplentes"], "atraso-de-voo": ["Atraso de vôo"], "falta-de-energia": ["Fornecimento de Energia Elétrica (Exceto remuneração do serviço público/tarifa)"], "vicio-do-produto": ["Produto Impróprio"],
  "telefonia-cobranca": ["Telefonia"], "agua-esgoto-cobranca": ["Fornecimento de Água (Exceto remuneração do serviço público/tarifa)"], "ensino-superior-mensalidade": ["Estabelecimentos de Ensino Privado", "escolas e faculdades"], "publicidade-enganosa": ["Oferta e Publicidade"],
  "seguro-de-vida-invalidez": SEGURO, "seguro-automovel": SEGURO,
  "juros-abusivos": JUROS, "capitalizacao-de-juros": JUROS, "emprestimo-nao-contratado": ["Empréstimo consignado", "todas as ações sobre consignado"], "cartao-consignado": ["Reserva de Margem Consignável (RMC)"], "busca-e-apreensao-de-veiculo": ["Alienação fiduciária"],
  "superendividamento": ["Superendividamento"], "desistir-do-consorcio": ["Consórcio"], "tarifa-bancaria-venda-casada": ["Tarifas"],
  "plano-de-saude-cobertura": ["Planos de Saúde"], "fornecimento-de-medicamento": ["Fornecimento de Medicamentos"],
  "atraso-na-entrega-de-imovel": ["Atraso na Entrega do Imóvel"], "usucapiao": ["Usucapião Extraordinária"], "reintegracao-de-posse": ["Esbulho / Turbação / Ameaça"], "despejo-e-aluguel": ["Despejo por Inadimplemento"], "divida-de-condominio": ["Despesas Condominiais"],
  "comissao-de-corretagem": ["Corretagem"], "adjudicacao-compulsoria": ["Adjudicação Compulsória"],
  "acidente-de-transito": ["Acidente de trânsito"], "ofensa-na-internet-e-na-imprensa": ["Direito de imagem"], "cheque-e-nota-promissoria": ["Cheque"], "direito-de-vizinhanca": ["Direito de Vizinhança"], "protesto-indevido": ["Protesto Indevido de Título"],
  "enriquecimento-sem-causa": ["Enriquecimento sem Causa"], "clausula-penal-multa": ["Cláusula Penal"], "nome-e-registro-civil": ["Retificação de Nome"],
  "itbi": ["ITBI - Imposto de Transmissão Intervivos de Bens Móveis e Imóveis"], "iptu": ["IPTU/ Imposto Predial e Territorial Urbano"], "iss": ["ISS/ Imposto sobre Serviços"],
  "auxilio-acidente": ["Auxílio-Acidente (Art. 86)"], "beneficio-por-incapacidade": ["Auxílio-Doença Acidentário"], "pensao-por-morte": ["Pensão por Morte (Art. 74/9)"], "aposentadoria-rural": ["Aposentadoria Rural (Art. 48/51)"], "aposentadoria-especial": ["Aposentadoria Especial (Art. 57/8)"], "bpc-loas": ["Benefício Assistencial (Art. 203,V CF/88)"],
  "suspensao-da-cnh": ["CNH - Carteira Nacional de Habilitação"], "concurso-publico-nomeacao": ["Classificação e/ou Preterição", "concurso público"], "desapropriacao-indireta": ["Desapropriação Indireta"], "construcao-em-area-de-preservacao": ["Área de Preservação Permanente"],
  "furto-insignificancia": ["Furto", "todos os furtos simples"], "furto-noturno-e-qualificado": ["Furto Qualificado"], "trafico-privilegiado": TRAFICO, "droga-para-uso-proprio": TRAFICO, "receptacao": ["Receptação"], "estelionato": ["Estelionato"], "roubo-com-arma": ["Roubo Majorado"],
  "posse-e-porte-de-arma": ["Crimes do Sistema Nacional de Armas"], "embriaguez-ao-volante": ["Crimes de Trânsito", "todos os crimes de trânsito"], "sonegacao-fiscal": ["Crimes contra a Ordem Tributária"], "icms-declarado-e-nao-pago": ["Crimes contra a Ordem Tributária", "todos os crimes tributários"],
  "desacato-desobediencia-e-resistencia": ["Desacato"], "homicidio-qualificado": ["Homicídio Qualificado (Criminal)"], "apropriacao-indebita": ["Apropriação indébita"], "lesao-corporal": ["Leve (Criminal)", "lesão corporal leve"],
};

export function ligar(indice, temas) {
  const b = abrir(indice), saida = {};
  for (const [slug, [assunto, nota]] of Object.entries(ASSUNTO_DO_TEMA)) {
    const id = b.assuntos.indexOf(assunto), tema = temas.find((t) => t.slug === slug); if (id < 0 || !tema) throw new Error(`${slug}: ${tema ? `assunto "${assunto}" não existe` : "tema não existe"}`);
    const r = resumo(filtrar(b, { assunto: id })), crime = r.crime.n > r.civel.n, x = crime ? r.crime : r.civel; if (x.n < MINIMO) continue; // com poucas sentenças, a página não diz como se julga
    saida[slug] = { titulo: tema.titulo, assunto, ...(nota && { nota }), ...(crime && { crime }), n: x.n, sim: x.partes[0] + x.partes[1] };
  }
  return { de: indice.de, ate: indice.ate, temas: saida };
}
const ler = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
export const montar = () => ligar(ler("site/varas/indice.json"), ler("temas/temas.json"));

if (process.argv[1] === fileURLToPath(import.meta.url)) { const d = montar(); fs.writeFileSync("site/varas/temas.json", JSON.stringify(d)); console.log(`${Object.keys(d.temas).length} de ${Object.keys(ASSUNTO_DO_TEMA).length} temas ligados`); for (const [s, x] of Object.entries(d.temas)) console.log(s, "|", x.assunto, "|", x.sim, "de", x.n, `${Math.round(100 * x.sim / x.n)}%`, x.crime ? "crime" : ""); }
