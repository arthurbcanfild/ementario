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
