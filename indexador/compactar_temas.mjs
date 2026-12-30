// Compacta as páginas prontas dos temas: entendimentos/<tema>.json vira entendimentos/<tema>.bin (deflate-raw), com cerca de 28% do tamanho.
// É o último passo da montagem: temas.mjs e a conferência trabalham com o .json. Quem lê o site publicado aceita os dois formatos.
// O índice ganha "compactado": true, para quem baixa tudo (Fly) saber que arquivo pedir. indice, teses e a-decidir continuam em .json.
// Uso: node indexador/compactar_temas.mjs PASTA_DE_DADOS             compacta
//      node indexador/compactar_temas.mjs PASTA_DE_DADOS --desfazer  volta ao .json
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { deflateRawSync, inflateRawSync } from "node:zlib";

function trocar(dados, de, para, mudar, compactado) {
  const pasta = path.join(dados, "entendimentos"), arqIndice = path.join(pasta, "indice.json"), indice = JSON.parse(fs.readFileSync(arqIndice, "utf8")), feitos = [];
  let antes = 0, depois = 0;
  for (const { slug } of indice.temas) {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("Nome de tema inválido: " + slug);
    const velho = path.join(pasta, slug + de), novo = path.join(pasta, slug + para);
    if (!fs.existsSync(velho)) { if (fs.existsSync(novo)) continue; throw new Error("Tema sem arquivo: " + slug); }
    const b = fs.readFileSync(velho), c = mudar(b);
    if (JSON.parse(compactado ? inflateRawSync(c) : c).slug !== slug) throw new Error("Tema trocado: " + slug);
    if (compactado && !inflateRawSync(c).equals(b)) throw new Error("A compactação não confere: " + slug);
    fs.writeFileSync(novo, c); feitos.push(velho); antes += b.length; depois += c.length;
  }
  // só apaga os antigos quando todos os novos estão prontos
  const { compactado: _, ...resto } = indice; fs.writeFileSync(arqIndice, JSON.stringify(compactado ? { ...resto, compactado: true } : resto));
  for (const f of feitos) fs.rmSync(f);
  return { temas: feitos.length, antes, depois };
}
export const compactar = (dados) => trocar(dados, ".json", ".bin", (b) => deflateRawSync(b, { level: 9 }), true);
export const desfazer = (dados) => trocar(dados, ".bin", ".json", (b) => inflateRawSync(b), false);

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dados, volta] = process.argv.slice(2), r = (volta === "--desfazer" ? desfazer : compactar)(dados), mb = (n) => (n / 1048576).toFixed(0) + " MB";
  console.log(`temas: ${r.temas} arquivos, de ${mb(r.antes)} para ${mb(r.depois)}`);
}
