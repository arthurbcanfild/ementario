// Divisórias dentro das áreas com muitos temas: ajudam a achar o assunto sem ler a lista inteira.
// Fica aqui, e não na base, porque é só jeito de mostrar. Tema sem divisória aparece em "Outros assuntos".
export const DIVISORIAS = {
  Criminal: {
    "Adolescentes": ["ato-infracional", "corrupcao-de-menores"],
    "Drogas e armas": ["trafico-privilegiado", "associacao-para-o-trafico", "droga-para-uso-proprio", "posse-e-porte-de-arma"],
    "Furto, roubo e golpes": ["furto-insignificancia", "furto-noturno-e-qualificado", "receptacao", "estelionato", "roubo-com-arma", "latrocinio", "extorsao", "apropriacao-indebita", "documento-falso"],
    "Pena": ["pena-base", "regime-inicial", "confissao", "crimes-em-sequencia", "prescricao-penal"],
    "Poder público, impostos e organizações": ["lavagem-de-dinheiro", "organizacao-criminosa", "sonegacao-fiscal", "corrupcao-e-peculato", "fraude-em-licitacao", "contrabando-e-descaminho", "desacato-desobediencia-e-resistencia"],
    "Polícia e provas": ["busca-domiciliar", "busca-pessoal", "reconhecimento-de-pessoas", "cadeia-de-custodia", "escuta-telefonica", "provas-no-celular", "palavra-do-policial"],
    "Prisão": ["prisao-preventiva", "prisao-domiciliar", "excesso-de-prazo-na-prisao", "medidas-no-lugar-da-prisao"],
    "Processo": ["acordo-de-nao-persecucao-penal", "processo-criminal-sem-base", "coisa-apreendida", "insanidade-mental", "indenizacao-na-sentenca-criminal"],
    "Trânsito": ["embriaguez-ao-volante", "morte-no-transito", "placa-ou-chassi-adulterado"],
    "Vida, corpo e honra": ["homicidio-qualificado", "legitima-defesa", "lesao-corporal", "ofensa-e-racismo", "tribunal-do-juri-pronuncia", "decisao-do-juri"],
    "Violência doméstica e crimes sexuais": ["medidas-protetivas", "violencia-domestica-provas", "estupro-de-vulneravel", "estupro-e-importunacao-sexual", "abuso-de-criancas-na-internet"],
  },
};
// [[nome, temas]], na ordem acima. Área sem divisória: uma lista só, com nome vazio.
export function separar(area, temas) {
  const d = Object.entries(DIVISORIAS[area] ?? {}), dona = new Map(d.flatMap(([nome, slugs]) => slugs.map((s) => [s, nome])));
  if (!d.length) return [["", temas]];
  return [...d.map(([nome]) => nome), "Outros assuntos"].map((nome) => [nome, temas.filter((t) => (dona.get(t.slug) ?? "Outros assuntos") === nome)]).filter(([, l]) => l.length);
}
