# Andamento da Expansão — Pesquisa Legislativa e Inteligência Jurisprudencial

Documento de acompanhamento técnico contínuo para continuidade entre sessões e agentes (Antigravity, Claude, ChatGPT).

- **Branch de trabalho:** `feat/pesquisa-legislativa-inteligencia-jurisprudencial`
- **Restrições ativas:**
  - Não executar coleta ou atualização da base de produção durante o recesso (até 7 de janeiro de 2027).
  - Não realizar merge na `main` nem deploy em produção sem autorização expressa.
  - Preservar integralmente a reformulação visual recente (design system, modo escuro, preferências de leitura `Aa`) e otimizações do Fly.io (1 máquina `iad`, 256 MB RAM, HTTP Range, cache versionado, zero servidores/bancos/APIs pagos).

---

## Status das etapas

| # | Etapa | Status | Resumo |
|---|---|---|---|
| 1 | Análise inicial da arquitetura e histórico | Concluída | Arquitetura mapeada (`montar.mjs`, `busca.js`, `deploy/fly/`, `entendimentos`, `leitor-acordao.js`, testes de baseline: 153 JS + 88 Python passando). |
| 2 | Normalização legislativa, dicionário e testes | Em andamento | Implementando `site/nucleo/legislacao.js` e `testes/legislacao.test.mjs`. |
| 3 | Índices legislativos e motor de busca | Pendente | Tokens canônicos `~l:` nas listas invertidas + `indexador/legislacao.mjs` + integração estrita em `busca.js` com compatibilidade retroativa. |
| 4 | Filtros legislativos e catálogo por legislação | Pendente | Autocomplete, filtro obrigatório com chips na pesquisa e modo "Por legislação" em `entendimentos.html`. |
| 5 | Extração e cruzamento global de citações | Pendente | `site/nucleo/citacoes.js`, atualização de `conferir-citacoes.js` e pipeline global `indexador/citacoes.mjs` (contagens + grafo via HTTP Range). |
| 6 | Ordenação "Mais citados" e navegação jurisprudencial | Pendente | Ordenação `citacoes`, indicador contextual discreto e seção expansível "Jurisprudência relacionada" no leitor. |
| 7 | Recomendações de decisões relacionadas | Pendente | Motor local multi-sinal `site/nucleo/recomendacoes.js` sem IA/APIs pagas, com motivos explícitos e aviso de independência conclusiva. |
| 8 | Revisão de UX/UI, desempenho, testes e documentação | Pendente | Medição real antes/depois (tamanho de índices, RAM, tempo de busca, tráfego, indexação, Docker), suíte completa e revisão final. |

---

## Decisões arquiteturais registradas

1. **Índices legislativos nas listas invertidas existentes (`~l:<id>`):**
   - Cada referência canônica normalizada (ex.: `L11343:33:P4`) é expandida hierarquicamente (`~l:l11343`, `~l:l11343:33`, `~l:l11343:33:p4`) e gravada no mesmo mapa `termos` de `indexador/montar.mjs`, com `ps: []` (posições vazias, custo quase nulo após compressão).
   - O prefixo `~l:` ordena após todas as palavras comuns (`~` = ASCII 126), evitando fragmentar blocos de dicionário de termos normais.
   - Reaproveita integralmente HTTP Range, `deploy/fly/compactar.py`, `deploy/fly/baixar.py`, `deploy/fly/nginx.conf` e o cache versionado de `site/fonte_web.js`, sem aumentar a RAM do servidor nem do navegador.
   - Compatibilidade retroativa garantida: `indice.json` recebe `leg: 1` quando indexado; índices antigos sem `leg: 1` fazem fallback textual transparente.
2. **Catálogo legislativo consolidado (`dados/legislacao.json`):**
   - Cada parte gera `legislacao.json` compacto (contagem por diploma/artigo, série anual e coocorrências frequentes). `indexador/legislacao.mjs` agrega partes locais e remotas (`onde`) em um único JSON leve (~100–300 KB bruto, ~30–60 KB com gzip), carregado sob demanda.
3. **Citações internas globais sem banco nem servidor extra (`dados/citacoes/`):**
   - Fase 1 (por parte): `montar.mjs` / `indexador/citacoes.mjs` extrai `citacoes-extracao.bin` já respeitando `retirados`, `semSegredo` e `maximo`.
   - Fase 2 (global): `indexador/citacoes.mjs` cruza referências entre todos os tribunais/repositórios, elimina autocitações, duplicações e ambiguidades, distingue `escopo: "acordao"` (1 decisão) vs `escopo: "processo"` (vários acórdãos no mesmo processo), e gera:
     - `dados/citacoes/meta.json` (lista `tribunaisProcessados` para distinguir ausência de citações de ausência de dados).
     - `dados/citacoes/contagem-<parteId>.bin` (coluna comprimida carregada sob demanda).
     - `dados/citacoes/grafo-idx.json` + `dados/citacoes/grafo-<shard>.bin` (blocos ordenados lidos via HTTP Range em ~2–5 KB por consulta no leitor).
4. **Recomendações locais (`site/nucleo/recomendacoes.js`):**
   - Combina artigos em comum, súmulas/temas em comum, precedentes citados em comum, termos salientes (reaproveitando o motor BM25/listas invertidas), matéria, classe, tribunal e proximidade temporal, com amortecimento de dispositivos genéricos e explicação dos sinais.

---

## Testes executados

- **Baseline inicial (main `84b64e6`):** `npm run teste` — 153 testes JS passando (5,1 s) e 88 testes Python passando (1,3 s).

---

## Problemas encontrados e observações

- Testes existentes impõem invariantes importantes que devem ser preservados:
  - `testes/interface.test.mjs`: `modulepreload` em `index.html`, `tema.html`, `entendimentos.html`, `pasta.html` deve espelhar exatamente os `import` recursivos de cada página.
  - `testes/interface.test.mjs`: nenhuma cor literal `#hex`/`rgb(` fora de variáveis CSS em `site/estilo.css`.
  - `testes/busca.test.mjs`: compatibilidade com a estrutura de `interpretar("art. 14 do CDC Lei 8.078/90 Tema 1.069")`.
  - `testes/rapido.test.mjs`: `daConta()` rastreia automaticamente imports usados na montagem.

---

## Próximos passos

1. Finalizar `site/nucleo/legislacao.js` e validar com `testes/legislacao.test.mjs`.
2. Integrar indexação legislativa em `indexador/montar.mjs`, criar `indexador/legislacao.mjs` e integrar busca/filtro estrito em `site/nucleo/busca.js`.
