FROM nginx:1.31.6-alpine3.24

# jogo.js e jogo.css ja vem prontos no repositorio (npm run build)
COPY index.html jogo.js jogo.css LICENSE /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
RUN rm -f /usr/share/nginx/html/50x.html

EXPOSE 80
