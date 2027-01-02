// Resumos curtos das decisões já lidas para os temas. A montagem (indexador/paginas.mjs) divide em arquivos pequenos, e cada decisão baixa só o dela.
export const PARTES_RESUMO = 128;
export function parteDoResumo(uid) {
  let h = 2166136261;
  for (const c of String(uid)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return h % PARTES_RESUMO;
}
export const arquivoDoResumo = (uid) => `resumos/${parteDoResumo(uid)}.json`;
// Do que os temas já publicam para o que a decisão mostra: { parte: { uid: [[resumo, endereço do tema, título do tema]] } }
export function dividirResumos(temas) {
  const partes = Array.from({ length: PARTES_RESUMO }, () => ({}));
  for (const t of temas) for (const d of t.docs ?? []) {
    if (d.nota?.texto) (partes[parteDoResumo(d.uid)][d.uid] ??= []).push([d.nota.texto, t.slug, t.titulo]);
  }
  return partes;
}
const lidas = new Map();
export async function resumosDaDecisao(uid, pegar = fetch) {
  const arq = arquivoDoResumo(uid);
  if (!lidas.has(arq)) lidas.set(arq, pegar(arq).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).catch(() => { lidas.delete(arq); return {}; }));
  return (await lidas.get(arq))[uid] ?? [];
}
