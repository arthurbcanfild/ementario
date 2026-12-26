"""Base única (SQLite) com o mesmo formato para todos os tribunais."""
import hashlib
import sqlite3
from datetime import date

import regras

ESQUEMA = """
CREATE TABLE IF NOT EXISTS acordaos(
  uid TEXT PRIMARY KEY,          -- TRIBUNAL-id da fonte
  chave TEXT UNIQUE NOT NULL,    -- impede o mesmo acórdão duas vezes
  tribunal TEXT NOT NULL,
  processo TEXT NOT NULL,        -- "AgInt no AREsp 2220032"
  classe TEXT, orgao TEXT, relator TEXT,
  julgado TEXT NOT NULL, publicado TEXT,   -- AAAA-MM-DD
  ementa TEXT NOT NULL, decisao TEXT,
  materia TEXT NOT NULL, resultado TEXT NOT NULL,
  link TEXT NOT NULL, fonte TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS i_trib ON acordaos(tribunal, julgado);
CREATE TABLE IF NOT EXISTS arquivos(chave TEXT PRIMARY KEY, versao TEXT, lidos INT, em TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS removidos(uid TEXT PRIMARY KEY, motivo TEXT, em TEXT DEFAULT CURRENT_TIMESTAMP);
"""
CAMPOS = ("uid", "chave", "tribunal", "processo", "classe", "orgao", "relator", "julgado", "publicado",
          "ementa", "decisao", "materia", "resultado", "link", "fonte")
_SQL = (f"INSERT INTO acordaos({','.join(CAMPOS)}) VALUES({','.join(':' + c for c in CAMPOS)}) "
        "ON CONFLICT(uid) DO UPDATE SET " + ",".join(f"{c}=excluded.{c}" for c in CAMPOS if c != "uid"))


def abrir(caminho):
    con = sqlite3.connect(caminho)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    con.executescript(ESQUEMA)
    return con


def versao(da_fonte):
    """Versão do arquivo + versão das regras: mudou uma das duas, importa de novo."""
    return f"{da_fonte}#r{regras.VERSAO}"


def corte():
    """Primeiro dia da janela de 5 anos."""
    h = date.today()
    return h.replace(year=h.year - 5, day=min(h.day, 28)).isoformat()


def chave(tribunal, processo, julgado, ementa):
    so_letras = "".join(c for c in ementa.lower() if c.isalnum())
    return hashlib.sha1(f"{tribunal}|{processo}|{julgado}|{so_letras}".encode()).hexdigest()


def gravar(con, reg):
    """Devolve False quando o acórdão já existe com outro id ou foi removido."""
    if con.execute("SELECT 1 FROM removidos WHERE uid=?", (reg["uid"],)).fetchone():
        return False
    if reg.get("segredo"):  # o tribunal passou a marcar segredo: sai a cópia com número e link
        con.execute("DELETE FROM acordaos WHERE chave=? AND uid<>?", (reg["chave"], reg["uid"]))
    try:
        con.execute(_SQL, reg)
        return True
    except sqlite3.IntegrityError as e:
        if "chave" in str(e):
            return False
        raise
