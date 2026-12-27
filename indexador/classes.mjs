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

// O eproc grava parte das classes em maiúsculas ("APELAÇÃO CRIMINAL") e parte não. Fica uma forma só: assim não há duas opções
// iguais no filtro, e o site reconhece de quem é o recurso. Sigla fica como está ("TR", "MP"), e classe com alguma minúscula também.
const LIGA = new Set("a o as os à às ao aos e em de do da dos das no na nos nas por pela pelo para com contra sem ou nº n".split(" "));
export function classeBr(classe) {
  if (!/\p{Lu}{5}/u.test(classe) || classe !== classe.toUpperCase()) return classe;
  let primeira = true;
  return classe.replace(/\p{L}+/gu, (p) => {
    const m = p.toLowerCase(), inicio = primeira; primeira = false;
    if (!inicio && LIGA.has(m)) return m;
    return /[aeiouáéíóúâêôãõà]/.test(m) ? m[0].toUpperCase() + m.slice(1) : p;
  });
}
