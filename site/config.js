// Ajustes do site. `contato` aparece na página de remoção: preencher antes de publicar. `endereco` é o do site no ar, usado nos links de compartilhar.
// `google`: o código que o Google Search Console dá para provar que o site é nosso (só o que vem dentro de content="…"). Vazio, nada aparece.
// `estado`: o tribunal estadual que aparece ao lado do STJ nos Temas.
export const CONFIG = { nome: "Ementário", endereco: "https://arthurbcanfild.github.io/ementario/", dados: "dados/", estado: "TJSC", contato: "deckbox27@gmail.com", google: "kxbTSZPhKjmZaVSAoKmkJjJ3D6bu2TlB2bJ37ITnSLU" };
// Os demais estaduais ficam em "Ver outros estados" e fora das somas: juntar vários daria uma média que não vale para nenhum.
export const outroEstado = (sigla) => sigla.startsWith("TJ") && sigla !== CONFIG.estado;
// Nome curto de cada tribunal, na escolha de onde pesquisar.
export const LUGAR = { STF: "Supremo", STJ: "Superior", TST: "Trabalho", TRT12: "Trabalho em Santa Catarina", TSE: "Eleitoral", STM: "Militar", TRESC: "Eleitoral de Santa Catarina", OABSC: "Ética da advocacia em Santa Catarina", TJSC: "Santa Catarina", TRSC: "Juizados de Santa Catarina", TJDFT: "Distrito Federal", TJPR: "Paraná", TJBA: "Bahia", TJRR: "Roraima", TJMS: "Mato Grosso do Sul", TJMT: "Mato Grosso", TJCE: "Ceará", TJPE: "Pernambuco", TJRO: "Rondônia", TJRN: "Rio Grande do Norte", TJES: "Espírito Santo", TJPA: "Pará", TJPI: "Piauí", TJAC: "Acre", TRF2: "Rio de Janeiro e Espírito Santo", TRF4: "Paraná, Santa Catarina e Rio Grande do Sul", TRF6: "Minas Gerais" };
// Jurisdição e nome oficial, como a ABNT pede na referência. A região dos federais vai entre parênteses.
const FEDERAL = (r) => ["BRASIL", "Tribunal Regional Federal", `${r}. Região`];
export const CORTE = { STF: ["BRASIL", "Supremo Tribunal Federal"], STJ: ["BRASIL", "Superior Tribunal de Justiça"], TST: ["BRASIL", "Tribunal Superior do Trabalho"],
  TSE: ["BRASIL", "Tribunal Superior Eleitoral"], STM: ["BRASIL", "Superior Tribunal Militar"], TRESC: ["SANTA CATARINA", "Tribunal Regional Eleitoral de Santa Catarina"],
  TJSC: ["SANTA CATARINA", "Tribunal de Justiça de Santa Catarina"], TRSC: ["SANTA CATARINA", "Tribunal de Justiça de Santa Catarina"], TJDFT: ["DISTRITO FEDERAL", "Tribunal de Justiça do Distrito Federal e dos Territórios"], TJPR: ["PARANÁ", "Tribunal de Justiça do Paraná"], TJBA: ["BAHIA", "Tribunal de Justiça da Bahia"], TJRR: ["RORAIMA", "Tribunal de Justiça de Roraima"], TJMS: ["MATO GROSSO DO SUL", "Tribunal de Justiça de Mato Grosso do Sul"],
  TJMT: ["MATO GROSSO", "Tribunal de Justiça de Mato Grosso"], TJCE: ["CEARÁ", "Tribunal de Justiça do Ceará"], TJPE: ["PERNAMBUCO", "Tribunal de Justiça de Pernambuco"], TJRO: ["RONDÔNIA", "Tribunal de Justiça de Rondônia"], TJRN: ["RIO GRANDE DO NORTE", "Tribunal de Justiça do Rio Grande do Norte"], TJES: ["ESPÍRITO SANTO", "Tribunal de Justiça do Espírito Santo"], TJPA: ["PARÁ", "Tribunal de Justiça do Pará"], TJPI: ["PIAUÍ", "Tribunal de Justiça do Piauí"], TJAC: ["ACRE", "Tribunal de Justiça do Acre"],
  OABSC: ["ORDEM DOS ADVOGADOS DO BRASIL", "Tribunal de Ética e Disciplina de Santa Catarina"], TRT12: ["BRASIL", "Tribunal Regional do Trabalho", "12. Região"], TRF2: FEDERAL(2), TRF4: FEDERAL(4), TRF6: FEDERAL(6) };
// Azul para o que foi aceito, escuro para o que foi negado, cinza para o resto. Sem vermelho nem verde: negar um recurso não é ruim nem bom.
// `dono`: como a tarja fica quando a ementa diz de quem é o recurso ("Negou o recurso da ré").
export const RESULTADOS = {
  aceitou: { nome: "Aceitou", dono: "Aceitou o", placar: ["aceitou", "aceitaram"], cor: "var(--r-aceitou)", texto: "#fff" },
  em_parte: { nome: "Aceitou em parte", dono: "Aceitou em parte o", placar: ["aceitou em parte", "aceitaram em parte"], cor: "var(--r-parte)", texto: "var(--tinta)" },
  negou: { nome: "Negou", dono: "Negou o", placar: ["negou o recurso ou pedido", "negaram o recurso ou pedido"], cor: "var(--r-negou)", texto: "#fff" },
  nao_conheceu: { nome: "Não conheceu", dono: "Não conheceu do", placar: ["nem analisou o mérito (não conheceu)", "nem analisaram o mérito (não conheceram)"], cor: "var(--r-nc)", texto: "var(--tinta)" },
  outro: { nome: "Outro desfecho", placar: ["teve outro desfecho", "tiveram outro desfecho"], cor: "var(--r-outro)", texto: "var(--tinta)" },
  nao_identificado: { nome: "Não identificado", placar: ["não teve o resultado identificado", "não tiveram o resultado identificado"], cor: "var(--r-ni)", texto: "var(--tinta)" },
};
