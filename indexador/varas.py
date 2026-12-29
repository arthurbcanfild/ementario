"""Monta os dados da página "Como decide cada vara" a partir da base de coleta/varas.py.

Sai um índice com as contagens (site/varas/indice.json) e um arquivo por vara com os links (site/varas/N.json).
Não há nome, número de processo, juiz nem texto. A mesma sentença publicada duas vezes conta uma vez.

Uso: python3 indexador/varas.py [--base dados/bases/VARAS.sqlite] [--saida site/varas] [--reler]
--reler: lê o resultado de novo no texto guardado, quando a regra mudou.
"""
import argparse
import collections
import json
import multiprocessing
import os
import re
import sqlite3
import sys
import unicodedata
import zlib

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "coleta"))
import varas  # noqa: E402

RESULTADOS = ["procedente", "procedente em parte", "improcedente", "condenou", "condenou em parte", "absolveu", "acordo", "extinto sem julgar",
              "prescrição ou decadência", "execução encerrada", "punibilidade extinta", "pronunciou", "queixa ou denúncia rejeitada", "arquivado",
              "homologação", "não identificado"]
# fase de cobrança: "procedente" ali não diz como a vara julga o pedido
_COBRANCA = re.compile(r"(?i)^(?:cumprimento|execu[çc][ãa]o|liquida[çc][ãa]o)")
_ACENTO = str.maketrans("", "", "".join(chr(c) for c in range(0x300, 0x370)))


def chave(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFD", s).translate(_ACENTO).lower()).strip()


def assunto_curto(a):
    """O tribunal repete o mesmo assunto com e sem o ramo do direito: "Indenização por Dano Moral (Direito Civil)"."""
    return re.sub(r"\s*\((?:Direito [^()]*|DIREITO [^()]*)\)$", "", a).strip()


def lugar(vara):
    """(nome da vara sem a comarca, comarca). Sem comarca: atende o estado todo."""
    m = re.search(r"(?i),?\s*(?:da )?comarca d[aeo]s? (.+)$", vara) or re.search(r" - (Itajaí)$| da C\.(Tubarão)$", vara)
    if not m:
        return vara, ""
    return vara[:m.start()].strip(" -,"), next(g for g in m.groups() if g).replace("Herval d Oeste", "Herval d'Oeste").replace("Lebon Regis", "Lebon Régis")


def montar(linhas):
    """linhas: (id, vara, assunto, classe, dia, resultado, impressao). Devolve (índice, {nº da vara: links})."""
    vistas, nomes, boas = set(), collections.defaultdict(collections.Counter), []
    for i, v, a, cl, dia, r, imp in sorted(linhas):
        if imp in vistas or r == "embargos de declaração":  # os embargos só explicam uma sentença já contada
            continue
        vistas.add(imp)
        a = assunto_curto(a)
        nomes[chave(a)][a] += 1
        boas.append((i, v, chave(a), int(bool(_COBRANCA.search(cl))), dia, r))
    chaves = sorted(nomes, key=lambda k: k)
    varas_ = sorted({b[1] for b in boas}, key=lambda v: (chave(lugar(v)[1]), chave(v)))
    na, nv = {k: i for i, k in enumerate(chaves)}, {v: i for i, v in enumerate(varas_)}
    conta, links = collections.Counter(), collections.defaultdict(list)
    for i, v, a, cobranca, dia, r in boas:
        res = RESULTADOS.index(r)
        conta[nv[v], na[a], cobranca, res] += 1
        links[nv[v]].append([i, na[a], cobranca, dia, res])
    dias = [b[4] for b in boas]
    indice = {"de": min(dias), "ate": max(dias), "resultados": RESULTADOS, "assuntos": [nomes[k].most_common(1)[0][0] for k in chaves],
              "varas": [list(lugar(v)) for v in varas_], "conta": [[*k, n] for k, n in sorted(conta.items())]}
    return indice, {k: sorted(v, key=lambda x: x[3], reverse=True) for k, v in links.items()}


def reler(linha):
    *resto, r, imp, texto = linha
    if texto:
        r = varas.ler(zlib.decompress(texto).decode(), resto[3])
    return (*resto, r, imp)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--base", default="dados/bases/VARAS.sqlite")
    a.add_argument("--saida", default="site/varas")
    a.add_argument("--reler", action="store_true")
    a = a.parse_args()
    con = sqlite3.connect(f"file:{a.base}?mode=ro", uri=True, check_same_thread=False)  # a fila do Pool lê em outra linha
    consulta = con.execute(f"SELECT id, vara, assunto, classe, dia, resultado, impressao, {'texto' if a.reler else 'NULL'} FROM sentencas")
    with multiprocessing.Pool() as grupo:
        linhas = list(grupo.imap_unordered(reler, consulta, 500)) if a.reler else [x[:7] for x in consulta]
    indice, links = montar(linhas)
    # nº da vara, do assunto e resultado de cada sentença contada, para indexador/argumentos.mjs. Fica ao lado da base, fora do site.
    ligacao = [[i, v, na, indice["resultados"][r]] for v, ls in links.items() for i, na, cobranca, _, r in ls if not cobranca]
    with open(a.base + ".ligacao.json", "w", encoding="utf-8") as f:
        json.dump(ligacao, f)
    os.makedirs(a.saida, exist_ok=True)
    for nome, d in [("indice", indice), *links.items()]:
        with open(f"{a.saida}/{nome}.json", "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(linhas)} sentenças lidas, {sum(x[-1] for x in indice['conta'])} contadas, {len(indice['varas'])} varas, {len(indice['assuntos'])} assuntos")


if __name__ == "__main__":
    main()
