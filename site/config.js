// Ajustes do site. `contato` aparece na página de remoção: preencher antes de publicar. `endereco` é o do site no ar, usado nos links de compartilhar.
// `estado`: o tribunal estadual que aparece ao lado do STJ nos Entendimentos.
export const CONFIG = { nome: "Ementário", endereco: "https://arthurbcanfild.github.io/projeto-jurisprudencia/", dados: "dados/", estado: "TJSC", contato: "deckbox27@gmail.com" };
// Os demais estaduais ficam em "Ver outros estados" e fora das somas: juntar vários daria uma média que não vale para nenhum.
export const outroEstado = (sigla) => sigla.startsWith("TJ") && sigla !== CONFIG.estado;
export const RESULTADOS = {
  negou: { nome: "Negou", placar: ["negou o recurso ou pedido", "negaram o recurso ou pedido"], cor: "var(--r-negou)", texto: "#fff" },
  nao_conheceu: { nome: "Não conheceu", placar: ["nem analisou o mérito (não conheceu)", "nem analisaram o mérito (não conheceram)"], cor: "var(--r-nc)", texto: "var(--tinta)" },
  em_parte: { nome: "Aceitou em parte", placar: ["aceitou em parte", "aceitaram em parte"], cor: "var(--r-parte)", texto: "var(--tinta)" },
  aceitou: { nome: "Aceitou", placar: ["aceitou", "aceitaram"], cor: "var(--r-aceitou)", texto: "#fff" },
  outro: { nome: "Outro desfecho", placar: ["teve outro desfecho", "tiveram outro desfecho"], cor: "var(--r-outro)", texto: "var(--tinta)" },
  nao_identificado: { nome: "Não identificado", placar: ["não teve o resultado identificado", "não tiveram o resultado identificado"], cor: "var(--r-ni)", texto: "var(--tinta)" },
};
