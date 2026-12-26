# Andamento

Atualizado em 26/12/2026.

## Pronto
- **STJ, últimos 5 anos: 232.481 acórdãos**, de 02/02/2022 a 26/11/2026, lidos de 559 arquivos do portal de dados abertos.
- Busca com palavras, frases exatas, exclusão e sinônimos jurídicos; filtros; placar; gráfico por ano; copiar citação; "Analisar com a minha IA"; página de cobertura; página de privacidade.
- Proteção de nomes de partes, documentos, telefones e e-mails por regras.

## Em andamento
- Coleta semanal no GitHub Actions (primeiro teste).
- Nova medição do acerto da matéria, com amostra nova.

## Números reais
| Medida | Valor |
|---|---|
| Tamanho do STJ pronto para o site | cerca de 300 MB (1,3 KB por acórdão) |
| Dados baixados por pesquisa no celular | mediana 224 KB, pior caso 2,4 MB |
| Tempo de cálculo da busca | mediana 23 ms, pior caso 101 ms (computador, sem contar a rede) |
| Resultado do recurso (conferência separada, 120 acórdãos do STJ) | 117 certos (97,5%), antes da última correção |
| Matéria (mesma amostra) | 88 aceitáveis (73%), antes da correção; nova medição pendente |

## Tribunais pendentes e motivo
Testes feitos em 26/12/2026.

| Tribunal | Situação |
|---|---|
| STF, TRFs, TNU, juizados | O CJF não responde: derruba a conexão desta nuvem e dá tempo esgotado no GitHub Actions. A API do STF responde 403. |
| TJSC | A busca nova mostra captcha para acesso automático simples. O portal antigo (até 07/10/2025) respondeu sem captcha. |
| TST, TJDFT, TJBA, TJPR, TJSP | Responderam nos testes. Coleta a fazer. |
| TJMG, TJGO, TJSE, TJAP, TJMA | Captcha. |
| TJRS, TJPE, TJMS, TJAC, TJAL, TJAM, TJPI, TJES, TJPB, TJRN, TJRO, TJMT | Recusam a conexão a partir da nuvem. |
| TJCE, TJPA, TJRJ, TJRR, TJTO, TRTs | Em avaliação. |

## Limites conhecidos
- Até maio de 2026 o STJ publicava só uma seleção de acórdãos nos dados abertos; de junho em diante publica muito mais. O salto em 2026 não significa mais julgamentos.
- Os dados do STJ não dizem se o processo corre em segredo de justiça. O site mostra só o que o tribunal já publica, sem nomes de partes, e terá canal de remoção.
- Regras automáticas erram. O link oficial está em todos os resultados.

## Próximo passo
TST, TJDFT e TJSC (portal antigo), nessa ordem de facilidade; nova tentativa no CJF a cada semana.
