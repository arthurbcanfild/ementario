"""Reúne apenas os índices e as páginas de dados já publicados pelo Ementário."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import zlib

RAIZ = os.environ.get('ORIGEM_DADOS') or 'https://arthurbcanfild.github.io/ementario/dados/'
if not RAIZ.endswith('/'):
    RAIZ += '/'
SAIDA = Path(os.environ.get('SAIDA_DADOS') or 'dados/pronto/dados')
ORIGEM_LOCAL = Path(RAIZ) if not re.match(r'^https?://', RAIZ) else None
CHECKSUMS = {}
# A máquina do Fly aceita uma imagem de uns 8 GB. Os estados que não abrem marcados na pesquisa (todo TJ, menos o de SC) ficam só no
# repositório de dados: a página os lê de lá, como já faz a cópia do GitHub Pages. Assim, estado novo não pesa na imagem.
# SO_NO_GITHUB acrescenta outras pastas à lista, pelo nome (ex.: "TST-2022 TRF2").
SO_NO_GITHUB = set((os.environ.get('SO_NO_GITHUB') or '').split())


def fica_no_github(nome):
    sigla = nome.split('-')[0]
    return nome in SO_NO_GITHUB or (sigla.startswith('TJ') and sigla != 'TJSC')


def validar_checksum(relativo, caminho):
    esperado = CHECKSUMS.get(relativo)
    if not esperado:
        return
    h = hashlib.sha256()
    with caminho.open('rb') as f:
        for bloco in iter(lambda: f.read(1 << 20), b''):
            h.update(bloco)
    if h.hexdigest() != esperado:
        raise ValueError(f'SHA-256 incorreto em {relativo}')


def obter(url, destino, tamanho=None, relativo=None):
    destino.parent.mkdir(parents=True, exist_ok=True)
    temp = destino.with_suffix(destino.suffix + '.tmp')
    if ORIGEM_LOCAL is not None and not re.match(r'^https?://', url):
        origem = Path(url)
        if not origem.is_file():
            raise FileNotFoundError(f'Arquivo não encontrado: {origem}')
        shutil.copyfile(origem, temp)
    else:
        subprocess.run(['curl', '--fail', '--silent', '--show-error', '--retry', '4',
                        '--max-time', '200', '--connect-timeout', '15',
                        '--output', str(temp), url], check=True)
    if tamanho is not None and temp.stat().st_size != tamanho:
        raise ValueError(f'Tamanho incorreto em {url}')
    if relativo:
        validar_checksum(relativo, temp)
    if destino.suffix == '.json':
        dados = json.loads(temp.read_bytes())
    temp.replace(destino)
    if destino.suffix == '.json':
        return dados


def tamanho(mapa, nome, tripla):
    parte, inicio, comprimento = tripla
    if comprimento == 0:
        return
    chave = f'{nome}-{int(parte)}.bin'
    mapa[chave] = max(mapa.get(chave, 0), inicio + abs(comprimento))


def parte(p):
    nome = p['id']
    onde = p.get('onde', RAIZ)
    origem_permitida = (
        onde == RAIZ
        or re.fullmatch(r'https://arthurbcanfild\.github\.io/jurisprudencia-dados-\d+/', onde)
    )
    if not re.fullmatch(r'[A-Za-z0-9_-]+', nome) or not origem_permitida:
        raise ValueError(f'Origem desconhecida para {nome}')
    base = onde + nome + '/'
    pasta = SAIDA / nome
    ind = obter(base + 'indice.json', pasta / 'indice.json', relativo=f'{nome}/indice.json')
    if ind['n'] != p['n'] or ind['versao'] != p['versao']:
        raise ValueError(f'{nome}: o índice mudou. Aguarde a atualização da cobertura.')
    if fica_no_github(nome) and 'onde' in p:
        shutil.rmtree(pasta)
        print(nome, 'fica no repositório de dados', flush=True)
        return
    arquivos = {'colunas.bin': max(o + n for o, n, _ in ind['colunas'].values())}
    for bloco in ind['textos']:
        tamanho(arquivos, 'texto', bloco)
    dicionarios = {}
    for _, i, o, n in ind['termos']:
        tamanho(dicionarios, 'termos', (i, o, n))
    for arq, n in dicionarios.items():
        obter(base + arq, pasta / arq, n, relativo=f'{nome}/{arq}')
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
        obter(base + arq, pasta / arq, n, relativo=f'{nome}/{arq}')
    if obter(base + 'indice.json', pasta / 'indice.json', relativo=f'{nome}/indice.json') != ind:
        raise ValueError(f'{nome}: publicação alterada durante a montagem')
    p.pop('onde', None)


def auxiliar(arq):
    return obter(RAIZ + arq, SAIDA / arq, relativo=arq)


def auxiliar_opcional(arq):
    try:
        return obter(RAIZ + arq, SAIDA / arq, relativo=arq)
    except (FileNotFoundError, subprocess.CalledProcessError):
        return None


def tema(slug, compactado):
    """A página pronta de um tema, no formato em que o Pages a publicou. O arquivo vai para a imagem do mesmo jeito."""
    if not compactado:
        return auxiliar('entendimentos/' + slug + '.json')
    arq = 'entendimentos/' + slug + '.bin'
    auxiliar(arq)
    return json.loads(zlib.decompress((SAIDA / arq).read_bytes(), -15))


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
        for _ in pool.map(lambda par: obter(RAIZ + par[0], SAIDA / par[0], par[1], relativo=par[0]), arqs.items()):
            pass
    if auxiliar('citacoes/meta.json') != meta or auxiliar('citacoes/grafo-idx.json') != idx:
        raise ValueError('Grafo de citações mudou durante a montagem')


def montar():
    manifesto = auxiliar_opcional('checksums.json')
    if isinstance(manifesto, dict) and isinstance(manifesto.get('arquivos'), dict):
        CHECKSUMS.update(manifesto['arquivos'])
        (SAIDA / 'checksums.json').unlink(missing_ok=True)
    cobertura = auxiliar('cobertura.json')
    partes = [p for t in cobertura['tribunais'] for p in t['partes']]
    if not partes or len({p['id'] for p in partes}) != len(partes):
        raise ValueError('Cobertura vazia ou com pastas duplicadas')
    indice = auxiliar('entendimentos/indice.json')
    esperado = os.environ.get('FONTES_TEMAS')
    if esperado and indice.get('fontesSHA256') != esperado:
        raise ValueError('O catálogo no Pages não corresponde ao checkout; aguarde a publicação dos temas')
    extras = ['assuntos.json', 'entendimentos/a-decidir.json', 'entendimentos/teses.json',
              'precedentes/STF.json', 'precedentes/STJ.json', 'precedentes/TST.json']
    for t in indice['temas']:
        if not re.fullmatch('[a-z0-9-]+', t['slug']):
            raise ValueError('Nome de tema inválido')
    with ThreadPoolExecutor(max_workers=6) as pool:
        for _ in pool.map(parte, partes):
            pass
        for _ in pool.map(auxiliar, extras):
            pass
        for t, detalhe in zip(indice['temas'], pool.map(lambda t: tema(t['slug'], indice.get('compactado')), indice['temas'])):
            if detalhe.get('slug') != t['slug']:
                raise ValueError(f"Tema inconsistente: {t['slug']}")
    auxiliar_opcional('legislacao.json')
    baixar_citacoes()
    if auxiliar('entendimentos/indice.json') != indice:
        raise ValueError('Catálogo alterado durante a montagem')
    (SAIDA / 'cobertura.json').write_text(json.dumps(cobertura, ensure_ascii=False))
    print(len(partes), 'partes,', sum('onde' in p for p in partes), 'delas nos repositórios de dados,', sum(t['n'] for t in cobertura['tribunais']), 'acórdãos')


if __name__ == '__main__':
    montar()
