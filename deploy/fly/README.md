# Ementário no Fly.io

Uma imagem inclui o site, as páginas dos temas, os precedentes e todos os índices públicos da cobertura. O Nginx atende na porta 8080, sem privilégios de administrador. O Fly termina o HTTPS. O diretório de dados fica na imagem, sem volume.

## Atualizar

A montagem consulta o GitHub Pages do projeto e os repositórios públicos de dados indicados pela cobertura. Mantenha as rotinas de coleta e suas publicações ativas. Em execução, a pesquisa lê dados da mesma origem do site. A imagem representa uma cópia da publicação no momento da montagem. Após cada coleta, publique uma nova imagem para incorporar a atualização. Alterações nos dados do Pages, sozinhas, não disparam um deploy por push.

A montagem confere versões e tamanhos, recompacta listas e posições por termo e gera as páginas. Se uma parte mudar durante a montagem, aguarde o fim da coleta e tente novamente. Um tamanho negativo no dicionário de termos indica DEFLATE bruto. O módulo de busca lê os dois formatos. O sufixo de versão evita reutilizar o índice original do cache.

## Validar localmente

Reserve espaço para as camadas intermediárias e a imagem final. Rode os comandos na raiz do projeto, com Docker e Node 24.

```sh
docker build --build-arg VERSAO_DADOS="$(date +%s)" -t ementario .
docker run -d --rm --name ementario-local -e FLY_APP_NAME=ementario-local -p 127.0.0.1:8080:8080 ementario
node deploy/fly/testar.mjs http://127.0.0.1:8080/
docker stop ementario-local
```

O teste aceita uma segunda URL com os índices originais da mesma coleta para comparar as contagens e os dez primeiros julgados de cada pesquisa.

## Publicar

Escolha a organização e confira o consumo no painel do Fly antes de criar recursos. Use um app próprio para o Ementário. Em um app existente, confira região e número de máquinas. A opção de alta disponibilidade desativada evita a criação inicial de uma segunda máquina, sem reduzir automaticamente uma frota existente.

```sh
fly deploy -a "$FLY_APP" --remote-only --ha=false --build-arg VERSAO_DADOS="$(date +%s)" --wait-timeout 15m
node deploy/fly/testar.mjs "https://$FLY_APP.fly.dev/"
```

A inicialização usa o endereço público do app nas páginas, no mapa do site e nos links de compartilhamento. Para domínio próprio, configure DOMINIO_PUBLICO somente com o nome do host, após configurar DNS e certificado no Fly.

A máquina pode parar por inatividade. O primeiro acesso depois da parada pode demorar mais. A cobrança de máquina parada depende do tamanho do sistema de arquivos. Monitore também o tráfego de saída. O plano Free pode passar automaticamente para Developer e cobrar todo o uso do mês.
