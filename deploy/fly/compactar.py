"""Reempacota as listas, preservando a leitura por termo via HTTP Range."""
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import zlib


def codificar(valor):
    return json.dumps(valor, ensure_ascii=False, separators=(',', ':')).encode()


def empacotar(pasta):
    caminho = pasta / 'indice.json'
    indice = json.loads(caminho.read_bytes())
    entrada = {}
    saida = {}

    def ler(nome, parte, pos, tamanho):
        arq = pasta / f'{nome}-{parte}.bin'
        if arq not in entrada:
            entrada[arq] = arq.open('rb')
        f = entrada[arq]
        f.seek(pos)
        b = f.read(tamanho)
        if len(b) != tamanho:
            raise ValueError(f'Bloco incompleto em {arq}')
        return b

    def gravar(nome, parte, b):
        arq = pasta / f'{nome}-{parte}.bin'
        if arq not in saida:
            saida[arq] = arq.with_suffix('.novo').open('wb')
        f = saida[arq]
        inicio = f.tell()
        f.write(b)
        return inicio, len(b)

    for bloco in indice['termos']:
        dados = json.loads(zlib.decompress(ler('termos', *bloco[1:]), -15))
        for linha in dados.values():
            for nome, k in [('listas', 1), ('posicoes', 4)]:
                parte, pos, n = linha[k:k+3]
                if n == 0:
                    linha[k:k+3] = [0, 0, 0]
                    continue
                if n < 0:
                    # Bloco já compactado em DEFLATE bruto pelo indexador: preserva sem recompactar.
                    b = ler(nome, parte, pos, -n)
                    inicio, tam = gravar(nome, parte, b)
                    linha[k+1:k+3] = [inicio, -tam]
                    continue
                b = ler(nome, parte, pos, n)
                z = zlib.compress(b, 6, -15) if n >= 64 else b
                # O sinal distingue blocos compactados dos pequenos, mantidos como estão.
                if len(z) < n:
                    if zlib.decompress(z, -15) != b:
                        raise ValueError('Falha ao validar a compactação')
                    inicio, tam = gravar(nome, parte, z)
                    linha[k+1:k+3] = [inicio, -tam]
                else:
                    linha[k+1:k+3] = gravar(nome, parte, b)
        bloco[2:] = gravar('termos', bloco[1], zlib.compress(codificar(dados), 6, -15))
    for f in entrada.values():
        f.close()
    for arq, f in saida.items():
        f.close()
        arq.with_suffix('.novo').replace(arq)
    if not indice['versao'].endswith('-z1'):
        indice['versao'] += '-z1'
    caminho.with_suffix('.novo').write_bytes(codificar(indice))
    caminho.with_suffix('.novo').replace(caminho)
    print(pasta.name, flush=True)


if __name__ == '__main__':
    import os
    raiz = Path(os.environ.get('SAIDA_DADOS') or 'dados/pronto/dados')
    caminho = raiz / 'cobertura.json'
    cobertura = json.loads(caminho.read_bytes())
    # a parte que ficou no repositório de dados (baixar.py) não está nesta imagem
    partes = [p for t in cobertura['tribunais'] for p in t['partes'] if not p.get('onde')]
    with ProcessPoolExecutor(max_workers=3) as pool:
        list(pool.map(empacotar, [raiz / p['id'] for p in partes]))
    for p in partes:
        if not p['versao'].endswith('-z1'):
            p['versao'] += '-z1'
    caminho.with_suffix('.novo').write_bytes(codificar(cobertura))
    caminho.with_suffix('.novo').replace(caminho)
