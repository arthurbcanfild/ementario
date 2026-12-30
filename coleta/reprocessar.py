"""Reaplica as regras a uma base já coletada, sem baixar nada.

Tribunais estaduais: matéria, resultado e nomes ocultos. STJ: só os nomes, porque
matéria e resultado usam campos que a base não guarda.

Uso: python3 coleta/reprocessar.py dados/bases/TJSC.sqlite
"""
import hashlib
import json
import multiprocessing
import pathlib
import re
import sys
import time

import base
import djen
import eleitoral
import militar
import oabsc
import regras
import regras_tj
import repojus
import superiores
import tjba
import tjdft
import tjms_repojus
import tjpr
import tjsc
import tjto
import trf4

LOTE = 20000
NO_CRIMINAL = {"TRF4", "TJPR", "TJDFT", "STF"}  # TJBA, TJTO, TJRR, TJMS e os da RepoJus já aplicam a mesma regra dentro de tjba.esconder


RAIZ = pathlib.Path(__file__).parent
# processos em que a própria decisão decretou o segredo, mas o tribunal continua a mostrar sem marca. Um código por linha
# (sha256 dos algarismos do número; no STJ, de "AREsp 123456"), para a lista não apontar os processos. Entram depois de lidos por alguém.
DECRETADO = {x for x in (RAIZ / "segredo_decretado.txt").read_text("utf-8").split() if len(x) == 64}


def codigo(processo):
    numero = re.search(r"\d{7}-\d\d\.\d{4}\.\d\.\d\d\.\d{4}|\b(?:A?REsp|RMS|[RH]*C|MS|Pet|CC|AR|Rcl) \d{4,8}$", processo)
    return hashlib.sha256((numero[0] if " " in numero[0] else re.sub(r"\D", "", numero[0])).encode()).hexdigest() if numero else ""


def marcar_segredo(con):
    """Tira número e link de todos os acórdãos dos processos da lista. A chave fica: uma nova coleta não traz a cópia aberta de volta."""
    paginas = json.loads((RAIZ.parent / "indexador" / "tribunais.json").read_text("utf-8"))
    achados = [uid for uid, p in con.execute("SELECT uid, processo FROM acordaos") if codigo(p) in DECRETADO]
    for uid in achados:
        linha = dict(zip(base.CAMPOS, con.execute(f"SELECT {','.join(base.CAMPOS)} FROM acordaos WHERE uid=?", (uid,)).fetchone()))
        reg = regras.sob_segredo(linha, paginas.get(linha["tribunal"], {}).get("url", ""))
        con.execute("DELETE FROM acordaos WHERE uid=?", (uid,))
        base.gravar(con, reg)
    con.commit()
    return len(achados)


_CITADO = re.compile(r"(?<![\d.])\d{7}-?\d\d\.?\d{4}\.?\d\.?\d\d\.?\d{4}(?!\d)")


def tirar_citacoes(con):
    """O número desses processos também sai do texto de outras decisões que os citam."""
    tirar = lambda t: t and _CITADO.sub(lambda m: "[número omitido]" if hashlib.sha256(re.sub(r"\D", "", m[0]).encode()).hexdigest() in DECRETADO else m[0], t)
    novos = [(*depois, rid) for rid, *antes in con.execute("SELECT rowid, ementa, decisao FROM acordaos") if (depois := [tirar(t) for t in antes]) != antes]
    con.executemany("UPDATE acordaos SET ementa=?, decisao=? WHERE rowid=?", novos)
    con.commit()
    return len(novos)


def versao():
    """Muda quando muda uma regra ou a lista de prenomes."""
    nomes = hashlib.sha1(" ".join(sorted(regras._PRENOMES | regras._COMUNS)).encode()).hexdigest()[:8]
    return f"r{regras.VERSAO}t{regras_tj.VERSAO}n{nomes}"


def refazer(tribunal, classe, orgao, ementa, decisao, materia, resultado, processo=""):
    e, decisao, materia, resultado = _refazer(tribunal, classe, orgao, ementa, decisao, materia, resultado, processo)
    if tribunal in NO_CRIMINAL and materia == "Criminal" and not processo.endswith(regras.SEGREDO):
        e = regras.esconder_no_criminal(e)
    return e, decisao, materia, resultado


def _refazer(tribunal, classe, orgao, ementa, decisao, materia, resultado, processo):
    if processo.endswith(regras.SEGREDO):
        ementa, decisao = regras.esconder_em_segredo(ementa), regras.esconder_em_segredo(decisao, "[parte]")
    if tribunal in repojus.TRIBUNAIS:  # guarda os nomes de cidade antes de esconder os de gente
        return repojus.refazer(tribunal, ementa, decisao, orgao, classe)
    if tribunal == "STJ":
        return regras.esconder_pessoas(ementa), regras.esconder_na_decisao(decisao, ementa) if decisao else decisao, materia, resultado
    e, decisao = regras_tj.esconder(regras.sem_rotulo(ementa)), regras.esconder_na_decisao(decisao, ementa) if decisao else decisao
    if tribunal in trf4.FONTES and (tribunal != "TJSC" or decisao):  # o portal antigo do TJSC não traz a decisão
        return e, decisao, *trf4.classificar(e, decisao, orgao, classe, tribunal)
    if tribunal == "TJDFT":
        return e, decisao, *tjdft.classificar(e, decisao, orgao, classe)
    if tribunal == "TJBA":
        e, decisao = tjba.esconder(e, decisao, materia)
        return e, decisao, *tjba.classificar(e, decisao, orgao, classe)
    if tribunal in ("TJTO", "TJRR"):
        e = tjba.esconder(e, None, materia)[0]
        return e, decisao, *tjto.classificar(e, decisao, orgao, classe)
    if tribunal == "TJMS":
        e, decisao = tjba.esconder(e, decisao, materia)
        return e, decisao, *tjms_repojus.classificar(e, decisao, orgao, classe)
    if tribunal == "TJPR":
        return e, decisao, *tjpr.classificar(e, decisao, orgao, classe)
    if tribunal in ("TSE", "TRESC"):
        return eleitoral.refazer(regras.sem_rotulo(ementa), decisao)
    if tribunal == "STM":
        return militar.refazer(regras.sem_rotulo(ementa), classe)
    if tribunal in djen.TRIBUNAIS:
        return djen.refazer(ementa, decisao)
    if tribunal == "OABSC":
        return oabsc.refazer(ementa, decisao)
    if tribunal in ("STF", "TST"):
        return e, decisao, *superiores.classificar(e, decisao, orgao, classe, tribunal)
    return e, decisao, regras_tj.materia(e, orgao, classe, tjsc.competencia(orgao)), regras_tj.resultado(e)


def _um(linha):
    rid, *campos = linha
    novo = refazer(*campos)
    return (*novo, rid) if novo != tuple(campos[3:7]) else None


def main(arquivo):
    con = base.abrir(arquivo)
    con.execute("CREATE TABLE IF NOT EXISTS feito(nome TEXT PRIMARY KEY, versao TEXT)")
    for r in [r for (r,) in con.execute("SELECT DISTINCT relator FROM acordaos WHERE tribunal='TJSC'") if r.isupper()]:
        con.execute("UPDATE acordaos SET relator=? WHERE relator=?", (tjsc.nome_relator(r), r))
    con.commit()
    if DECRETADO and (n := marcar_segredo(con)):
        print(f"{n} acórdãos com segredo decretado na própria decisão: sem número e sem link")
    if DECRETADO and (n := tirar_citacoes(con)):
        print(f"{n} acórdãos citavam um desses processos: número retirado do texto")
    regra = f"e{regras.ESCONDE}" + (f"b{tjba.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal IN ('TJBA','TJTO','TJRR','TJMS') LIMIT 1").fetchone() else "")
    regra += f"p{repojus.VERSAO}b{tjba.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal IN ({}) LIMIT 1".format(",".join("?" * len(repojus.TRIBUNAIS))), [*repojus.TRIBUNAIS]).fetchone() else ""
    regra += f"j{eleitoral.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal IN ('TSE','TRESC') LIMIT 1").fetchone() else ""
    regra += f"m{militar.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal='STM' LIMIT 1").fetchone() else ""
    regra += f"d{djen.VERSAO}b{tjba.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal='TRT12' LIMIT 1").fetchone() else ""
    regra += f"o{oabsc.VERSAO}" if con.execute("SELECT 1 FROM acordaos WHERE tribunal='OABSC' LIMIT 1").fetchone() else ""
    marca = "{}{}#{}#{}".format(versao(), regra, *con.execute("SELECT count(*), max(rowid) FROM acordaos").fetchone())
    if con.execute("SELECT versao FROM feito WHERE nome='regras'").fetchone() == (marca,):
        print("nada a fazer")
        return
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    t0, lidos, mudou, ultimo = time.time(), 0, 0, 0
    # os processos nascem depois do registro dos julgadores e herdam a lista
    with multiprocessing.get_context("fork").Pool() as grupo:
        while lote := con.execute("SELECT rowid, tribunal, classe, orgao, ementa, decisao, materia, resultado, processo FROM acordaos WHERE rowid>? ORDER BY rowid LIMIT ?", (ultimo, LOTE)).fetchall():
            novos = [x for x in grupo.imap_unordered(_um, lote, chunksize=250) if x]
            con.executemany("UPDATE acordaos SET ementa=?, decisao=?, materia=?, resultado=? WHERE rowid=?", novos)
            con.commit()
            lidos, mudou, ultimo = lidos + len(lote), mudou + len(novos), lote[-1][0]
    con.execute("INSERT OR REPLACE INTO feito VALUES('regras',?)", (marca,))
    con.commit()
    print(f"{lidos} acórdãos revistos, {mudou} atualizados em {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1])
