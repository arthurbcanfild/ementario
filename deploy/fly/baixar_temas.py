"""Baixa só o catálogo publicado, com paridade do snapshot e das fontes."""
from concurrent.futures import ThreadPoolExecutor
import copy
import json
import os
from pathlib import Path
import re
import sys

import baixar


def cobertura_sem_compactacao(cobertura):
    c = copy.deepcopy(cobertura)
    for t in c['tribunais']:
        for p in t['partes']:
            p.pop('onde', None)
            p['versao'] = p['versao'].removesuffix('-z1')
    return c


def baixar_catalogo(base, esperado):
    if not re.fullmatch(r'[0-9a-f]{64}', esperado or ''):
        raise ValueError('Informe FONTES_TEMAS com a assinatura do checkout')
    # A mesma cobertura (incluindo versões, quantidade e metadados), ignorando
    # somente a compactação e o endereço remoto que o Fly torna local.
    cob_local = json.loads((base / 'cobertura.json').read_bytes())
    cob_remota = baixar.auxiliar('cobertura.json')
    if cobertura_sem_compactacao(cob_local) != cobertura_sem_compactacao(cob_remota):
        raise ValueError('A base do Pages mudou: use o deploy completo')
    # O catálogo de temas também depende dos precedentes oficiais e deve usar
    # o mesmo snapshot legislativo e de citações que será servido.
    comuns = ['precedentes/STF.json', 'precedentes/STJ.json', 'precedentes/TST.json',
              'legislacao.json', 'citacoes/meta.json']
    for relativo in comuns:
        if json.loads((base / relativo).read_bytes()) != baixar.auxiliar(relativo):
            raise ValueError(f'{relativo} mudou: use o deploy completo')
    indice = baixar.auxiliar('entendimentos/indice.json')
    if indice.get('fontesSHA256') != esperado:
        raise ValueError('Catálogo no Pages atrasado: aguarde a publicação do commit')
    temas = indice['temas']
    slugs = [t['slug'] for t in temas]
    if not slugs or len(slugs) != len(set(slugs)) or any(
            not re.fullmatch(r'[a-z0-9-]+', s) or s in ('indice', 'teses', 'a-decidir') for s in slugs):
        raise ValueError('Catálogo de temas inválido')

    def baixar_tema(t):
        detalhe = baixar.auxiliar('entendimentos/' + t['slug'] + '.json')
        if detalhe.get('slug') != t['slug'] or detalhe.get('total') != t['total']:
            raise ValueError(f"Tema inconsistente: {t['slug']}")

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(baixar_tema, temas))
    baixar.auxiliar('entendimentos/teses.json')
    baixar.auxiliar('entendimentos/a-decidir.json')
    if (baixar.auxiliar('cobertura.json') != cob_remota or
            baixar.auxiliar('entendimentos/indice.json') != indice):
        raise ValueError('Publicação mudou durante a montagem; tente novamente')
    for relativo in comuns:
        if json.loads((base / relativo).read_bytes()) != baixar.auxiliar(relativo):
            raise ValueError(f'{relativo} mudou durante a montagem')
    print(f'{len(slugs)} temas baixados; nenhum índice de acórdãos baixado.', flush=True)


if __name__ == '__main__':
    baixar_catalogo(Path(sys.argv[1]), os.environ.get('FONTES_TEMAS'))
