FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY pasta.html /srv/www/pasta.html
USER 101:101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
