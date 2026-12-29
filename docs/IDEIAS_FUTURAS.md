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
