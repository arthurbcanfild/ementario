# Andamento da Expansão — Pesquisa Legislativa e Inteligência Jurisprudencial

Documento de acompanhamento técnico contínuo para continuidade entre sessões e agentes (Antigravity, Claude, ChatGPT).

- **Branch de trabalho:** `feat/pesquisa-legislativa-inteligencia-jurisprudencial`
- **Base de partida:** `main` (`84b64e6`)
- **Atualizado em:** 28/12/2026
- **Restrições ativas:**
  - Não executar coleta ou atualização da base de produção durante o recesso (até 7 de janeiro de 2027).
  - Não realizar merge na `main` nem deploy em produção sem autorização expressa.
  - Preservar integralmente a reformulação visual recente (design system, modo escuro, preferências de leitura `Aa`) e otimizações do Fly.io (1 máquina `iad`, 256 MB RAM, HTTP Range, cache versionado, zero servidores/bancos/APIs pagos).

---

## Status das etapas

| # | Etapa | Status | Arquivos principais |
|---|---|---|---|
| 1 | Análise inicial da arquitetura e histórico | Concluída | Arquitetura mapeada; baseline validado (153 testes JS + 88 Python). |
| 2 | Normalização legislativa, dicionário e testes | Concluída | `site/nucleo/legislacao.js`, `testes/legislacao.test.mjs` |
| 3 | Índices legislativos e motor de busca | Concluída | `indexador/montar.mjs`, `indexador/legislacao.mjs`, `site/nucleo/busca.js`, `testes/busca-legislacao.test.mjs` |
| 4 | Filtros legislativos e catálogo por legislação | Concluída | `site/filtros.js`, `site/sugestoes.js`, `site/app.js`, `site/legislacao-catalogo.js`, `site/entendimentos.html`, `site/entendimentos.js`, `site/estilo.css` |
| 5 | Extração e cruzamento global de citações | Concluída | `site/nucleo/citacoes.js`, `site/conferir-citacoes.js`, `indexador/montar.mjs`, `indexador/citacoes.mjs`, `testes/citacoes.test.mjs` |
| 6 | Ordenação "Mais citados" e navegação jurisprudencial | Concluída | `site/nucleo/busca.js`, `site/pecas.js`, `site/relacionados.js`, `site/leitor-acordao.js`, `site/app.js`, `testes/recomendacoes-navegacao.test.mjs` |
| 7 | Recomendações de decisões relacionadas | Concluída | `site/nucleo/recomendacoes.js`, `site/relacionados.js`, `testes/recomendacoes-navegacao.test.mjs` |
| 8 | Infraestrutura Fly.io, UX/UI, desempenho e revisão final | Concluída | `package.json`, `indexador/rapido.mjs`, `deploy/fly/nginx.conf`, `deploy/fly/baixar.py`, benchmark real medido e documentado abaixo. |

---

## Decisões arquiteturais registradas

1. **Normalização legislativa (`site/nucleo/legislacao.js`):**
   - Catálogo expansível com mais de 45 diplomas brasileiros (CF, CC/2002, CC/1916, CP, CPC/2015, CPC/1973, CPP, CDC, CTN, CTB, CLT, ECA, LEP, Lei Maria da Penha, Lei de Drogas, Juizados Especiais, Estatuto do Desarmamento, Benefícios Previdenciários, Improbidade Administrativa, Inquilinato, Licitações 14.133/2021 e 8.666/1993, LGPD, LOAS, Planos de Saúde, Recuperação Judicial, LEF, LACP, LINDB, etc.), com links oficiais do Planalto e diferenciação explícita entre redação vigente e redações anteriores/revogadas.
   - Identificadores canônicos hierárquicos (`L11343:33:P4` -> `L11343`, `L11343:33`, `L11343:33:P4`).
   - Precisão prioritária: não atribui artigo sem diploma (`art. 5º` isolado), não confunde Conflito de Competência (`CC 180.123`) ou anos (`CPC 2015`, `CPC 1973`) com artigos e não atribui `"Lei de Licitações"` genérica sem número/adjetivo.
2. **Índices legislativos nas listas invertidas existentes (`~l:<id>`):**
   - Tokens canônicos gravados no mesmo mapa `termos` de `indexador/montar.mjs` com `ps: []`.
   - O prefixo `~l:` ordena após todos os termos comuns (`~` = ASCII 126), sem fragmentar blocos de dicionário de texto.
   - Compatível automaticamente com HTTP Range, `deploy/fly/compactar.py`, `deploy/fly/nginx.conf` e cache versionado de `site/fonte_web.js`.
   - Retrocompatibilidade: `indice.json` recebe `leg: 1`; índices antigos sem `leg: 1` usam fallback textual transparente em `Tribunal.listaLegislacao()`.
   - Filtro legislativo (`filtros.legislacao`) é aplicado como máscara estrita obrigatória antes da pontuação: as heurísticas de ampliação nunca retornam decisões sem o dispositivo escolhido.
3. **Catálogo global de legislação (`indexador/legislacao.mjs` -> `dados/legislacao.json`):**
   - Cada parte gera `legislacao.json` compacto (diplomas, artigos, série anual e coocorrências). `indexador/legislacao.mjs` agrega partes locais e remotas (`onde`), tolerando partes ainda não migradas.
   - Em `site/entendimentos.html`, alternância limpa "Por assunto" / "Por legislação", carregando `dados/legislacao.json` sob demanda, com visão de artigo (tribunal, período, ordem, evolução temporal, artigos co-citados e decisões ao vivo).
4. **Citações internas globais e grafo HTTP Range (`site/nucleo/citacoes.js`, `indexador/citacoes.mjs`):**
   - `montar.mjs` gera `citacoes-extracao.bin` por parte (já respeitando `retirados`, `semSegredo` e `maximo`, e nunca enviado ao navegador nem baixado para a imagem Docker do Fly).
   - `indexador/citacoes.mjs` cruza referências entre todos os tribunais e repositórios, elimina autocitações, duplicações e ambiguidades, e distingue `escopo: "acordao"` (1 acórdão) de `escopo: "processo"` (vários acórdãos no mesmo processo).
   - Saídas versionadas em `dados/citacoes/`:
     - `meta.json` (inclui `tribunaisProcessados` para jamais exibir "0 citações" em tribunal não processado).
     - `contagem-<parteId>.bin` (coluna `Uint32Array` + `Uint8Array` comprimida com `deflate-raw`, carregada sob demanda).
     - `grafo-idx.json` + `grafo-<k>.bin` (blocos ordenados de 64 processos consultados em 1 requisição HTTP Range de ~2–5 KB).
5. **Leitor de acórdãos e recomendações locais (`site/leitor-acordao.js`, `site/relacionados.js`, `site/nucleo/recomendacoes.js`):**
   - Seção expansível "Jurisprudência relacionada" carregada sob demanda ao abrir: (1) Referências citadas (distinguindo ligação confirmada no grafo vs busca aproximada pelo número), (2) Citações recebidas, (3) Decisões relacionadas.
   - Navegação empilhada no próprio leitor (`← Voltar ao acórdão anterior`), preservando todas as ações (Copiar citação, Guardar, Comparar, Caderno, Destacar trecho).
   - Motor de recomendação local 100% sem IA/APIs pagas: combina artigos/subdivisões (com amortecimento de dispositivos genéricos como `CF:5`, `CPC:1022`), súmulas/temas, precedentes citados em comum, termos salientes (reaproveitando BM25/listas invertidas), matéria, classe, tribunal e proximidade temporal, sem viés por popularidade e com aviso de que decisões relacionadas podem ter conclusões jurídicas diferentes.

---

## Medição real de desempenho e infraestrutura (Antes vs Depois)

Medição executada em corpus sintético realista de **10.000 acórdãos** distribuídos em **3 tribunais (STJ, TJSC, STF)** com referências legislativas, citações cruzadas entre tribunais e múltiplos acórdãos por processo, comparando o código da `main` (`84b64e6`) com esta branch.

| Métrica | Antes (`main`) | Depois (expansão) | Avaliação / Projeção (5,9M acórdãos) |
|---|---|---|---|
| **Tamanho dos índices (publicados no Fly)** | 1,50 MB (10k docs) | 1,62 MB (10k docs) | **+8,2%** neste corpus denso (~2–5% em ementas reais mais longas); `citacoes-extracao.bin` (batch) fica fora da imagem Docker. `legislacao.json`: 7,8 KB (10k) / ~150–300 KB (5,9M). `citacoes/`: 2,7 KB (10k) / ~15–35 MB (5,9M, lido sob demanda). |
| **Memória do navegador (heap delta na busca)** | 8,18 MB | 1,85–7,29 MB | Praticamente neutra (~0 MB extra até usar ordenação por citações ou abrir o leitor/catálogo legislativo); nenhum índice completo é carregado. |
| **Tempo de pesquisa (texto comum: "dano moral")** | 60,7 ms | 20,5 ms | Sem regressão; mesmos blocos de texto/dicionário (`~l:` ordena ao final). |
| **Tempo de pesquisa legislativa ("CPP 226")** | 21,5–35,5 ms | **5,6–11,5 ms** | **~3–6× mais rápida** (consulta direta à lista invertida `~l:cpp:226`). |
| **Tempo de ordenação por citações / grafo / recomendações** | N/A | 16,8 ms / **1,7 ms** / 20,6 ms | Grafo usa 1 HTTP Range (~1,7 ms); recomendações reaproveitam BM25 + lista legislativa (~20 ms). |
| **Tráfego transferido (busca comum)** | 36,0 KB (25 reqs) | 36,4 KB (26 reqs) | **+0,4 KB (+1,1%)** — impacto desprezível. |
| **Tráfego transferido (busca legislativa "CPP 226")** | 116,1 KB (43 reqs) | **6,2 KB (9 reqs)** | **Redução de 94,6% no tráfego** (18,6× menor). |
| **Tráfego sob demanda (grafo de citações / recomendações)** | N/A | **2,2 KB (2 reqs)** / 29,6 KB | Carregado exclusivamente ao expandir "Jurisprudência relacionada". |
| **Tempo de indexação (batch, 1 núcleo)** | 656 ms (10k docs) | 1.465 ms (`montar` 1.315 ms + `leg` 54 ms + `cit` 96 ms) | ~7.600 docs/s por núcleo (~52 s por repositório de 400k docs em paralelo no GitHub Actions, muito abaixo do limite de 180 min). Otimizado com pré-verificações e busca ancorada em `art.` + `soProcessos: true`. |
| **Tamanho da imagem Docker (site estático + dados)** | `site/` 6,63 MB | `site/` 6,74 MB (**+114 KB** bruto / ~30 KB gzip) | Acréscimo de código desprezível; compatível com `deploy/fly/compactar.py` (verificado) e VM Fly.io de 256 MB RAM (Nginx `sendfile on`, zero processos extras). |

---

## Testes executados

- **Suíte completa (`npm run teste`):**
  - **177 testes JS** passando (0 falhas), incluindo:
    - `testes/legislacao.test.mjs` (normalização, variações, artigos com letras/parágrafos/incisos/alíneas, referências consecutivas, versões CPC/73 vs CPC/15 e CC/16 vs CC/02 e Licitações, ambiguidades, autocomplete, filtro e catálogo UI).
    - `testes/busca-legislacao.test.mjs` (hierarquia `L11343:33:P4` / `33`, `CPP 226`, `CDC 14`, `Dano moral + CDC 14`, filtro estrito imune à ampliação, versões, compatibilidade com índices antigos, consolidação parcial).
    - `testes/citacoes.test.mjs` (CNJ, antigos, classes superiores, súmulas, SV, temas, autocitação, duplicações, colisões entre tribunais/classes, cruzamento global e distinção `acordao` vs `processo`).
    - `testes/recomendacoes-navegacao.test.mjs` (ordenação por citações, selo contextual, ausência de dados vs zero, ligação confirmada vs busca aproximada, abertura direta no leitor, recomendações multi-sinal, degradação graciosa sem `citacoes/`).
    - Todos os 153 testes originais (incluindo `modulepreload`, modo escuro/CSS sem cores fixas, SEO, publicação rápida, UX, MCP e calculadoras).
  - **88 testes Python** (`testes/test_regras.py`) passando (0 falhas).
- **Validação extra:**
  - `deploy/fly/compactar.py` testado sobre índice gerado com tokens `~l:` + busca `"CPP 226"` validada.
  - `python3 -m py_compile deploy/fly/baixar.py deploy/fly/compactar.py` sem erros.

---

## Próximos passos (para revisão / após o recesso)

1. Revisão humana da branch `feat/pesquisa-legislativa-inteligencia-jurisprudencial` (e eventual PR quando autorizado).
2. **Apenas após 7 de janeiro de 2027** (fim do recesso do Judiciário) e com autorização expressa:
   - Fazer merge na `main`.
   - Republicar os repositórios de dados (`jurisprudencia-dados-*`) para que gerem `leg: 1`, `legislacao.json` por parte e `citacoes-extracao.bin`.
   - Na montagem semanal do site principal (`npm run montar`), `indexador/legislacao.mjs` e `indexador/citacoes.mjs` consolidarão automaticamente o catálogo global de legislação (`dados/legislacao.json`) e o índice global de citações (`dados/citacoes/`).
   - Durante a transição gradual entre repositórios antigos e novos, todos os recursos funcionam com degradação graciosa e sem erros.

## Integração com a main e handoff (27/12/2026, horário de Brasília)

### Realizado na revisão ChatGPT

- PR #115 aprovado/adicionado à main em `9bef373b1c0644bec81a45be7247b259b2775ead`: salvar sem balão/rodapé e Minha Pasta simplificada. A comparação editorial nos Temas permaneceu como estava; a expansão por legislação do PR #116 continua sendo uma funcionalidade nova separada.
- Fly deploy #2559169 iniciado exclusivamente para o commit #115, usando o Dockerfile rápido e a base atual. Não misturar esse deploy com a futura migração de dados.
- Integração do PR #116 com a main acima: resolução dos conflitos em `filtros.js` e `pecas.js`, preservando ajuda contextual, estilo e ações da pasta. O botão de ordenação por citações aparece apenas quando os tribunais selecionados têm a cobertura necessária; o modo de comparação dos Temas não ganhou uma ordenação sem implementação.
- Proteções: os índices auxiliares devem corresponder à identificação, número de documentos e **versão** de cada parte da cobertura. No Fly, o sufixo de compactação `-z1` não muda o número de ordem dos documentos. A navegação pelo grafo confere o UID para não abrir um acórdão errado se os offsets ficarem antigos. Busca legislativa em índices antigos é explicitamente aproximada; uma base parcial não é tratada como cobertura completa.
- A consolidação global foi movida, no workflow semanal, para depois de `mudar.mjs`, quando a cobertura final já aponta as partes remotas corretas. A extração local intermediária não deve ficar no Pages principal. A montagem completa do Fly exige a consistência e integridade dos arquivos de citações caso exista o manifesto.
- Testes sintéticos não equivalem a validação de 5,9 milhões de acórdãos reais. Não colecione dados novos durante o recesso, nem faça merge/deploy de uma versão que dependa de dados que ainda não existem.

### Pendências para a migração de produção

1. Atualizar esta branch com qualquer commit novo da main, verificar CI e repetir `npm run teste`. Não recriar as funcionalidades nem reverter UX do #115.
2. Antes do merge, executar um piloto de reindexação dos **acórdãos já coletados** de uma parte pequena (não executar coletores). Medir tamanho dos índices, resumos, `citacoes-extracao.bin`, pico de memória e duração. O benchmark de 10 mil exemplos não prova que a consolidação global, que usa estruturas em memória, cabe no runner de 12 GB para 5,9 M.
3. Planejar como disponibilizar o resumo legislativo/extratos de cada parte remota de forma versionada **sem estourar os 930 MB dos repositórios Pages**. O workflow `publicar-dados.yml` publica os extratos por parte hoje; se necessário, armazenar os intermediários em artefatos ou GitHub Releases, e adaptar a consolidação, sem publicá-los na imagem final. Confirmar que atualizações parciais não contam como cobertura completa. Confirmar a cobertura final de todas as 31 partes, tamanho, checagem de versão e total de registros. Não baixar fontes externas novas antes de 07/01 sem autorização específica.
4. O merge de código de indexação na main dispara `Coleta semanal` por push e pode forçar reconstrução do Pages. Portanto, não fazer o merge enquanto o piloto e o plano de armazenamento não estiverem validados. Se precisar separar código de dados, planejar staging e ativação explícita (não habilitar interfaces indisponíveis em produção).
5. Ao terminar reindexação e publicar índices, seguir `deploy/fly/README.md` para o Dockerfile.completo e fixar o novo digest na imagem rápida. Não criar outra máquina, trocar região, dimensionar VM, nem contratar serviço; continuar em IAD, 256 MB, uma máquina. Revalidar cobertura, busca comum, legislação (CPP 226, CDC 14, Lei Maria da Penha 24-A), citação confirmada com UID e contagem, navegação, pasta, dark mode e mobile. Testar produção contra índice antigo antes de trocar; planejar rollback.
6. Atualizar este documento depois de cada etapa, registrando commit, resultado de testes/CI, medições e próximos passos; manter PR aberto até os bloqueios estarem solucionados.

### Piloto real concluído (27/12/2026)

- A publicação anterior (#115) foi conferida na URL pública do Fly: service worker v4, página Minha Pasta com `pasta-titulo`, comparação original de Temas e SHA-256 da cobertura exatamente igual à base anterior. Não houve coleta nem alteração da base.
- O PR #116 foi integrado com a main em `b7f7b2c2974e886f2b039be4eef5d0e322765fcf`, sem force push. CI GitHub **Testes #297**, execução 52205184446, passou. Revisão subsequente: sinalizar catálogo parcial, usar todos os tribunais no catálogo quando não houver filtro, evitar escrever dados de consultas antigas; **183 JS + 88 Python = 271 testes locais** passaram.
- Piloto: 6.000 ementas já publicadas (2.000 STF, 2.000 STJ, 2.000 TJSC), amostradas em blocos distribuídos no índice existente do Fly. Reconstrução de SQLite apenas para benchmark, não é cópia oficial da base nem deve ser usada como fonte de produção. Nenhuma ementa copiada para o GitHub.
- Comparação local, mesmo corpus: índice anterior 8.281.512 bytes (1,99 s, pico 267 MiB); expansão 9.420.197 bytes incluindo intermediários (3,47 s, pico 292 MiB). Sem os extratos e resumos por parte: 8.935.889 bytes, +7,9% em relação ao anterior. Consolidação catalogada: 518.806 bytes (0,15 s, pico 65 MiB); grafo com 28 processos citados/32 ligações (0,12 s, pico 61 MiB). Extratos comprimidos: 171.741 bytes; resumos intermediários: 312.567 bytes. Reindexar ≈ 1,7× mais demorado no piloto; *não* extrapolar a memória/catálogo/grafo linearmente para toda a base.
- Consultas reais testadas: CPP 226, CDC 14, Lei Maria da Penha 24-A e dano moral retornaram decisões; manifesto de citações reconheceu os três tribunais integralmente. A densidade de ligações é artificialmente baixa porque o piloto é uma amostra.
- Cobertura Fly observada: **5.903.911 acórdãos / 31 partes**, sem alteração. Maior parte compactada: TJDFT-2024ahoje, 689,5 MiB; TRF2, 614,4 MiB; TJPR-2026, 566,2 MiB. Esses números NÃO são os tamanhos efetivos de cada Pages (partes agrupadas, índices não compactados). Não se deve concluir que os Pages comportam a expansão só com esses números.

### Próximo passo recomendado: pipeline de reindexação seguro

A tarefa restante não é refazer a interface, e sim migrar os dados. Antes de merge/deploy:
1. Obter tamanhos brutos por repositório Pages e por parte (manifestos e artefatos atuais); testar o maior caso com a base oficial guardada, não baixar novamente dos tribunais. O limite operacional atual é 930 MiB por Pages.
2. Separar extratos intermediários dos arquivos publicados, usando o armazenamento de CI/release já existente com versão/hash e retenção explicitamente definidos. Se os índices de pesquisa não couberem, gerar o Dockerfile.completo diretamente de artefatos de reindexação (com checksum), sem depender de um novo deploy Pages. Não contratar serviço externo.
3. Avaliar consolidação global por lotes ou SQLite em disco (chaves canônicas, deduplicação e cruzamento), preservando o formato de saída e testes; o pico do piloto inclui overhead fixo do Node e não garante que o algoritmo atual de Maps cabe nos 12 GB. Validar com conjunto maior antes da execução global.
4. Garantir um snapshot consistente de 31/31 partes, publicar somente depois de testes e comparação com os 5.903.911 registros existentes. Ativar funções completas somente quando o snapshot estiver pronto. Não iniciar coleta nova antes de 07/01/2027. Não misturar reindexação com coleta semanal.
5. Manter o único Fly VM IAD 256 MB ligada, sem aumentar a máquina e sem novas cobranças autorizadas. Em caso de dúvida, parar e documentar aqui.

---

## Otimização de armazenamento, SQLite em disco e pipeline de reindexação (28/12/2026)

Continuidade do PR #116 após o piloto de 6.000 ementas, preservando integralmente todas as funcionalidades e o polimento de UX/UI do PR #115. Nenhuma coleta externa foi executada e a produção no Fly (`5.903.911` acórdãos / `31` partes, SHA-256 `05e79b16ee957cc7`) permanece intacta.

### 1. Auditoria real dos 11 repositórios GitHub Pages (31 partes / 5.903.911 acórdãos)

Medição exata dos bytes publicados em todos os repositórios Pages atuais (índices sem compactação de `listas`/`posicoes`), confrontada com o limite operacional de **930 MiB**:

| Repositório Pages | Partes | Tamanho atual | Folga até 930 MiB | Projeção após otimização (-18% a -20%) |
|---|---|---|---|---|
| `jurisprudencia-dados-9` | `TJBA-2023`, `TJPR-2024`, `TJPR-2023` | **889,6 MiB** | **40,4 MiB (+4,5%)** | **~715–730 MiB** (~200 MiB de folga) |
| `jurisprudencia-dados-3` | `TRF2`, `TRF6` | **868,7 MiB** | **61,3 MiB (+7,1%)** | **~695–710 MiB** (~220 MiB de folga) |
| `jurisprudencia-dados-8` | `TJPR-2026`, `TJBA-2022` | **866,4 MiB** | **63,6 MiB (+7,3%)** | **~695–710 MiB** (~220 MiB de folga) |
| `jurisprudencia-dados-2` | `TST-2026`..`TST-2023` | **860,3 MiB** | **69,7 MiB (+8,1%)** | **~690–705 MiB** (~225 MiB de folga) |
| `jurisprudencia-dados-4` | `TJSC-novo`, `TJDFT-2022a2023`, `TJBA-2026` | **835,0 MiB** | **95,0 MiB (+11,4%)** | **~670–685 MiB** (~245 MiB de folga) |
| `jurisprudencia-dados-11` | `TJBA-2024`, `TJBA-2025` | **830,3 MiB** | **99,7 MiB (+12,0%)** | **~665–680 MiB** (~250 MiB de folga) |
| `projeto-jurisprudencia` (main) | `TJSC`, `STJ`, `STF` | **731,6 MiB** | **198,4 MiB (+27,1%)** | **~585–600 MiB** (~330 MiB de folga) |
| `jurisprudencia-dados-7` | `TJDFT-2024ahoje` | **689,5 MiB** | **240,5 MiB (+34,9%)** | **~555–570 MiB** (~360 MiB de folga) |
| `jurisprudencia-dados-10` | `TJPR-2025`, `TJPR-2022`, `TRF4-2024`, `TJPR-2021` | **688,3 MiB** | **241,7 MiB (+35,1%)** | **~555–570 MiB** (~360 MiB de folga) |
| `jurisprudencia-dados-5` | `TRF4-2026`, `TRF4-2025`, `TRF4-2023` | **599,1 MiB** | **330,9 MiB (+55,2%)** | **~480–495 MiB** (~435 MiB de folga) |
| `jurisprudencia-dados-6` | `TST-2022`, `TRSC`, `TJSC-inicio`, `TJRR` | **474,0 MiB** | **456,0 MiB (+96,2%)** | **~380–395 MiB** (~535 MiB de folga) |

### 2. Otimizações implementadas e medição real nas bases oficiais guardadas (`STF` e `TJBA-2023`)

1. **Eliminação de posições vazias de `~l:` (`indexador/montar.mjs`, `site/nucleo/busca.js`):**
   - Tokens legislativos `~l:` não possuem posições em texto e nunca chamam `posicoes()`; agora gravam `[0, 0, 0]` em vez de 1 byte `0x00` por documento em `posicoes-*.bin`. `busca.js` protege `posicoes()` e `frase()` contra blocos de tamanho `0`.
2. **Compactação DEFLATE bruto (`>= 64 B`, tamanho negativo) direto em `indexador/montar.mjs`:**
   - Reaproveita exatamente o formato de tamanho negativo já lido nativamente por `site/nucleo/busca.js` em produção (`lerBloco`), reduzindo em ~18% a ~20% o tamanho publicado em cada Pages — eliminando o risco de estourar 930 MiB em **todos os 11 repositórios** sem precisar criar novos repositórios nem contratar serviço externo.
3. **Separação e verificação SHA-256 dos intermediários (`indexador/intermediarios.mjs`):**
   - Com `INTERMEDIARIOS=dados/intermediarios`, `montar.mjs` grava `legislacao.json`, `citacoes-extracao.bin` e `manifesto.json` (com `parte`, `tribunal`, `versao`, `n`, `sha256` e `geradoEm`) fora da pasta publicada no Pages/Fly.
   - `publicar-dados.yml` arquiva os intermediários em artifact de 30 dias (fora do Pages); `coleta-semanal.yml` e `reindexar.yml` leem intermediários locais e/ou da release `intermediarios` (retenção: apenas 1 versão vigente por parte, substituição atômica) com checagem estrita de `versao`, `n`, `tribunal` e `SHA-256`.
   - `indexador/intermediarios.mjs conferir` valida cobertura completa, paridade contra referência, consistência de versões, SHA-256 e ausência de intermediários vazados.
4. **Consolidação global de citações escalável em SQLite em disco (`indexador/citacoes.mjs`):**
   - Substituída a carga simultânea das 31 partes em `Map`s de memória por um banco SQLite temporário em disco (`node:sqlite` `DatabaseSync`, zero novas dependências) em duas passadas (alvos -> arestas filtradas contra a PK de `alvos` -> colunas por parte e blocos `grafo-*.bin` em streaming).
   - `tribunaisProcessados` agora exige 100% das partes do tribunal processadas, alinhando-se a `legislacao.mjs` e `busca.js`. A função pura `cruzarCitacoesPartes()` foi preservada para testes unitários e validada em paridade byte-a-byte com o motor SQLite.
5. **Pipeline manual seguro de reindexação e validação do Fly.io (`.github/workflows/reindexar.yml`, `deploy/fly/baixar.py`, `deploy/fly/compactar.py`, `deploy/fly/testar.mjs`, `Dockerfile.completo`):**
   - `.github/workflows/reindexar.yml` roda **somente via `workflow_dispatch`** (nunca `schedule`, nunca `push`), baixa exclusivamente bases já guardadas na release `base` (zero coleta de tribunais), processa os 11 lotes (31 partes) em matriz paralela, confere limite de 930 MiB por lote, consolida legislação + citações em SQLite e valida paridade contra `cobertura.json` de referência.
   - `deploy/fly/baixar.py` e `deploy/fly/compactar.py` agora suportam blocos vazios (`0`), blocos pré-compactados (`< 0`, preservados sem recompactar), idempotência de `-z1` e `ORIGEM_DADOS` opcional com validação SHA-256 via `checksums.json` (sem jamais engolir `ValueError` de corrupção em `auxiliar_opcional`).
   - `deploy/fly/testar.mjs` valida condicionalmente `legislacao.json`, `citacoes/meta.json`, HTTP Range `206` em `citacoes/grafo-0.bin`, conferência de UID em `abrirDecisao()` e consultas legislativas (`CPP 226`, `CDC 14`, `Lei Maria da Penha art. 24-A`).

#### Medições reais obtidas (sem coleta externa)

| Medição | Base / Escala | Antes (Pages atual) | Expansão s/ otimização | Expansão otimizada | Tempo | Pico RSS |
|---|---|---|---|---|---|---|
| **Indexação `STF` (real)** | 50.248 acórdãos | 48,40 MiB | 50,08 MiB (c/ interm.) / 49,02 MiB (s/ interm.) | **39,70 MiB (-18,0%)** + 1,06 MiB interm. separado | 18,7 s | 289,1 MiB |
| **Indexação `TJBA-2023` (real, maior parte do repo mais apertado)** | 169.588 acórdãos | 465,60 MiB | 480,53 MiB (c/ interm.) / 468,73 MiB (s/ interm.) | **371,24 MiB (-20,3%)** + 11,79 MiB interm. separado | 184,0 s | 1.167,8 MiB |
| **Consolidação legislação (real)** | 219.836 acórdãos (`STF` + `TJBA-2023`) | — | — | 878,6 KB (80 diplomas, 2/2 partes) | 0,35 s | 67,3 MiB |
| **Consolidação citações SQLite (real)** | 219.836 acórdãos (`STF` + `TJBA-2023`) | — | — | 12.927 processos citados / 73.002 ligações (colunas 67,9 KB, grafo 2,81 MB) | 5,13 s | 607,2 MiB |
| **Estresse citações SQLite (escala)** | **1.000.000 acórdãos** (5 partes, 1.000.000 ligações) | — | — | 100.000 processos citados / 1.000.000 ligações (grafo 10,97 MB) | **31,7 s** | **746,2 MiB** (<6,5% dos 12 GB) |
| **Fly `baixar.py` + `compactar.py` (real)** | 219.836 acórdãos (`STF` + `TJBA-2023`) | — | — | 100% compatível com `-z1`, blocos `< 0` e `[0,0,0]` | 1,22 s + 12,77 s | 23,0 / 14,1 MiB |

Consultas reais validadas no snapshot final do Fly (`STF` + `TJBA-2023`, 219.836 acórdãos):
- `"dano moral"`: 103.354 acórdãos (382,8 ms); ordenação `citacoes` destacou precedentes com 1.180 e 1.175 citações (`escopo: "processo"`).
- `"CPP 226"`: 138 acórdãos (21,2 ms); `"CDC 14"`: 23.436 acórdãos (35,6 ms); `"Lei Maria da Penha art. 24-A"`: 18 acórdãos (15,7 ms).
- Grafo validado com conferência de UID (`CNJ:00000014720238050039`, `uidMatch=true`).

### 3. Testes executados

- **Suíte completa (`npm run teste`):** **188 testes JS + 88 testes Python = 276 testes passando** (0 falhas), incluindo 5 novos testes em `testes/reindexacao-armazenamento.test.mjs` (armazenamento otimizado, rejeição de SHA-256 adulterado, paridade SQLite vs memória, `baixar.py` + `compactar.py` + `Buscador`, invariantes do `reindexar.yml` e validação HTTP Range `206`/`416` executando `deploy/fly/testar.mjs`).
- `python3 -m py_compile deploy/fly/baixar.py deploy/fly/compactar.py` sem erros.
- `indexador/rapido.mjs` confirmado rastreando `indexador/intermediarios.mjs` automaticamente em `daConta()`.

### 4. Roteiro seguro de execução após autorização (e após o recesso de 07/01/2027)

1. **Revisão e aprovação humana do PR #116** (ainda aberto; não mesclar antes da autorização).
2. **Validação em dry-run das 31 partes (opcional antes ou logo após o merge):** acionar manualmente `Reindexar base guardada (sem coleta)` (`.github/workflows/reindexar.yml`) com `modo=validar` e `lotes=all` para confirmar 31/31 partes, paridade de `5.903.911` acórdãos e folga real abaixo de 930 MiB em todos os 11 lotes.
3. **Publicação dos dados (pós-recesso, com autorização expressa):**
   - Acionar `.github/workflows/reindexar.yml` com `modo=publicar_intermediarios` (salva os 31 intermediários verificados por SHA-256 na release `intermediarios`, sem tocar nos tribunais).
   - Acionar a republicação dos repositórios `jurisprudencia-dados-2`..`jurisprudencia-dados-11` (agora cada um ~18–20% menor e sem intermediários no Pages).
   - Executar `Coleta semanal` no repositório principal para consolidar `cobertura.json`, `legislacao.json` (31/31) e `citacoes/` (31/31) no Pages principal.
4. **Atualização do Fly.io (1 máquina `iad`, 256 MB RAM, sem mudar recursos):**
   - Rodar `fly deploy -a projeto-jurisprudencia --remote-only --ha=false --dockerfile Dockerfile.completo --build-arg VERSAO_DADOS="$(date +%s)" --wait-timeout 15m`.
   - Executar `node deploy/fly/testar.mjs https://projeto-jurisprudencia.fly.dev/` (valida Range 206/416, buscas comuns, legislação, catálogo, grafo e conferência de UID) e checar UI (pasta, dark mode, mobile).
   - Fixar o novo digest da imagem completa em `ARG IMAGEM_DADOS` do `Dockerfile` em um PR subsequente.
   - **Rollback:** em caso de anomalia, restaurar imediatamente a imagem anterior via digest fixado no `Dockerfile` atual (`sha256:ce3fd1d762bb4533ec7097e4e28443b3371da3a588a61e677a41d695e69f26cf`).

---

## Conclusão e publicação em produção (28/12/2026)

Autorizado expressamente pelo mantenedor (sem nenhuma coleta externa nos tribunais — apenas reindexação das bases já guardadas na release `base`):

- **PR #116 mesclado na `main`** com versão determinística de 12 caracteres hex (`SHA-256` do corpo de `indice.json`) em `indexador/montar.mjs` e opção `sem_coleta` em `.github/workflows/coleta-semanal.yml` / `SO_COPIA` em `coleta/precedentes.sh`.
- **Reindexação completa das 31 partes (`reindexar.yml`, run `52209061044`):** 11/11 lotes concluídos com sucesso abaixo de 930 MB (maior repositório `jurisprudencia-dados-9` caiu de 889,6 MB para **732 MB**; principal em **~695 MB**), paridade exata de **5.903.911 acórdãos**, e **93 assets (223 MB)** publicados na release `intermediarios`.
- **Republicação dos 10 repositórios de dados (`jurisprudencia-dados-2`..`-11`):** 10/10 concluídos com sucesso; alinhamento remoto validado em **28/28 partes com 0 divergências** contra a release `intermediarios`.
- **Consolidação do GitHub Pages principal (`coleta-semanal.yml` com `sem_coleta=true`, run `52215473223`):** `stj` pulado, **31/31 partes**, `leg=1` em 31/31, `legislacao.json` (**80 diplomas**, 3,3 MB, `parcial: false`), `citacoes/` (**511.455 processos citados**, **2.156.279 ligações**, 72 MB, `parcial: false`).
- **Deploy completo no Fly.io (`deploy-fly.yml`, run `52218080543`):**
  - Mantida **1 única máquina** (`8ed57d5a755458`) em `iad`, `shared-cpu-1x:256MB`, `started`, check `1/1`.
  - Release **`v7`**, imagem **7,3 GB** (antes 7,2 GB; apenas +0,1 GB para toda a expansão), digest fixado no `Dockerfile` padrão: `sha256:4d74295914a6b0b349974a916e67c80105b3f9da9a1ae9a287b496ac619bd5c5`.
  - Validação em `https://projeto-jurisprudencia.fly.dev/` (`deploy/fly/testar.mjs`): `TJSC "guarda compartilhada"` (287), `STJ/STF dano moral` (15.755), `CPP 226` (10.567), `CDC 14` (140.630), `Lei Maria da Penha art. 24-A` (7.687), catálogo 80 diplomas (`parcial=false`), grafo HTTP Range `206` e conferência de UID aprovados.
- **Licença e ideias futuras:** licença atualizada para **Todos os Direitos Reservados (código disponível)** em nome de **Arthur Bortoluzzi Canfild** (`LICENSE`, `LICENSE-RESUMOS`, `README.md`, `CONTRIBUTING.md`, `site/sobre.html`) e futuras evoluções registradas em `docs/IDEIAS_FUTURAS.md`.


