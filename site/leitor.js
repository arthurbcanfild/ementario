// Tira o texto de um print, foto, PDF, Word (.docx) ou texto sem mandar nada para fora: tudo roda no aparelho.
import { extrairTextoDocx } from "./nucleo/docx.js";
const AQUI = new URL("leitor/", document.baseURI).href;
const PAGINAS = 80, FOTOS = 8; // PDF com texto: até 80 páginas; PDF só com imagem: as 8 últimas, onde fica a condenação

let motor;
async function lerImagem(imagem, avisar) {
  motor ??= import("./leitor/tesseract.esm.min.js").then(({ default: T }) => T.createWorker("por", 1, { workerPath: `${AQUI}worker.min.js`, corePath: `${AQUI}tesseract-core-simd-lstm.wasm.js`, langPath: AQUI.slice(0, -1), workerBlobURL: false, cacheMethod: "none", logger: (m) => motor.aviso?.(m) }));
  motor.catch(() => { motor = null; }); motor.aviso = (m) => { if (m.status === "recognizing text") avisar(m.progress); };
  const { data } = await (await motor).recognize(imagem); return data.text;
}
// Foto grande do celular demora e não melhora a leitura: reduz. Print pequeno melhora se for ampliado.
async function preparar(arquivo) {
  const b = await createImageBitmap(arquivo), lado = Math.max(b.width, b.height), e = lado > 2600 ? 2600 / lado : lado < 1100 ? 1.8 : 1, c = document.createElement("canvas");
  c.width = Math.round(b.width * e); c.height = Math.round(b.height * e); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c;
}
async function lerPdf(arquivo, avisar) {
  const pdf = await import("./leitor/pdf.min.js"); pdf.GlobalWorkerOptions.workerSrc = `${AQUI}pdf.worker.min.js`;
  const doc = await pdf.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), wasmUrl: `${AQUI}wasm/`, isEvalSupported: false }).promise;
  try {
    const textos = [], de = Math.max(1, doc.numPages - PAGINAS + 1);
    for (let n = de; n <= doc.numPages; n++) {
      const t = await (await doc.getPage(n)).getTextContent(); textos.push(t.items.map((i) => (i.str ?? "") + (i.hasEOL ? "\n" : " ")).join("")); avisar((n - de + 1) / (doc.numPages - de + 1) / 2);
    }
    if (textos.join("").replace(/\s/g, "").length > 40 * textos.length) return textos.join("\n");
    const fotos = [], inicio = Math.max(1, doc.numPages - FOTOS + 1), quantas = doc.numPages - inicio + 1;
    for (let n = inicio; n <= doc.numPages; n++) {
      const pagina = await doc.getPage(n), v0 = pagina.getViewport({ scale: 1 }), v = pagina.getViewport({ scale: 1700 / v0.width }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height;
      await pagina.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; fotos.push(await lerImagem(c, (p) => avisar((n - inicio + p) / quantas))); c.width = c.height = 0;
    }
    return fotos.join("\n");
  } finally { doc.loadingTask?.destroy?.(); }
}
export async function lerArquivos(arquivos, avisar = () => {}) {
  const partes = [];
  for (const [i, a] of [...arquivos].entries()) {
    const passo = (p) => avisar((i + p) / arquivos.length); passo(0);
    if (/\.docx$/i.test(a.name) || a.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      partes.push(await extrairTextoDocx(await a.arrayBuffer()));
      passo(1);
    } else if (/\.txt$/i.test(a.name) || a.type === "text/plain") {
      partes.push(await a.text());
      passo(1);
    } else if (a.type === "application/pdf" || /\.pdf$/i.test(a.name)) {
      partes.push(await lerPdf(a, passo));
    } else {
      partes.push(await lerImagem(await preparar(a), passo));
    }
  }
  return partes.join("\n");
}
