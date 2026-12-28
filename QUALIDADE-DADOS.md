# Qualidade dos dados

A exatidão de uma ementa oficial, a interpretação jurídica do seu conteúdo e a
relevância de um resultado de busca são dimensões diferentes. Não se deve
transformar uma amostra de conveniência em medida de precisão de todo o acervo.

## Primeira revisão (28/12/2026)

- Pesquisa: amostra dirigida dos primeiros oito resultados de quatro consultas
  (STJ, reconhecimento fotográfico/CPP 226; TJSC, guarda compartilhada com recurso
  aceito; TJSC, CDC 14/dano moral com recurso negado; TRF4, benefício assistencial
  e deficiência). Os rótulos observados não revelaram erro inequívoco de
  classificação formal. Não é uma amostra aleatória nem uma aferição de recall.
- Atenção à semântica: não conhecer de HC não impede concessão de ofício;
  dar provimento para anular sentença não equivale a deferir o benefício;
  acolher recurso sobre guarda não equivale necessariamente a conceder guarda
  compartilhada. Não inferir resultado do pedido a partir do rótulo do recurso.
- Legislação: nas consultas dirigidas a CPP 226 e CDC 14, verificar a referência
  no texto integral da ementa, inclusive quando o trecho exibido a omite.
- Temas: revisão inicial de devolução em dobro, divórcio liminar e rol da ANS.
  Corrigidas duas generalizações: ausência de pagamento indevido não autoriza
  restituição simples; a ADI 7.265 fixa cinco condições cumulativas e distingue
  essas condições dos deveres do juiz na análise do pedido. Decisões anteriores
  ou sobre situações específicas não equivalem a uma regra geral atual.
- Fontes oficiais para as correções: [CDC, art. 42](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)
  e [ADI 7.265, STF](https://jurisprudencia.stf.jus.br/pages/search/novo-informativo-11967/false).
  Foram preservadas as ementas, notas individuais e referências existentes.

## Rotina de validação

1. A cada PR: os testes verificam integridade das referências dos resumos dos
   temas, se o lado apresentado corresponde à nota e se a comparação cita
   efetivamente o tribunal indicado. Não exigem baixar o índice.
2. Na publicação dos temas: manter a verificação contra as ementas reais
   (`indexador/conferir_notas.mjs`). Ela verifica existência, trechos literais,
   números e referências; não prova por si só que a conclusão jurídica é correta.
3. Revisão editorial: priorizar temas com precedente vinculante novo,
   saúde/família/criminal, divergência entre tribunais e afirmações absolutas.
   Conferir o fundamento e dispositivo da fonte, distinguir decisões históricas
   da tese vigente, datas e alcance do entendimento.
4. Próximas rodadas: amostra estratificada por tribunal, período, classe,
   resultado e tipo de pesquisa, incluindo itens com classificação inconclusiva.
   Conferir número, data, duplicidades (mesmo processo pode ter vários julgados),
   resultado processual, tags de lei/artigo e fonte oficial; registrar
   numerador, denominador, casos inconclusivos e discrepâncias por categoria.
   Só calcular métricas de precisão quando houver julgamento independente da
   amostra; recall exige um conjunto de referência com resultados esperados.

Não publicar dados pessoais em relatórios de auditoria. Não retreinar regras
com apenas um caso nem alterar ementas oficiais para ajustar a classificação.
