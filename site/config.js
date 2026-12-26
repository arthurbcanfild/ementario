// Ajustes do site. `contato` aparece na página de remoção: preencher antes de publicar.
export const CONFIG = { nome: "Ementário", dados: "dados/", contato: "deckbox27@gmail.com" };
export const RESULTADOS = {
  negou: { nome: "Negou", placar: ["negou o recurso ou pedido", "negaram o recurso ou pedido"], cor: "var(--r-negou)" },
  nao_conheceu: { nome: "Não conheceu", placar: ["nem analisou o mérito (não conheceu)", "nem analisaram o mérito (não conheceram)"], cor: "var(--r-nc)" },
  em_parte: { nome: "Aceitou em parte", placar: ["aceitou em parte", "aceitaram em parte"], cor: "var(--r-parte)" },
  aceitou: { nome: "Aceitou", placar: ["aceitou", "aceitaram"], cor: "var(--r-aceitou)" },
  outro: { nome: "Outro desfecho", placar: ["teve outro desfecho", "tiveram outro desfecho"], cor: "var(--r-outro)" },
  nao_identificado: { nome: "Não identificado", placar: ["não teve o resultado identificado", "não tiveram o resultado identificado"], cor: "var(--r-ni)" },
};
