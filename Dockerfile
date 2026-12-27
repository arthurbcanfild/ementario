# syntax=docker/dockerfile:1
# Os índices são gerados pelas rotinas de coleta. O servidor final não consulta o Pages.
FROM python:3.13-alpine AS indices
RUN apk add --no-cache curl
WORKDIR /build
COPY deploy/fly/baixar.py .
COPY deploy/fly/compactar.py .
ADD https://arthurbcanfild.github.io/projeto-jurisprudencia/dados/cobertura.json /build/versao.json
ADD https://arthurbcanfild.github.io/projeto-jurisprudencia/dados/entendimentos/indice.json /build/temas.json
ARG VERSAO_DADOS=primeira
RUN echo "$VERSAO_DADOS" && python baixar.py && python compactar.py

FROM node:24-alpine AS paginas
WORKDIR /build
COPY package.json ./
COPY indexador/paginas.mjs indexador/
COPY coleta/ coleta/
COPY site/ site/
# Uma origem temporária é trocada pelo endereço público na inicialização.
RUN sed -i 's|https://arthurbcanfild.github.io/projeto-jurisprudencia/|https://ementario.invalid/|g' site/config.js
COPY --from=indices /build/dados/pronto/dados/cobertura.json dados/pronto/dados/
COPY --from=indices /build/dados/pronto/dados/entendimentos/ dados/pronto/dados/entendimentos/
COPY LICENSE LICENSE-RESUMOS dados/pronto/
RUN cp -r site/. dados/pronto/ && node indexador/paginas.mjs && rm -rf dados/pronto/dados

FROM nginx:stable-alpine
COPY deploy/fly/nginx.conf /etc/nginx/nginx.conf
COPY deploy/fly/iniciar.sh /iniciar.sh
COPY --from=indices /build/dados/pronto/dados/ /srv/www/dados/
COPY --from=paginas /build/dados/pronto/ /opt/site/
RUN chown 101:101 /srv/www
USER 101:101
EXPOSE 8080
ENTRYPOINT ["/bin/sh", "/iniciar.sh"]
