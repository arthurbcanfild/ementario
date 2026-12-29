# Ementário no Fly.io

O Fly serve o site e os índices de SC, dos tribunais superiores e da Justiça Federal da mesma imagem, na porta 8080, com Nginx sem privilégios de administrador. Não há volumes, banco ou servidor de pesquisa adicional.

A máquina aceita uma imagem de uns 8 GB. Para caber, os tribunais estaduais de fora de SC não entram nela (`fica_no_github`, em
`deploy/fly/baixar.py`): a página os lê direto do repositório de dados, como a cópia do GitHub Pages já faz com todos. Estado novo não
pesa na imagem. Se um dia faltar espaço de novo, a variável `SO_NO_GITHUB` tira outras pastas, pelo nome.

## Três modos de publicação

Use o workflow manual **Deploy Fly.io** no GitHub Actions, na branch main. Não use
o botão de deploy direto do painel do Fly: o Dockerfile leve exige o digest
da imagem em produção, que o workflow obtém automaticamente.

| Modo | Quando usar | O que faz |
| --- | --- | --- |
| `rapido` | Alteração visual, CSS, JavaScript, Nginx ou páginas | Herda a imagem da única máquina ativa pelo seu digest imutável. Só gera as páginas e substitui o frontend. |
| `temas` | Inclusão, correção ou remoção de temas/notas, sem alterar a base | Herda a mesma imagem; baixa somente `entendimentos/` já conferidos no Pages e gera o frontend e o sitemap. |
| `completo` | Nova publicação dos acórdãos/índices, mudança nas listas oficiais ou recuperação de snapshot incompatível | Baixa os índices públicos, confere suas versões e tamanhos, compacta, gera páginas e publica a imagem integral. |

O workflow não dispara deploy no Fly por push ou agendamento; o operador continua
escolhendo o momento da publicação. Assim o plano, a região, a RAM e o número
de máquinas permanecem como estão. O digest da imagem é público como identificador
e não é uma credencial.

### Atualização de temas sem remontar a base

1. Edite `temas/temas.json` e os respectivos arquivos em `temas/notas/`.
2. Após o merge, a **Coleta semanal** identifica alterações limitadas a temas
   (podem vir junto a mudanças leves de frontend). Recupera o último artefato
   publicado do Pages, reutiliza os índices de acórdãos e as listas oficiais
   armazenadas, recalcula só os temas alterados e confere as respectivas notas.
   Temas removidos deixam de aparecer; o índice geral, teses, a decidir, páginas
   estáticas e sitemap são regenerados. Dados do TJSC repartidos SÓ são baixados
   quando indispensáveis à consulta; não se reindexa nem se coletam acórdãos.
3. Aguarde o job `publicar` terminar com sucesso. Execute **Deploy Fly.io**,
   modo `temas`. O build compara a cobertura (versões e quantidades de todas
   as partes), listas oficiais e metadados globais com a imagem ativa. Só
   substitui o catálogo se forem compatíveis e se a assinatura dos arquivos
   de temas publicados corresponder ao checkout.
4. Se um índice remoto mudou, a cópia do Pages venceu, ou houver incompatibilidade
   de base, a atualização de temas é bloqueada. Nesse caso execute explicitamente
   **Coleta semanal** com `sem_coleta`, aguarde a publicação e faça um deploy
   `completo`. Não há fallback silencioso para um deploy integral quando o modo
   de temas no Fly falha.

Mudanças no motor de busca, regras de coleta, indexação ou demais dependências
da base continuam exigindo montagem completa. Na primeira publicação que
introduz este pipeline, o Pages roda a montagem completa para gerar a assinatura
`fontesSHA256`; os próximos catálogos reaproveitam a base. Em `rapido` o workflow
confere que cobertura e catálogo permanecem idênticos. Em `temas`, que a
cobertura não mudou e que o catálogo contém a assinatura esperada. Os três modos
verificam pesquisa, legislação, citações, HTTP Range, páginas e sitemap dos temas.

### CLI e recuperação

Para publicar pela CLI, consulte a máquina existente com
`flyctl machine list -a ementario --json` e obtenha o digest em
`image_ref.digest`. Nunca use uma tag mutável ou o digest de uma release antiga
como padrão do frontend. Exemplo, depois de validar o digest:

```sh
fly deploy -a ementario --remote-only --ha=false \
  --build-arg IMAGEM_DADOS="registry.fly.io/ementario@$DIGEST" --wait-timeout 15m
VALIDAR_TEMAS=1 node deploy/fly/testar.mjs https://ementario.fly.dev/
```

Uma montagem completa cria uma nova imagem de dados; um deploy leve herda as
camadas grandes e não precisa recompactá-las. O tempo depende do cache e do
registro remoto. Montagens completas periódicas também renovam as camadas.
Não crie máquinas extras para preservar imagens. Se o digest atual não estiver
acessível, o build leve falha sem trocar o site; investigue e faça o completo
quando autorizado. Em caso de incidente, utilize a versão validada anterior no
painel do Fly, verificando novamente a cobertura e o catálogo. Respeite o
recesso para novas coletas.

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

O endereço principal do site fica em `site/oficial.js` e vale nas duas hospedagens: páginas, mapa do site e links de compartilhamento apontam para ele, também na cópia do GitHub Pages. Para domínio próprio, configure DNS e certificado no Fly e troque o endereço em `site/oficial.js` e em `site/robots.txt`.

A configuração atual mantém uma única máquina em `iad` (Virgínia), com 256 MB, sempre ligada. Confira a região, o número de máquinas e o consumo antes de publicar. Não altere esses parâmetros para acelerar o build. O plano Free pode passar automaticamente para Developer e cobrar todo o uso do mês.

## Endereço antigo

`projeto-jurisprudencia.fly.dev` só redireciona para `ementario.fly.dev`. O modo `antigo` do workflow publica
`deploy/fly/antigo/`: um nginx sem a base, que dorme quando ninguém usa. A exceção é `/pasta.html`, que entrega ao
endereço novo o que a pessoa guardou naquele navegador (`site/pasta.js`, botão "Trazer para cá").
