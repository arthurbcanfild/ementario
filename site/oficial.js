// O endereço principal do site: é o que o Google deve mostrar, e o que vai nos links de compartilhar, nos relatórios e nas respostas do plugin.
// A cópia no GitHub Pages (`endereco`, em config.js) continua no ar, mas aponta para este. Trocou de domínio? Muda aqui e em robots.txt.
export const OFICIAL = "https://projeto-jurisprudencia.fly.dev/";
// O código que o Google Search Console dá para provar que este endereço é nosso. O da cópia no GitHub Pages fica em `google`, no config.js: os dois vão na página inicial.
export const GOOGLE = "-5z4lb-KMlsvIvXgY0rcD0blslFagXvjONR-yKKX1t0";
// O nome da conta no GoatCounter, que conta as visitas sem cookies. Vazio, o site não conta nada. Ao preencher, liberar o endereço em deploy/fly/nginx.conf (img-src).
export const CONTADOR = "tuco";
