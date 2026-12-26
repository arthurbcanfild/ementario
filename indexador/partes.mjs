// Soma as partes de um tribunal na linha dele em cobertura.json
export const juntar = (sigla, l) => ({ sigla, n: l.reduce((s, p) => s + p.n, 0), de: l.map((p) => p.de).sort()[0], ate: l.map((p) => p.ate).sort().at(-1), atualizado: l.map((p) => p.atualizado).sort().at(-1),
  anos: l.reduce((o, p) => { for (const [a, n] of Object.entries(p.anos)) o[a] = (o[a] ?? 0) + n; return o; }, {}), partes: l.sort((a, b) => (a.id < b.id ? 1 : -1)) });

/** "1a. SEÇÃO ESPECIALIZADA" → "1ª Seção Especializada": alguns tribunais gravam o órgão todo em maiúsculas. */
export function nomeDoOrgao(o) {
  if (!o || /[a-zà-ÿ]{2}/.test(o)) return o;
  return o.toLowerCase().replace(/(\d+)\s?([aªoº])\.?(?= )/g, (_, n, g) => n + (/[aª]/.test(g) ? "ª" : "º"))
    .replace(/(^|[\s/(-])([a-zà-ÿ]+)/g, (t, a, p) => a + (/^(?:d[aeo]s?|em|e)$/.test(p) ? p : p[0].toUpperCase() + p.slice(1)));
}
