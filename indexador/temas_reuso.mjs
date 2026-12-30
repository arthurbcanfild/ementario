// Atualiza só os temas cuja definição/notas mudaram. A cobertura e os índices
// invertidos da publicação anterior não são reescritos.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { CONFIG } from "../site/config.js";
import { doTema } from "./temas.mjs";
import { desfazer } from "./compactar_temas.mjs";

const ler = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
export function selecionarTemas(antes, depois, arquivos) {
  const mapa = (lista) => {
    const m = new Map();
    for (const t of lista) {
      if (!/^[a-z0-9-]+$/.test(t.slug) || m.has(t.slug)) throw new Error("Slug inválido ou duplicado: " + t.slug);
      m.set(t.slug, t);
    }
    return m;
  };
  const velhos = mapa(antes), novos = mapa(depois);
  const notas = new Set(arquivos.flatMap((f) => /^temas\/notas\/([a-z0-9-]+)\.json$/.exec(f)?.slice(1) ?? []));
  for (const slug of notas) if (!novos.has(slug) && !velhos.has(slug)) throw new Error("Notas sem tema: " + slug);
  return depois.filter((t) => !isDeepStrictEqual(t, velhos.get(t.slug)) || notas.has(t.slug)).map((t) => t.slug);
}

function principal(sha, site = "dados/pronto") {
  if (!/^[a-f0-9]{40}$/.test(sha ?? "")) throw new Error("Commit publicado inválido");
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const antes = JSON.parse(git("show", sha + ":temas/temas.json")), atuais = ler("temas/temas.json");
  const arquivos = git("diff", "--name-only", "--no-renames", sha, "HEAD", "--").split("\n").filter(Boolean);
  const slugs = selecionarTemas(antes, atuais, arquivos);
  for (const f of fs.readdirSync("temas/notas")) {
    if (f.endsWith(".json") && !atuais.some(t => t.slug + ".json" === f)) throw new Error("Notas sem tema: " + f);
  }
  const dados = path.resolve(site, "dados"), cob = ler(path.join(dados, "cobertura.json"));
  const anteriores = new Set(antes.map(t => t.slug));
  for (const t of ler(path.join(dados, "entendimentos/indice.json")).temas)
    if (!anteriores.has(t.slug)) throw new Error("O catálogo não pertence ao commit de referência");
  const siglas = [...new Set(atuais.filter(t => slugs.includes(t.slug)).flatMap(t => doTema(t, cob.tribunais.map(x => x.sigla))))];
  const tmp = fs.mkdtempSync(path.resolve(site, "..", "temas-reuso-")), env = {
    ...process.env, INDICE: tmp, PRECEDENTES_LOCAL: path.join(dados, "precedentes"),
  };
  const preparar = (modo) => execFileSync("python3", ["deploy/fly/preparar_temas.py", modo, dados, tmp, CONFIG.estado, ...siglas], { stdio: "inherit" });
  try {
    console.log(`Reutilizando a cobertura publicada; ${slugs.length} tema(s) para recalcular.`);
    preparar("preparar");
    if (ler(path.join(tmp, "entendimentos/indice.json")).compactado) desfazer(tmp); // a conta usa o .json; a montagem compacta de novo no fim
    execFileSync("node", ["indexador/temas.mjs", "--atualizar", ...slugs], { env, stdio: "inherit" });
    const notas = slugs.filter(s => fs.existsSync("temas/notas/" + s + ".json"));
    // Mesmo validador da montagem completa, sem conferir temas que não mudaram.
    if (notas.length) execFileSync("node", ["indexador/conferir_notas.mjs", ...notas], { env, stdio: "inherit" });
    preparar("verificar");
    const novo = ler(path.join(tmp, "entendimentos/indice.json")).temas;
    for (const slug of slugs) if (!novo.some(t => t.slug === slug)) throw new Error("Tema não foi gerado: " + slug);
    // Os dados antigos só são trocados depois de todas as verificações. O workflow
    // não publica nada se esta etapa ou a geração das páginas falhar.
    fs.rmSync(path.join(dados, "entendimentos"), { recursive: true });
    fs.renameSync(path.join(tmp, "entendimentos"), path.join(dados, "entendimentos"));
    console.log(`Catálogo: ${novo.length} temas; ${notas.length} resumos conferidos.`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) principal(process.argv[2], process.argv[3]);
