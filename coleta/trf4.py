"""Coleta os acórdãos do TRF4 vindos de Santa Catarina na pesquisa pública, com retomada.

A pesquisa do tribunal é aberta e não usa captcha. O TRF4 inteiro não cabe na hospedagem
gratuita, por isso entram só os processos de um estado. Vai da semana mais recente para a
mais antiga; cada semana completa fica anotada, então uma nova execução continua de onde
parou. As semanas recentes são lidas de novo, porque o tribunal publica com atraso.

O site responde ora de uma cópia do banco, ora de outra, e cada uma põe os acórdãos do mesmo
dia em ordem diferente: passar de página repete uns e pula outros. Por isso o pedido é dividido
pelos filtros do próprio site (órgão, relator, classe, assunto) até caber em uma página só.

Faz um pedido por vez. Se o site recusa ou pede verificação, para tudo na hora.

Uso: python3 coleta/trf4.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import argparse
import html
import http.cookiejar
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

import base
import regras
import regras_tj
import tjsc
from tjsc import Parar

URL = "https://jurisprudencia.trf4.jus.br/eproc2trf4/externo_controlador.php?acao=jurisprudencia@jurisprudencia/"
AGENTE = "Mozilla/5.0 (compatible; coletor-jurisprudencia/0.1)"
ESTADO = "SC"
PAUSA = 2            # segundos entre uma resposta e o próximo pedido
POR_PAGINA = 100     # máximo oferecido pelo site
RELER = 60           # dias: semanas mais novas que isso são lidas de novo a cada execução
_FORA_CRIMINAL = ("Tributário", "Administrativo", "Previdenciário", "Ambiental", "Consumidor", "Civil", "Empresarial",
                  "Processo civil", "Trabalho", "Família e sucessões")


def novo_acesso():
    a = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    a.addheaders = [("User-Agent", AGENTE)]
    return a


def pedir(acesso, ini, fim, filtros=(), pagina=1):
    i, f = ini.strftime("%d/%m/%Y"), fim.strftime("%d/%m/%Y")
    corpo = urllib.parse.urlencode([
        ("txtPesquisa", ""), ("rdoCampo", "E"), ("selOrigem[]", "1"), ("selTipoDocumento[]", "1"),
        ("dtDecisaoInicio", i), ("dtDecisaoFim", f), ("hdnDecisaoInicio", i), ("hdnDecisaoFim", f),
        ("ckbFiltrosig_uf[]", ESTADO), ("selTamanhoPagina", POR_PAGINA), ("hdnPaginaAtual", pagina), *filtros], encoding="cp1252", errors="replace").encode()
    acao = "listar_resultados" if pagina == 1 else "ajax_paginar_resultado"
    for espera in (15, 60, 240, None):
        try:
            with acesso.open(URL + acao, corpo, timeout=120) as r:
                t = r.read().decode("cp1252", "replace")
            if re.search(r"(?i)captcha|turnstile|verifica..o de seguran", re.sub(r'(?s)<div class="card.*', "", t)):
                raise Parar("o site pediu verificação de segurança")
            return t
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Parar(f"o site recusou o pedido ({e.code})") from e
            erro = e
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            erro = e
        if espera is None:
            raise Parar(f"sem resposta após 4 tentativas: {erro}")
        time.sleep(espera)


def _limpo(s):
    return regras.juntar(html.unescape(re.sub(r"<[^>]+>", " ", s)))


def _campo(bloco, nome):
    m = re.search(r'<div class="resLabel">\s*' + nome + r'\b.*?</div>\s*<div class="resValue[^>]*>(.*?)</div>', bloco, re.S)
    return _limpo(m[1]) if m else ""


def _inteiro(bloco, nome):
    """O campo comprido, sem o corte que o site faz na tela."""
    m = re.search(r'id="campo-completo-\d+-' + nome + r'"[^>]*>(.*?)</div>', bloco, re.S)
    return _limpo(m[1]) if m else ""


def _data(s):
    m = re.fullmatch(r"(\d\d)/(\d\d)/(\d{4})", s)
    return f"{m[3]}-{m[2]}-{m[1]}" if m else None


def competencia(orgao, classe):
    """4ª Seção, 7ª e 8ª Turmas julgam crimes; as outras, não."""
    if re.match(r"(?:7|8)ª Turma|4ª Se[çc][ãa]o", orgao) or re.search(r"(?i)criminal|penal|habeas corpus|em sentido estrito", classe):
        return ("Criminal",)
    return _FORA_CRIMINAL


def classificar(ementa, decisao, orgao, classe):
    """(matéria, resultado). Aqui a pesquisa traz a decisão em separado, mais segura que a ementa."""
    r = regras.resultado(decisao) if decisao else "nao_identificado"
    return (regras_tj.materia(ementa, orgao, classe, competencia(orgao, classe)),
            r if r != "nao_identificado" else regras_tj.resultado(ementa))


def converter(bloco):
    """Devolve (registro, motivo): sem registro, o motivo diz por que ficou de fora."""
    ident = re.search(r'id="resultado(\d+)"', bloco)
    numero = re.search(r"\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}", _campo(bloco, "PROCESSO"))
    ementa, decisao = _inteiro(bloco, "EMENTA"), _inteiro(bloco, "DECIS[ÃA]O")
    julgado = _data(_campo(bloco, "DATA DO JULGAMENTO"))
    if re.search(r"(?i)segredo de justi[çc]a", ementa[:200]):
        return None, "segredo"
    if not ident or not numero or not julgado or len(ementa) < 30:
        return None, "sem dados"
    m = re.search(r'numero-processo">.*?<span>(.*?)</span>', bloco, re.S)
    classe = re.sub(r"^\S+ - ", "", _limpo(m[1])) if m else ""
    classe = re.sub(r"\s*\((?:Se[çc][ãa]o|Turma|Corte Especial|Presid[êe]ncia|Vice-Presid[êe]ncia)\)$", "", classe)
    orgao = _campo(bloco, "ÓRGÃO JULGADOR")
    relator = tjsc.nome_relator(_campo(bloco, "RELATORA? PARA AC[ÓO]RD[ÃA]O") or _campo(bloco, r"RELATORA?(?! PARA)"))
    regras.registrar_julgadores([relator])
    processo = f"{classe} {numero[0]}".strip()
    decisao = regras.esconder_na_decisao(resumir(decisao)) if decisao else None
    materia, resultado = classificar(ementa, decisao, orgao, classe)
    return dict(uid="TRF4-" + ident[1], chave=base.chave("TRF4", processo, julgado, ementa), tribunal="TRF4", processo=processo,
                classe=classe, orgao=orgao, relator=relator, julgado=julgado, publicado=_data(_campo(bloco, "DATA DA PUBLICAÇÃO")),
                ementa=regras_tj.esconder(regras.sem_rotulo(ementa)), decisao=decisao, materia=materia, resultado=resultado,
                link=f"{URL}download_inteiro_teor&id_jurisprudencia={ident[1]}", fonte="TRF4 pesquisa pública"), None


def resumir(decisao):
    """Tira a fórmula que se repete em todos: "Vistos e relatados estes autos (...)"."""
    m = re.search(r"\bdecidiu,?\s*(.*?)(?:,? nos termos do (?:relat[óo]rio|voto)|$)", decisao)
    return (m[1][:1].upper() + m[1][1:]).strip(" .") + "." if m and m[1] else decisao


def _blocos(t):
    return {re.search(r'id="resultado(\d+)"', b)[1]: b for b in re.split(r'(?=<div class="card[^"]*resultadoItem" id="resultado\d+")', t)[1:]}


def ler(acesso, ini, fim, filtros=()):
    """Devolve (total, {id: bloco} com até 100, página)."""
    t = pedir(acesso, ini, fim, filtros)
    time.sleep(PAUSA)
    m = re.search(r'id="hdnTotalResultado"[^>]*value="(\d+)"', t)
    if m:
        return int(m[1]), _blocos(t), t
    if re.search(r"(?i)nenhum (?:resultado|documento|registro)|n[ãa]o (?:foram|foi) encontrad|\b0 documentos? encontrado", t):
        return 0, {}, t
    raise Parar(f"resposta fora do formato em {ini}")


DIVISOES = ("ckbFiltrodes_orgao[]", "ckbFiltrorelator[]", "ckbFiltroclasse_processo_facet[]", "ckbFiltroassunto_principal[]")


def opcoes(t, campo):
    """As opções de um filtro e quantos acórdãos o site diz haver em cada uma."""
    achadas = re.findall(r'name="' + re.escape(campo) + r'"[^>]*value="([^"]*)"[^>]*>\s*<label[^>]*>(.*?)</label>', t, re.S)
    return [(html.unescape(v), int(n[1].replace(".", "")) if (n := re.search(r"\(([\d.]+)\)\s*$", _limpo(r))) else POR_PAGINA + 1) for v, r in achadas]


def agrupar(ops, cabe=POR_PAGINA):
    """Junta opções enquanto a soma cabe em uma página. As grandes ficam sozinhas."""
    grupos = []
    for v, n in sorted(ops, key=lambda o: -o[1]):
        g = next((g for g in grupos if g[1] + n <= cabe), None)
        if g:
            g[0].append(v)
            g[1] += n
        else:
            grupos.append([[v], n])
    return grupos


def ler_tudo(acesso, ini, fim, filtros=(), nivel=0):
    """Tudo do intervalo, dividindo pelos filtros até cada pedido caber em uma página."""
    total, itens, t = ler(acesso, ini, fim, filtros)
    while len(itens) < total and nivel < len(DIVISOES):
        campo = DIVISOES[nivel]
        nivel += 1
        ops = opcoes(t, campo)
        if len(ops) < 2:
            continue
        for valores, n in agrupar(ops):
            f = (*filtros, *((campo, v) for v in valores))
            itens.update(ler(acesso, ini, fim, f)[1] if n <= POR_PAGINA else ler_tudo(acesso, ini, fim, f, nivel)[1])
            if len(itens) >= total:
                break
        if campo != DIVISOES[-1]:
            return total, itens  # cada acórdão tem um só órgão, relator e classe: já passou por todos
    # sobra (sem assunto, ou assunto com mais de 100): passa as páginas até completar
    for _ in range(6):
        for p in range(1, -(-total // POR_PAGINA) + 1):
            if len(itens) >= total:
                return total, itens
            itens.update(_blocos(pedir(acesso, ini, fim, filtros, p)))
            time.sleep(PAUSA)
    return total, itens


def ler_semana(acesso, ini, fim):
    """Devolve (total que o site diz ter, acórdãos lidos)."""
    total, itens = ler_tudo(acesso, ini, fim)
    if total and not itens:
        raise Parar(f"{ini}: nenhum acórdão lido de {total}")
    return total, list(itens.values())


def gravar_semana(con, ini, total, itens):
    motivos, gravados = {}, 0
    for b in itens:
        reg, motivo = converter(b)
        if reg and base.gravar(con, reg):
            gravados += 1
        else:
            motivos[motivo or "repetido"] = motivos.get(motivo or "repetido", 0) + 1
    chave, faltam = f"trf4/{ini}", total - len(itens)
    if faltam > max(3, total * 0.01):
        motivos["não vieram"] = faltam  # a semana não conta como lida: a próxima execução tenta de novo
        con.execute("DELETE FROM arquivos WHERE chave=?", (chave,))
    else:
        if faltam > 0:
            motivos["não veio na pesquisa"] = faltam
        con.execute("INSERT OR REPLACE INTO arquivos(chave,versao,lidos) VALUES(?,?,?)", (chave, base.versao(str(total)), total))
    con.execute("DELETE FROM fora WHERE chave=?", (chave,))
    con.executemany("INSERT INTO fora VALUES(?,?,?)", [(chave, m, q) for m, q in motivos.items()])
    con.commit()
    print(ini, total, gravados, motivos or "", flush=True)
    return gravados


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--horas", type=float, default=5)
    a.add_argument("--semana", help="lê só a semana deste dia")
    a.add_argument("--base", default="dados/bases/TRF4.sqlite")
    a = a.parse_args()
    con = base.abrir(a.base)
    con.execute("CREATE TABLE IF NOT EXISTS fora(chave TEXT, motivo TEXT, n INT, PRIMARY KEY(chave, motivo))")
    regras.registrar_julgadores(r[0] for r in con.execute("SELECT DISTINCT relator FROM acordaos"))
    feitos = {r[0] for r in con.execute("SELECT chave FROM arquivos")}
    hoje, corte = date.today(), date.fromisoformat(base.corte())
    dia = date.fromisoformat(a.semana) if a.semana else hoje
    seg = dia - timedelta(dia.weekday())  # semanas de segunda a domingo
    fim, acesso, aviso, completo = time.time() + a.horas * 3600, novo_acesso(), None, False
    try:
        while True:
            if seg + timedelta(6) < corte:
                completo = not con.execute("SELECT 1 FROM fora WHERE motivo='não vieram'").fetchone()
                break
            if time.time() > fim:
                break
            if a.semana or f"trf4/{seg}" not in feitos or (hoje - seg).days < RELER:
                gravar_semana(con, seg, *ler_semana(acesso, max(seg, corte), min(seg + timedelta(6), hoje)))
            if a.semana:
                break
            seg -= timedelta(7)
    except Parar as e:
        con.rollback()
        aviso = str(e)
    n = con.execute("SELECT count(*) FROM acordaos").fetchone()[0]
    print(f"TRF4: {n} acórdãos na base, até {seg}." + (f" PAROU: {aviso}" if aviso else ""))
    return 3 if aviso else 4 if completo else 0  # 3: o site pediu para parar; 4: chegou ao fim


if __name__ == "__main__":
    sys.exit(main())
