// Publicação rápida: quando só mudaram páginas, estilo ou textos, aproveita o último site publicado e troca essa parte, sem refazer a base.
// Uso: node indexador/rapido.mjs pode COMMIT_PUBLICADO   (responde "sim" ou "nao: motivo")
//      node indexador/rapido.mjs trocar [pasta]          (a pasta tem o último site publicado)
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";

// Arquivos do site que também entram na conta da base e dos temas (busca, regras de texto…): acha sozinho, seguindo os "import" da montagem.
export function daConta(inicio = ["montar", "legislacao", "citacoes", "temas", "assuntos", "mudar", "conferir_notas"].map((x) => `indexador/${x}.mjs`)) {
  const vistos = new Set(), fila = [...inicio];
  for (let f; (f = fila.pop());) {
    if (vistos.has(f)) continue; vistos.add(f);
    for (const [, de] of fs.readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) fila.push(path.posix.join(path.posix.dirname(f), de));
  }
  return vistos;
}
// Só o que está nesta lista permite o caminho rápido. Qualquer outro arquivo refaz tudo.
export function motivoParaRefazer(mudou, conta = daConta()) {
  const leve = (f) => !conta.has(f) && (/^(site|testes|plugin|api|\.claude-plugin)\//.test(f) || f === "vercel.json" || ["indexador/paginas.mjs", "indexador/indices.py", "indexador/dano_moral.py", "indexador/peticoes.py", "indexador/rapido.mjs", "indexador/servir.mjs", "coleta/varas.py", "indexador/varas.py", "indexador/acolhidos.mjs", "indexador/temas-varas.mjs", "coleta/enunciados_foruns.json", ".dockerignore"].includes(f) || /\.md$/.test(f) || f === "LICENSE");
  return mudou.find((f) => !leve(f)) ?? "";
}
// Temas/notas não alteram o índice invertido. Tudo que muda o motor, as regras de coleta
// ou as fontes oficiais continua exigindo uma montagem integral.
export const arquivoTema = (f) => f === "temas/temas.json" || /^temas\/notas\/[a-z0-9-]+\.json$/.test(f);
export function modoPublicacao(mudou, conta = daConta()) {
  if (motivoParaRefazer(mudou.filter((f) => !arquivoTema(f)), conta)) return "completo";
  return mudou.some(arquivoTema) ? "temas" : "rapido";
}
export function trocar(pasta = "dados/pronto") {
  if (!fs.existsSync(path.join(pasta, "dados/cobertura.json")) || !fs.existsSync(path.join(pasta, "dados/entendimentos/indice.json"))) throw new Error(`${pasta} não tem um site publicado inteiro`);
  for (const f of fs.readdirSync(pasta)) if (f !== "dados") fs.rmSync(path.join(pasta, f), { recursive: true });
  fs.cpSync("site", pasta, { recursive: true, filter: (f) => path.normalize(f) !== path.normalize("site/dados") });
  execFileSync("node", ["indexador/paginas.mjs", pasta], { stdio: "inherit" });
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [acao, x] = process.argv.slice(2);
  if (acao === "trocar") trocar(x);
  else if (acao === "modo") {
    try {
      const mudou = execFileSync("git", ["diff", "--name-only", "--no-renames", x, "HEAD", "--"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
      console.log(modoPublicacao(mudou));
    } catch { console.log("completo"); }
  } else {
    let motivo;
    try { motivo = motivoParaRefazer(execFileSync("git", ["diff", "--name-only", "--no-renames", x, "HEAD", "--"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean)); if (motivo) motivo = `mudou ${motivo}`; }
    catch { motivo = "não achei o que está publicado"; }
    console.log(motivo ? `nao: ${motivo}` : "sim");
  }
}
