// A base da pesquisa começa cedo em links com consulta. Na página inicial basta a cobertura:
// índices e colunas só entram quando existe uma pesquisa (inclusive as acompanhadas).
import { Buscador } from "./nucleo/busca.js";
import { fonteNavegador } from "./fonte-navegador.js";
import { CONFIG } from "./config.js";
export const fonte = fonteNavegador(CONFIG.dados);
export const buscador = new Buscador(fonte);
const params = new URLSearchParams(location.search);
if (params.get("q")?.trim()) buscador.abrir(params.getAll("t"), true).catch(() => {});
