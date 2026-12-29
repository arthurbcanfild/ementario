# Como escrever um modelo de petição

Cada modelo fica em `site/peticoes/<slug do tema>.json` e aproveita um tema que já tem as decisões lidas em `temas/notas/<slug>.json`. O site monta a peça no aparelho da pessoa: ela preenche os campos, marca os argumentos e baixa em Word. **Modelo de referência: `site/peticoes/furto-estacionamento.json`.** Leia esse arquivo antes de escrever outro.

## O que é de cada lugar

- `site/nucleo/peticao.js` já escreve o endereçamento, a qualificação das partes, a gratuidade, a prioridade, a citação da parte ré, as custas e honorários (só na vara cível), as provas, o valor da causa e a assinatura. Não repita isso no modelo.
- O modelo traz só o que é do assunto: fatos, argumentos, pedidos e documentos.
- As decisões entram **só pelo UID**. O site põe a referência. Nunca digite número de processo ou relator; o único texto de decisão é o de `trechos`, copiado da ementa.

## Formato

```
{ "slug", "titulo", "area", "frase" (uma frase: para que casos serve),
  "modelo": { "nome", "link" },            // de onde veio a ideia dos campos: abra o link e confira que é mesmo esse modelo
  "empresa": { "autor": false, "reu": true }, // quem costuma ser empresa
  "juizo": "jec", "vara" ou "familia",
  "tema": "slug",                         // só quando o modelo não tem o mesmo nome do tema de onde vêm as decisões
  "representado": "autor" ou "reu",        // só quando há criança ou adolescente, e de que lado
  "tambemMaior": true,                     // o mesmo pedido serve a quem já fez 18 anos: a tela pergunta a idade
  "partes": { "autor", "reu" },            // em família: como chamar cada lado na tela
  "nomes": { "autor": "exequente", "reu": "executada" }, // quando a peça não diz "parte autora" e "parte ré"
  "ajudaCausa": "como o site chega ao valor da causa",
  "avisos": [ "prazo, exceção ou caso em que o modelo não serve; o primeiro fica sempre à vista, os outros abrem com um toque" ],
  "autor": { … }, "reu": { … } }
```

Cada lado (`autor` = quem entra com a ação; `reu` = quem se defende, peça `CONTESTAÇÃO`):

- `quem` e `outro`: como chamar cada parte na tela ("Passageiro", "Companhia aérea").
- `acao`: nome da ação em maiúsculas. Pode ser um campo de `escolha`: `"{peca}"`.
- Só quando a peça foge do comum: `abre` (no lugar de "propor a presente" ou de "na ação proposta por…,"), `processo` (pede o número também na inicial, com esse rótulo), `citacao: false` e `custas: false` (o site não escreve esses pedidos), `peca` (nome da peça na tela). Exemplo: `cobrar-pensao-atrasada.json`.
- `avisos`: os que só servem a este lado (prazo da defesa, por exemplo). Saem antes dos avisos do modelo.
- `citacao`: pedido de citação próprio, quando a lei do assunto manda diferente do Código de Processo Civil.
- `campos`: `{ id, nome, tipo, ex, ajuda, soma }`. `tipo` é `texto`, `longo`, `data`, `valor`, `escolha` (com `opcoes`: `[[valor, rótulo]]`) ou `gastos` (com `itens`: a pessoa preenche o valor de cada um e a peça traz a soma e a lista). `ex` é obrigatório em texto e longo e **mostra a gramática que a frase pede**. `soma: true` nos valores que entram no valor da causa; `soma: 12` multiplica (doze prestações da pensão); com um campo em `12` e outro em `-12`, vale a diferença, e só se os dois estiverem preenchidos. `link: [página, texto]` põe um link para uma página do site abaixo do campo. Não use os ids reservados (`autor_…`, `reu_…`, `comarca`, `vara`, `processo`, `advogado`, `valor_causa`).
- `fatos`: parágrafos com `{campo}` no lugar do que muda. `{ "se": "id do argumento", "texto": "…" }` só entra se o argumento estiver marcado.
- `argumentos`: de 4 a 7 por lado.
- `pedidos`: frases que completam "a parte autora requer:", em minúscula e sem ponto no fim. Aceitam `se`. Pedido urgente leva `"antes": true`.
- `provas`: documentos a juntar, 5 a 8 itens curtos.

Cada argumento:

- `id`, `titulo`: a tese em uma frase simples. Aparece só na tela.
- `topico`: o título formal que sai na peça ("Da responsabilidade objetiva da parte ré").
- `marcado`: `true` só no que serve a quase todos os casos (2 ou 3 por lado).
- `quando`: em que caso usar, em linguagem comum.
- `texto`: 1 ou 2 parágrafos com a norma e a tese. A lei vai no corpo da frase ("Nos termos do art. 14 do Código de Defesa do Consumidor, …"), nunca entre parênteses. Se houver `transcreva`, o último parágrafo apresenta a súmula e termina em dois-pontos.
- `fontes`: toda lei, súmula ou tema citado no texto. Formato: `CDC 14 §3 II`, `CC 927 pu`, `CPC 300`, `JEC 3 I`, `LOC 59 §1 IX`, `PLANO 13 pu II`, `CBA 251-A`, `CTB 29 II`, `LGPD 42`, `STJ S130` (súmula), `STJ T1156` (repetitivo), `STF RG210` (repercussão geral), `STF SV7`. Para ler o texto oficial antes de citar: `python3 indexador/peticoes.py PASTA_DAS_LEIS "CDC 14 §3" "STJ S130"`.
- `transcreva`: a súmula ou tese a copiar inteira na peça (no máximo uma por argumento, e só se for curta).
- `cite`: 2 ou 3 de `aceitou`, as que mais ajudam: ementa clara sobre o ponto, mais recentes, STJ e TJSC. **Leia a ementa inteira de cada uma antes de escolher.** Evite repetir a mesma em vários argumentos.
- `trechos`: para cada UID de `cite`, a **cópia exata** da parte da ementa que decide o ponto (1 a 4 frases, até uns 700 caracteres). Corte no meio se marca com ` [...] `. Prefira a tese de julgamento ou o item numerado ao cabeçalho em maiúsculas. O site só usa o trecho se ele estiver, letra por letra, na ementa publicada.
- `caso`: 1 ou 2 parágrafos que ligam a norma e os julgados aos fatos, com `{campos}`. O primeiro começa com "No caso concreto," (o site alterna a expressão entre os tópicos). O último fecha com a conclusão ("Logo, …", "Assim, …").
- `preliminar`: `true` só na defesa, para falha do processo (citação, competência): o argumento sai em "Da preliminar", antes do mérito.
- `rebate`: parágrafo que enfrenta a posição contrária ("Embora haja decisões que …, …"). Só quando houver uma diferença de verdade.
- `contra`: aviso para a pessoa, fora da peça: o que derruba este argumento e como se preparar. Obrigatório se houver `recusou`.
- `aceitou` e `recusou`: UIDs das decisões lidas **que decidiram este ponto**, a favor e contra **este argumento** (não o tema). É daí que sai "aceito em 12 de 15 decisões lidas". Conte todas as que tratam do ponto, inclusive as contrárias. Decisão que não chegou ao ponto (só tratou de prova, prazo ou recurso) fica fora. Na defesa, o que recusa o argumento do réu é o que aceita o do autor.

Na peça, a ordem de cada tópico é: norma e tese, súmula, julgados em recuo com a referência, caso concreto, resposta à posição contrária.

## Família

**Modelo de referência: `site/peticoes/pensao-para-filho-menor.json`.** Com `"juizo": "familia"`, o site já escreve a vara da família, o segredo de justiça (art. 189, II, do Código de Processo Civil), a assinatura por advogado(a) ou Defensoria e, na inicial, a intimação do Ministério Público. Com `"representado"`, escreve a qualificação de até seis irmãos e de quem os representa ou assiste, conforme a idade; `{autor_rep_quem}` (ou `{reu_rep_quem}`) traz "sua mãe", "seu pai" etc. As siglas de lei são `ALIM` (Lei 5.478/1968) e `ECA`.

- Diga nos avisos quando o modelo não serve e o que procurar no lugar.
- Lembre a Defensoria Pública e, se couber, a violência em casa.
- O assunto novo entra em um grupo da lista em `ASSUNTOS`, no `site/modelos.js`.

## Como escrever

Na tela (`titulo`, `quando`, `contra`, `avisos`, `ajuda`): português simples, frases curtas, como em uma conversa.

Na peça (`topico`, `texto`, `caso`, `rebate`, `fatos`, `pedidos`): linguagem forense em dose moderada, técnica e impessoal.

- Parágrafo de 2 a 5 linhas, com uma ideia. Frase na ordem direta.
- Vá direto ao ponto: nada de frase que só anuncia o que vem, nem de repetir a lei que acabou de ser citada.
- Evite dois-pontos para explicar no meio da frase, "não é X, mas Y", adjetivos em série, metáforas e latim. A conclusão se apoia no dado do caso.
- "A parte autora", "a parte ré": nunca suponha o gênero de ninguém. A concordância precisa servir a pessoa ou empresa.
- **Nada de promessa.** Não diga que o pedido será aceito. Não afirme como regra o que as notas mostram dividido: escreva a tese como argumento e avise em `contra`.
- Direito em vigor na data de hoje: confira a lei no texto oficial e os temas em `dados/precedentes`. Se o resumo do tema diz que algo mudou ou está suspenso, avise em `avisos` ou `contra`.
- O texto é nosso. Os modelos de fora (TJDFT no consumidor e no civil, Defensorias do Distrito Federal e de Pernambuco em família) servem para saber que dados pedir; não copie frases deles.
- Não invente fato, número, prazo ou valor. Valor de dano moral não se sugere: é campo da pessoa.
- Correção e juros: use só "com correção monetária e juros legais".

## Conferência

`TEMA=<slug> node --test testes/peticoes.test.mjs` confere UIDs, campos, leis e contagem de um modelo. `python3 indexador/peticoes.py --trechos PASTA_DOS_TEMAS_PUBLICADOS` confere, letra por letra, se cada trecho está na ementa. Depois de todos prontos, `python3 indexador/peticoes.py PASTA_DAS_LEIS` refaz `indice.json` e `fontes.json`, e o teste roda inteiro.
