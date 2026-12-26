# Como entregar um tribunal novo

Para quem escreve coletores (gente ou outra conversa de IA). O site monta a pesquisa sozinho se cada tribunal chegar neste formato.

## O que entra no repositório e o que não entra

- **No repositório, por PR:** só código (`coleta/<sigla>.py`), o workflow (`.github/workflows/coleta-<sigla>.yml`) e testes com texto inventado.
- **Nunca no repositório:** acórdãos, bases, páginas baixadas, senhas ou chaves.
- **As bases** ficam na release `base` deste repositório, uma por arquivo: `coleta/estado.sh enviar SIGLA` guarda e `coleta/estado.sh baixar SIGLA` recupera. Release não conta no limite de 1 GB do site; o limite é de 2 GB por arquivo.

## Tamanho: dividir os tribunais grandes

O índice da pesquisa gasta de 0,9 a 1,2 KB por acórdão, e cada site do GitHub Pages aceita 1 GB. Então:

- Até 700 mil acórdãos em 5 anos: uma base só, `TRF2.sqlite`.
- Acima disso (TJSP, TJRJ, TJMG, TJRS, TJPR e outros): uma base por ano, `TJSP-2024.sqlite`. O campo `tribunal` e o começo do `uid` continuam `TJSP`.

Não é preciso criar repositório por tribunal para coletar. A divisão para publicar (um repositório de dados por tribunal ou grupo) é feita na montagem.

## Formato de cada acórdão

Tabela `acordaos` de `coleta/base.py`. Use `base.abrir(caminho)` e `base.gravar(con, registro)`; não crie outra tabela.

| campo | o que é |
|---|---|
| `uid` | `SIGLA-` + identificador estável da fonte. Só letras, números e hífen. Não pode mudar entre coletas |
| `chave` | `base.chave(tribunal, processo, julgado, ementa)`, com a ementa original, antes de esconder nomes |
| `tribunal` | sigla: `TRF2`, `TJSP`, `STF` |
| `processo` | classe e número, sem UF: `Apelação 0300359-49.2017.8.24.0061`, `AgInt no AREsp 2220032` |
| `classe`, `orgao`, `relator` | como o tribunal escreve, sem "Des." ou "Min." no relator |
| `julgado`, `publicado` | `AAAA-MM-DD`; `julgado` é obrigatório, `publicado` pode ser `None` |
| `ementa` | inteira, em texto simples, já com os nomes escondidos. Sem ementa, não grave |
| `decisao` | o dispositivo ("por unanimidade, negar provimento"), quando a fonte trouxer separado; senão `None` |
| `materia`, `resultado` | calculados pelas regras (abaixo) |
| `link` | endereço oficial que abre aquele acórdão, ou a pesquisa do tribunal já com o número |
| `fonte` | nome curto da fonte |

Só acórdão de colegiado, dos últimos 5 anos (`base.corte()`). Decisão de um só julgador, súmula e despacho ficam de fora.

## Regras prontas: não reescreva

O melhor modelo é `coleta/trf4.py` (`converter`, `classificar`). Em resumo:

- `regras.juntar(texto)` limpa espaços; `regras.sem_rotulo(ementa)` tira o "EMENTA:" do começo.
- `regras.registrar_julgadores([relator])` antes de esconder nomes, para o relator não ser escondido. Ao abrir uma base que já existe, registre todos os relatores dela.
- `regras_tj.esconder(ementa)` esconde nomes de partes; `regras.esconder_na_decisao(decisao)` faz o mesmo no dispositivo.
- `regras_tj.materia(ementa, orgao, classe, competencia)` e `regras_tj.resultado(ementa)`; se houver dispositivo separado, tente antes `regras.resultado(decisao)`.
- Processo em segredo de justiça (família, infância, crimes sexuais) entra quando o próprio tribunal publica a ementa, sempre com os nomes escondidos. Sem ementa publicada, fica de fora.

Se um tribunal escrever o resultado de um jeito que as regras não entendem, acrescente a regra com um teste em `testes/test_regras.py`, sem mudar o que já funciona, e aumente `VERSAO`.

## Coleta

- Python só com a biblioteca padrão, até cinco pedidos ao mesmo tempo por tribunal, com pausa, e parando sozinho se o site começar a falhar.
- Precisa **retomar de onde parou**: cada fatia lida (dia, semana, órgão) vai para a tabela `arquivos` com o total que o site informou. Fatia incompleta não é marcada como lida.
- Opção `--horas N` para parar antes do limite de 6 horas do GitHub Actions e guardar o que já tem.
- Comece pelos meses mais novos e venha voltando: assim o site já fica útil antes de terminar.
- `coleta/coletar.sh` baixa a base, coleta, roda `coleta/reprocessar.py` e envia. Acrescente o tribunal à lista de `coleta-tribunais.yml`.

## O que escrever no PR

1. Por tribunal: quantos acórdãos o site oficial informa por ano e quantos foram gravados.
2. O percentual de `resultado = 'nao_identificado'` e de `materia` por tipo.
3. Dez exemplos conferidos no site oficial (só `uid` e link, sem copiar ementa).
4. O que não foi testado e o que falta.

Ordem que mais ajuda quem usa o site: STF, TRF4, TST, outros TRFs, TJSP, TJRS, TJPR, TJMG, TJRJ, demais.
