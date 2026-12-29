# Como contribuir

Obrigado pelo interesse. Não é preciso saber programar: conferir uma ementa ou apontar um erro já ajuda.

## Sem programar

Abra uma *issue* contando:

- **Resultado ou matéria errados:** o link oficial do acórdão, o que o site mostra e o que deveria mostrar.
- **Erro em um tema de Entendimentos:** qual frase, qual acórdão e o que a ementa diz.
- **Tribunal com dados abertos ou API** que ainda não usamos: o endereço e, se houver, a página com as regras de uso.

**Não escreva dados pessoais em uma issue.** Ela é pública. Isso vale para nome de parte, CPF, endereço e número de processo em segredo de justiça. Para pedir a remoção de um acórdão, use o canal da página "Como funciona" do site.

## Programando

Requer Python 3.11+ e Node 22.13+. Não há dependências para instalar.

```bash
npm run teste
```

Para ver o site com dados de verdade, monte a base de um tribunal. A do TJSC aceita um dia só, que leva cerca de um minuto:

```bash
python3 coleta/tjsc.py --dia 2025-05-07
```

```bash
npm run montar && npm run servir
```

Mudanças pequenas e separadas são mais fáceis de revisar. Se mexer em uma regra de classificação, inclua em `testes/test_regras.py` um exemplo com o texto que motivou a mudança.

## Regras que não mudam

2. **Sem chute.** Se a regra não reconhece o resultado, a matéria ou quem recorreu, o site mostra "não identificado".
3. **Privacidade.** Nomes de partes são ocultados antes de gravar. Processo em segredo de justiça só entra quando o próprio tribunal publica a ementa, sempre com os nomes escondidos. Nada de senha, chave ou dado bruto no repositório.
4. **Nunca mostrar dado de teste como se fosse real.**
5. **Custo zero.** O site é estático e não usa serviço pago nem IA paga por uso.

## Acrescentar um tribunal

1. Procure primeiro dados abertos ou API oficial, e leia as regras de uso.
2. Escreva `coleta/<tribunal>.py` gravando no formato de `coleta/base.py`. `coleta/tjsc.py` é um bom exemplo: anota cada dia pronto e retoma de onde parou.
3. Inclua a ficha em `indexador/tribunais.json`, com fonte, licença e limites conhecidos.
4. Confira uma amostra de pelo menos 100 acórdãos, lida por alguém que não escreveu a regra, e anote o acerto em `ANDAMENTO.md`.

## Acrescentar ou corrigir um tema

As pesquisas prontas ficam em `temas/temas.json`; as notas e o resumo, em `temas/notas/`. Todo acórdão citado precisa existir na base, e este comando confere citações, trechos e valores:

```bash
node indexador/conferir_notas.mjs furto-insignificancia
```

## Licença e termo de contribuição

O código e os resumos são de titularidade de **Arthur Bortoluzzi Canfild**, com **todos os direitos reservados** ([LICENSE](LICENSE) e [LICENSE-RESUMOS](LICENSE-RESUMOS)). Você pode ler o código e fazer *fork* no GitHub exclusivamente para enviar contribuições a este repositório, mas não pode copiar, redistribuir, hospedar cópia própria nem vender o projeto.

Ao enviar uma contribuição, você concede a Arthur Bortoluzzi Canfild licença mundial, perpétua, irrevogável, gratuita e transferível sobre a contribuição (inclusive para uso comercial, mudança de licença e eventual venda do projeto). A autoria do que você fez continua creditada a você no histórico do repositório.
