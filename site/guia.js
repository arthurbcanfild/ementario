// Guia com cenas curtas: cada ferramenta aparece funcionando, com exemplo inventado e sem número que pareça dado real.
// O desenho parado já é o resultado final; o movimento só conta como se chega nele, uma vez, e some para quem prefere menos movimento.
export const CHAVE_GUIA = "ementario.guia-v1";
export function jaViuGuia(armazenamento) {
  try { return armazenamento.getItem(CHAVE_GUIA) === "1"; } catch { return false; }
}
export function marcarGuiaVisto(armazenamento) {
  try { armazenamento.setItem(CHAVE_GUIA, "1"); } catch { /* ainda vale nesta visita */ }
}

// `t` é o segundo em que a peça entra; a mão chega um segundo antes do toque
const t = (s) => `style="--t:${s}s"`;
const botao = (texto, s, mais = "") => `<span class="g-botao ${mais}" ${t(s)}>${texto}<i class="g-mao"></i></span>`;
const linhas = (...larguras) => larguras.map((l) => `<i class="g-linha" style="width:${l}%"></i>`).join("");
const julgado = (lado, s, texto = linhas(100, 78)) => `<div class="g-julgado g-surge" data-lado="${lado}" ${t(s)}><b>${lado === "aceitou" ? "Aceitou o recurso" : "Negou o recurso"}</b>${texto}</div>`;

export const CENAS = [
  { nome: "Pesquisar", titulo: "Pesquise com as suas palavras", texto: "Vale um assunto, um artigo de lei ou o número do processo. Depois, escolha o tribunal, a data ou o resultado.",
    acao: { texto: "Pesquisar guarda compartilhada", q: "guarda compartilhada" },
    palco: `<div class="g-campo"><span class="g-digita" ${t(.3)}>guarda compartilhada</span>${botao("Buscar", 1.5, "cheio")}</div>
      ${julgado("aceitou", 2.8)}${julgado("negou", 3)}<p class="g-chips g-surge" ${t(3.5)}><span>Tribunal</span><span>Data</span><span>Resultado</span></p>` },
  { nome: "Ler e guardar", titulo: "Leia, copie e guarde", texto: "A citação já sai pronta para colar. O que você guarda fica em Minha pasta, só no seu aparelho. Antes de citar, confira no site do tribunal.",
    acao: { texto: "Abrir Minha pasta", href: "pasta.html" },
    palco: `<div class="g-julgado" data-lado="aceitou"><b>Aceitou o recurso</b>${linhas(100, 92)}<div class="g-abre" ${t(1.4)}>${linhas(96, 100, 64)}</div></div>
      <p class="g-botoes">${botao("Ler ementa", .2)}${botao(`<span class="g-troca" ${t(3)}><em>Copiar</em><strong>Copiado</strong></span>`, 1.8, "cheio")}${botao(`<span class="g-troca" ${t(4.6)}><em>Guardar</em><strong>Salvo</strong></span>`, 3.4)}</p>` },
  { nome: "Colar um texto", titulo: "Ache casos parecidos", texto: "Com um parágrafo, você vê decisões parecidas, separadas em recurso aceito e negado. Com a minuta inteira, o site separa os tópicos. O texto não sai do seu aparelho.",
    acao: { texto: "Colar um texto", abre: "abrirTrecho" },
    palco: `<div class="g-papel"><span class="g-surge" ${t(.4)}>O banco pediu a busca e apreensão do carro, mas ele está registrado em nome de outra pessoa.</span></div>
      <p class="g-botoes">${botao("Ver decisões parecidas", 1.2, "cheio")}</p>
      <div class="g-surge" ${t(2.5)}><p class="g-abas"><span data-lado="aceitou">Recurso aceito</span><span data-lado="negou">Recurso negado</span></p>${linhas(100, 70)}</div>` },
  { nome: "Temas", titulo: "Veja o que já foi decidido", texto: "Assuntos prontos, por área, com resumo e decisões dos tribunais. Em Temas também ficam as súmulas e o que o STJ, o STF e o TST ainda vão julgar.",
    acao: { texto: "Abrir Temas", href: "entendimentos.html" },
    palco: `<p class="g-chips"><span>Consumidor</span>${botao("Família", .2, "g-chip")}<span>Criminal</span></p>
      <div class="g-julgado g-surge" ${t(1.5)}><b class="g-titulo">Guarda e convivência</b>${linhas(100, 84)}
      <p class="g-barras"><span data-lado="aceitou" style="--l:46%;--t:2s">Aceitos</span><span data-lado="parte" style="--l:30%;--t:2.3s">Em parte</span><span data-lado="negou" style="--l:72%;--t:2.6s">Negados</span></p></div>` },
  { nome: "Petições", titulo: "Monte a petição e baixe em Word", texto: "Escolha o caso e o seu lado, marque os argumentos e complete os fatos. É um modelo para revisar, e nada do que você escreve sai do aparelho.",
    acao: { texto: "Abrir Petições", href: "peticoes.html" },
    palco: `<b class="g-titulo">Voo atrasado</b><p class="g-chips">${botao("Passageiro", .1, "g-chip")}<span>Companhia aérea</span></p>
      <ul class="g-marcas"><li ${t(1.5)}>Dano moral pelo atraso</li><li ${t(1.9)}>Gastos com hotel e comida</li></ul>
      <div class="g-papel g-surge" ${t(2.4)}>${linhas(44, 100, 82)}</div><p class="g-botoes">${botao("Baixar em Word", 2.9, "cheio")}</p>` },
  { nome: "Cálculos", titulo: "Faça a conta do processo", texto: "Saldo da sentença, pensão atrasada, juros do contrato, prazos e pena. Ali também dá para ver os valores de dano moral no TJSC e como decide cada vara.",
    acao: { texto: "Abrir Cálculos", href: "calculos.html" },
    palco: `<b class="g-titulo">Pensão atrasada</b><dl class="g-conta"><div><dt>Valor do mês</dt><dd><span class="g-digita" ${t(.4)}>R$ 600,00</span></dd></div><div><dt>Meses sem pagar</dt><dd><span class="g-digita" ${t(1.3)}>3</span></dd></div>
      <div class="g-surge" ${t(2.1)}><dt>Parcelas</dt><dd>R$ 1.800,00</dd></div><div class="g-surge" ${t(2.6)}><dt>Correção e juros</dt><dd>o site calcula</dd></div></dl>` },
  { nome: "Sua IA", titulo: "Conte o caso para a sua IA", texto: "Ligue o Ementário ao Claude ou a outra IA, e ela pesquisa aqui por você, com o link oficial de cada decisão. Sem cadastro no Ementário.",
    acao: { texto: "Ligar minha IA", href: "ia.html" },
    palco: `<div class="g-fala g-surge" ${t(.3)}>Meu voo atrasou e perdi um compromisso. O que os tribunais decidem?</div>
      <div class="g-fala g-resposta g-surge" ${t(1.6)}><b>Pesquisei no Ementário</b>${linhas(100, 86, 60)}<span class="g-link g-surge" ${t(2.4)}>Abrir a decisão no site do tribunal</span></div>` },
];

export function ligarGuia(irPara) {
  const $ = (id) => document.getElementById(id), visita = $("primeiraVisita"), guia = $("guiaRapido"), ultima = CENAS.length - 1;
  let viu = false, n = 0;
  try { viu = jaViuGuia(localStorage); } catch { /* armazenamento indisponível */ }
  const atualizar = mostrar => { visita.hidden = !mostrar || viu; };
  const visto = () => { viu = true; visita.hidden = true; try { marcarGuiaVisto(localStorage); } catch {} };

  $("listaGuia").innerHTML = CENAS.map((c, i) => `<button type="button" data-cena="${i}" title="${c.nome}"><span>${c.nome}</span></button>`).join("");
  // pôr o palco de novo na página é o que faz a cena recomeçar
  const encenar = () => { $("palcoGuia").innerHTML = CENAS[n].palco; };
  function mostrarCena(i) {
    n = i; const c = CENAS[n];
    for (const b of $("listaGuia").children) { const e = +b.dataset.cena === n; b.toggleAttribute("aria-current", e); b.toggleAttribute("data-vista", +b.dataset.cena <= n); }
    encenar();
    $("textoGuia").innerHTML = `<h3>${c.titulo}</h3><p>${c.texto}</p>`;
    $("acaoGuia").textContent = c.acao.texto;
    $("voltarGuia").hidden = !n;
    $("seguirGuia").textContent = n < ultima ? `Próximo: ${CENAS[n + 1].nome}` : "Começar a pesquisar";
    guia.querySelector(".guia-corpo").scrollTop = 0;
  }
  $("listaGuia").onclick = (e) => { const b = e.target.closest("[data-cena]"); if (b) mostrarCena(+b.dataset.cena); };
  $("repetirGuia").onclick = encenar;
  $("voltarGuia").onclick = () => { mostrarCena(n - 1); if (!n) $("seguirGuia").focus(); };
  $("seguirGuia").onclick = () => { if (n < ultima) return mostrarCena(n + 1); guia.close(); $("q").focus(); };
  $("acaoGuia").onclick = () => {
    const { href, abre, q } = CENAS[n].acao; visto();
    if (href) { location.href = href; return; }
    guia.close();
    if (abre) $(abre).click(); else { irPara(q); scrollTo(0, 0); }
  };
  const abrir = () => { guia.showModal(); mostrarCena(0); };

  $("dispensarGuia").onclick = () => { visto(); $("q").focus(); };
  for (const b of document.querySelectorAll("[data-guia]")) b.onclick = abrir;
  guia.addEventListener("close", () => {
    const dentroConvite = visita.contains(document.activeElement);
    $("palcoGuia").innerHTML = ""; visto();
    if (dentroConvite) $("q").focus();
  });
  if (location.hash === "#guia") { history.replaceState(history.state, "", location.pathname + location.search); abrir(); }
  return atualizar;
}
