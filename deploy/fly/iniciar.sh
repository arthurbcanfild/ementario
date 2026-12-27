#!/bin/sh
set -eu
cd /srv/www
cp -R /opt/site/. .
host=${DOMINIO_PUBLICO:-${FLY_APP_NAME:-localhost}.fly.dev}
case "$host" in
  *[!a-zA-Z0-9.-]*|.*|*..*|*.) echo 'Domínio inválido' >&2; exit 1 ;;
esac
# Apenas os arquivos pequenos do frontend. Os índices são imutáveis.
sed -i "s|https://ementario\\.invalid/|https://$host/|g" *.html config.js sitemap.xml
exec nginx -g 'daemon off;'
