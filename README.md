# Ementário: pesquisa gratuita de jurisprudência

Site estático: a busca roda no navegador e lê só os pedaços do índice de que precisa. Sem servidor, sem login e sem IA paga.

| Pasta | O que faz |
|---|---|
| `coleta/` | Baixa os dados de cada tribunal, padroniza, classifica por regras e esconde dados pessoais |
| `indexador/` | Transforma a base em arquivos de busca |
| `site/` | Páginas e motor de busca |
| `testes/` | Testes das regras, da busca e as 30 pesquisas de conferência |
| `.github/workflows/` | Coleta semanal na nuvem |

Situação do projeto: [ANDAMENTO.md](ANDAMENTO.md).

Os dados brutos e as bases não ficam no repositório (`dados/` é ignorada). As bases de trabalho ficam na release `base`.

## Rodar

```bash
python3 coleta/baixar_stj.py && python3 coleta/importar_stj.py
```

```bash
npm run indexar && npm run servir
```

```bash
npm run teste
```

`node indexador/avaliar.mjs` roda as 30 pesquisas de conferência. Requer Python 3.11+ e Node 22.13+; não há dependências para instalar.

Fontes: STJ (dados abertos, CC-BY). Fonte tipográfica Atkinson Hyperlegible Next (licença OFL).
