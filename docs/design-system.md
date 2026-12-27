# Ementário · Sistema de design

Referência visual: [conceito no Figma](https://www.figma.com/design/y7ecC0jAgxwS25gqiKlMqM).
A implementação em `site/estilo.css` é a fonte de verdade do site.

## Fundamentos

- Cores semânticas: `--papel` (fundo), `--mesa` (superfície secundária), `--tinta` (texto), `--suave` (texto secundário), `--caneta` (ação), `--linha` (divisória).
- A paleta dos desfechos tem verde (aceito), âmbar (parcial), terracota (negado), azul (não conhecido) e cinzas (demais). É independente das áreas jurídicas e não determina quem ganhou a causa. A faixa de pesquisa inclui rótulos e proporções; não usar cor como único sinal. Usar `--erro` e `--atencao` para mensagens.
- Tipografia: Newsreader editorial; Besley para títulos; Franklin para leitura e controles. Controles em geral a partir de 1rem.
- Espaçamento: tokens `--espaco-1/2/3/4/6/8` (4, 8, 12, 16, 24 e 32 px em tamanho padrão).
- Controles: `--altura-controle` (44 px), `--raio-controle` (4,8 px), `--raio-painel` (6,4 px), `--foco`. Manter foco visível e contraste nos dois modos de cor.

## Componentes

| Classe | Uso |
|---|---|
| `.botao.cheio` | Ação principal |
| `.botao` / `.botao.leve` | Ação secundária |
| `.botao.texto` | Ação de menor destaque |
| `.painel-ui` | Superfície delimitada para ferramentas ou orientação |
| `.nota` / `.aviso.erro` | Informação complementar / erro |
| `.folha` | Estrutura de diálogo com cabeçalho, corpo e rodapé |
| `.ativos` | Filtros aplicados, removíveis |
| `.lista` / `.atos` | Resultado de pesquisa e suas ações |

## Comportamento

- Filtros laterais em telas de 65rem ou mais; diálogo nas menores. Ambos leem e escrevem o mesmo estado e só aplicam ao confirmar.
- Ementa em diálogo lateral no desktop e em largura total no celular. Anterior e próximo percorrem os documentos já carregados; Escape fecha e devolve o foco.
- Primeiro acesso: convite opcional na página inicial, preferência somente no navegador, guia reabrível pelo rodapé.
- Ícones acompanham rótulos textuais. Não duplicar componentes nem explicações para enfeitar. Usar elementos HTML nativos antes de abstrações.
- Mudanças visuais não alteram fórmulas, fontes jurídicas, classificação ou lógica da pesquisa.

### Organização e comparação
- O botão Comparar seleciona até três acórdãos; a barra só aparece quando há seleção. A seleção viaja entre Pesquisa e Minha pasta na sessão da aba. A comparação exibe dados e ementas originais, sem inferir a posição jurídica das partes.
- A comparação tem colunas em telas largas e fichas com ementa expansível em telas menores. Os dados, o desfecho e a fonte oficial ficam visíveis primeiro.
- Coleções são locais, com uma coleção por decisão. Decisões antigas aparecem em Todas as decisões e Sem coleção. Excluir uma coleção não exclui nenhum acórdão. Anotações permanecem armazenadas junto à decisão.
- Os botões de copiar e exportar em Minha pasta operam sobre a coleção exibida; esvaziar toda a pasta só aparece na visão Todas as decisões.

### Preferências de leitura e acessibilidade
- O botão Aa Leitura está no leitor, na comparação e nos detalhes expandidos das decisões. Ajusta tamanho do texto, entrelinha e largura da coluna da ementa integral; mantém os trechos dos resultados compactos.
- Cada ajuste é aplicado imediatamente, inclusive na amostra. Restaurar padrão recupera os três valores iniciais. A escolha é local ao navegador e não altera o texto jurídico, as citações ou a exportação.
- Diálogos nativos mantêm foco e navegação por teclado; o atalho Pular para o conteúdo evita percorrer todos os links de navegação. Animações respeitam a preferência de movimento reduzido.
