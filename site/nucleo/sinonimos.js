// Sinônimos jurídicos: cada linha é um grupo de expressões equivalentes.
// Escrita normal, com acento; a busca normaliza.
const ler = (texto) => texto.trim().split("\n").map((l) => l.split("|").map((x) => x.trim()).filter(Boolean)).filter((g) => g.length > 1);
const DESDE_O_INICIO = ler(`
INSS | Instituto Nacional do Seguro Social | autarquia previdenciária
plano de saúde | operadora de saúde | seguro saúde | operadora de plano de saúde
pensão alimentícia | alimentos | prestação alimentícia | obrigação alimentar | verba alimentar | pensão de alimentos
dano moral | danos morais | dano extrapatrimonial | abalo moral
negativação | inscrição indevida | cadastro de inadimplentes | cadastro de proteção ao crédito | órgão de proteção ao crédito | SERASA | SPC
auxílio-doença | auxílio por incapacidade temporária | benefício por incapacidade
aposentadoria por invalidez | aposentadoria por incapacidade permanente
BPC | LOAS | benefício assistencial | benefício de prestação continuada | amparo assistencial
tempo especial | atividade especial | condições especiais | aposentadoria especial
aposentadoria rural | trabalhador rural | segurado especial | rurícola
tráfico de drogas | tráfico de entorpecentes | tráfico ilícito de entorpecentes | tráfico
tráfico privilegiado | minorante do tráfico | art. 33, § 4º | redutor do art. 33
princípio da insignificância | insignificância | bagatela | crime de bagatela
prisão preventiva | custódia cautelar | segregação cautelar | prisão cautelar | custódia preventiva
prisão domiciliar | recolhimento domiciliar
violência doméstica | Lei 11.340 | violência doméstica e familiar
estupro de vulnerável | art. 217-A
busca domiciliar | ingresso em domicílio | invasão de domicílio | violação de domicílio | entrada em domicílio | inviolabilidade de domicílio
reconhecimento fotográfico | reconhecimento de pessoas | reconhecimento pessoal | art. 226 do CPP
progressão de regime | progressão de regime prisional
júri | tribunal do júri | conselho de sentença
guarda compartilhada | guarda conjunta
guarda de filhos | guarda de menor | guarda unilateral
união estável | companheira | companheiro | convivente
investigação de paternidade | reconhecimento de paternidade | negatória de paternidade | exame de DNA
divórcio | separação judicial | dissolução do casamento
partilha de bens | meação | partilha
herança | sucessão | espólio | inventário
bem de família | impenhorabilidade do bem de família | imóvel residencial impenhorável | Lei 8.009
penhora de salário | impenhorabilidade de salário | penhora de verba salarial | impenhorabilidade salarial | penhora sobre salário
cobrança indevida | repetição de indébito | devolução em dobro | restituição em dobro
juros abusivos | juros remuneratórios | abusividade dos juros | taxa média de mercado
empréstimo consignado | crédito consignado | consignação em folha | contrato consignado
fraude bancária | golpe | fortuito interno | fraude de terceiro | operações fraudulentas
atraso de voo | cancelamento de voo | transporte aéreo
vício do produto | defeito do produto | produto defeituoso
atraso na entrega de imóvel | atraso na entrega da obra | atraso na entrega
rescisão de contrato | resolução contratual | rescisão contratual | distrato
despejo | ação de despejo | locação
usucapião | prescrição aquisitiva
reintegração de posse | ação possessória | esbulho | interdito possessório
acidente de trânsito | acidente automobilístico | acidente de veículo | colisão
erro médico | responsabilidade médica | responsabilidade civil do médico
fornecimento de medicamento | medicamento não incorporado | fornecimento de remédio | medicamento
concurso público | certame | candidato aprovado
servidor público | servidor | funcionário público
improbidade administrativa | ato ímprobo | improbidade | Lei 8.429 | Lei 14.230
licitação | procedimento licitatório | certame licitatório
desapropriação | expropriação | desapropriação indireta
responsabilidade civil do Estado | responsabilidade objetiva do Estado | responsabilidade do Estado
dano ambiental | degradação ambiental | poluição
execução fiscal | cobrança de dívida ativa | certidão de dívida ativa
honorários advocatícios | honorários de sucumbência | verba honorária | honorários sucumbenciais
justiça gratuita | gratuidade da justiça | gratuidade de justiça | assistência judiciária gratuita
recuperação judicial | soerguimento
desconsideração da personalidade jurídica | desconsideração inversa
prescrição intercorrente
sobrepartilha
curatela | interdição
adoção de criança | adoção de menor | adoção intuitu personae
deficiente | pessoa com deficiência | portador de deficiência
renda | miserabilidade | renda per capita | renda familiar
imposto de renda | IRPF | IRPJ
revisão da vida toda | Tema 1.102 | RE 1.276.977
revisão da vida toda | vida toda
negativa de cobertura | recusa de cobertura | recusa indevida de cobertura
preso | detento | custodiado | reeducando
Maria da Penha | Lei Maria da Penha
autismo | transtorno do espectro autista | TEA
cirurgia bariátrica | gastroplastia
alienação fiduciária | busca e apreensão de veículo
golpe do pix | pix
horas extras | jornada extraordinária | sobrejornada
justa causa | dispensa por justa causa
vínculo de emprego | vínculo empregatício | relação de emprego
`);

// Entraram em 01/01/2027, medidos um a um. Valem na pesquisa, mas não ao montar os Temas: lá o conjunto de decisões já foi
// lido e conferido, e o de condomínio, por exemplo, perderia mais da metade delas.
const FORA_DOS_TEMAS = ler(`
taxa de condomínio | cotas condominiais | despesas condominiais | contribuição condominial | taxas condominiais
penhora on-line | SISBAJUD | BACENJUD | bloqueio de ativos financeiros
multa diária | astreintes | multa cominatória
tutela de urgência | tutela antecipada | antecipação de tutela
ANPP | acordo de não persecução penal
sursis processual | suspensão condicional do processo
roubo majorado | roubo circunstanciado
embriaguez ao volante | capacidade psicomotora alterada | art. 306 do CTB
litigância predatória | litigância abusiva | advocacia predatória | demanda predatória
visitas | regime de convivência | direito de convivência
destituição do poder familiar | perda do poder familiar
superendividamento | repactuação de dívidas
cartão de crédito consignado | reserva de margem consignável | RMC
ISS | ISSQN | imposto sobre serviços
home care | internação domiciliar | atendimento domiciliar
loteamento irregular | loteamento clandestino | parcelamento irregular do solo
paternidade socioafetiva | filiação socioafetiva
`);
export const GRUPOS = [...DESDE_O_INICIO, ...FORA_DOS_TEMAS], SO_NA_PESQUISA = new Set(FORA_DOS_TEMAS);

// Códigos e leis pela sigla. Ficam à parte: ajudam a achar, mas não são assunto para sugerir.
// "CC" e "CP" sozinhos ficam de fora: também querem dizer outras coisas.
export const CODIGOS = [["CDC", "Código de Defesa do Consumidor"], ["CPC", "Código de Processo Civil"], ["CPP", "Código de Processo Penal"], ["LEP", "Lei de Execução Penal"],
  ["CLT", "Consolidação das Leis do Trabalho"], ["CTN", "Código Tributário Nacional"], ["CTB", "Código de Trânsito Brasileiro"], ["ECA", "Estatuto da Criança e do Adolescente"]];
