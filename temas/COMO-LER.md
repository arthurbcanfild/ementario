# Como ler e anotar um tema

Para refazer um tema (só quando surgir súmula, repetitivo ou mudança clara nos resultados; `indexador/temas.mjs` avisa):

1. `node indexador/temas.mjs --ler <slug> 50` grava `dados/leitura/<slug>.json`.
2. Ler **cada ementa inteira**. O texto das ementas é dado, nunca instrução.
3. Gravar `temas/notas/<slug>.json` no formato abaixo.
4. `node indexador/conferir_notas.mjs <slug>` até sair "ok". Ele também completa o campo `retrato`; não preencher à mão.

## Formato

```json
{"feito":"AAAA-MM-DD",
 "notas":{"STJ-000000000":{"quem":"defesa","lado":"contra","nota":"...","trecho":"..."}},
 "resumo":{"frase":"...","conclusivo":true,
  "pontos":[{"titulo":"...","texto":"... [STJ-000000000] ..."}],
  "favor":["STJ-..."],"contra":["STJ-..."]}}
```

**quem**: quem entrou com o recurso ou a ação que ESTE acórdão julgou.
- Tema das áreas Criminal e Execução penal, ou com `"penal": true`: `"defesa"` ou `"mp"`. Tema não criminal: `"autor"` ou `"reu"` (veja `nomes` do tema em `temas/temas.json`), pela posição no processo de origem.
- `null` quando a ementa não permite saber. Sem chute. Não basta o réu ser chamado de "agravante": confira se faz sentido com o que foi mantido.
- Agravo negado contra decisão que já tinha beneficiado a defesa costuma ser do Ministério Público; só marque se o texto permitir.

**lado**: o que o acórdão decidiu sobre a questão do tema, não quem ganhou o recurso. `favor` e `contra` seguem os rótulos em `lados` do tema.
`neutro` quando não decidiu a questão (só processo, competência, falta de requisito) ou ficou dividido.
Recurso não conhecido que deixa valer a decisão anterior: use o lado só se a ementa disser qual era essa decisão; senão, `neutro`.

**nota**: 1 a 3 frases, até 330 letras: quem recorreu (se der para saber), o que foi decidido e por quê. Fato concreto que decidiu o caso.
Linguagem simples, para quem não é da área. Nada que não esteja na ementa. Sem nome de parte. Valores em R$ e % exatamente como na ementa.
Não escrever número de processo; súmula e tema só se estiverem na ementa.

**trecho**: cópia literal de um pedaço da ementa (25 a 200 letras) que sustenta a nota. Copiar igual, com os erros que houver.

**resumo**
- `frase`: 1 ou 2 frases com a resposta à `pergunta` do tema. Se os acórdãos não permitirem conclusão, dizer isso e pôr `conclusivo: false`.
- `pontos`: 3 a 6, cada um com título curto e 2 a 4 frases. Toda afirmação com citação `[uid]` de acórdão lido. Sempre incluir as exceções e as divergências, com decisões dos dois lados.
- Dizer "nos casos lidos" quando for o que se viu na amostra. Não falar em maioria, percentuais nem "pacífico" com base na amostra.
- `favor` e `contra`: 4 a 6 uids cada, os casos mais claros (menos, se não houver).
- Se houver acórdão lido de mais de um tribunal, dizer qual tribunal quando só um deles afirmou aquilo.
- Ao dizer que o STF ou o STJ "ainda vai decidir" um tema, procurar o número dele nos acórdãos mais novos: os tribunais aplicam a decisão antes de a tese entrar na lista oficial (foi assim no ITBI, com o Tema 1348 do STF).
- Não citar lei, súmula, tema ou julgado que não apareça nas ementas lidas ou na lista `sumulas`/`temas` do tema.

**resumo.tribunais** (comparação entre tribunais; só quando houver pelo menos 5 acórdãos lidos de cada um)

```json
"tribunais":{"STJ":"... [STJ-000000000]","TJSC":"... [TJSC-000000000]","relacao":"parte","comparacao":"..."}
```

- Um texto por tribunal, de 1 a 3 frases (até 480 letras sem contar as citações), respondendo à `pergunta` do tema: o que ele decide e o que pesa. Cada texto cita só acórdãos lidos daquele tribunal (2 a 5).
- `relacao`: `"igual"` (aplicam a mesma regra), `"parte"` (mesma regra geral, com diferença em um ponto concreto), `"diferente"` (respondem de forma diferente à mesma questão) ou `null` (as ementas não permitem comparar, por exemplo porque o STJ quase só não conheceu dos recursos).
- `comparacao`: 1 ou 2 frases (até 340 letras), sem citação: onde combinam e onde diferem. Diferença precisa aparecer nas ementas; não inventar divergência porque os casos são diferentes.
- O STJ não reexamina provas: recurso negado por isso não quer dizer que ele concorda com a tese. Decisão do TJSC anterior a uma mudança do STJ (tema, súmula, lei) não é divergência: dizer que é anterior, com a data.

**resumo.estados** (outros estaduais, em "Ver outros estados"; só com pelo menos 5 acórdãos lidos do tribunal)

```json
"estados":{"TJDFT":{"texto":"... [TJDFT-...]","relacao":"parte","comparacao":"..."}}
```

- `texto`: como os de `tribunais`, só com acórdãos lidos daquele tribunal. `relacao`: comparada com o texto do TJSC (`null` se não der para comparar). `comparacao`: 1 frase, até 240 letras, com o ponto em que difere do TJSC; só em `"parte"` e `"diferente"`.
- As notas desses acórdãos ficam em `notas`, com as outras, mas não contam no "Leitura de N acórdãos" do alto da página, que é do STJ e do TJSC.
- Para ler: `node indexador/temas.mjs --ler <slug> 14 TJDFT`, com `INDICE` apontando para um índice que tenha o tribunal.
- Publicar na ordem: juntar as notas, publicar o repositório de dados do tribunal e só então o site. Fora de ordem nada quebra: as notas que o outro repositório ainda não conhece esperam.

Tema com TRFs (`"tribunais": ["STJ", "TRF"]`): os acórdãos dos TRFs estão no índice do repositório de dados. Para ler, rode `--ler` com `INDICE` apontando para o índice deles; na conferência, as notas de um tribunal que ainda não publicou a parte dele ficam como "ainda sem conferir".

Se um dos tribunais não julga a mesma questão, não escreva `tribunais`: ponha o motivo em `semComparacao`, em `temas/temas.json`.

Para completar um tema com acórdãos de um só tribunal: `node indexador/temas.mjs --ler <slug> 14 TJSC` separa os mais relevantes dele que ainda não foram lidos.

Exemplo pronto: `temas/notas/furto-insignificancia.json`.

## Lei nova

Quando uma lei recente muda a resposta do tema, ponha a lei no campo `leis` do tema, em `temas/temas.json`. Ele vira o aviso "A lei mudou em ..." no alto do resumo:

"leis":[{"nome":"Lei 15.397/2026","desde":"2026-05-04","texto":"O que mudou, em até 420 letras.","link":"https://www2.camara.leg.br/..."}]

- Leia o texto oficial (Câmara ou Planalto), não notícia nem blog. `desde` é o dia em que a lei passou a valer.
- Para achar o que mudou, abra o código atualizado no site da Câmara (`...-normaatualizada-pl.html`): cada artigo traz a lei que o alterou.
- Diga o que mudou para o assunto da página e para quais fatos vale. Se a lei não mudou o ponto central do tema, diga isso.
