// Leitor local de arquivos .docx (OOXML): extrai o texto dos parágrafos sem bibliotecas externas.
async function inflarRaw(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

const decodificarEntidades = (s) =>
  s.replace(/&#x([0-9a-f]+);|&#(\d+);|&(amp|lt|gt|quot|apos);/gi, (m, hex, dec, nome) => {
    if (hex) return String.fromCodePoint(parseInt(hex, 16));
    if (dec) return String.fromCodePoint(Number(dec));
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[nome.toLowerCase()] ?? m;
  });

export function textoDoXmlWord(xml) {
  const paragrafos = [];
  const corpo = String(xml ?? "");
  for (const m of corpo.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const interno = m[1]
      .replace(/<w:tab(?:\s[^>]*)?\/>/g, "\t")
      .replace(/<w:(?:br|cr)(?:\s[^>]*)?\/>/g, "\n");
    const partes = [];
    for (const t of interno.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
      partes.push(decodificarEntidades(t[1]));
    }
    const linha = partes.join("").replace(/[ \t]+/g, " ").trim();
    if (linha) paragrafos.push(linha);
  }
  return paragrafos.join("\n\n");
}

// Localiza um arquivo dentro de um buffer ZIP usando o End of Central Directory (suporta stored=0 e deflate=8).
export async function lerEntradaZip(buffer, alvo) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Arquivo ZIP inválido.");
  const total = v.getUint16(eocd + 10, true);
  let pos = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (pos + 46 > bytes.length || v.getUint32(pos, true) !== 0x02014b50) break;
    const metodo = v.getUint16(pos + 10, true);
    const tamComp = v.getUint32(pos + 20, true);
    const tamNome = v.getUint16(pos + 28, true);
    const tamExtra = v.getUint16(pos + 30, true);
    const tamCom = v.getUint16(pos + 32, true);
    const offsetLocal = v.getUint32(pos + 42, true);
    const nome = dec.decode(bytes.subarray(pos + 46, pos + 46 + tamNome));
    pos += 46 + tamNome + tamExtra + tamCom;
    if (nome !== alvo) continue;
    if (offsetLocal + 30 > bytes.length || v.getUint32(offsetLocal, true) !== 0x04034b50) throw new Error("Cabeçalho ZIP corrompido.");
    const lNome = v.getUint16(offsetLocal + 26, true);
    const lExtra = v.getUint16(offsetLocal + 28, true);
    const ini = offsetLocal + 30 + lNome + lExtra;
    const fatia = bytes.subarray(ini, ini + tamComp);
    if (metodo === 0) return fatia;
    if (metodo === 8) return await inflarRaw(fatia);
    throw new Error(`Método de compressão não suportado (${metodo}).`);
  }
  return null;
}

export async function extrairTextoDocx(buffer) {
  const xmlBytes = await lerEntradaZip(buffer, "word/document.xml");
  if (!xmlBytes) throw new Error("Não foi encontrado conteúdo de texto no arquivo Word.");
  return textoDoXmlWord(new TextDecoder().decode(xmlBytes));
}
