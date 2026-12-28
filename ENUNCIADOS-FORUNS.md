# Catálogo de enunciados dos fóruns

O catálogo complementa as súmulas, teses e os enunciados do CJF/CNJ já existentes. Enunciados de fóruns não são acórdãos, súmulas de tribunal nem precedentes vinculantes.

## Fontes e cobertura inicial (consulta em 28/12/2026)

| Coleção | Referências numeradas | Fonte |
|---|---:|---|
| FONAJE – Cíveis | 178 | [Portal do FONAJE](https://fonaje.amb.com.br/enunciados/) |
| FONAJE – Criminais | 133 | [Portal do FONAJE](https://fonaje.amb.com.br/enunciados-criminais/) |
| FONAJE – Fazenda Pública | 17 | [Portal do FONAJE](https://fonaje.amb.com.br/enunciados-da-fazenda-publica/) |
| FONAJEF | 226 | [AJUFE](https://www.ajufe.org.br/foruns/fonajef/enunciados-fonajef) |
| FONAVID | 81 | [Consolidação do XVII FONAVID no TJSE, de 14/11/2025](https://www.tjse.jus.br/portaldamulher/arquivos/enunciados_atualizados_fonavid_2025.pdf) |

São 635 referências, das quais 111 têm situação histórica na fonte, e 31 sínteses editoriais relacionadas a 18 temas. As datas/edições descrevem as listas localizadas; não certificam que não houve encontro posterior nem a validade jurídica de todo item. O acesso automatizado direto ao CNJ/FONAJE retornou 403; a listagem pública indexada do portal do FONAJE permitiu conferir a numeração e situações, e as outras duas fontes foram consultadas diretamente.

## Política editorial

- Guardar número, série, fonte, edição, data de consulta, situação publicada e assuntos para localização. Os assuntos são termos de indexação, extraídos de vocabulário jurídico e revistos pontualmente; a busca não é uma pesquisa integral da redação oficial.
- Não republicar integralmente as listas dos fóruns sem verificar a autorização aplicável. A síntese editorial, quando presente, não é a redação oficial: o botão copia a referência, e a fonte é acessível pelo link.
- Cancelados, revogados, substituídos e renumerados ficam fora da lista geral, mas são recuperáveis pelo número explícito ou pela opção de históricos. A categoria se refere à situação indicada pela fonte, não à vigência de uma lei.
- Redação antiga, alteração legislativa ou precedente posterior exigem cautela. Notas pontuais vinculam a Lei 13.728/2018, o Tema 506 do STF e a Súmula 438 do STJ. As notas não constituem revisão exaustiva do estado do Direito.
- As relações com os temas são manuais e limitadas a pertinência temática; não se confunde um enunciado com entendimento de um tribunal, nem se altera a comparação de julgados ou o resumo jurisprudencial por inferência.

## Manutenção e publicação

O arquivo `coleta/enunciados_foruns.json` usa uma coleção por origem/série. Cada registro tem `numero` (inteiro), `assuntos` (lista), e campos opcionais `situacao`, `nota`, `conferir`, `link`, `resumo` e `temas` (slugs). Use `situacao` apenas para registrar a saída histórica indicada na fonte; dúvidas de superação jurídica ficam em `nota`, com fonte oficial quando possível. Antes de atualizar, confira todas as coleções oficiais, inclusive itens renumerados e alterações de redação; não sobrescreva a lista com resposta parcial ou página de erro.

O build estático de `indexador/paginas.mjs` gera `enunciados.json` e o suplemento `orientacoes-foruns.json`. A página de tema combina esse pequeno suplemento com as orientações que já estavam na base. Uma falha no carregamento do suplemento não bloqueia a visualização dos acórdãos. Não é necessário baixar, reindexar ou republicar milhões de julgados. O deploy rápido do Fly inclui os arquivos novos; futuramente, a coleta de acórdãos permanece independente.

Valide com `npm run teste`. A publicação do catálogo fica separada do andamento da coleta de tribunais.
