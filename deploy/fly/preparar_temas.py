"""Prepara, sem reindexar, os dados necessários aos temas alterados.

O catálogo e a cobertura são cópias de trabalho. Os arquivos locais do
artefato ficam intactos; só partes divididas do tribunal de base precisam
ser recuperadas dos repositórios públicos de dados.
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile

import baixar


def remotas(cobertura, siglas):
    return [p for t in cobertura['tribunais'] if t['sigla'] in siglas
            for p in t['partes'] if p.get('onde')]


def verificar(cobertura, siglas):
    # Não permita misturar o artefato antigo com partes que mudaram depois.
    with tempfile.TemporaryDirectory() as tmp:
        def checar(p):
            if (not re.fullmatch(r'[A-Za-z0-9_-]+', p['id']) or
                    not re.fullmatch(r'https://arthurbcanfild\.github\.io/jurisprudencia-dados-\d+/', p['onde'])):
                raise ValueError('Origem inesperada na cobertura')
            ind = baixar.obter(p['onde'] + p['id'] + '/indice.json',
                               Path(tmp) / p['id'] / 'indice.json')
            if (ind['n'], ind['versao']) != (p['n'], p['versao']):
                raise ValueError(f"{p['id']}: índice mudou; publique a base completa antes dos temas")
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(checar, remotas(cobertura, siglas)))


def preparar(origem, destino, estado, siglas):
    cobertura = json.loads((origem / 'cobertura.json').read_text())
    verificar(cobertura, siglas)
    destino.mkdir(parents=True, exist_ok=True)
    # Não gravar nada no artefato a partir da montagem incremental.
    for arq in origem.iterdir():
        if arq.name == 'cobertura.json':
            continue
        if arq.name == 'entendimentos':
            shutil.copytree(arq, destino / arq.name)
        else:
            (destino / arq.name).symlink_to(arq.resolve(), target_is_directory=arq.is_dir())
    baixar.SAIDA = destino
    baixar.CHECKSUMS.clear()
    for t in cobertura['tribunais']:
        # O TJSC pode estar repartido entre dois repositórios e a pasta local.
        # Outros tribunais integralmente remotos seguem com suas partes de tema.
        partes = t['partes']
        if t['sigla'] not in siglas or not (
            t['sigla'] == estado or any(not p.get('onde') for p in partes)
        ):
            continue
        for p in partes:
            if p.get('onde'):
                if (destino / p['id']).exists():
                    raise ValueError(f"Colisão de pasta em {p['id']}")
                baixar.parte(p)  # confere tamanho, n e versão antes/depois
    (destino / 'cobertura.json').write_text(json.dumps(cobertura, ensure_ascii=False))


if __name__ == '__main__':
    modo, orig, dest, estado, *siglas = sys.argv[1:]
    origem = Path(orig).resolve()
    if modo == 'preparar':
        preparar(origem, Path(dest).resolve(), estado, siglas)
    elif modo == 'verificar':
        verificar(json.loads((origem / 'cobertura.json').read_text()), siglas)
    else:
        raise SystemExit('Modo inválido')
