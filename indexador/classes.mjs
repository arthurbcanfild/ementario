// Classes em grupos que a pessoa reconhece ("AgInt nos EDcl no AREsp" -> agravo interno).
const STJ = [
  [/^(AgInt|AgRg)/, "Agravo interno ou regimental"], [/^EDcl/, "Embargos de declaração"],
  [/^(EREsp|EAREsp|EDv|EAg)/, "Embargos de divergência"], [/^REsp/, "Recurso especial"], [/^AREsp/, "Agravo em recurso especial"],
  [/^RHC/, "Recurso em habeas corpus"], [/^HC/, "Habeas corpus"], [/^RMS/, "Recurso em mandado de segurança"], [/^MS/, "Mandado de segurança"],
  [/^CC/, "Conflito de competência"], [/^Rcl/, "Reclamação"], [/^AR/, "Ação rescisória"], [/^(ProAfR|IAC|IDC|QO)/, "Afetação e questão de ordem"],
  [/^(APn|Inq)/, "Ação penal e inquérito"], [/^(SEC|HDE|CR)/, "Sentença estrangeira"], [/^(PUIL|Pet)/, "Petição e uniformização"]];
export function grupoClasse(tribunal, classe) {
  if (tribunal !== "STJ") return classe;
  return STJ.find(([r]) => r.test(classe))?.[1] ?? "Outras";
}
