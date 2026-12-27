// A primeira parcela está no próprio mês inicial. A próxima além do limite
// não pode desaparecer silenciosamente do total ou da memória de cálculo.
export function excedeParcelas(de, ate, limite, somarMeses) {
  if (!de || !ate) return false;
  if (de.length === 7) return ate >= somarMeses(de + "-01", limite).slice(0, 7);
  return ate >= somarMeses(de, limite);
}

// Mostra no título de cada grupo o que continua selecionado com os campos recolhidos.
export function resumirAjustes(form, estado) {
  const campos = form.elements;
  const mostrar = (id, texto) => {
    const legenda = form.querySelector(`#${id} > summary small`);
    if (legenda) legenda.textContent = texto;
  };
  const tipo = campos.tipo.value;
  const indice = campos.indice.selectedOptions[0]?.textContent ?? "";
  const regra = form.querySelector('input[name="tipo"]:checked + span b')?.textContent ?? "";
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

// Só altera o grupo de correção. Mantém os valores, as datas e os pagamentos.
export function permitirRestaurarRegra(form) {
  const grupo = form.querySelector("#regra");
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "ler restaurar";
  botao.textContent = "Restaurar correção e juros padrão";
  botao.onclick = () => {
    for (const campo of grupo.querySelectorAll("input")) {
      if (["radio", "checkbox"].includes(campo.type)) campo.checked = campo.defaultChecked;
      else campo.value = campo.defaultValue;
    }
    const indice = form.elements.indice;
    indice.selectedIndex = Math.max(0, [...indice.options].findIndex(o => o.defaultSelected));
    const padrao = grupo.querySelector('input[name="tipo"]:checked');
    padrao.dispatchEvent(new Event("change", { bubbles: true }));
    padrao.focus();
  };
  grupo.querySelector(".opcao").append(botao);
}
