# Andamento

- **Pesquisa e cadernos (27/12/2026):** sugestões de consultas relacionadas a temas reais, sem mudar a consulta do usuário; busca sob demanda e pedidos simultâneos iguais compartilhados. Minha pasta passa a reunir cadernos com consultas (filtros, ordem, tribunais e total na data), objetivo, decisões e destaques fiéis à ementa. Relatório local com prévia, Word editável e impressão/PDF pelo navegador. Os dados pessoais do caderno permanecem no navegador.

Atualizado em 29/12/2026.

## Esperando o ok do dono
- **Lista mais curta no celular e início com números e IA (29/12/2026, publicado, PR 158):** na pesquisa, em tela de até 40rem, cada decisão ocupa cerca de 45% menos altura: trecho de até quatro linhas e os botões Ler, Copiar, Guardar e Mais em uma linha. "Mais" abre Comparar e o link do tribunal; as "Menções na ementa" ficam na ementa aberta. "No recurso: favorável a…", os efeitos do julgamento e o aviso de lei não confirmada continuam na lista. No início, o tamanho e a data da base subiram para junto da busca (`htmlNumeros`, em `site/inicio.js`), e a pesquisa pela IA ganhou um quadro próprio. A dica "?" dos filtros saiu de dentro do botão que abre cada filtro, porque atrapalhava o leitor de tela. Conferido em 412, 360, 700 e 1366 px, em celular emulado; não conferido em aparelho físico nem no Safari.
- **Como decide cada vara (29/12/2026, no ar e conferida nos dois endereços, PR 151):** página `site/varas.html` com as sentenças de primeiro grau do TJSC de 24/11 a 28/12/2026. Coleta completa (`coleta/varas.py`): 80.654 de 80.655 sentenças. Depois de tirar repetidas e embargos de declaração, ficam 74.917, de 383 varas e 810 assuntos; 24.676 cíveis e 1.296 criminais julgaram o pedido. O site guarda só vara, assunto, data, resultado e link oficial, sem texto e sem nome, e não faz ranking de juízes. A guia Argumentos (`indexador/acolhidos.mjs`) mostra qual argumento o juiz mais acolhe, separado entre quem processou e quem se defendeu: um programa por regras, sem IA paga, lê na fundamentação se o juiz concordou ou não com cada um de 32 argumentos (12.632 sentenças julgadas com pelo menos um lido). Conferência: 286 frases lidas, cerca de 97% certas. Porcentagem só com 10 sentenças ou mais; de 3 a 9, só a conta. "Fortuito interno" fica de fora, porque o juiz só escreve isso quando concorda. Conferência à mão: a leitura das primeiras amostras achou erros (506 desistências contadas como aceitas, embargos de declaração, juiz leigo), corrigidos com teste; a última amostra, de 52 cíveis e 14 criminais, não teve erro. Os números (`site/varas/`) estão no repositório; os textos baixados não. A página não se atualiza sozinha: para incluir sentenças novas, rodar de novo `coleta/varas.py`, `indexador/varas.py` e `indexador/acolhidos.mjs`. Não testado: Safari e celular de verdade.

## Pronto
- **Temas ligados às varas (29/12/2026):** 62 temas ganharam, no Resumo, um cartão com o resultado das sentenças de primeiro grau daquele assunto e o caminho para a página das varas; e a página das varas aponta de volta para o tema. A lista de quem casa com quem fica em `indexador/temas-varas.mjs`, que grava `site/varas/temas.json`: só entra assunto que é mesmo o do tema, e quando o do tribunal é mais amplo a tela diz. Golpe do Pix, família e outros ficaram de fora porque o TJSC não tem assunto próprio ou publicou menos de 10 sentenças. Ao atualizar as varas, rodar este por último.
- **Petições de família: mudar, encerrar e cobrar a pensão (29/12/2026):** mais cinco modelos, com inicial e defesa: aumentar e diminuir a pensão de filho menor, encerrar a de filho maior, encerrar a de ex-cônjuge e cobrar a atrasada (prisão e penhora no mesmo pedido; na defesa, justificativa em 3 dias ou impugnação). A criança pode estar do lado de quem responde; para mudar o valor, a causa usa 12 vezes a diferença; a cobrança leva à calculadora de pensão atrasada. O modelo de base da primeira pensão estava creditado por engano ao TJDFT, que não tem modelo de família: é o da Escola da Defensoria Pública do DF. Daqui em diante, família e criminal partem das coleções das Defensorias do DF e de Pernambuco, só para saber que dados pedir. Conferido em celular emulado (412 e 360 px) e em 1366 px, e o Word no LibreOffice; não conferido em aparelho físico, no Safari, no Word da Microsoft nem por profissional. **Próximos:** guarda e convivência, divórcio, união estável, paternidade, pensão dos avós (avisar do Tema 1.310 do STJ), curatela, inventário e mudança de nome; depois o criminal e a pesquisa dentro de Petições.
- **Petições de família, primeiro modelo (29/12/2026, no ar):** "Pensão para filho menor de 18 anos", inicial e contestação, com irmãos no mesmo pedido, gastos que se somam sozinhos, segredo de justiça e assinatura por advogado(a) ou Defensoria. A lista agora é separada por assunto, com atalhos. No celular, ao tocar num campo dos Fatos aparece a frase da petição em que ele entra. CPF, CNPJ e valores ganham os pontos ao sair do campo. Conferido em 412, 390, 360 e 1366 px, em celular emulado, e o Word no LibreOffice; não conferido em aparelho físico, no Safari, no Word da Microsoft nem por profissional.
- **Conserto do catálogo de leis (29/12/2026):** a publicação das 12h58 (UTC) saiu com 29 das 31 partes no catálogo de leis e no "citado por". Faltaram `TJSC-novo` e `TJSC-inicio` (347 mil decisões), que moram nos repositórios 4 e 6 com a versão anterior à regra do número de conta. A montagem agora procura o arquivo da versão publicada por lá, e avisa quando faltar alguma parte. A busca não foi afetada.
- **Cor das pastas e petições em quatro passos (29/12/2026, pedido do dono):** as 15 cores claras das áreas saíram. Toda pasta usa o mesmo verde (`--capa`), e cada área ou caso se conhece pelo desenho (`site/icones.js`). Cor agora só diz alguma coisa: verde, ocre e vermelho são o resultado do recurso, e amarelo é o que falta preencher. Em Petições, as abas da pasta escolhem o lado, e o formulário virou Argumentos, Fatos, Partes e Petição, com o número de espaços em branco em cada passo.
- **Modelos de petição, piloto com 10 temas (29/12/2026):** página [Petições](https://projeto-jurisprudencia.fly.dev/peticoes.html), com inicial e contestação de cada tema. A pessoa escolhe o lado, marca os argumentos, completa os fatos e baixa em Word. Cada argumento mostra em quantas decisões lidas ele foi aceito e quais são contrárias. Nada sai do aparelho e não há IA na montagem. Os textos ficam em `site/peticoes/<tema>.json`; as regras de escrita, em `temas/COMO-ESCREVER-PETICAO.md`; a montagem, em `site/nucleo/peticao.js`. A lei e as súmulas são copiadas do texto oficial por `indexador/peticoes.py`, e o trecho de cada decisão só entra se estiver igual na ementa publicada. Os modelos do TJDFT serviram para saber que dados pedir; nenhuma frase foi copiada.
- **Temas escritos no Antigravity, conferidos (29/12/2026):** os 58 temas dos PRs 121 e 127 foram checados. As 1.354 citações existem e estão do lado certo. Os problemas eram a leitura curta (30 acórdãos por tema, contra cerca de 58 nos outros) e filtros que pegavam pedaço de palavra e deixavam muita decisão de fora. Os filtros foram corrigidos e 21 temas foram relidos: de 630 para 1.496 acórdãos lidos, com o resumo refeito. 42 títulos ficaram mais curtos; o antigo continua achando o tema na busca. **Releitura dos outros 37, terminada:** princípio da causalidade (30 para 80 lidos), embargos de terceiro (87), litigância de má-fé (81), reforma tributária (os 3 da base), tutela de urgência (75), multa diária (99), multa do art. 523 (111), penhora de poupança (86), conta bloqueada pelo banco (76), exceção de pré-executividade (111), lucros cessantes (65), dano estético (63), perda de uma chance (65), comissão de permanência (64), exigir contas do banco (65), dívida prescrita (70; o filtro passou de 531 para 901 decisões), prescrição civil (65), enriquecimento sem causa (62; o filtro caiu de 1.806 para 868, sem as revisionais de banco), protesto indevido (65; de 1.169 para 1.583, com a baixa do protesto), rol da ANS (66; de 2.438 para 2.912, com as cinco exigências do STF e o canabidiol), carência do plano de saúde (65; de 314 para 464, com parto, doença anterior e portabilidade), seguro de automóvel (62; de 360 para 1.186, com as associações de proteção veicular), ação rescisória (66; de 1.196 para 1.548), saída de sócio (62; de 361 para 376), representação comercial (65; de 174 para 345), marca ou nome copiado (65; de 154 para 324), propaganda enganosa (65; de 102 para 229), tempo perdido do consumidor (66; de 320 para 582, com o Tema 1156 da fila de banco), renovação de aluguel comercial (67; base de 309 igual), preferência na compra (62; de 57 para 107), indenização por obras no imóvel (67; de 262 para 931) correção de área na matrícula (60; de 137 para 192), problema com vizinho (62; de 485 para 652), furto ou roubo em estacionamento (66; de 128 para 176), mensalidade, FIES e diploma (67; de 169 para 969), divórcio imediato (53; de 41 para 53) e separação obrigatória de bens (65; de 63 para 118). **Terminado:** os 37 foram relidos.
- **Título e referência das decisões (29/12/2026):** o site parava de ler o título em "art. 1.022", "§ 1º" ou "Tema 1.156", como se fosse o item 1 (`fimDoTitulo`, em `site/nucleo/texto.js`). Corrigido: entram 8.848 decisões em 210 temas e nenhuma sai, porque o corte antigo também vale (`tituloServe`, em `indexador/temas.mjs`). A referência ABNT não termina mais no meio da frase. Número de conta bancária passa a ser escondido (`_CONTA`, em `coleta/regras.py`); nos repositórios de dados dos outros tribunais, só quando forem publicados de novo.
- **A rever quando saírem as teses do STJ:** Temas 1464, 1465 e 1466 (retenção na desistência do imóvel), 1474 (juros por dia), 1340 (home care), 954 (telefone fixo), 1264 (dívida prescrita), 1314 (carência em urgência), 1463 (musicoterapia) e 1513 (sensor de glicose).
- **Endereço principal no Google (29/12/2026):** é o do Fly, [projeto-jurisprudencia.fly.dev](https://projeto-jurisprudencia.fly.dev/), definido em `site/oficial.js`. A cópia do GitHub Pages continua no ar, mas a página canônica, o mapa do site, os cartões, os links de compartilhar e os relatórios apontam para o Fly. O Fly também ganhou `robots.txt` com o mapa do site. O plugin leva ao Fly nos links e segue lendo os dados do Pages.
- **Revisão do visual (29/12/2026):** cada área de Temas abre como uma pasta, na mesma cor do início, e o Criminal vem separado em 11 grupos (`site/divisorias.js`; um teste avisa se um tema ficar sem grupo). Um sinal só para "abre aqui" em todo o site, títulos em uma letra só, barra de resultados em uma linha, "Comparar" junto dos outros botões com a barra embaixo da tela, abas do tema em uma linha no celular. Conferido em 412, 360 e 1366 px, claro e escuro, em celular emulado; não conferido em aparelho físico nem no Safari.
- **Site no ar desde 26/12/2026:** [arthurbcanfild.github.io/projeto-jurisprudencia](https://arthurbcanfild.github.io/projeto-jurisprudencia/). Testado no endereço real, no tamanho de um celular: início, uma pesquisa, os 20 temas listados, um tema, cobertura e "Como funciona", sem erros.
- **STJ, últimos 5 anos:** 232.481 acórdãos na conferência de hoje, de 02/02/2022 a 26/11/2026. A coleta semanal já trouxe mais 1.571 (234.052).
- **Pesquisa:** palavras, frase exata, exclusão, sinônimos jurídicos, filtros, placar, gráfico por ano, copiar citação e "Analisar com a minha IA". "Sem registro" e "não contratado" agora sobem na lista, em vez de serem ignorados.
- **Entendimentos:** 125 temas em 15 áreas, com recortes, placar, quem recorreu, súmulas e temas do STF e do STJ, notas e resumo (o aviso de "feito por IA, não conferido" saiu das páginas a pedido do dono em 26/12/2026; a explicação ficou em "Como funciona").
- **STJ e TJSC lado a lado:** cada tema mostra o que cada tribunal decide e se a regra é a mesma. Dos 103 temas, em 66 a regra é a mesma e em 30 há diferença em algum ponto; em 7 não há comparação, com o motivo na página ou por falta de casos lidos. Texto feito por IA, com citação conferida por programa.
- **Segredo decretado na própria decisão:** quando o tribunal continua mostrando o número, o processo entra em `coleta/segredo_decretado.txt` (em código) e sai sem número e sem link. O número também sai do texto de outras decisões que citam o processo.
- **Família, infância e crimes sexuais:** entram na pesquisa pela ementa que o próprio tribunal publica, com os nomes escondidos (STJ e TJSC desde 26/12/2026). As iniciais de crianças, vítimas e partes também saem nesses assuntos, porque com a cidade ou a escola elas apontam a pessoa.
- **TRF2 e TRF6 na pesquisa:** Rio de Janeiro e Espírito Santo (338.179 acórdãos, de 24/01/2022 a 17/12/2026) e Minas Gerais (126.287, de fevereiro de 2024 em diante). Moram no `jurisprudencia-dados-3` e aparecem no botão "Mais tribunais", para a pesquisa comum continuar rápida.
- **TJSC, começo dos cinco anos:** 136.682 acórdãos de 11/01 a 17/11/2022 (`TJSC-inicio`), no `jurisprudencia-dados-6`. Entram também nas contas dos temas.
- **Mato Grosso do Sul (TJMS), pronto para publicar (29/12/2026, aprovado pelo dono):** 310.462 acórdãos, de janeiro de 2022 a outubro de 2026, da base RepoJus (CC BY 4.0, crédito em "Como funciona" e na cobertura), porque o site do tribunal não responde às nossas máquinas. `coleta/tjms_repojus.py` separa a ementa e a decisão do inteiro teor e usa os nomes do cabeçalho para esconder as partes; o inteiro teor não é guardado. Ficaram de fora 424 com texto ou dados estragados na fonte. Dezembro de 2023 (1.260) e outubro de 2026 estão incompletos, e família é só 1,3%. Não se atualiza sozinho: apontar o `coleta-tjms.yml` para uma versão nova da RepoJus. Vai para o `jurisprudencia-dados-5`, publicado antes do site, e fica fora da imagem do Fly se não couber (`SO_NO_GITHUB`).
- **Justiça Eleitoral (TSE e TRE-SC), 29/12/2026:** o dono exportou os CSVs na pesquisa oficial: 4.378 acórdãos do TRE-SC e 14.004 do TSE. Entram 4.346 (24/01/2022 a 15/12/2026) e 13.741 (01/02/2022 a 10/12/2026); ficam de fora os sem ementa (9 e 253) e os repetidos. `coleta/eleitoral.py` usa o nome das partes só para escondê-lo: procura também o de partes de outros processos e, depois disso, não sobrou nome inteiro de parte (os que restam são de juízes). Os CSVs têm nomes e **nunca entram no GitHub**. A base pronta vai para a release por `coleta-eleitoral.yml`, num commit que sai da branch logo depois. Por dentro a sigla é TRESC (o código corta os identificadores no hífen); na citação sai TRE-SC. Para atualizar: nova exportação no navegador, `python3 -I coleta/eleitoral.py` para cada tribunal e o mesmo caminho. Contas de campanha não são recurso: "aceitou" quer dizer aprovadas; "em parte", com ressalvas; "negou", desaprovadas.
- **Roraima (TJRR) na pesquisa:** 41.718 acórdãos, de 03/02/2022 a 17/12/2026, no `jurisprudencia-dados-6`, atrás de "Mais tribunais". Destes, 5.654 em segredo, só com a ementa. O site do tribunal não dá link para cada decisão.
- **Nomes no cabeçalho da ementa (TJBA e TJRR):** quando a ementa traz junto "RECORRENTE: FULANA RECORRIDO: BANCO X", sai o nome da pessoa (`no_cabecalho` em `coleta/tjba.py`). Ao mudar essa regra, aumentar `VERSAO` ali.
- **TRF4 na pesquisa, de 2023 a 2026 (falta 2022, que fica para depois, por decisão do dono):** Santa Catarina, Paraná e Rio Grande do Sul: 2023, 2025 e 2026 (cerca de 529 mil acórdãos) no `jurisprudencia-dados-5` e 2024 (159.126) no `-10`. De 1º/5 até o meio de junho de 2024 não há acórdãos: na enchente, o tribunal cancelou as sessões. Desde 26/12/2026 já vem marcado na pesquisa, junto com STF, STJ e TJSC, a pedido do dono (em internet de celular simulada, de 0 a 3,5 s a mais). Por decisão do dono do projeto, entra um ano de cada vez: quando outro ano terminar, acrescentar a sigla dele (`TRF4-2025`) em `publicar.yml` daquele repositório e mudar o aviso em `indexador/tribunais.json`. Conferido antes de publicar: datas, órgãos, relator e link em todos, nove casos lidos com o resultado certo, e nomes que sobraram.
- **Nomes no criminal comum (26/12/2026):** no TRF4, TJPR, TJDFT e STF somem também o prenome solto e o apelido de réu, vítima, testemunha e policial (antes, só em família, criança e violência doméstica ou sexual). Relator, autor de livro, lugar, operação policial e marca ficam. Regra lida em amostras de 3.000 criminais de cada um e as exceções em outras de até 7.000. A mesma sobra existe no TJSC e no STJ (cerca de 1% dos criminais), ainda sem a regra. As cópias de trabalho da release recebem a regra na próxima coleta de cada tribunal; o site já publica com ela.
- **STF na pesquisa:** 50.067 acórdãos do plenário e das turmas, 49 MB no site principal. Os placares e resumos de Entendimentos continuam só com STJ e TJSC, porque foram escritos com esses dois.
- **TST na pesquisa:** 742.256 acórdãos, uma base por ano, atrás do botão "Mais tribunais". Os cinco anos juntos passaram de 1 GB: 2023 a 2026 ficam no `jurisprudencia-dados-2` e 2022, no `jurisprudencia-dados-6`.
- **TJDFT na pesquisa e nos Entendimentos:** 540.148 acórdãos, de 21/01/2022 a 17/12/2026, atrás de "Mais tribunais" e de "Ver outros estados". Moram em duas partes: 2022 e 2023 no `jurisprudencia-dados-4` (265 MB, junto com o TJSC novo) e de 2024 em diante no `jurisprudencia-dados-7` (690 MB). Destes, 53.534 correm em segredo: entram só com a ementa que o tribunal publica, sem número, sem link e com os nomes escondidos.
- **TJPR na pesquisa:** 1.430.553 acórdãos, atrás de "Mais tribunais" e de "Ver outros estados". Moram em três partes: 2026 no `jurisprudencia-dados-8`, 2023 e 2024 no `-9`, 2021, 2022 e 2025 no `-10`. O 2025 saiu do `-8` porque, junto com 2026, deu 983 MB e a hospedagem recusou.
- **BPC/LOAS nos Entendimentos:** o primeiro tema com os TRFs. São 8.280 acórdãos: STJ 35, TRF2 2.421, TRF4 1.670 (só 2026) e TRF6 4.154. Uma linha por tribunal, com quantidade, percentual aceito e o que ele decide; antes dela, o que o STF e o STJ já fixaram. O resumo saiu da leitura de 85 ementas inteiras (20 do STJ, 21 do TRF2, 22 do TRF4 e 22 do TRF6). Mandado de segurança pela demora do INSS, devolução de valores e aposentadoria rural ficam de fora da conta.
- **Turmas recursais dos juizados de Santa Catarina na pesquisa (27/12/2026):** 145.912 acórdãos, de 26/01/2022 a 17/12/2026 (`coleta/trsc.py`), no `jurisprudencia-dados-6`. Têm base e sigla próprias (TRSC), para não mudar os números das câmaras nos temas; a citação sai com TJSC e o nome da turma. Decisões de um juiz só e as Turmas de Uniformização não entram. A atualização semanal roda depois da do TJSC, porque o site é o mesmo.
- **Resultado trocado por causa da palavra "acórdão" (27/12/2026):** em "negar provimento, servindo a súmula do julgamento como acórdão", a leitura começava depois de "acórdão" e pegava a justiça gratuita deferida: cerca de 3% das decisões das turmas recursais saíam como "aceitou" sem ser. Corrigido em `dispositivo` (`coleta/regras.py`). Nos outros tribunais, em amostras de 6.000, mudava de 0% a 2% dos resultados, quase sempre de "não identificado" para o certo. Por isso todos os repositórios de dados foram republicados. O STJ guarda o resultado da coleta e não foi refeito (12 em 11.703).
- **Classe em maiúsculas:** o eproc grava "APELAÇÃO CRIMINAL" e "Apelação Criminal". A montagem usa uma forma só (`classeBr` em `indexador/classes.mjs`); antes, eram duas opções no filtro e o site não reconhecia de quem era o recurso.
- **Recesso do Judiciário:** de 20/12 a 6/1, as rodadas agendadas (coletas, dados e site) não fazem nada (`.github/workflows/recesso.yml`), por decisão do dono do projeto. Quem inicia à mão continua podendo. Em 2027, a primeira é a de 10/1, e ela alcança o que ficou porque cada rodada relê os últimos 60 dias.
- **Três temas relidos com as decisões novas do TJSC (26/12/2026):** falta grave (60 lidas, sem mudança de rumo), reintegração de posse (93 lidas, sem mudança de regra) e crime ambiental (65 lidas; mais absolvições quando falta laudo da mata, com câmaras ainda divididas). Conferidos contra as ementas do site no ar.
- **Tema da nova escala de trabalho (5x2 no lugar da 6x1):** 744 acórdãos do TST, 49 lidos. A regra nova (Emenda Constitucional 141/2026, em vigor desde 16/12/2026) fica no aviso do alto, com a decisão do STF e o Decreto 13.173/2026; o TST ainda não julgou caso dela, então o resumo é da regra antiga e diz isso. A emenda e o decreto foram lidos no Planalto; a decisão do STF, só em notícia (o site do STF recusa acesso daqui). Quando sair o acórdão ou o TST julgar o Tema 49, reler. Os temas de cargo de confiança, horas extras e norma coletiva ganharam aviso da emenda.
- **Calculadora de cumprimento de sentença cível (26/12/2026):** `site/calculadora.html`. A conta fica em `site/nucleo/calculo.js` e segue o método da planilha da contadoria do TJSC; em 11.866 contas sorteadas contra os fatores da planilha, a maior diferença foi de 1 centavo em R$ 10 mil. `site/leitura.js` acha valores, datas, juros e honorários no texto da decisão, por regras; `site/leitor.js` tira o texto de print, foto e PDF no próprio aparelho, com programas livres guardados em `site/leitor/` (7,4 MB, licenças junto). Os índices vêm do Banco Central (`indexador/indices.py`, a cada montagem). Leitura testada com print, PDF com texto e PDF escaneado feitos para teste; foto torta ou escura não foi testada. Fora: Fazenda Pública, pensão, trabalhista e previdenciário.
- **Escolher o que comparar nos temas:** em cada tema, os botões "Comparar" marcam os tribunais; os números, a comparação, a lista e o endereço da página acompanham. Na lista de temas, "Estado para comparar" escolhe o estado que abre ao lado do STJ em todos (guardado só no navegador), e "Só onde … diferem" passa a valer para ele. O TJSC continua sendo o padrão. O texto que compara o STJ com o TJSC só aparece com os dois marcados; entre o TJSC e outro estado, aparece a diferença já escrita; nos outros pares, o que cada um decide.
- **Revisão de uso no celular (26/12/2026):** o menu mostra Busca, Temas, Cálculo e Pasta; as súmulas e teses do alto da pesquisa abrem ao toque; cada acórdão mostra órgão e relator sem abrir a ementa; nos resumos, decisão com número único é citada pela sigla do tribunal e a data. Medido em 320, 360 e 390 px. Nos temas, a resposta principal fica à vista e cada tópico do resumo abre ao toque (no computador já vêm abertos). "Principais" e "Mais recentes" ficam à mão, em cima da lista. A página inicial avisa que o projeto está em andamento e qual é o foco: TJSC, TRF4, STJ e STF.
- **Topo do tema:** mostra os assuntos que a página cobre; a pergunta desceu para o resumo, como um tópico entre os outros. **Outros estados:** a diferença para o TJSC aparece escrita sem precisar abrir a linha do tribunal.
- **Entendimentos do TST:** 23 temas na área Trabalhista, só com o TST (`"tribunais": ["TST"]`), sobre os 742.256 acórdãos.
  - Uma ementa do TST julga vários assuntos, cada um com título e conclusão próprios. `indexador/tst.mjs` separa o trecho do assunto do tema, e dali saem o resultado e quem recorreu. O resultado do assunto difere do resultado do recurso inteiro em 8% a 30% dos acórdãos, conforme o tema.
  - Conferência por programa, na base de 2025, nos acórdãos que só tratam de um assunto: o resultado achado bate com o do recurso em 97% a 98%, menos na responsabilidade subsidiária (84%). Ali, nos 18 casos lidos, o certo era o resultado do assunto, e o errado era o da base.
  - Isso mostrou dois erros na regra geral do TST, corrigidos em `coleta/superiores.py`: "conhecer dos embargos e não os acolher" contava como aceito, e "dar provimento para julgar improcedente" contava como resultado misto ou negado. Mudam cerca de 2% dos resultados de 2022 e 5% dos de 2025; as trocas foram conferidas por amostra.
  - A página mostra os números por turma, porque elas divergem, e as súmulas, orientações e teses do próprio TST. As súmulas e orientações ficam em `coleta/sumulas_tst.json` (1.172, lidas em 26/12/2026): o site do TST não responde às máquinas do GitHub. Para refazer a lista: `python3 coleta/precedentes_tst.py --sumulas`.
  - Mudou a regra ou as notas de um tema do TST: publicar primeiro o `jurisprudencia-dados-2` e o `-6`, depois o site.
- **Resultado nos TRFs:** "negar provimento à apelação, mantendo a sentença que julgou procedente" contava como "Outro desfecho". Agora vale só o que se decidiu sobre o recurso. Mudou cerca de 4% dos acórdãos do TRF2 e do TRF6; nas amostras lidas depois da mudança, os casos estavam certos.
- **Outros estados nos Entendimentos:** o TJSC é o estado de base (`estado` em `site/config.js`) e abre ao lado do STJ. Qualquer outro tribunal com sigla TJ entra sozinho em todos os temas, em "Ver outros estados", com números próprios e fora das somas. O texto do que o TJDFT decide já está escrito em 88 temas (84 com comparação com o TJSC). Se os dados de um tribunal não responderem, as notas dele ficam "à espera" e não reprovam a montagem.
- **Pesquisa que travava (26/12/2026):** de vez em quando o GitHub Pages prende um arquivo inteiro por mais de um minuto (visto em 1 de cerca de 115 arquivos pedidos depois de esfriar), e nenhum pedido a ele responde, nem por outra conexão nem com outro `?`. O mesmo arquivo com o endereço escrito de outro jeito (`x%2Ebin`) responde em menos de 1 s. `site/fonte_web.js` faz isso sozinho depois de 3 s (até cinco escritas; já houve três presas juntas, no STJ), no site e no plugin.
- **Modo escuro (26/12/2026):** `site/cor.js` segue o aparelho e guarda a escolha da pessoa; as cores ficam no começo de `site/estilo.css`, e cor fixa fora dali é barrada por teste. A lista de acórdãos não espera mais por um arquivo que a hospedagem segura: mostra o que chegou e completa depois.
- **Plugin para IAs (26/12/2026):** `plugin/servidor.mjs` leva a mesma pesquisa ao Claude e ao ChatGPT pelo padrão MCP, só leitura, sem login e sem guardar perguntas. No ar em `https://ementario-mu.vercel.app/mcp`, na conta gratuita da Vercel do dono do projeto; publica sozinho quando a main muda. No Claude, instala pelo marketplace `arthurbcanfild/projeto-jurisprudencia`. O Gemini só aceita conector nos EUA: por enquanto, "Levar para a minha IA". Filtra por câmara e relator e compara câmaras (`comparar_camaras`). O passo a passo para as pessoas está em `site/ia.html`. Testar aqui: `node plugin/servir.mjs`.
- **Publicação rápida (26/12/2026):** mudança só de página, estilo ou texto aproveita o último site publicado (cópia guardada por 30 dias) e troca essa parte, em cerca de 3 minutos. Quem decide é `indexador/rapido.mjs`; na dúvida, refaz tudo. As bases já tratadas ficam guardadas entre uma montagem e outra.
- **Uso do dia a dia (26/12/2026):** botões acima da lista mostram um tribunal de cada vez, com o placar dele; cada decisão da pasta aceita uma anotação; o início lembra as seis últimas pesquisas; "Enviar" abre o compartilhar do aparelho. Anotações e pesquisas ficam só no navegador.
- **"Procuramos no STF, STJ e TJSC. Incluir também: …":** a pesquisa diz em que tribunais procurou e deixa incluir os outros com um toque.
- **Teses que ainda não saíram:** quando a lista do STJ ou do STF diz que o tema já foi julgado, mas não traz a tese, a página diz isso em vez de tratar o aviso como tese. O ITBI já conta que o TJSC aplica o Tema 1348 do STF.
- **Resultado dos recursos:** "dar provimento para julgar improcedente o pedido" conta como recurso aceito, e a preliminar rejeitada não muda o resultado (`regras._eventos`, `ESCONDE` 11). O efeito maior é no TJDFT: "outro desfecho" cai de 4,8% para cerca de 3%.
- **Aviso "A lei mudou":** o campo `leis` em `temas/temas.json` (nome, data, texto curto e link do texto oficial) põe um aviso no alto do resumo. São 47 avisos em 43 temas. Os de lei foram lidos no site da Câmara; os três de decisão do STF, em acórdãos que a aplicam, porque o site de notícias do STF recusa acesso daqui. A busca foi feita nos códigos atualizados da Câmara, que dizem qual lei mudou cada artigo: Penal, Processo Penal, Execução Penal, Processo Civil, Civil, Consumidor, Criança e Adolescente, Maria da Penha, Drogas, Trânsito, Previdência, Assistência Social, Planos de Saúde, Inquilinato, Armas, Hediondos, Tributário, Improbidade, Crimes Ambientais, Falências e Bem de Família.
- **Justiça gratuita, regra nova do STF (ADC 80):** desde 16/9/2026, só se presume a falta de dinheiro de quem ganha até R$ 5.000,00 por mês, em toda a Justiça. Os dois temas de justiça gratuita, o cível e o trabalhista, têm aviso no alto e um ponto do resumo sobre isso, com decisões do STJ, do TJSC e do TST. O site de notícias do STF recusa acesso daqui; o texto da decisão veio dos acórdãos do TST que a copiam, e a data, dos do TJDFT.
- **Pedaços baixados ao mesmo tempo (`site/fonte_web.js`):** cada pedaço do índice tem endereço próprio. No mesmo endereço, o navegador baixava um por vez e um pedido parado segurava os outros. Com internet de celular simulada: STJ de 5,4 s para 3,1 s e TJSC de 7,2 s para 6,6 s.
- **Número do processo em segredo:** a ementa às vezes traz o número incompleto, colado na palavra ou com espaço no meio, e ele escapava. Em 26/12/2026 a regra passou a pegar essas formas e os inquéritos do Ministério Público (`ESCONDE` 18): em cerca de 243 mil textos do TJPR e do TJDFT, os que ainda mostram algum número caíram de 2.096 para 7, todos citações de outras decisões.
- **Trava dos processos em segredo:** `"segredo": false` em `indexador/tribunais.json` deixa de fora os acórdãos "em segredo de justiça" até a amostra do tribunal ser conferida. Valeu para o TJBA até 26/12/2026; hoje nenhum tribunal usa. TJDFT e TJPR foram liberados em 26/12/2026: no TJPR, li todos os textos em segredo à procura de nomes, completei `coleta/prenomes.txt` (de 1.152 para 3.090) e criei a regra do nome ao lado do papel ("(RÉU X)").
- **Tribunal grande em dois repositórios:** `TJDFT@2022-2023` ou `TJDFT@2024-`, na receita dos repositórios de dados, publica só esses anos (`coleta/recortar.py`).
- **Nomes nos processos em segredo:** os 53.534 do TJDFT foram varridos por programa em 26/12/2026, por duas sessões, procurando prenomes conhecidos e palavras incomuns. Sobravam cerca de 20 primeiros nomes soltos ("um homem chamado Fulano", "a testemunha Fulana") e 4 números de processo com um dígito a mais; as regras novas (`ESCONDE` 14) escondem esses. Uma amostra de 22 ementas foi lida por IA, sem nome nenhum. Nenhuma pessoa leu.
- **Tribunal que só informa a data de publicação (TJBA):** com `julgado` vazio, a data de publicação vale na ordem, no ano e no filtro, e o acórdão e a citação dizem "publicado em". Testado com dados inventados, em pasta temporária.
- **Colar a minuta inteira, sem IA (`site/peca.js`, `site/minuta.js`):** o site separa a peça pelos títulos ou parágrafos, acha em cada tópico os assuntos, artigos, súmulas e temas citados, e a pessoa marca quais quer pesquisar. Cada tópico mostra os números, os acórdãos com link oficial e botão de citação, e o tema pronto quando há. A minuta fica só na memória da página: nem ela nem trecho dela vai para o endereço. Há um botão para levar tudo para a IA da própria pessoa, que esconde CPF, telefone e número de processo e só copia depois de ela conferir que tirou os nomes. Testado com três minutas inventadas (consumidor, criminal e previdenciário em texto corrido), no tamanho de celular e de computador, e com uma peça de 113 mil letras. Não testado com minuta de verdade nem no Safari.
- **Busca por súmula, tema, artigo e lei:** "Súmula 7", "Tema 1.069", "art. 14" e "Lei 8.078/90" agora valem como uma coisa só, com ou sem "n." no meio. Antes, "Súmula 7" trazia qualquer ementa com a palavra "súmula" e um 7 em outro lugar. As siglas CDC, CPC, CPP, LEP, CLT, CTN, CTB e ECA também acham o nome por extenso.
- **Pesquisa em várias bases:** um tribunal pode vir dividido por ano e morar em outro repositório de dados (`"onde"` em `indexador/tribunais.json`; modelo em `indexador/repositorio-de-dados.yml`, receita em `.github/workflows/publicar-dados.yml`). Testado com dados inventados: dividido e em outro servidor, dá o mesmo resultado do inteiro. Os repositórios `jurisprudencia-dados-2`, `-3` e `-4` já existem, com o Pages ligado; falta receber as bases.
- **Coleta semanal na nuvem:** baixa o que há de novo, monta o site inteiro, confere os resumos e avisa se algum tema precisa ser refeito. Testada em 26/12/2026.
- **Licença:** desde 26/12/2026, uso não comercial, por decisão de quem mantém o projeto: PolyForm Noncommercial 1.0.0 no código e CC BY-NC-SA 4.0 nos resumos. Usar o site no trabalho é livre. Antes era MIT.
- **Repositório pronto para receber contribuições:** [CONTRIBUTING.md](CONTRIBUTING.md), testes automáticos em cada proposta. Histórico conferido: sem senha, chave, e-mail pessoal ou dado bruto.
- **Remoção de acórdão a pedido:** `node indexador/remover.mjs BASE NUMERO` tira o acórdão na próxima montagem.

- **Visual novo:** no ar desde 26/12/2026, testado no endereço real em navegador automático (Chromium), no tamanho de celular e de computador. Não testado no Safari.
- **TJSC, portal antigo, completo:** 444.159 acórdãos das câmaras, de 22/11/2022 a 08/10/2025. Comparados 15 com a fonte oficial: 15 iguais.

## Em andamento
- **Decisões novas do TJSC (`coleta/informativos_tjsc.py`):** o tribunal publica todo mês, em PDF aberto, o Informativo da Jurisprudência Catarinense, com cerca de 50 decisões e a ementa inteira. As edições 155 a 170 deram 477 acórdãos que a base não tinha, o mais recente de 27/11/2026. É a seleção do próprio tribunal, não tudo o que ele julga. Ficam de fora turmas recursais e decisões que não são acórdão; família, infância e crimes sexuais entram, com os nomes escondidos. Entra no site com a próxima aprovação e depois toda segunda, sozinho.
- **Nomes de partes:** regra corrigida. A antiga às vezes escondia, junto com o nome, um pedaço da frase em ementas em maiúsculas; os acórdãos afetados são relidos no portal (`coleta/reler_tjsc.py`). Na amostra de 90, achou os 90 e corrigiu 16.
- **"Quem recorreu" nos temas:** a conta deduzia quem recorreu só quando o recurso era negado, e isso aumentava o percentual de negados. No tráfico privilegiado a defesa aparecia com 87%; nos acórdãos em que a ementa diz quem recorreu, são 75%. A dedução saiu.
- **Site mais simples (26/12/2026):** o menu ficou com Pesquisa, Temas (antes Entendimentos) e Minha pasta; cobertura e "Como funciona" foram para o rodapé. Uma coluna só em todas as páginas. O placar abre com uma faixa e uma frase, os filtros ficam numa janela e os tribunais, num menu. A gaveta de pastas deu lugar a botões por área. Conferido com os dados reais em 320, 390 e 1280 pontos; não testado no Safari.
- **Cores do resultado:** azul para aceito, escuro para negado, cinza para o resto. Saíram o laranja e o verde, que pareciam dizer "ruim" e "bom".
- **Tarja com quem recorreu ("Negou o recurso da ré"):** regra em `site/nucleo/quem.js` (`donoDoRecurso`), só quando a ementa deixa claro e há um recurso só. Fica de fora no TST. Comparada com o "quem recorreu" de 5.484 acórdãos dos temas: 5.159 iguais; nas diferenças olhadas, mudava só o nome da parte.
- **Pesquisa que ajuda mais:** número do processo com ou sem pontos, "Você quis dizer", tema pronto para frase do dia a dia, aviso do TST em assunto de trabalho e, no alto, a súmula ou tese que fala de tudo o que foi pesquisado (`entendimentos/teses.json`, gerado por `indexador/temas.mjs`).
- **Referência ABNT:** "Copiar em ABNT" em cada acórdão aberto e "Em ABNT" na pasta, em ordem alfabética (`referenciaAbnt` em `site/formatar.js`). Segue a NBR 6023, itens 7.11.3 e 7.11.4, com a mudança de 2025 ("julgado em"). O texto de 2018 foi lido inteiro nesses itens; o de 2025, por um resumo publicado pela ECA-USP. Tribunal novo precisa do nome em `CORTE` (`site/config.js`); um teste cobra.
- **Acompanhar assunto (`site/acompanhar.js`):** o início mostra quantos acórdãos novos entraram na pesquisa que a pessoa acompanha, até 10. Sem servidor, não há e-mail: a conta é feita no aparelho quando ela abre o site e a base mudou. Compara os últimos 180 dias por uma marca de dia, relator e tamanho da ementa; se uma regra nova mudar o texto de uma ementa recente, ela pode aparecer como nova uma vez. Testado simulando acórdãos que faltavam.
- **Abertura mais rápida:** o índice fica guardado no navegador (só a versão atual), vem antes das colunas, e as posições das palavras vêm junto com as listas. Link direto, com celular simulado e os dados do ar: primeira visita de 3,1 s para 2,9 s; volta ao site de 3,1 s para 2,0 s. O que ainda pesa na primeira são 1,7 MB de colunas; dividi-las seria o próximo passo.
- **Para o Google achar (`indexador/paginas.mjs`):** a montagem gera o `sitemap.xml`, com o início, as páginas fixas e uma por tema. Cada página de tema já sai com título, pergunta e resumo escritos; antes vinha vazia e dependia do JavaScript. Os links do site levam ao endereço próprio do tema, e a pasta e o molde `tema.html` ficam fora da busca. Conferido com os 103 temas do ar.
- **Minha pasta (`site/guardados.js`):** os acórdãos guardados ficam no `localStorage` do navegador. Nada é enviado.
- **Revisão visual de 26/12/2026:** a lista de Entendimentos virou a mesma gaveta de pastas do início (no celular, de cerca de 25 telas para menos de 3), com caixa de pesquisa e filtro dos temas em que STJ e TJSC diferem. Na página do tema, "Decisões dos dois lados" abre ao toque no celular e a barra marca a parte que está na tela. Cobertura mais enxuta.

### SEO técnico — 27/12/2026
- A montagem inclui a página de Cálculos no sitemap, gera canônicas e metadados únicos para todas as páginas públicas e mantém Minha pasta, o molde de tema e a página 404 fora da indexação. A data global da base não é usada como `lastmod` de cada URL.
- A mesma função monta o início no HTML de publicação e no navegador. O catálogo de temas tem links nativos em áreas expansíveis se os filtros ainda não estiverem disponíveis. Nenhuma fórmula ou dado jurídico mudou.
- Cartões de compartilhamento usam a imagem existente (1200 × 630), títulos, descrições e texto alternativo. JSON-LD descreve o site, as páginas e caminhos de navegação; o Google não aceita nome de site próprio em subdiretório, como este GitHub Pages, e não há garantia de resultado destacado.
- O sitemap público é `https://projeto-jurisprudencia.fly.dev/sitemap.xml`, indicado também no `robots.txt` do Fly (no Pages esse arquivo não vale: buscadores só o leem no início do host). A exclusão é feita por `noindex` no HTML.
- Search Console: a tag de verificação já está configurada e a montagem a preserva. O dono deve conferir a propriedade com prefixo de URL, confirmar se aparece como verificada e enviar `sitemap.xml` em Sitemaps. Inspecionar o início, Temas e Cálculos e solicitar indexação se necessário. Consultar os relatórios de Páginas e Desempenho para acompanhar cobertura e termos pesquisados; não há prazo garantido para aparecer.

## Depende de uma pessoa
1. ~~Tornar o repositório público~~: feito em 26/12/2026.
2. ~~Publicar~~: feito em 26/12/2026.
3. ~~Juntar o primeiro pedido de alterações na `main`~~: feito em 26/12/2026. O agendamento semanal já vale.
4. ~~Contato para pedidos de remoção~~: preenchido em `site/config.js`.
5. **Endereço do site.** O nome é Ementário e o endereço será ementario.fly.dev, os dois confirmados pelo dono em 29/12/2026. O Fly não muda o nome de um app: é preciso criar o `ementario` na conta do dono (só ele pode) e deixar o antigo redirecionando. O código está pronto no commit 9689dee, do [PR 157](https://github.com/arthurbcanfild/projeto-jurisprudencia/pull/157), fechado de propósito: trazer com `git fetch origin pull/157/head && git cherry-pick 9689dee` quando o app existir. O repositório não muda de nome: os repositórios de dados chamam a rotina dele pelo endereço.
6. **Ler alguns resumos** dos temas antes de divulgar o site.
7. ~~Cadastrar o site no Google Search Console~~: feito pelo dono em 29/12/2026, com o endereço do Fly verificado (código `GOOGLE` em `site/oficial.js`) e o `sitemap.xml` enviado. Daqui a alguns dias, olhar em "Páginas" quantas entraram no Google.

## Números reais

### Acerto das regras
Cada amostra foi lida por outra instância da IA, sem ver o resultado das regras. Nenhuma pessoa conferiu.

| Tribunal | Amostra | Resultado do recurso | Matéria aceitável |
|---|---|---|---|
| STJ | 120 | 119 certos (99,2%) | 111 (92,5%) |
| TJSC, 1ª amostra | 120 | 99 certos (82,5%), 10 não identificados, 11 errados | 111 (92,5%) |
| TJSC, 2ª amostra, depois de corrigir as regras | 120 | 106 certos (88,3%), 9 não identificados, 5 errados | 116 (96,7%) |

- No TJSC, 12 dos 120 da 2ª amostra tinham o mesmo texto padrão, o que pode melhorar um pouco o número.
- Matéria "aceitável" inclui casos de fronteira, como Consumidor ou Civil. Exigindo a mesma matéria: STJ 105, TJSC 88 de 120 na 2ª amostra.
- Nomes: nenhum exposto na amostra do STJ e um em cada amostra do TJSC. A lista de prenomes foi ampliada depois disso e ocultou nomes em mais 125 ementas do STJ.

### Busca
| Medida | Valor |
|---|---|
| 30 pesquisas de teste, 5 primeiros de cada | 140 de 150 tratam do assunto (leitura da própria IA que fez o site) |
| Onde falha | "revisão da vida toda" (a base do STJ quase não tem), "medicamento sem registro na Anvisa", "auxílio-doença", "BPC deficiente renda" |
| Tempo de cálculo | mediana 28 ms, pior 106 ms (computador, sem contar a rede) |
| Dados por pesquisa | mediana 249 KB, pior 2,4 MB |
| STJ: links e ementas comparados com a fonte oficial | 14 de 15 iguais; 1 não pôde ser verificado |
| TJSC: número, ementa, data e relator comparados com a fonte oficial | 15 de 15 iguais (amostra anterior à base completa) |

Busca por significado com modelo pequeno e gratuito: testada e descartada. Acertou menos (67 contra 74) e exigiria baixar cerca de 135 MB no celular.

### Tamanho e custo
| Parte | Tamanho pronto para o site |
|---|---|
| STJ | 291 MB no total do site (cerca de 1,25 KB por acórdão) |
| TJSC | cerca de 1,28 KB por acórdão na amostra; as câmaras têm cerca de 590 mil acórdãos no período |

| Hospedagem | Preço | Limite |
|---|---|---|
| **GitHub Pages** (escolhida) | R$ 0 | 1 GB por site e 100 GB de tráfego por mês; exige repositório público. Na prática, aceitou 870 MB e recusou 983 MB (medidos com `du -sm`); a montagem para em 930 |
| Cloudflare Pages | US$ 0 | Exige criar conta. Até 25 MB por arquivo e [não entrega pedaços de arquivo](https://developers.cloudflare.com/pages/configuration/serving-pages/), de que a busca depende: seria preciso refazer o índice em arquivos pequenos |
| Cloudflare R2 | US$ 0 até 10 GB; depois US$ 0,015 por GB ao mês (US$ 0,0185 para contas novas a partir de 01/01/2027) | Exige criar conta. 20 GB custariam cerca de US$ 0,19 ao mês, além das leituras acima de 10 milhões por mês |
| Hugging Face | US$ 0, sem garantia de espaço público | Exige criar conta. Leitura em pedaços não testada |

Preços lidos em 26/12/2026: [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/), [Hugging Face](https://huggingface.co/docs/hub/storage-limits). A leitura em pedaços, que a busca usa, funcionou em um site do GitHub Pages.

Montagem testada com 465 mil acórdãos em um só tribunal: 882 MB de memória, 131 segundos e pesquisa mediana de 38 ms.

GitHub Actions: cerca de 2.000 minutos por mês grátis em repositório privado; em público, o uso é grátis. A coleta semanal gasta cerca de 5 minutos.

### Quanto cada tema consumiu
Furto foi lido na conversa principal (60 acórdãos, de 35 a 45 mil tokens). Os outros 19 foram lidos por ajudantes, 50 acórdãos cada, de 167 a 261 mil tokens por tema. A conferência das cerca de 680 citações, por outros cinco ajudantes, usou 1,16 milhão. Ela não achou erro de quem ganhou, data ou órgão; cerca de 28 imprecisões foram corrigidas.

| Tema | Acórdãos | Tokens (mil) | Tema | Acórdãos | Tokens (mil) |
|---|---|---|---|---|---|
| Furto e insignificância | 1.204 | 35 a 45 | Reajuste de plano | 514 | 185 |
| Tráfico privilegiado | 6.627 | 182 | Golpe e fraude bancária | 352 | 214 |
| Prisão preventiva | 7.458 | 174 | Atraso de imóvel | 1.033 | 187 |
| Busca domiciliar | 3.184 | 190 | Aposentadoria especial | 254 | 185 |
| Busca pessoal | 2.731 | 167 | Pensão por morte | 156 | 221 |
| Reconhecimento | 1.779 | 183 | Aposentadoria rural | 186 | 202 |
| Prisão por alimentos | 283 | 207 | Improbidade e dolo | 668 | 196 |
| Partilha de bens | 464 | 186 | Concurso público | 322 | 204 |
| União estável | 323 | 191 | Medicamento | 481 | 261 |
| Paternidade | 214 | 202 | Cobertura de plano | 3.187 | 182 |

### Os 22 temas do TST, de 26/12/2026
Onze ajudantes leram cerca de 45 acórdãos por tema, um por um (1.020 notas). Depois, outros nove, que não tinham escrito nada, conferiram cada citação dos resumos com a ementa. Eles corrigiram cerca de 65 frases: a maior parte prometia mais do que a decisão dizia ou tratava recurso barrado como decisão sobre o direito. Os 22 passaram em `conferir_notas`. Nenhuma pessoa leu ainda.

O que ficou marcado como duvidoso, para uma pessoa olhar:
- **Gestante:** o Pleno fixou o marco de 10/10/2023 para o contrato temporário, e as turmas ainda o aplicam de formas diferentes (TST-51a05d3c, da 1ª Turma).
- **Rescisão indireta:** há decisões opostas sobre a falta de um só mês de FGTS. Um acórdão da 6ª Turma (TST-d61346d5, de 9/10/2026) fala em suspensão dos casos do Tema 44, mas a 2ª Turma decidiu um em novembro.
- **Equiparação salarial:** a 6ª Turma decidiu dos dois modos (TST-d1d9ea76 e TST-4a070849).
- **Justa causa:** em 23 acórdãos a justa causa já tinha caído e só se julgou o resto; ficaram neutros.
- **Terceirização no poder público:** parte da diferença entre as turmas pode vir dos fatos de cada caso.
- **Intervalo de almoço:** TST-20966ca1 destoa da regra se os fatos forem de depois da reforma; só o inteiro teor resolve.
- **Improbidade (tema cível):** o aviso sobre o julgamento do STF de 1º/7/2026 (ADIs 7.156 e 7.236) conta só três pontos; o STF decidiu outros, e o acórdão do próprio STF ainda não está na base.
- **Insalubridade:** as turmas divergem se a portaria de 2021 reabriu o direito por calor do sol; em dois acórdãos (373fd08e e 47e3c5ee) a ementa não diz quem recorreu, e o lado foi deduzido do resultado.
- **Periculosidade:** o eletricitário tem decisão da SDI-2 (junho de 2026, 9eb489d8) aceitando a norma coletiva, contra a SDI-1; ficou fora do resumo.
- **Vínculo de emprego:** a suspensão do Tema 1.389 do STF está contada sem link, porque o acórdão que a explica fica fora do filtro do tema.
- **Temas que o TST ainda vai decidir** (28, 38, 42, 44, 96, 103, 107, 117, 204, 210, 212, 293, 297 e outros): quando sair a tese, a montagem avisa que o resumo precisa ser refeito.

### Os 8 temas da quarta leva, de 26/12/2026
Tempo para progredir, regime inicial, desacato, ICMS declarado e não pago, citação por edital, carro vendido e não transferido, leilão de imóvel financiado e fiador. Oito ajudantes leram 525 acórdãos (STJ, TJSC e TJDFT), um por um. Os oito passaram em `conferir_notas`. No fiador e no carro vendido, "quem recorreu" trocava os lados quando o dono do imóvel ou a vítima do acidente é que entrou na Justiça (`partes.invertido`): no fiador, os acertos foram de 10 para 17 em 17.

O que os ajudantes marcaram como duvidoso, para uma pessoa olhar:
- **TJSC-321797628227468114579937595740:** a ementa traz dois textos opostos.
- **Leilão, TJSC:** a 1ª Câmara de Direito Comercial decidiu nos dois sentidos, em 3 e 10/12/2026, se vale a regra da metade da avaliação.
- **Leilão, TJDFT x TJSC:** a diferença sobre o comprador de boa-fé se apoia em uma decisão de cada lado.
- **TJDFT-88deded4 e TJDFT-1c91f16a:** mesmo processo; a segunda decisão reverteu a primeira.

### Os 23 temas da terceira leva e o TJDFT, de 26/12/2026
Oito ajudantes leram cerca de 48 acórdãos por tema (STJ, TJSC e TJDFT), um por um: 1.086 notas. Outros oito já tinham lido 812 acórdãos do TJDFT para os temas que existiam. Os 95 temas passaram em `conferir_notas`, com e sem os dados do TJDFT nos 72 antigos. O tema "vaga em creche" ficou de fora: só 19 acórdãos.

Os trechos citados foram conferidos de novo com a regra de nomes nova (`ESCONDE` 10): nenhum quebrou em 5.214 acórdãos.

O que os ajudantes marcaram como duvidoso, para uma pessoa olhar:
- **Suspensão da CNH, TJDFT x TJSC:** compara falhas de aviso parecidas, mas não idênticas.
- **Crimes em sequência, STJ x TJSC:** a diferença dos 30 dias se apoia em uma decisão do TJSC que negou o pedido por outros motivos.
- **Posse de arma, STJ x TJSC:** a diferença do registro vencido se apoia em um só habeas corpus.
- **Multa penal:** nenhum acórdão lido do TJSC dispensou a multa por pobreza depois de cumprida a pena.

### Os 11 temas de família e crimes, de 26/12/2026
Seis ajudantes leram 571 acórdãos inteiros, do STJ e do TJSC, um por um. Os 71 temas passaram em `conferir_notas` (o trecho citado está mesmo na ementa). As súmulas e os temas citados existem na lista oficial. Falta a leitura por uma pessoa.

| Tema | STJ | TJSC | Tema | STJ | TJSC |
|---|---|---|---|---|---|
| Pensão paga pelos avós | 19 | 14 | Medidas protetivas | 524 | 479 |
| Guarda e visitas | 80 | 216 | Violência doméstica: provas e pena | 380 | 571 |
| Perda do poder familiar e adoção | 98 | 46 | Estupro e importunação sexual | 138 | 84 |
| Valor da pensão | 125 | 324 | Abuso infantil na internet | 58 | 5 |
| Fim da pensão | 103 | 127 | Adolescente: internação e medidas | 324 | 245 |
| Curatela | 36 | 33 | | | |

### Os 24 temas da segunda leva, de 26/12/2026
Entraram as áreas Execução penal, Bancário, Saúde, Imobiliário e Ambiental. Ajudantes leram cerca de 40 acórdãos por tema, do STJ e do TJSC, e completaram com o TJSC os temas antigos que só tinham STJ. Conferência: os 60 temas passaram em `conferir_notas`; 12 acórdãos por trás das diferenças entre os tribunais foram relidos, sem erro. Falta a leitura por uma pessoa.

| Tema | Acórdãos | Tema | Acórdãos |
|---|---|---|---|
| Justiça gratuita | 8.853 | Estupro de vulnerável: prova e consentimento | 1.173 |
| Pena acima do mínimo (dosimetria) | 7.024 | Voo atrasado, cancelado ou mala perdida | 986 |
| Carro financiado tomado por falta de pagamento | 3.729 | Desistir da compra de imóvel | 942 |
| Valor dos honorários que o perdedor paga | 3.618 | Cobrar empresa em recuperação judicial | 851 |
| Indulto e redução da pena por decreto | 3.306 | Erro médico e de hospital | 849 |
| Seguro de vida e invalidez | 2.862 | Embriaguez ao volante | 831 |
| Saída temporária ("saidinha") | 2.514 | Crime ambiental | 802 |
| Falta grave na prisão | 2.274 | Auxílio-doença e aposentadoria por invalidez | 782 |
| Falta ou corte de energia elétrica | 1.569 | Imóvel com defeito de construção | 725 |
| Aluguel atrasado e despejo | 1.479 | Construção em área de preservação | 535 |
| Remição: estudo, trabalho e leitura diminuem a pena | 1.344 | Ofensa na internet, na imprensa e uso de imagem | 481 |
| Prisão domiciliar | 1.247 | ITBI: imposto na compra de imóvel | 461 |

### Os 16 temas de 26/12/2026
Escolhidos pela quantidade de acórdãos em cada área. Oito ajudantes leram 40 acórdãos por tema, do STJ e do TJSC. Conferência: os 36 temas passaram em `conferir_notas`; os números e datas de 129 frases foram comparados com a ementa ou com o texto oficial da súmula ou do tema; 41 acórdãos citados foram relidos. Nenhum erro encontrado. Falta a leitura por uma pessoa.

| Tema | Acórdãos | Tema | Acórdãos |
|---|---|---|---|
| Cartão consignado | 29.522 | Reintegração de posse | 2.327 |
| Juros abusivos | 15.479 | Júri popular | 2.137 |
| Empréstimo não contratado | 9.547 | Prescrição na execução fiscal | 2.055 |
| Nome negativado | 5.057 | Usucapião | 2.017 |
| Auxílio-acidente | 4.383 | Bem de família | 1.791 |
| Acidente de trânsito | 3.856 | Progressão de regime | 1.626 |
| Penhora de salário | 3.847 | Acordo de não persecução penal | 1.484 |
| Dívida da empresa e sócios | 2.828 | Desapropriação indireta | 1.118 |

## Tribunais pendentes e motivo
Testes feitos em 26/12/2026.

| Tribunal | Situação |
|---|---|
| TRF4 | 2026 publicado em 26/12/2026 (`coleta/trf4.py`): 188.270 de 188.378 acórdãos (97 repetidos e 11 sem dados). Os outros anos, inteiros (Santa Catarina, Paraná e Rio Grande do Sul), estão em coleta, uma base por ano (`TRF4-2025`). A pesquisa é aberta, sem captcha nem `robots.txt`, com ementa completa e link oficial. |
| STF | Coletado em 26/12/2026 (`coleta/stf.py`): 50.067 acórdãos de 03/02/2022 a 17/12/2026; com os 181 em sigilo, que ficam de fora, dá o total que o site informa (50.248). O site recusa pedidos sem navegador; a leitura passa pelo [trawl](https://github.com/germondai/trawl), por decisão do dono do projeto, e roda sozinha todo domingo à noite. |
| TJSC depois de 08/10/2025 | Coleta completa em 26/12/2026 (`coleta/tjsc_novo.py`), no `jurisprudencia-dados-4`. A pesquisa nova respondeu sem captcha: 210.209 acórdãos de 09/10/2025 a 18/12/2026, depois de tirar os repetidos, com ementa, decisão e link oficial. Ela não marca processo em segredo; família e crimes sexuais entram, com os nomes escondidos, por decisão do dono do projeto. |
| STJ, parte de 2026 | Íntegras de 2026 lidas em 29/12/2026: 30.333 acórdãos novos, 32.568 que já vinham pelos espelhos e **159.065 sem texto no arquivo do tribunal**. A falha é da fonte: de fevereiro a setembro, e de novo desde 25/11, o zip do dia vem quase vazio (03/09/2026: 168 KB, contra 13 MB em 01/10). Outubro veio inteiro. O tribunal tem trocado esses arquivos (08/09 foi refeito em 01/12), e o coletor relê os dias incompletos a cada rodada. |
| TREs, menos o de SC | Fora da base. A pesquisa da Justiça Eleitoral é uma só e faz uma verificação contra robôs (hCaptcha invisível) a cada busca; da nuvem ela responde 403. O TSE e o TRE-SC entraram por exportação feita pelo dono no navegador (ver "Justiça Eleitoral"); os outros TREs podem seguir o mesmo caminho. |
| STM | Fora da base. Em 29/12/2026 a pesquisa recusou a conexão da nuvem ("Request Rejected"). Falta ver no navegador se ela pede captcha. |
| TST | Coletado em 26/12/2026 (`coleta/tst.py`): 742.256 de 742.636 acórdãos em cinco anos, uma base por ano na release (`TST-2022` a `TST-2026`). Fica no `jurisprudencia-dados-2` (2023 a 2026) e no `jurisprudencia-dados-6` (2022). O `robots.txt` do site pede que robôs não entrem; a coleta foi decidida pelo dono do projeto. O site não responde às máquinas do GitHub, então a coleta semanal não o atualiza. |
| TRF2 | Publicado em 26/12/2026 (`coleta/trf2.py`), inteiro: 338.179 de 338.210 acórdãos (Rio de Janeiro 296.615, Espírito Santo 41.595). Mesma pesquisa do TRF4. |
| TRF6 (Minas Gerais) | Publicado em 26/12/2026 (`coleta/trf6.py`): 126.287 de 126.299, quase tudo de 2025 em diante. Mesma pesquisa do TRF4. |
| TRF3 | A página abre pelo trawl, mas a pesquisa devolveu zero resultado para qualquer busca em 26/12/2026. Tentar de novo. |
| TRF1, TRF5, TNU | O portal do CJF e o do TRF5 derrubam a conexão da nuvem antes de abrir a página. O trawl não resolve isso. |
| TRTs | A pesquisa nacional (Falcão, do CSJT) abre e traz a ementa, mas só entrega 10 por página e não mostra mais de 10 mil por busca. Falta achar o filtro de data. |
| TJTO | Em coleta (`coleta/tjto.py`), cerca de 50 mil por ano, com as turmas recursais. O filtro de data da página não funciona, mas a caixa de pesquisa aceita o intervalo de julgamento. Só publicar depois de conferir a base completa e uma amostra dos casos delicados. |
| TJPA | A página abre, mas a consulta de acórdãos devolveu erro do próprio site em todas as tentativas. |
| TJRJ | A página abre e usa reCAPTCHA. Contagem não feita. |
| TJCE | O endereço da pesquisa leva ao portal geral do e-SAJ. Falta achar o endereço novo. |
| TJRR | Em coleta (`coleta/tjrr.py`), cerca de 8 mil por ano. O site não dá endereço próprio a cada acórdão: o link é o da pesquisa. Só publicar depois de conferir a base completa e uma amostra dos casos delicados. |
| TJDFT | Publicado em 26/12/2026 (`coleta/tjdft.py`), inteiro: 540.148 acórdãos em cinco anos, com as turmas recursais, em duas partes (`jurisprudencia-dados-4` e `-7`). Do total, 53.534 estão marcados pelo site como segredo de justiça: o tribunal publica só a ementa, e eles entram sem o número e sem o link, por decisão do dono do projeto (`regras.sob_segredo`; vale também para os 181 do STF sob sigilo). API aberta, com ementa, decisão e link oficial. |
| TJPR | Coletado (`coleta/tjpr.py`), inteiro, com as turmas recursais, uma base por ano: 1.430.553 acórdãos, de 27/12/2021 a 17/12/2026. O site marca segredo de justiça em cerca de 13%; deles sai só a ementa, com os nomes escondidos, sem número nem link. A pesquisa junta sentenças da Corte Interamericana, que não entram. Os resumos dos temas ainda não têm o texto do TJPR. |
| TJBA | Em coleta (`coleta/tjba.py`), inteiro, com as turmas recursais, uma base por ano: cerca de 200 a 260 mil por ano. O site não informa a data do julgamento: `julgado` fica vazio e `publicado` traz a da publicação. O cabeçalho com os nomes das partes sai, e eles são apagados do resto do texto. O site não marca segredo de justiça; quando as partes vêm só por iniciais, o acórdão entra sem número nem link. |
| TJMG, TJGO, TJSE, TJAP, TJMA | Captcha. |
| TJRS, TJPE, TJMS, TJAC, TJAL, TJAM, TJPI, TJES, TJPB, TJRN, TJRO, TJMT | Recusam a conexão a partir da nuvem. |

## Limites conhecidos
- Até maio de 2026 o STJ publicava só uma seleção de acórdãos nos dados abertos; de junho em diante publica muito mais. O salto em 2026 não significa mais julgamentos.
- **Correção (29/12/2026):** as contagens do TJSC nas páginas dos temas somavam duas vezes os acórdãos que moram em repositório de dados dividido com outro estado (2022 e de 9/10/2025 em diante), desde a entrada da Bahia, em 26/12. No furto por insignificância, por exemplo, apareciam 2.700 e o certo é 2.232. A pesquisa e os acórdãos lidos para os resumos não foram afetados. Agora cada repositório só soma o tribunal que mora nele (`partesDeFora`, em `indexador/temas.mjs`), com teste.
- **STJ, acórdãos que faltam (29/12/2026, em coleta):** os espelhos trazem perto de 1 em cada 5 acórdãos até maio de 2026 (publicados em outubro de 2024: 16.780 no tribunal, 3.574 aqui). O resto vem do conjunto [Íntegras de decisões terminativas e acórdãos](https://dadosabertos.web.stj.jus.br/dataset/integras-de-decisoes-terminativas-e-acordaos-do-diario-da-justica), também CC-BY (`coleta/stj_integras.py`, workflow "Coleta das íntegras do STJ"), uma base por ano de publicação (`STJ-integras-2024`), sem repetir o que veio pelos espelhos. Só saem do texto a ementa e o dispositivo. Conferido em 10 dias de publicação contra os espelhos: 3.738 de 3.740 lidos; nos 1.270 que existem nos dois, turma igual em todos, relator em 1.266, resultado em 1.267 e sigla em 91% (às vezes falta um recurso do meio, como "AgRg" em "EDcl no AgRg no HC"; o número está certo). Sessão presencial antiga não traz a data do julgamento no texto: aí vale a da publicação. Em 2026 há dias em que o zip do tribunal veio quase sem textos, inclusive de 27/11 em diante: ficam anotados e são lidos de novo quando o arquivo for trocado. **Situação em 29/12/2026:** 2023, 2024, 2025 e 2026 lidos por inteiro; em 2022 o portal respondeu 403 logo no primeiro pedido e a rotina parou. Tentar de novo só esse ano, sozinho, depois de umas horas (`ha: [4]`), acrescentar `STJ-integras-2022` ao repositório de dados 10 e trocar o aviso do STJ.
- Os dados do STJ não dizem se o processo corre em segredo de justiça. O site mostra só o que o tribunal já publica, sem nomes de partes.
- TJSC: sem turmas recursais (cerca de 109 mil acórdãos).
- Família, infância e crimes sexuais: por decisão do dono do projeto, de 26/12/2026, entram quando o próprio tribunal publica a ementa, com os nomes escondidos. No portal antigo do TJSC eles eram pulados por engano; os dias em que isso aconteceu são lidos de novo (`coleta/tjsc.py`). O portal não abre o inteiro teor deles nem tem página direta: o link leva à pesquisa do tribunal.
- Os resumos dos temas leram só a ementa, e de uma amostra: "igual" ou "diferente" vale para os casos lidos.
- Regras automáticas erram. O link oficial está em todos os resultados.

- Um prenome raro, fora da lista de `coleta/prenomes.txt`, ainda pode aparecer sozinho em ementa em maiúsculas.

## Decisões
- O limite de 1 GB é de cada site do GitHub Pages. Tribunal que não couber aqui vai para outro repositório de dados, e a pesquisa junta tudo. Com muitos tribunais, só os principais abrem sozinhos ("padrao": false nos outros).
- Índice estático, lido em pedaços pelo navegador: não há servidor para pagar nem para cair.
- **Tamanho da imagem do Fly (29/12/2026):** cabe perto de 8 GB e estava em 7,3. Bahia, Paraná, DF e Roraima somavam 3,8 GB dos 7,1 de dados. Agora todo TJ de fora de SC fica só no repositório de dados, e a página lê de lá. Teste no navegador com cinco pesquisas (TJPR, TJBA, TJDFT): mesmos totais; a primeira leva até uns segundos a mais, as seguintes empatam. Vale a partir da próxima publicação completa.
- **Tribunal com captcha (29/12/2026):** quem responde é o dono, no Chrome dele, e a conversa ligada ao Chrome continua pela página, devagar. Se o site pedir de novo a cada busca ou página, para e fica pendente. Antes, ver se o tribunal já está na RepoJus.
- **Súmulas, temas e teses:** `coleta/precedentes.sh` baixa as três listas, e o site publica as que usou em `dados/precedentes/`. Se a fonte recusar (em 26/12/2026 o STJ respondeu 403 e derrubou uma montagem), vale a cópia que está no ar (ou a de `coleta/reserva/`), com aviso na execução e a data certa na página do tema.
- TJSC: teto de 480 mil acórdãos, os mais recentes (`maximo` em `indexador/tribunais.json`). Hoje a base tem 453.040 e cabe inteira; o site fica com cerca de 700 MB dos 1.000. Baixar o teto tira os mais antigos e derruba os resumos que os citam.

## Como um tema junta tribunais guardados em repositórios diferentes
Em `temas/temas.json`, `"tribunais": ["STJ", "TRF"]` diz quem entra; sem o campo, valem STJ e TJSC. `"TRF"` vale por todos os TRFs, inclusive os que ainda vão entrar. Cada repositório de dados faz a conta dos seus tribunais (`node indexador/temas.mjs --partes`) e o site junta na montagem. **Mudou a regra de um tema desses: publicar primeiro o repositório de dados e depois o site**, senão o tribunal fica de fora (com aviso na execução) até a próxima montagem.

## Ideias para depois
### Escolhidas pelo dono em 26/12/2026 (liberadas para fazer já, sem esperar as coletas)
1. **O que o STJ e o STF ainda vão decidir (feito em 26/12/2026):** página `a-decidir.html` e um bloco em cada tema. `coleta/precedentes_stj.py` passou a ler a ordem de suspensão (`suspende`: todos, segunda, recurso, nenhum ou vazio quando o texto não é claro) e a aceitar os temas julgados pelo filtro da relevância, que o STJ publica sem o tipo preenchido (43 números que antes ficavam fora). `indexador/adecidir.mjs` monta a lista e separa por área, com regras por palavras lidas uma a uma em 26/12/2026. O TST entrou junto. STF e TST não informam data nem suspensão.
2. **Juros do contrato e a média do Banco Central (feito em 27/12/2026):** `site/juros.html`, com a conta em `site/nucleo/juros.js`. As taxas (`site/taxas.json`, 21 tipos de crédito) vêm do Banco Central por `indexador/indices.py`, a cada montagem; em 16 de 17 decisões que citam a série e o mês, a média citada é a mesma (a outra compara com outro tipo de crédito). `site/juros-tjsc.json` tem 684 processos do TJSC de 2025 e 2026 em que a ementa traz uma taxa do contrato e uma média: número, câmara, data, as duas taxas e se o tribunal baixou os juros. Foram lidas 218 decisões fora do padrão ou duvidosas, mais as 104 que baixaram entre 1,5 e 2 vezes a média; das outras, amostras de 24 e 22, todas certas. Resultado: até uma vez e meia a média, o tribunal quase sempre manteve; acima disso, quase sempre baixou. O consignado do INSS fica de fora dessa régua, porque as seis câmaras usam o limite do próprio INSS. A lista de decisões não se atualiza sozinha: para refazer, repetir a leitura.
3. **Pensão atrasada (feito em 27/12/2026):** `site/pensao.html`, com a conta em `site/nucleo/pensao.js`, sobre as mesmas funções da calculadora de sentença (`calculo.js`). Uma parcela por mês, valor em reais ou em porcentagem do salário mínimo (série 1619 do Banco Central, em `indices.json`), o que foi pago no mês e o que foi pago depois. Separa o rito da prisão (três parcelas vencidas antes do pedido, pagas ou não, e as que vencerem depois) do rito da penhora. Pagamento feito depois abate da mais antiga para a mais nova, primeiro nos juros (arts. 354 e 355 do Código Civil). Sem pagamento, dá o mesmo que a calculadora de sentença em 3.000 casos sorteados; com pagamento, o mesmo que uma conta feita à parte, dia a dia. **Índices:** as decisões do TJSC de 2026 que falam disso são poucas e não são iguais (AI 5101326-98.2025: INPC e 1% até 29/08/2024 e Selic depois; AI 5021075-59.2026: INPC e 1% até o fim, como estava no título). Por isso a pessoa escolhe, e as duas estão ligadas na página. Fica de fora: reajuste anual por índice (dá para corrigir o mês em que o valor mudou), 13º e despesas extras.
4. **Valores de dano moral no TJSC (feito em 27/12/2026):** `site/dano-moral.html`, com a conta em `site/nucleo/danomoral.js` e os dados em `site/dano-moral-tjsc.json` (1.943 processos de 2024 a 18/12/2026, 13 assuntos: número, câmara, data, valor, o que o tribunal fez e se é por pessoa; sem ementa). Quem gera é `indexador/dano_moral.py`, à mão, com as bases do TJSC baixadas; não roda na publicação. Só entra a decisão em que a ementa deixa claro o valor que ficou valendo. Conferência: cerca de 750 decisões lidas ao montar as regras; no fim, dois sorteios de 100, com 3 e 2 valores errados, corrigidos junto com os do mesmo tipo. O golpe bancário ficou de fora (16 decisões, pouco). As que vieram do informativo em PDF também, por não terem página própria no tribunal. Para mexer nas regras: `python3 indexador/dano_moral.py --amostra 100 bases…` mostra um sorteio para ler.

**Revisão do visual (27/12/2026), com a skill de front-end:** o início ganhou "Contas e valores", com as quatro ferramentas; o menu das calculadoras cabe em uma linha a partir de 360 px; "Como funciona" tem índice; a página de erro tem o mesmo rodapé; caixas de aviso com a mesma largura no computador; textos que estavam colados em linhas e caixas ganharam espaço; campos da pensão alinhados; exemplo dos campos mais legível no escuro. Ao trocar de página, a capa muda de cor e de altura em vez de piscar (só em navegador que tem o recurso e com animações ligadas).

Ficou fora da escolha: conferir as citações de uma peça.

### Outras
- **Mais temas do TST:** banco de horas, prescrição de dois e de cinco anos, juros e correção da dívida trabalhista, penhora de salário, dispensa em empresa pública e gratificação incorporada.
- **Skill para as principais IAs** (ideia de 26/12/2026): instruções prontas para a pessoa pesquisar no nosso site de dentro do Claude, do ChatGPT e do Gemini, sempre com o link oficial. Hoje a busca roda no navegador, então uma IA que só lê páginas não consegue usá-la: é o primeiro ponto a resolver.
- Nos percentuais dos temas, separar o recurso principal dos agravos internos e embargos de declaração. No TJSC, o principal tem 32% de aceitos em 2025 e em 2026; os outros, menos de 10%, e a parte deles cresceu.
- Levar os TRFs aos outros temas previdenciários e tributários.
- Leis novas que ainda não viraram aviso: Lei 15.498/2026 (justiça gratuita na Justiça Federal; a data em que esse trecho passou a valer não ficou clara, porque parte do artigo foi vetada) e Lei 15.479/2026 (desconto automático da pensão, vale a partir de julho de 2027).
- Refazer os resumos em que o TJSC mudou depois da leitura (a lista sai em cada montagem, em "PRECISAM SER REFEITOS"). Os dois de 26/12/2026, penhora de salário e busca pessoal, foram refeitos no mesmo dia com 96 acórdãos novos do TJSC: ele não mudou de rumo, passou a aplicar os Temas 1230 e 1285 do STJ, e parte da diferença era a conta, que misturava o histórico todo.
- **"Outras orientações" (26/12/2026):** quadro à parte das súmulas, em 61 temas, com 157 enunciados das Jornadas do CJF (`enunciados` em `temas/temas.json`, `coleta/enunciados_cjf.py`). Escolhidos por leitura entre 1.781; ficaram de fora os cancelados e os superados por lei nova, STF ou STJ (direito ao esquecimento, foro do estelionato, solidariedade na improbidade, penhora de salário por honorários). A autorização de reprodução está escrita nas Jornadas de Direito Civil III a VII, Processo Civil III e Comercial I; nas outras não foi achada, e o quadro cita trechos curtos com a fonte. Entraram também 19 enunciados de saúde do CNJ (lista da VIII Jornada, junho de 2026), 7 do Fórum Nacional do Superendividamento e a Súmula 3 do Procon-SP, sobre juros (`coleta/orientacoes.py`, campo `orientacoes` do tema). Senacon ficou de fora: das 119 notas técnicas de 2022 a 2026, quase todas são processos contra uma empresa ou pareceres sobre projeto de lei. As Súmulas 1 e 2 do Procon-SP não tratam de nenhum tema do site. FONAJE bloqueia a leitura automática.
- Busca pessoal: numa triagem só por cabeçalho, 48 das cerca de 57 buscas anuladas pelo TJSC em 2026 eram da 6ª Câmara Criminal. Pede uma leitura própria antes de entrar em qualquer resumo.

### Os 20 temas eleitorais (planejados em 29/12/2026, a pedido do dono)

Escolhidos pelo assunto que o TSE registra em cada processo (dados abertos, eleições de 2022, 2024 e 2026). Os números são de acórdãos desses processos: um processo pode ter mais de um assunto. TRE-SC e TSE lado a lado, como TJSC e STJ. Só dá para escrever depois que as ementas estiverem na base.

| Tema | TRE-SC | TSE |
|---|---|---|
| Contas de candidato: o que leva à desaprovação | 1.530 | 1.353 |
| Propaganda antes da hora | 238 | 908 |
| Notícia falsa na propaganda | 146 | 675 |
| Conduta vedada a agente público | 105 | 547 |
| Abuso de poder econômico | 84 | 553 |
| Abuso de poder político | 86 | 550 |
| Impulsionamento pago na internet | 212 | 411 |
| Fraude à cota de gênero | 21 | 514 |
| Direito de resposta | 82 | 300 |
| Inelegibilidade por condenação criminal | 115 | 215 |
| Contas de partido | 106 | 177 |
| Prova da filiação partidária | 144 | 126 |
| Outdoor e efeito de outdoor | 73 | 182 |
| Compra de votos | 44 | 207 |
| Quitação eleitoral | 31 | 189 |
| Prazo para deixar o cargo (desincompatibilização) | 91 | 106 |
| Contas públicas rejeitadas | 34 | 152 |
| Pesquisa eleitoral sem registro | 31 | 116 |
| Propaganda por WhatsApp e outros mensageiros | 58 | 45 |
| Inteligência artificial e deepfake na campanha | 1 | 74 |

Com poucos do TRE-SC (cota de gênero, contas públicas rejeitadas, pesquisa sem registro e, sobretudo, inteligência artificial), o tema sai apoiado no TSE e diz isso. Ficaram de fora, por volume: corrupção eleitoral, boca de urna, violência política de gênero e troca de partido.

## Próximo passo
**Temas novos em andamento (29/12/2026), a pedido do dono:** criar o máximo de temas, em levas lidas, conferidas e publicadas uma a uma. Os planejados que repetiam os 58 temas de 28/12 saíram da lista. Ordem de publicação: juntar, esperar a montagem do site e rodar **Deploy Fly.io** no modo `temas`. As turmas recursais de SC e o TRF4 de 2024 estão na pesquisa e foram conferidos no endereço real. Continua sozinha só a atualização semanal, que volta em 10/1/2027, depois do recesso. Falta: TRF4 de 2022, e os tribunais de `indexador/pendentes.json`. Ficou para depois: resumos do TJPR nos temas e mais temas.

**42 temas novos (29/12/2026):** 242 no total. Direito do dia a dia (proteção veicular, DPVAT, reembolso do plano, financiamento da casa própria), banco, crime e execução penal. Cada um foi lido por uma ferramenta e conferido por outra: 34 a 57 acórdãos por tema (1.785 no total), citação por citação. Contrabando e descaminho usa só o STJ, porque quem julga é a Justiça Federal. Seguem planejados cerca de 70 temas, que começam quando o dono pedir, em levas pequenas.

**Conferência dos 58 temas de 28/12 ([PR 121](https://github.com/arthurbcanfild/projeto-jurisprudencia/pull/121) e [PR 127](https://github.com/arthurbcanfild/projeto-jurisprudencia/pull/127)):** os 1.354 acórdãos citados existem e estão do lado certo. O problema era a busca: `foraDoTitulo` excluía por pedaço de palavra (`iss` tirava "comissão"; `penal` tirava "cláusula penal"). Com a palavra inteira, comissão de corretagem foi de 52 para 1.097 acórdãos, cláusula penal de 158 para 954 e devolução em dobro de 8,4 para 12,3 mil. Ao escrever essa regra, use `\b` nas palavras curtas e meça antes e depois.

1. **TJBA** (766.568 acórdãos, até 27/10/2026, porque a pesquisa do tribunal responde zero dali em diante; segredo e nomes conferidos em 26/12/2026): 2022 no `jurisprudencia-dados-8`, 2023 no `-9`, 2024 e 2025 no `-11` e 2026 no `-4`. Ligado na pesquisa em 26/12/2026; testado no endereço real com a ficha simulada. Conferido no endereço real em 27/12/2026.
2. **TRF4**: falta 2022, para depois (a coleta semanal começa em 2023: `coleta-tribunais.yml`). **Em janeiro de 2027**, quando nascer a base `TRF4-2027`, acrescentá-la em `publicar.yml` do `jurisprudencia-dados-5`; conferir o mesmo nos outros tribunais divididos por ano (TJPR, TJBA e TST). O `jurisprudencia-dados-5` tem 2023, 2025 e 2026 (cerca de 720 MB); 2024 está no `-10`.
3. **Turmas recursais (TRSC)**: ligadas em 27/12/2026. A atualização semanal começa depois do recesso, em 10/1/2027.
4. Mudou regra em `coleta/regras.py`: publicar de novo os repositórios de dados, além do site.
