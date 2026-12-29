# Ideias Futuras — Ementário

Registro de evoluções planejadas pelo autor do projeto para futuras fases, mantendo a arquitetura leve (estático + Fly.io 256 MB, sem bancos/servidores pagos).

---

## 1. Banco de Esqueletos de Petições Baseados em Teses Vencedoras

**Proposta original (28/12/2026):**
Criar um banco de modelos/esqueletos de petições baseado no que mais deu certo na jurisprudência (ex.: *"ação de X que conseguiu o deferimento de Y"*), usando o esqueleto estruturado como base para redação.

### Viabilidade técnica e jurídica
- **O que a base atual possui:** ementas e dispositivos de acórdãos (não as petições originais dos advogados).
- **Por que não raspar petições reais de terceiros:** questões de LGPD (dados pessoais sensíveis nas peças), direitos autorais de advogados e ausência de APIs abertas para peças processuais nos tribunais.
- **Como entregar o valor real (até melhor que modelos estáticos antigos):**
  1. **Esqueletos estruturados por tese/pedido (`resultado = aceitou`):**
     - Começar pelos temas de **Entendimentos** e pelos artigos mais citados do **Catálogo Legislativo**.
     - Cada esqueleto traz: endereçamento, campos editáveis (`[fatos]`, `[provas]`), **fundamento legal** (artigos mais acolhidos nos acórdãos favoráveis), **súmulas/temas repetitivos**, **precedentes mais citados** (do grafo de citações) e **pedidos típicos** que obtiveram deferimento.
     - **Checklist de sucesso e "o que evitar":** extrair dos acórdãos `aceitou` os requisitos probatórios exigidos e, dos `negou`, os motivos mais frequentes de indeferimento para o advogado já se antecipar na peça.
  2. **Integração ao vivo com o tribunal escolhido e com a Minha Pasta:**
     - Ao escolher o tribunal (ex.: TJSC, STJ), o esqueleto já injeta automaticamente os julgados favoráveis mais recentes/mais citados daquele tribunal (ou os acórdãos guardados na Minha Pasta), com citação pronta e exportação limpa (`.txt`, `.md`, `.rtf`/Word ou prompt pronto para IA).
  3. **Biblioteca pessoal de modelos (100% local no navegador):**
     - Permitir que o próprio advogado salve seus esqueletos favoritos no `localStorage` (com backup JSON, no mesmo padrão da Minha Pasta) com espaços reservados (`{{jurisprudencia}}`, `{{artigos}}`, `{{calculo}}`) preenchidos automaticamente pelo Ementário.

### Requisitos de arquitetura
- Zero servidor/banco pago e zero dependência obrigatória de IA paga.
- Carregamento sob demanda (`site/modelos.html` ou aba dedicada + `dados/modelos/*.json`), preservando o design system minimalista, modo escuro e preferências de leitura.

## Como decide cada vara (sentenças do TJSC): teste feito em 29/12/2026

O TJSC abriu as sentenças de primeiro grau na pesquisa pública do eproc, a mesma de onde vêm os acórdãos. Entram as de processo sem sigilo dadas a partir de 24/11/2026; o acervo anterior será incluído aos poucos (Circular CGJ 733/2026).

**O teste:** 237 sentenças de quatro varas de Lages, de 24/11 a 18/12/2026, com pausa entre os pedidos. Nada foi publicado nem guardado.

- **Acesso:** `consulta1g`, origem `6`, tipos `11` (sentenças), `12` (despachos e decisões) e `13` (termos de audiência). Respondeu sem captcha. Filtro por vara em `selOrgao[]`, até 100 por página, cerca de 7 segundos por página. A contagem para em "mais de 1000", então a coleta precisa ser dividida por vara e semana.
- **Campos:** vara, juiz, classe, datas, link oficial e texto da sentença.
- **Volume no período:** 1ª Vara Cível, 194; Juizado Especial Cível, 264; 1ª Vara Criminal, 29; Vara da Família, 8 (quase tudo ali corre em segredo).
- **Resultado por regra de texto:** 231 de 237 com resultado identificado. Conferência à mão de 22 antes do último ajuste: 20 certas e 2 sem resultado; nenhuma trocada.
- **Nomes:** a regra atual esconde a maioria, mas sobram alguns nomes de pessoa, placas e ruas. Não dá para publicar o texto sem reforçar a regra.
- **Tamanho:** cerca de 2,1 KB por sentença, só o texto comprimido. O tribunal fala em 1,2 milhão de sentenças por ano.

**Caminho sugerido:** guardar só vara, classe, assunto, data, resultado e link oficial, sem o texto. Fica pequeno e não expõe ninguém. Mostrar por vara, sempre com a quantidade e o período, e só acima de um mínimo de sentenças.
