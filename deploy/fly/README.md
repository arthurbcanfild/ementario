# Ementário no Fly.io

O Fly serve o site e todos os índices de jurisprudência da mesma imagem, na porta 8080, com Nginx sem privilégios de administrador. Não há volumes, banco ou servidor de pesquisa adicional.

## Dois modos de montagem

| Arquivo | Quando usar | O que faz |
| --- | --- | --- |
| `Dockerfile` (padrão do painel Fly) | Alteração de frontend, CSS, JavaScript, Nginx ou páginas | Herda uma imagem já publicada no próprio registro do Fly, referenciada por digest. Só gera as páginas e substitui o frontend. |
| `Dockerfile.completo` | Nova publicação da base ou recuperação de um snapshot indisponível | Baixa os índices públicos, valida suas versões e tamanhos, compacta as listas e posições, gera as páginas e publica a imagem completa. |

O snapshot inicial é a imagem completa da release 3, com 5.903.911 acórdãos. O Dockerfile padrão não acessa o Pages para baixar os índices. As páginas são geradas a partir da mesma cobertura e dos mesmos temas que estarão disponíveis no site. O nome do app e o digest não são credenciais.

### Alterar apenas o site

Após aprovar e mesclar o PR, use **Deploy app** no painel do Fly. Ele usa o Dockerfile padrão configurado em `fly.toml`. Pela CLI (Fly autenticado na organização do projeto):

```sh
fly deploy -a projeto-jurisprudencia --remote-only --ha=false --wait-timeout 15m
node deploy/fly/testar.mjs https://projeto-jurisprudencia.fly.dev/
```

A imagem ainda contém os índices completos, mas os blobs grandes são compartilhados com a imagem base. O tempo total depende também de leitura das camadas e atualização da máquina, mesmo sem baixar e compactar os índices novamente.

### Atualizar jurisprudência (somente após aprovação e conclusão das coletas)

A coleta e o Pages continuam independentes. Uma atualização do Pages **não** altera o snapshot servido pelo Fly. Para atualizar:

1. Confirme que todas as publicações de dados terminaram e a cobertura está consistente. Respeite a pausa de coleta e publicação durante o recesso.
2. Faça uma montagem completa **explicitamente**, usando a mesma máquina existente e sem criar outra:

```sh
fly deploy -a projeto-jurisprudencia --remote-only --ha=false --dockerfile Dockerfile.completo --build-arg VERSAO_DADOS="$(date +%s)" --wait-timeout 15m
node deploy/fly/testar.mjs https://projeto-jurisprudencia.fly.dev/
```

3. Depois de confirmar a nova release e a pesquisa, obtenha o digest da imagem completa em **Registry → versão publicada → Digest** no painel do Fly.
4. Abra um PR atualizando o valor padrão de `IMAGEM_DADOS` no `Dockerfile` para `registry.fly.io/projeto-jurisprudencia@sha256:<novo-digest>`. Mantenha o Dockerfile padrão em `fly.toml`. Não volte a usar um digest antigo: um deploy de interface posterior deve continuar servindo a base recém-publicada.
5. Após o merge desse PR, os próximos deploys da interface usarão o novo snapshot.

A imagem base não é um segundo app. Não crie uma máquina parada apenas para preservar imagens. O registro do Fly garante a retenção das imagens associadas a máquinas; um digest de uma release antiga pode ficar indisponível. Se isso acontecer, o próximo build falhará sem substituir o site no ar. Atualize o digest para uma release válida verificada da mesma cobertura ou faça a montagem completa quando autorizada. Nunca aponte para uma tag mutável como `latest` sem verificar a versão dos dados.

A montagem integral confere versões e tamanhos, recompacta listas e posições e gera as páginas. Se uma parte mudar durante a montagem, aguarde o fim da coleta. Um tamanho negativo no dicionário de termos indica DEFLATE bruto e a versão distingue os índices compactados dos originais.

## Validar localmente

Para usar a imagem privada já existente, autentique-se no registro com `fly auth docker`, ou use uma imagem de teste local no argumento `IMAGEM_DADOS`. Para construir tudo sem a imagem privada, use o Dockerfile completo (requer espaço e baixa os dados públicos, sem coletar novos acórdãos).

```sh
docker build -f Dockerfile.completo --build-arg VERSAO_DADOS="$(date +%s)" -t ementario-dados .
docker build --build-arg IMAGEM_DADOS=ementario-dados -t ementario .
docker run -d --rm --name ementario-local -e FLY_APP_NAME=ementario-local -p 127.0.0.1:8080:8080 ementario
node deploy/fly/testar.mjs http://127.0.0.1:8080/
docker stop ementario-local
```

O teste aceita uma segunda URL com os índices originais da mesma coleta para comparar as contagens e os dez primeiros julgados de cada pesquisa. Quando a base já inclui a expansão legislativa (`leg: 1`, `legislacao.json`) e o grafo de citações (`citacoes/`), `deploy/fly/testar.mjs` também valida automaticamente consultas legislativas, HTTP Range `206` em `citacoes/grafo-0.bin` e a conferência de UID ao abrir decisões citadas.

Para montar `Dockerfile.completo` a partir de um espelho/staging de reindexação (com `checksums.json` opcional validado em SHA-256), passe `--build-arg ORIGEM_DADOS=<url-ou-caminho>`. Os blocos de `listas` e `posicoes` que já vêm compactados em DEFLATE bruto pelo indexador são preservados sem recompactação pelo `compactar.py`.

A inicialização usa o endereço público do app nas páginas, no mapa do site e nos links de compartilhamento. Para domínio próprio, configure DOMINIO_PUBLICO somente com o nome do host, após configurar DNS e certificado no Fly.

A configuração atual mantém uma única máquina em `iad` (Virgínia), com 256 MB, sempre ligada. Confira a região, o número de máquinas e o consumo antes de publicar. Não altere esses parâmetros para acelerar o build. O plano Free pode passar automaticamente para Developer e cobrar todo o uso do mês.
