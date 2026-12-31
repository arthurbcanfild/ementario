// Desenhos de linha das áreas e dos casos. As pastas têm uma cor só: quem diferencia é o nome e o desenho.
const AREAS = {
  "Administrativo": '<path d="M4 12 16 4l12 8H4Zm3 0v13m6-13v13m6-13v13m6-13v13M3 28h26"/>',
  "Ambiental": '<path d="M9 25C4 14 11 5 27 5c1 15-7 23-18 20Zm-4 4c3-8 8-12 14-15"/>',
  "Bancário": '<rect x="3" y="7" width="26" height="18" rx="2.5"/><path d="M3 13h26M7 20h6"/>',
  "Civil": '<path d="M4 8h24M16 4v22M9 28h14M7 8 2 20h10L7 8Zm18 0-5 12h10L25 8ZM2 20q5 7 10 0m8 0q5 7 10 0"/>',
  "Consumidor": '<path d="M6 10h20l2 17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2L6 10ZM11 14V8a5 5 0 0 1 10 0v6"/>',
  "Criminal": '<g transform="rotate(40 16 16)"><rect x="6" y="4" width="14" height="13" rx="1"/><path d="M8 2h10M8 19h10M20 9h10v3H20M10 5v11"/></g><path d="M3 29h15M5 26h11"/>',
  "Eleitoral": '<path d="M4 17h24v11H4V17Zm3 0 3-5h12l3 5M13 17h6M12 12V4h8v8M14 7.500l1.500 1.500L18 6.500"/>',
  "Empresarial": '<path d="M5 15v13h22V15M6 5h20l3 7a3.300 3.300 0 0 1-6.500 1 3.300 3.300 0 0 1-6.500 0 3.300 3.300 0 0 1-6.500 0A3.300 3.300 0 0 1 3 12l3-7Zm6 23v-7h8v7"/>',
  "Ética da advocacia": '<path d="M4 6q7-2 12 2 5-4 12-2v18q-7-2-12 2-5-4-12-2V6Zm12 2v18M20 13l2 2 3.500-4M7.500 12h5m-5 5h5"/>',
  "Execução penal": '<rect x="5" y="4" width="22" height="24" rx="2"/><path d="M12.300 4v24M19.700 4v24M5 16h7.300m7.400 0H27"/>',
  "Família e sucessões": '<circle cx="9.500" cy="9" r="4"/><circle cx="22.500" cy="9" r="4"/><circle cx="16" cy="19" r="2.700"/><path d="M2.500 27v-3a7 7 0 0 1 8.500-6.800M29.500 27v-3a7 7 0 0 0-8.500-6.800M10.500 29a5.500 5.500 0 0 1 11 0"/>',
  "Imobiliário": '<path d="M3 15.500 16 5l13 10.500M7 13v15h18V13M13 28v-8h6v8"/>',
  "Previdenciário": '<path d="M3 17a13 13 0 0 1 26 0H3ZM16 4V2m0 15v9a3 3 0 0 0 6 0"/>',
  "Processo civil": '<path d="M7 3h12l6 6v20H7V3Zm12 0v6h6M12 15h8m-8 5h8m-8 5h5"/>',
  "Saúde": '<path d="M16 28C6 21 3 16 3 11.500a6.500 6.500 0 0 1 13-2 6.500 6.500 0 0 1 13 2C29 16 26 21 16 28ZM8 15.500h4l2-4 3.500 8 2-4H24"/>',
  "Trabalhista": '<rect x="2.500" y="9" width="27" height="19" rx="3"/><path d="M10 9V6q0-2 2-2h8q2 0 2 2v3M3 15q13 6 26 0M16 17v4"/>',
  "Tributário": '<path d="M7 3h18v26l-3-2-3 2-3-2-3 2-3-2-3 2V3Zm5 16 8-9"/><circle cx="12.500" cy="11" r="1.500"/><circle cx="19.500" cy="18" r="1.500"/>',
};
// Casos das petições. Sem desenho próprio, vale o da área.
const CASOS = {
  "acidente-de-transito": '<path d="M4 23v-7l3-7.500A2.300 2.300 0 0 1 9.200 7h13.600A2.300 2.300 0 0 1 25 8.500l3 7.500v7H4Zm0-7h24M8.500 19.500h2m11 0h2M6 23v3.500h4V23m12 0v3.500h4V23"/>',
  "aumentar-pensao": '<circle cx="10" cy="19" r="7"/><path d="M10 15.500v7M12 17q-2-1.500-3.500-.3t1.500 2.300 1.500 2.300-3.500-.3M24 27V6m-5 5 5-5 5 5"/>',
  "atraso-de-voo": '<path transform="rotate(45 16 16)" d="M16 2.500c1.600 0 2.300 1.900 2.300 4V12L29 18.500v3l-10.700-3V25l3.200 2.400v2.300L16 28.200l-5.500 1.500v-2.300l3.200-2.400v-6.500L3 21.500v-3L13.700 12V6.500c0-2.100.7-4 2.300-4Z"/>',
  "cobrar-pensao-atrasada": '<rect x="4" y="6" width="24" height="22" rx="2.500"/><path d="M4 12.500h24M10.500 3v6m11-6v6M16 16.500v5m0 3v.1"/>',
  "compra-pela-internet": '<path d="M4 10 16 4l12 6v13l-12 6-12-6V10Zm0 0 12 6 12-6M16 16v13M10 7l12 6"/>',
  "diminuir-pensao": '<circle cx="10" cy="13" r="7"/><path d="M10 9.500v7M12 11q-2-1.500-3.500-.3t1.500 2.300 1.500 2.300-3.500-.3M24 5v21m-5-5 5 5 5-5"/>',
  "despejo-e-aluguel": '<circle cx="10.500" cy="21.500" r="6.500"/><path d="M15 17 27 5m-5 5 4 4m-8.500-.5 3 3"/>',
  "encerrar-pensao-de-ex-conjuge": '<circle cx="9.500" cy="18" r="6.500"/><circle cx="22.500" cy="18" r="6.500"/><path d="M16 3v4m0 22v-3M12.500 5l1.500 3m5.500-3L18 8"/>',
  "encerrar-pensao-de-filho-maior": '<path d="M2.500 12 16 5.500 29.500 12 16 18.500 2.500 12Zm5.500 3v7.500q8 5.500 16 0V15m5.500-3v9"/>',
  "furto-estacionamento": '<rect x="4" y="4" width="24" height="24" rx="4"/><path d="M12 24V9h5a4.500 4.500 0 0 1 0 9h-5"/>',
  "golpe-e-fraude-bancaria": '<rect x="8" y="3" width="16" height="26" rx="2.800"/><path d="M16 9.500v8m0 4.500v.1"/>',
  "nome-negativado": '<rect x="3" y="6" width="26" height="20" rx="2.500"/><circle cx="11" cy="13.500" r="2.800"/><path d="M6.500 21.500a4.500 4.500 0 0 1 9 0M20 13.500l5 5m0-5-5 5"/>',
  "pensao-para-filho-menor": '<circle cx="11" cy="8" r="4"/><path d="M4 28v-6.500a7 7 0 0 1 12.500-4.300M4 28h9"/><circle cx="23" cy="17" r="3"/><path d="M17.500 28v-1a5.500 5.500 0 0 1 11 0v1h-11Z"/>',
  "telefonia-cobranca": '<path d="M16 25v.1M11 20.500a7.500 7.500 0 0 1 10 0m-14.500-5a14 14 0 0 1 19 0M2.500 11a20 20 0 0 1 27 0"/>',
  "vicio-do-produto": '<rect x="6" y="3" width="20" height="26" rx="2.500"/><circle cx="16" cy="18.500" r="6.500"/><path d="M10 7.500h4m8 0v.1M16.500 12l-2.500 6h4l-2.500 7"/>',
};
export const icone = (area, caso = "") => `<svg class="icone" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CASOS[caso] ?? AREAS[area] ?? AREAS["Processo civil"]}</svg>`;
export const temIcone = (area) => area in AREAS;
