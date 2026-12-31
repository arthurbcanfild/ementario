# Ementário: pesquisa gratuita de jurisprudência

**Acesse o Ementário em [projeto-jurisprudencia.fly.dev](https://projeto-jurisprudencia.fly.dev/).**

O [endereço anterior no GitHub Pages](https://arthurbcanfild.github.io/ementario/) continua disponível.

Site público, sem login e sem anúncios, para pesquisar acórdãos dos últimos 5 anos. A busca roda no navegador e lê só os pedaços do índice de que precisa, então não há servidor de busca nem IA paga: o resultado vem direto da base.

- **Pesquisa** por palavras, número do processo, frase exata, exclusão e sinônimos jurídicos, com filtros, placar do que aconteceu com os recursos e link oficial em cada acórdão.
- **Temas:** 262 temas: 23 trabalhistas, só com o TST, e 20 eleitorais, com o TSE e o TRE-SC lado a lado. Nos demais, STJ e TJSC lado a lado, recortes, placar por ano, súmulas e temas do STF e do STJ, e um resumo feito por IA a partir das ementas.
- **Minha pasta:** organiza acórdãos, pesquisas, anotações e destaques em cadernos locais. Permite copiar citações e gerar relatórios em Word ou imprimir pelo navegador.
- **Cobertura:** o que há na base, até quando, e quais tribunais faltam e por quê.

Números, limites e próximos passos: [ANDAMENTO.md](ANDAMENTO.md). Quer ajudar? Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Pastas

| Pasta | O que faz |
|---|---|
| `coleta/` | Baixa os dados de cada tribunal, padroniza, classifica por regras e oculta dados pessoais |
| `indexador/` | Transforma a base em arquivos de busca e monta as páginas de temas |
| `temas/` | Pesquisas prontas, notas e resumos de cada tema |
| `site/` | Páginas e motor de busca |
| `testes/` | Testes das regras e da busca, e as 30 pesquisas de conferência |
| `.github/workflows/` | Coleta semanal e montagem na nuvem |

Os dados brutos e as bases não ficam no código (`dados/` é ignorada). As bases de trabalho, já com nomes de partes ocultados, ficam na *release* `base`.

## Rodar

Requer Python 3.11+ e Node 22.13+; não há dependências para instalar. Os precedentes do STJ usam o `pdftotext` (pacote `poppler-utils`).

```bash
python3 coleta/baixar_stj.py && python3 coleta/importar_stj.py
```

```bash
python3 coleta/precedentes_stj.py && python3 coleta/precedentes_stf.py && python3 coleta/precedentes_tst.py
```

```bash
npm run montar && npm run servir
```

```bash
npm run teste
```

`npm run montar` deixa o site completo em `dados/pronto`, que pode ser servido por qualquer hospedagem de arquivos que aceite leitura parcial (HTTP Range).

## Imagem Docker do site

O Fly.io serve a imagem completa, com todos os índices públicos, por meio do Nginx. A pesquisa consulta os dados na mesma origem. Para alterações de interface, o Dockerfile padrão reaproveita uma imagem de dados versionada no próprio registro Fly; a montagem integral é feita separadamente com `Dockerfile.completo`. Veja [a configuração e as instruções de atualização](deploy/fly/README.md).

### Imagem complementar do GitHub Container Registry

Depois que o Pages é publicado na `main`, o workflow usa **o mesmo artefato** para publicar `ghcr.io/arthurbcanfild/ementario:latest` e uma tag `run-NUMERO` no GHCR. A imagem contém apenas o site pronto (`dados/pronto`) e Nginx: não leva as bases SQLite, não refaz a coleta e não executa o servidor MCP. Tribunais guardados nos outros repositórios de dados continuam sendo lidos dos respectivos GitHub Pages.

Para montar e conferir localmente, depois de `npm run montar`:

```fish
docker build -f Dockerfile.site -t ementario-site .
docker run --rm -p 8080:8080 ementario-site
```

O site abre em `http://localhost:8080/`. O Nginx entrega os `.bin` com HTTP Range; em outra janela, `curl -i -H 'Range: bytes=0-31' http://localhost:8080/dados/STJ/texto-0.bin` deve responder `206 Partial Content`. Para usar a imagem no Fly.io, configure a porta interna como `8080`; ela não precisa de volume. A URL canônica, o mapa do site e os links de compartilhamento apontam para o endereço de `site/oficial.js`, em qualquer hospedagem. A visibilidade de um pacote novo no GHCR pode precisar ser marcada como pública nas configurações do GitHub.

## Licença e fontes

O site é gratuito para usar e o código fica aberto para leitura e contribuições, mas **todos os direitos são reservados a Arthur Bortoluzzi Canfild**. **Não é permitido copiar, redistribuir, hospedar cópia própria nem vender o projeto.**

- **Código:** [Todos os direitos reservados — código disponível](LICENSE) (leitura e *forks* no GitHub apenas para enviar *Pull Requests* a este repositório).
- **Resumos e temas** (pasta `temas/`): [Todos os direitos reservados](LICENSE-RESUMOS).
- **Usar o site no trabalho é livre**, mesmo para quem cobra por ele: pesquisar, copiar ementas e citar os resumos em peças, pareceres, votos e aulas.
- **Quer licenciar comercialmente ou tratar de parceria/aquisição?** Entre em contato pelo repositório oficial ou abra uma *issue*.

As versões publicadas até 26/12/2026 saíram sob MIT e as versões até 28/12/2026 sob PolyForm Noncommercial 1.0.0 / CC BY-NC-SA 4.0, que continuam valendo apenas para quem obteve aquelas versões específicas. A partir desta versão, vigoram os termos de [LICENSE](LICENSE) e [LICENSE-RESUMOS](LICENSE-RESUMOS).

Os textos das decisões são públicos, não estão sob essas licenças e pertencem às fontes:

- STJ: [Portal de Dados Abertos](https://dadosabertos.web.stj.jus.br/), licença CC-BY.
- TJSC: [pesquisa pública de jurisprudência](https://busca.tjsc.jus.br/jurisprudencia/).
- TJMS, TJMT, TJCE, TJPE, TJPA, TJRN, TJPI, TJRO, TJES e TJAC: [RepoJus](https://huggingface.co/datasets/andrebadini/repojus), de André Badini, licença CC BY 4.0, adaptada (só a ementa e a decisão, com os nomes das partes escondidos).
- STF: [pesquisa pública de jurisprudência](https://jurisprudencia.stf.jus.br/pages/search).
- TJDFT: [pesquisa pública de jurisprudência](https://jurisdf.tjdft.jus.br/).
- TJPR: [pesquisa pública de jurisprudência](https://portal.tjpr.jus.br/jurisprudencia/).
- TSE e TRE-SC: [pesquisa de jurisprudência da Justiça Eleitoral](https://jurisprudencia.tse.jus.br/), exportada no navegador.
- STM: [pesquisa de jurisprudência do tribunal](https://jurisprudencia.stm.jus.br/), exportada no navegador.
- TST: [pesquisa pública de jurisprudência](https://jurisprudencia.tst.jus.br/).
- TRF2, TRF4 e TRF6: pesquisas públicas de jurisprudência do eproc de cada tribunal.
- Teses e súmulas vinculantes do STF: [Banco Nacional de Precedentes](https://pangeabnp.pdpj.jus.br/), do CNJ.

Fontes tipográficas: Besley e Libre Franklin (licença OFL, textos em `site/fontes/`).

Matéria e resultado são definidos por regras automáticas e podem ter erro. O site não substitui a leitura da decisão no link oficial.
