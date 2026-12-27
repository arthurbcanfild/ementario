// Mostra no título de cada grupo o que continua selecionado com os campos recolhidos.
export function resumirAjustes(form, estado) {
  const campos = form.elements;
  const mostrar = (id, texto) => {
    const legenda = form.querySelector(`#${id} > summary small`);
    if (legenda) legenda.textContent = texto;
  };
  const tipo = campos.tipo.value;
  const indice = campos.indice.selectedOptions[0].textContent;
  const regra = form.querySelector('input[name="tipo"]:checked + span b').textContent;
  const taxa = campos.taxa.value.trim() || "0";
  const detalhe = tipo === "stj" ? "" : ` · ${indice}, ${taxa}% ao mês`;
  mostrar("regra", regra + detalhe);
  const n = estado.pagamentos.length;
  mostrar("pagos", n ? `${n} ${n === 1 ? "pagamento" : "pagamentos"}` : "");
  mostrar("prazo", campos.multa.checked ? (campos.juizado?.checked ? "Somente multa" : "Selecionados") : "");
  if (estado.custas) {
    const fixo = campos.hSobre.value === "fixo";
    const honorarios = fixo ? campos.hValor.value && `R$ ${campos.hValor.value}` : campos.hPct.value && `${campos.hPct.value}%`;
    mostrar("extras", [honorarios, estado.custas.length && "Custas informadas"].filter(Boolean).join(" · "));
  } else {
    const alterados = new Set([...Object.keys(estado.mudou), ...Object.keys(estado.pago)]);
    mostrar("mesAmes", alterados.size ? "Há valores personalizados" : "");
  }
}
