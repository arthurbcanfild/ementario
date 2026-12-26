"""Lê os arquivos baixados do STJ e grava na base única, um acórdão por vez.

Uso: python3 coleta/importar_stj.py [pasta_dados] [base]
"""
import glob
import json
import os
import re
import sys
import zipfile
from concurrent.futures import ProcessPoolExecutor

import base
import regras
from leitor_json import objetos

PRIV2 = ("Família e sucessões", "Consumidor", "Empresarial", "Civil", "Ambiental", "Previdenciário", "Processo civil")
PRIV1 = ("Previdenciário", "Tributário", "Administrativo", "Ambiental", "Processo civil")
COMPETENCIA = {"QUINTA TURMA": ("Criminal",), "SEXTA TURMA": ("Criminal",), "TERCEIRA SEÇÃO": ("Criminal",),
               "PRIMEIRA TURMA": PRIV1, "SEGUNDA TURMA": PRIV1, "PRIMEIRA SEÇÃO": PRIV1,
               "TERCEIRA TURMA": PRIV2, "QUARTA TURMA": PRIV2, "SEGUNDA SEÇÃO": PRIV2}
MINUSC = {"Da", "De", "Do", "Das", "Dos", "E"}


def nome_proprio(s):
    p = regras.juntar(s).title().split()
    return " ".join(x.lower() if i and x in MINUSC else x for i, x in enumerate(p))


def data(s):
    return f"{s[:4]}-{s[4:6]}-{s[6:8]}" if re.fullmatch(r"\d{8}", s or "") else None


def converter(r, fonte):
    ementa = regras.juntar(r.get("ementa"))
    julgado = data(r.get("dataDecisao"))
    if len(ementa) < 30 or not julgado or not r.get("numeroRegistro"):
        return None
    m = re.search(r"DATA:\s*(\d\d)/(\d\d)/(\d{4})", r.get("dataPublicacao") or "")
    pub = f"{m[3]}-{m[2]}-{m[1]}" if m else None
    reg = r["numeroRegistro"]
    link = (f"https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro={reg}&dt_publicacao={m[1]}/{m[2]}/{m[3]}"
            if m else f"https://processo.stj.jus.br/processo/pesquisa/?num_registro={reg}")
    orgao = regras.juntar(r["nomeOrgaoJulgador"]).upper()
    classe = regras.juntar(r["siglaClasse"])
    processo = f"{classe} {r['numeroProcesso']}"
    leis = " ".join(r.get("referenciasLegislativas") or [])
    return dict(uid="STJ-" + r["id"], chave=base.chave("STJ", processo, julgado, ementa), tribunal="STJ",
                processo=processo, classe=classe, orgao=nome_proprio(orgao), relator=nome_proprio(r["ministroRelator"]),
                julgado=julgado, publicado=pub, ementa=regras.esconder_pessoas(regras.sem_rotulo(ementa)),
                decisao=regras.limpar_decisao(r.get("decisao"), ementa),
                materia=regras.materia(ementa, orgao, classe, leis, COMPETENCIA.get(orgao)),
                resultado=regras.resultado(r.get("decisao"), ementa), link=link, fonte=fonte)


def relatores_conhecidos(pasta):
    """Todos os relatores já vistos, para nunca esconder nome de julgador."""
    import collections
    nomes = collections.Counter()
    for p in glob.glob(os.path.join(pasta, "*", "*.json")):
        with open(p, "rb") as f:
            nomes.update(regras.juntar(x.decode("utf-8", "replace")) for x in
                         re.findall(rb'"ministroRelator"\s*:\s*"([^"]+)"', f.read()))
    return sorted(nomes)


def ler(caminho, corte):
    """Devolve (lidos, registros dentro da janela)."""
    fonte = "STJ dados abertos " + os.path.basename(caminho)
    corte8 = corte.replace("-", "")
    lidos, regs = 0, []

    def consumir(f):
        nonlocal lidos
        for r in objetos(f):
            lidos += 1
            if (r.get("dataDecisao") or "") >= corte8 and (x := converter(r, fonte)):
                regs.append(x)
    if caminho.endswith(".zip"):
        with zipfile.ZipFile(caminho) as z:
            for nome in sorted(z.namelist()):
                # o nome é a data final do período: anterior ao corte não interessa
                if nome.endswith(".json") and os.path.basename(nome)[:8] >= corte8:
                    with z.open(nome) as f:
                        consumir(f)
    else:
        with open(caminho, "rb") as f:
            consumir(f)
    return lidos, regs


def main(pasta, arquivo_base):
    os.makedirs(os.path.dirname(arquivo_base) or ".", exist_ok=True)
    con = base.abrir(arquivo_base)
    corte = base.corte()
    with open(os.path.join(pasta, "manifesto.json")) as f:
        manifesto = json.load(f)
    feitos = dict(con.execute("SELECT chave, versao FROM arquivos"))
    # do mais antigo ao mais novo: a versão mais recente do acórdão prevalece
    fila = [k for k in sorted(manifesto, key=lambda k: (k.split("/")[1], k)) if feitos.get("stj/" + k) != base.versao(manifesto[k]["versao"])
            and os.path.exists(os.path.join(pasta, k))]
    total = repetidos = 0
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2) - 1), initializer=regras.registrar_julgadores,
                             initargs=(relatores_conhecidos(pasta),)) as ex:
        for k, (lidos, regs) in zip(fila, ex.map(ler, [os.path.join(pasta, k) for k in fila], [corte] * len(fila))):
            for r in regs:
                if base.gravar(con, r):
                    total += 1
                else:
                    repetidos += 1
            con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", ("stj/" + k, base.versao(manifesto[k]["versao"]), lidos))
            con.commit()
    con.execute("DELETE FROM acordaos WHERE julgado < ?", (corte,))
    con.commit()
    n = con.execute("SELECT count(*) FROM acordaos WHERE tribunal='STJ'").fetchone()[0]
    print(f"{len(fila)} arquivos lidos, {total} gravados, {repetidos} repetidos, {n} acórdãos do STJ na base")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(a[0] if a else "dados/stj", a[1] if len(a) > 1 else "dados/bases/STJ.sqlite")
