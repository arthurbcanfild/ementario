// Convite sem bloquear a pesquisa; a preferência fica somente no navegador.
export const CHAVE_GUIA = "ementario.guia-v1";
export function jaViuGuia(armazenamento) {
  try { return armazenamento.getItem(CHAVE_GUIA) === "1"; } catch { return false; }
}
export function marcarGuiaVisto(armazenamento) {
  try { armazenamento.setItem(CHAVE_GUIA, "1"); } catch { /* ainda vale nesta visita */ }
}

export function ligarGuia(irPara) {
  const visita = document.getElementById("primeiraVisita"), guia = document.getElementById("guiaRapido");
  let viu = false;
  try { viu = jaViuGuia(localStorage); } catch { /* armazenamento indisponível */ }
  const atualizar = mostrar => { visita.hidden = !mostrar || viu; };
  const visto = () => { viu = true; visita.hidden = true; try { marcarGuiaVisto(localStorage); } catch {} };
  document.getElementById("dispensarGuia").onclick = () => { visto(); document.getElementById("q").focus(); };
  for (const b of document.querySelectorAll("[data-guia]")) b.onclick = () => { guia.showModal(); };
  guia.addEventListener("close", () => {
    const dentroConvite = visita.contains(document.activeElement);
    visto();
    if (dentroConvite) document.getElementById("q").focus();
  });
  document.getElementById("exemploGuia").onclick = () => { guia.close(); visto(); irPara("guarda compartilhada"); scrollTo(0, 0); };
  return atualizar;
}
