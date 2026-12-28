# syntax=docker/dockerfile:1
# Snapshot da cobertura publicada, a mesma imagem completa da release 7 do Fly (31/31 partes, 5.903.911 acórdãos, expansão legislativa e citações).
# A troca deliberada deste digest após uma atualização de jurisprudência é o que atualiza os dados.
ARG IMAGEM_DADOS=registry.fly.io/projeto-jurisprudencia@sha256:4d74295914a6b0b349974a916e67c80105b3f9da9a1ae9a287b496ac619bd5c5
FROM ${IMAGEM_DADOS} AS dados

FROM node:24-alpine AS paginas
WORKDIR /build
COPY package.json ./
COPY indexador/paginas.mjs indexador/
COPY coleta/ coleta/
COPY site/ site/
RUN sed -i 's|https://arthurbcanfild.github.io/projeto-jurisprudencia/|https://ementario.invalid/|g' site/config.js
# Gera as páginas usando o MESMO snapshot que a pesquisa vai servir.
COPY --from=dados /srv/www/dados/cobertura.json dados/pronto/dados/
COPY --from=dados /srv/www/dados/entendimentos/ dados/pronto/dados/entendimentos/
COPY LICENSE LICENSE-RESUMOS dados/pronto/
RUN cp -r site/. dados/pronto/ && node indexador/paginas.mjs && rm -rf dados/pronto/dados

# Herda as camadas de dados; não copia nem recompacta os gigabytes de índices.
FROM dados
USER root
# Remove as páginas antigas (inclusive as de temas eventualmente removidos).
RUN rm -rf /opt/site && chown 101:101 /srv/www
COPY deploy/fly/nginx.conf /etc/nginx/nginx.conf
COPY deploy/fly/iniciar.sh /iniciar.sh
COPY --from=paginas /build/dados/pronto/ /opt/site/
USER 101:101
EXPOSE 8080
ENTRYPOINT ["/bin/sh", "/iniciar.sh"]
