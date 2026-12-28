import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sugerir, filtrarTemas, temaDaPesquisa } from "../site/sugestoes.js";
import { pesquisasRelacionadas } from "../site/pesquisa-inteligente.js";

// Reproduz o formato do catálogo gerado pelo indexador; não depende de uma base baixada.
const temas = JSON.parse(fs.readFileSync(new URL("../temas/temas.json", import.meta.url), "utf8")).map(t => ({
  slug: t.slug, titulo: t.titulo, pesquisa: t.pesquisa, pergunta: t.pergunta, area: t.area,
  assuntos: t.recortes.map(r => r.nome),
  busca: `${t.apelidos ?? ""}, ${t.recortes.map(r => r.nome).join(", ")}`,
}));
test("nomes jurídicos, variantes leigas e siglas encontram o mesmo tema no catálogo real", () => {
  const casos = {
    "droga-para-uso-proprio": ["posse de drogas", "posse de droga", "porte de drogas", "uso de drogas", "uso pessoal de drogas", "porte de entorpecentes para consumo pessoal"],
    "acordo-de-nao-persecucao-penal": ["ANPP", "anpp", "acordo de não persecução penal", "acordo para nao ser processado", "ACORDO DE NÃO PERSECUÇÃO PENAL"],
    "cartao-consignado": ["RMC", "RCC", "reserva de margem consignável", "reserva de cartão consignado"],
    "bpc-loas": ["BPC", "LOAS", "benefício de prestação continuada"],
    "tratamento-de-autismo": ["TEA", "ABA", "transtorno do espectro autista"],
    "construcao-em-area-de-preservacao": ["APP", "área de preservação permanente"],
    "furto-insignificancia": ["bagatela", "princípio da bagatela"],
    "poder-familiar-e-adocao": ["destituição do poder familiar"],
    "alimentos-avoengos": ["alimentos avoengos"],
    "locacao-comercial-renovatoria": ["ação renovatória"],
    "posse-e-porte-de-arma": ["CAC", "posse de arma"],
    "aposentadoria-especial": ["PPP"],
    "multa-verbas-rescisorias": ["TRCT"],
    "ensino-superior-mensalidade": ["FIES"],
    "remicao-de-pena": ["ENEM", "EAD"],
    "dispensa-discriminatoria": ["HIV"],
    "trafico-privilegiado": ["tráfico privilegiado"],
  };
  for (const [slug, qs] of Object.entries(casos)) for (const q of qs) {
    assert.equal(temaDaPesquisa(q, temas)?.slug, slug, q);
    assert.equal(sugerir(q, temas).temas[0]?.slug, slug, q);
    assert.ok(filtrarTemas(temas, { texto: q }).some(t => t.slug === slug), q);
  }
  assert.equal(temas.find(t=>t.slug==="acordo-de-nao-persecucao-penal").titulo,"Acordo de não persecução penal (ANPP)");
  assert.equal(pesquisasRelacionadas("ANPP", temas)[0].slug,"acordo-de-nao-persecucao-penal");
  assert.equal(pesquisasRelacionadas("posse de drogas", temas)[0].slug,"droga-para-uso-proprio");
});
test("expressões ambíguas e genéricas não viram um tema arbitrário; operadores continuam respeitados", () => {
  for (const q of ["IDPJ", "incidente de desconsideração da personalidade jurídica", "dano moral", "prescrição intercorrente", "honorários de sucumbência", "tráfico de drogas", "INSS", "SUS", "ECA", "CPP", "ANPP OU tráfico", "ANPP -confissão", '"ANPP"'])
    assert.equal(temaDaPesquisa(q, temas), null, q);
  assert.deepEqual(new Set(sugerir("IDPJ", temas).temas.map(t=>t.slug)), new Set(["desconsideracao-da-personalidade-juridica","execucao-socios"]));
  assert.ok(!sugerir("SUS", temas).temas.some(t=>t.slug==="suspensao-da-cnh"));
  assert.deepEqual(pesquisasRelacionadas("ANPP OU tráfico", temas), []);
  assert.deepEqual(pesquisasRelacionadas('"ANPP"', temas), []);
});
