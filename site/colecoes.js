// Coleções locais: o acórdão continua em Minha pasta, mesmo se a coleção for excluída.
export const CHAVE_COLECOES = "ementario.colecoes-v1";
export function lerColecoes() {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE_COLECOES));
    return Array.isArray(l) ? l.filter(x => typeof x?.id === "string" && x.id && typeof x.nome === "string" && x.nome.trim()) : [];
  } catch { return []; }
}
const gravar = lista => { try { localStorage.setItem(CHAVE_COLECOES, JSON.stringify(lista)); return true; } catch { return false; } };
const normal = s => s.trim().normalize("NFKC").toLocaleLowerCase("pt-BR");
export function nomeValido(nome, lista, id = "") {
  if (!nome.trim() || nome.trim().length > 60) return "Escolha um nome de até 60 caracteres.";
  if (lista.some(x => x.id !== id && normal(x.nome) === normal(nome))) return "Já existe uma coleção com esse nome.";
  return "";
}
export function salvarColecao(nome, id = "") {
  const lista = lerColecoes(), erro = nomeValido(nome, lista, id);
  if (erro) return { erro };
  if (id && !lista.some(x => x.id === id)) return { erro: "A coleção não existe mais." };
  const nova = { id: id || crypto.randomUUID(), nome: nome.trim() };
  const alterada = id ? lista.map(x => x.id === id ? nova : x) : [...lista, nova];
  return gravar(alterada) ? { colecao: nova } : { erro: "Seu navegador não deixou salvar a coleção." };
}
export const excluirColecao = id => gravar(lerColecoes().filter(x => x.id !== id));
export const colecaoDe = (d, lista) => lista.some(x => x.id === d.colecao) ? d.colecao : "";
export const filtrarColecao = (docs, lista, filtro) => filtro === "*" ? docs : docs.filter(d => colecaoDe(d, lista) === filtro);
