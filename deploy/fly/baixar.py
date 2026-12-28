"""Reúne apenas os índices e as páginas de dados já publicados pelo Ementário."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess
import zlib

RAIZ = 'https://arthurbcanfild.github.io/projeto-jurisprudencia/dados/'
SAIDA = Path('dados/pronto/dados')


def obter(url, destino, tamanho=None):
    destino.parent.mkdir(parents=True, exist_ok=True)
    temp = destino.with_suffix(destino.suffix + '.tmp')
    subprocess.run(['curl', '--fail', '--silent', '--show-error', '--retry', '4',
                    '--max-time', '200', '--connect-timeout', '15',
                    '--output', str(temp), url], check=True)
    if tamanho is not None and temp.stat().st_size != tamanho:
        raise ValueError(f'Tamanho incorreto em {url}')
    if destino.suffix == '.json':
        dados = json.loads(temp.read_bytes())
    temp.replace(destino)
    if destino.suffix == '.json':
        return dados


def tamanho(mapa, nome, tripla):
    parte, inicio, comprimento = tripla
    chave = f'{nome}-{int(parte)}.bin'
    mapa[chave] = max(mapa.get(chave, 0), inicio + comprimento)


def parte(p):
    nome = p['id']
    onde = p.get('onde', RAIZ)
    if not re.fullmatch(r'[A-Za-z0-9_-]+', nome) or (onde != RAIZ and not re.fullmatch(
            r'https://arthurbcanfild\.github\.io/jurisprudencia-dados-\d+/', onde)):
        raise ValueError(f'Origem desconhecida para {nome}')
    base = onde + nome + '/'
    pasta = SAIDA / nome
    ind = obter(base + 'indice.json', pasta / 'indice.json')
    if ind['n'] != p['n'] or ind['versao'] != p['versao']:
        raise ValueError(f'{nome}: o índice mudou. Aguarde a atualização da cobertura.')
    arquivos = {'colunas.bin': max(o + n for o, n, _ in ind['colunas'].values())}
    for bloco in ind['textos']:
        tamanho(arquivos, 'texto', bloco)
    dicionarios = {}
    for _, i, o, n in ind['termos']:
        tamanho(dicionarios, 'termos', (i, o, n))
    for arq, n in dicionarios.items():
        obter(base + arq, pasta / arq, n)
    for arq in dicionarios:
        dados = (pasta / arq).read_bytes()
        for _, i, o, n in ind['termos']:
            if arq != f'termos-{i}.bin':
                continue
            for entrada in json.loads(zlib.decompress(dados[o:o+n], -15)).values():
                tamanho(arquivos, 'listas', entrada[1:4])
                tamanho(arquivos, 'posicoes', entrada[4:7])
    print(nome, sum(arquivos.values()), flush=True)
    for arq, n in arquivos.items():
        obter(base + arq, pasta / arq, n)
    if obter(base + 'indice.json', pasta / 'indice.json') != ind:
        raise ValueError(f'{nome}: publicação alterada durante a montagem')
    p.pop('onde', None)


def auxiliar(arq):
    return obter(RAIZ + arq, SAIDA / arq)


def auxiliar_opcional(arq):
    try:
        return obter(RAIZ + arq, SAIDA / arq)
    except Exception:
        return None


def baixar_citacoes():
    meta = auxiliar_opcional('citacoes/meta.json')
    if not meta:
        return
    idx = auxiliar('citacoes/grafo-idx.json')
    if idx.get('versao') != meta.get('versao'):
        raise ValueError('Versão do grafo de citações não corresponde aos metadados')
    arqs = {}
    for pid in meta.get('partes') or {}:
        if not re.fullmatch(r'[A-Za-z0-9_-]+', pid):
            raise ValueError('Identificador de parte inválido no grafo')
        arqs[f'citacoes/contagem-{pid}.bin'] = None
    for _, shard, offset, n in idx.get('blocos') or []:
        chave = f'citacoes/grafo-{int(shard)}.bin'
        arqs[chave] = max(arqs.get(chave, 0), offset + n)
    with ThreadPoolExecutor(max_workers=6) as pool:
        for _ in pool.map(lambda par: obter(RAIZ + par[0], SAIDA / par[0], par[1]), arqs.items()):
            pass
    if auxiliar('citacoes/meta.json') != meta or auxiliar('citacoes/grafo-idx.json') != idx:
        raise ValueError('Grafo de citações mudou durante a montagem')


def montar():
    cobertura = auxiliar('cobertura.json')
    partes = [p for t in cobertura['tribunais'] for p in t['partes']]
    if not partes or len({p['id'] for p in partes}) != len(partes):
        raise ValueError('Cobertura vazia ou com pastas duplicadas')
    indice = auxiliar('entendimentos/indice.json')
    extras = ['assuntos.json', 'entendimentos/a-decidir.json', 'entendimentos/teses.json',
              'precedentes/STF.json', 'precedentes/STJ.json', 'precedentes/TST.json']
    for tema in indice['temas']:
        if not re.fullmatch('[a-z0-9-]+', tema['slug']):
            raise ValueError('Nome de tema inválido')
        extras.append('entendimentos/' + tema['slug'] + '.json')
    with ThreadPoolExecutor(max_workers=6) as pool:
        for _ in pool.map(parte, partes):
            pass
        for _ in pool.map(auxiliar, extras):
            pass
    auxiliar_opcional('legislacao.json')
    baixar_citacoes()
    if auxiliar('entendimentos/indice.json') != indice:
        raise ValueError('Catálogo alterado durante a montagem')
    (SAIDA / 'cobertura.json').write_text(json.dumps(cobertura, ensure_ascii=False))
    print(len(partes), 'partes,', sum(t['n'] for t in cobertura['tribunais']), 'acórdãos')


if __name__ == '__main__':
    montar()
