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
