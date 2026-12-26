// Atende pedido de remoção: tira o acórdão do site na próxima montagem.
// Uso: node indexador/remover.mjs dados/bases/TJSC.sqlite NUMERO_DO_PROCESSO ou "trecho da ementa"
// O trecho serve aos processos em segredo de justiça, que entram sem o número.
// A lista guarda um código no lugar do número, para não expor à primeira vista qual
// processo alguém pediu para retirar. Não é segredo: quem tiver a base consegue conferir.
import crypto from "node:crypto";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const LISTA = process.env.REMOCOES ?? new URL("remocoes.txt", import.meta.url);
export const codigo = (uid) => crypto.createHash("sha256").update("remocao:" + uid).digest("hex");
export function retirados(uids, lista = fs.existsSync(LISTA) ? fs.readFileSync(LISTA, "utf8") : "") {
  const s = new Set(lista.split("\n").map((x) => x.trim()).filter(Boolean));
  return s.size ? uids.filter((u) => s.has(codigo(u))) : [];
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { DatabaseSync } = await import("node:sqlite"), [base, numero] = process.argv.slice(2), digitos = (numero ?? "").replace(/\D/g, "");
  const trecho = /\d[\d.\-/]{3,}$/.test(numero ?? "") ? "" : numero ?? "";
  if (trecho ? trecho.length < 30 : digitos.length < 4) { console.error("Informe a base e o número do processo, ou um trecho da ementa com 30 letras ou mais."); process.exit(1); }
  const achados = new DatabaseSync(base, { readOnly: true }).prepare("SELECT uid, processo, coalesce(nullif(julgado,''),publicado) dia FROM acordaos" + (trecho ? " WHERE instr(ementa, ?) > 0" : "")).all(...(trecho ? [trecho] : [])).filter((r) => trecho || (r.processo.match(/[\d.\-/]+$/)?.[0] ?? "").replace(/\D/g, "") === digitos);
  for (const r of achados) { console.log(`${r.processo}, de ${r.dia}: sai na próxima montagem`); if (!retirados([r.uid]).length) fs.appendFileSync(LISTA, codigo(r.uid) + "\n"); }
  if (!achados.length) { console.error("Nenhum acórdão com esse número ou trecho nesta base."); process.exit(1); }
}
