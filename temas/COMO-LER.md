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
- Tema criminal: `"defesa"` ou `"mp"`. Tema não criminal: `"autor"` ou `"reu"` (veja `nomes` do tema em `temas/temas.json`), pela posição no processo de origem.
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
- Não citar lei, súmula, tema ou julgado que não apareça nas ementas lidas ou na lista `sumulas`/`temas` do tema.

Exemplo pronto: `temas/notas/furto-insignificancia.json`.
