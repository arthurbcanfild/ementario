"""Importa os acórdãos do TJMS da RepoJus (André Badini, CC BY 4.0, huggingface.co/datasets/andrebadini/repojus).

O site do tribunal não responde às máquinas do GitHub. A RepoJus traz o inteiro teor: daqui saem a ementa, a decisão
e os nomes do cabeçalho, usados só para esconder as partes. O inteiro teor não é guardado.

Uso: python3 coleta/tjms_repojus.py BASE.sqlite ARQUIVO.parquet [...]     (precisa de: pip install duckdb)
"""
import collections
import multiprocessing
import re
import sys

import base
import regras
import regras_tj
import tjba
import tjsc
import tjto

# o cabeçalho vem em pares "Apelante" / ": Fulano de Tal."; tudo o que não é advogado nem órgão público conta como parte
_CAMPO = re.compile(r"(?m)^[ \t]*([A-ZÀ-Ý][^\n:]{1,45}?)[ \t]*\n[ \t]*:[ \t]|^[ \t]*(Prom\. Justiça|Vítima|Perit[oa]|Inventariante|Litisconsorte|Confrontante|Interessad[oa]|Juízo Recorr\.|Proc\. do Estado)[ \t]*:[ \t]")
_NAO_PARTE = re.compile(r"(?i)^(?:advog|adv\b|def|dpgms|dp|proc|prom|soc|o\.?a\.?b|repre?s?\.? ?mp|juiz|ju[íi]za|vara|perit[oa])")
_RESTO = re.compile(r"^(?:[A-ZÀ-Ý][^:]{1,40})?: [^:]{3,110}\(OAB: ?[\w/ .-]+\)\.? *")  # advogado que ficou colado no começo da ementa
_EMENTA = re.compile(r"(?m)^\s*E\s?M\s?E\s?N\s?T\s?A\b|\bEMENTA\s*(?:[-–—:.]|\n)|(?m:^\s*Ementa\s*[-–—:.])")
_FIM = re.compile(r"(?m)^\s*A C [ÓO] R D [ÃA] O\s*$|^\s*AC[ÓO]RD[ÃA]O\s*\n(?=\s*(?:Vistos|ACORDAM|Acordam))|Vistos,? relatados e discutidos|^\s*R\s?E\s?L\s?A\s?T\s?[ÓO]\s?R\s?I\s?O\s*$")
_DECISAO = re.compile(r"(?is)a seguinte\s+decis[ãa]o\s*:?\s*(.{10,1500}?)(?=\n\s*(?:Campo Grande|Presid[êe]ncia|Tribunal de Justi[çc]a|R E L|Des\.|Desª|Ju[íi]za? )|\Z)")
_ATA = re.compile(r"(?is)a decis[ãa]o foi a seguinte\s*:?\s*(.{10,1500}?)(?=\n\s*Presid[êe]ncia|\Z)")
_CABECALHO = re.compile(r"(?m)^\s*(?:Tribunal de Justiça do Estado de Mato Grosso do Sul|TRIBUNAL DE JUSTIÇA|PODER JUDICIÁRIO|Poder Judiciário|(?:fls?|p)\. ?\d+)\s*$")


_MESES = {m: i for i, m in enumerate("janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split(), 1)}
_DATA = re.compile(r"(?i)Campo Grande(?:\s*[-/(]?\s*MS\)?)?,\s*0*(\d{1,2})[ºª°]?\s+de\s+([a-zç]+)\s+de\s+(20\d\d)")
_ORGAO = re.compile(r"(?m)^\s*((?:\d+ª (?:Câmara|Seção|Turma)[^\n]{3,30}|Órgão Especial|Tribunal Pleno|Vice-Presidência|Presidência|Conselho Superior da Magistratura|Seção Especial[^\n]{0,20}))\s*$")
_RELATOR = re.compile(r"Relator(?:a|\(a\))?\s*[-–:]\s*(?:Ex\.?m[oa]s?\.?(?:\(a\))?\.?\s*)?(?:Sr[aª]?\.?(?:\(a\))?\.?\s*)?([^\n]{8,70})\n")
_TITULO = re.compile(r"(?i)^\s*(?:ex[.ºmª]*[oa]?\.?(?:\(ª\)|\(a\))?\.?\s*sr[aª]?\.?(?:\(a\))?\.?\s*)?(?:des(?:a|ª|embargadora?)?\.?ª?|ju[íi]za?|dra?\.)\s+")


def separar(texto):
    """(nomes do cabeçalho, ementa, decisão)."""
    t = _CABECALHO.sub("", texto)
    f = _FIM.search(t, 200)
    if not f:
        return [], "", ""
    topo = t[:f.start()]
    marcas = []
    for x in _CAMPO.finditer(topo):
        if x.start() - (marcas[-1][1] if marcas else 0) > 700:
            break
        marcas.append((x.start(), x.end(), not _NAO_PARTE.search(x[1] or x[2])))
    m = _EMENTA.search(topo)
    ini = m.start() if m else None
    if marcas and (ini is None or any(ini < x[0] for x in marcas[:1])):  # sem o título "EMENTA": ela começa depois do último campo do cabeçalho, que acaba em ponto no fim da linha
        ponto = re.compile(r"\.[ \t]*\n").search(topo, marcas[-1][1])
        ini = ponto.end() if ponto and ponto.end() - marcas[-1][1] < 260 else None
    if ini is None:
        return [], "", ""
    marcas = [x for x in marcas if x[0] < ini]
    nomes = [regras.juntar(topo[fim:marcas[i + 1][0] if i + 1 < len(marcas) else ini])[:300] for i, (_, fim, parte) in enumerate(marcas) if parte]
    d = _DECISAO.search(t, f.start())
    if not d or d[1].lstrip().startswith("Campo Grande"):
        d = _ATA.search(t)
    return nomes, _RESTO.sub("", regras.juntar(topo[ini:])), regras.juntar(d[1]).strip(" .") if d else ""


def apagar(texto, nomes):
    """Como tjba.apagar, mas aceita o nome escrito sem o "de" ou o "da" do cabeçalho."""
    texto = tjba.apagar(texto, nomes)
    for n in sorted(nomes, key=len, reverse=True):
        p = [x for x in n.split() if x.lower() not in ("de", "da", "do", "das", "dos", "e")]
        if len(p) > 2:
            texto = re.sub(r"(?i)(?<![\wÀ-ÿ])" + r"\s+(?:(?:d[aeo]s?|e)\s+)?".join(map(re.escape, p)) + r"(?![\wÀ-ÿ])",
                           lambda m: m[0] if tjba._DE_LUGAR.search(m.string[max(0, m.start() - 26):m.start()]) else "[nome omitido]", texto)
    return texto


def classificar(ementa, decisao, orgao, classe):
    """A decisão da ata diz o resultado; a ementa só decide quando a ata não é clara."""
    materia, pela_ementa = tjto.classificar(ementa, None, orgao, classe)
    if re.match(r"(?i)conflito", classe):
        return materia, "outro"
    pela_ata = regras.resultado(decisao) if decisao else "nao_identificado"
    return materia, pela_ementa if pela_ata == "nao_identificado" else pela_ata


def converter(r):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    doc, processo, tipo, relator, orgao, julgado, publicado, texto, url = r
    nomes, ementa, decisao = separar(texto or "")
    if len(ementa) < 30:
        return None, "sem ementa separável"
    if len(ementa) > 20000:
        return None, "ementa longa demais: o corte falhou"
    if not re.fullmatch(r"20\d\d-\d\d-\d\d", julgado or "") or len(orgao or "") > 60 or "Direito Criminal" in (orgao or "") or len(relator or "") > 70:  # campos trocados na fonte: valem os do acórdão
        d, o, q = _DATA.search(texto), _ORGAO.search(texto, 0, 600), _RELATOR.search(texto, 0, 1500)
        if not d or not o or not q or d[2].lower() not in _MESES:
            return None, "dados estragados na fonte"
        julgado, orgao, relator, publicado = f"{d[3]}-{_MESES[d[2].lower()]:02d}-{int(d[1]):02d}", o[1].strip(), q[1], None
        if julgado < base.corte():
            return None, "fora dos cinco anos"
        if len(tipo or "") > 120:
            return None, "dados estragados na fonte"
    publicado = publicado if re.fullmatch(r"20\d\d-\d\d-\d\d", publicado or "") else None
    orgao = re.sub(r"[.;]$", "", orgao.strip())
    classe = regras.juntar(tipo.split(" / ")[0])
    gente = tjba.pessoas(nomes)
    ementa = apagar(regras.sem_rotulo(re.sub(r"^\W*E M E N T A\b[\s:.\-–]*", "", ementa)), gente)
    decisao = regras.esconder_na_decisao(apagar(decisao, gente), ementa) if decisao else None
    ementa = regras_tj.esconder(ementa)
    materia, _ = classificar(ementa, decisao, orgao, classe)
    ementa, decisao = tjba.esconder(ementa, decisao, materia)
    materia, resultado = classificar(ementa, decisao, orgao, classe)
    nome = f"{classe} {processo}".strip()
    codigo = re.search(r"cdAcordao=(\d+)", url or "")
    reg = dict(uid="TJMS-" + (codigo[1] if codigo else doc), chave=base.chave("TJMS", nome, julgado, ementa), tribunal="TJMS", processo=nome, classe=classe, orgao=orgao,
               relator=tjsc.nome_relator(_TITULO.sub("", relator or "").strip(" .").upper()), julgado=julgado, publicado=publicado, ementa=ementa, decisao=decisao or None,
               materia=materia, resultado=resultado, link=url, fonte="RepoJus (CC BY 4.0), do site do TJMS")
    return (regras.sob_segredo(reg, "https://esaj.tjms.jus.br/cjsg/consultaCompleta.do") if tjba.diz_sigilo(ementa) else reg), None


def main(destino, arquivos):
    import duckdb
    con, fonte = base.abrir(destino), duckdb.connect()
    colunas = "doc_id, processo, tipo, relator, orgao_julgador, data_julgamento, data_publicacao, texto_integral, url"
    regras.registrar_julgadores(_TITULO.sub("", n) for (n,) in fonte.execute("SELECT DISTINCT relator FROM read_parquet(?) WHERE length(relator) < 70", [arquivos]).fetchall())
    conta = collections.Counter()
    linhas = fonte.execute(f"SELECT {colunas} FROM read_parquet(?) WHERE (data_julgamento >= ? OR data_julgamento NOT LIKE '20%') AND tipo_decisao = 'acordao'", [arquivos, base.corte()])
    with multiprocessing.get_context("fork").Pool() as grupo:
        while lote := linhas.fetchmany(4000):
            for reg, motivo in grupo.imap(converter, lote, chunksize=100):
                conta[motivo or ("gravado" if base.gravar(con, reg) else "repetido")] += 1
            con.commit()
    con.execute("INSERT OR REPLACE INTO arquivos(chave, lidos) VALUES('repojus', ?)", (sum(conta.values()),))
    con.commit()
    print(dict(conta))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
