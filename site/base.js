// A base de pesquisa, num arquivo à parte: começa a baixar o índice enquanto o resto da página ainda carrega.
import { Buscador } from "./nucleo/busca.js";
import { fonteWeb } from "./fonte_web.js";
import { CONFIG } from "./config.js";
export const buscador = new Buscador(fonteWeb(CONFIG.dados));
buscador.abrir(new URLSearchParams(location.search).getAll("t")).catch(() => {}); // o erro aparece na pesquisa
