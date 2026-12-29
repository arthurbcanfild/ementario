// Citação pronta para a tela, a pasta e as petições. Fica fora de formatar.js, que também entra na montagem da base.
import { citacao as curta, referenciaAbnt as abnt } from "../formatar.js";
// "Desembargador Convocado do Tjmg" vem assim da base: a sigla volta às maiúsculas
export const nomeRelator = (d) => (d.relator ?? "").replace(/\b(?:Tj|Trf)[a-z\d]{1,3}\b/g, (s) => s.toUpperCase());
export const comSigla = (d) => (d.relator ? { ...d, relator: nomeRelator(d) } : d);
export const citacao = (d) => curta(comSigla(d));
export const referenciaAbnt = (d, ...resto) => abnt(comSigla(d), ...resto);
