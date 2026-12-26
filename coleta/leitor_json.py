"""Lê uma lista JSON objeto por objeto, sem carregar o arquivo inteiro.

Tolera lixo entre objetos: há arquivos do STJ com uma chave '}' sobrando.
"""
import codecs
import json


def objetos(binario, bloco=1 << 20):
    decodificar = codecs.getincrementaldecoder("utf-8-sig")().decode
    ler = json.JSONDecoder(strict=False).raw_decode
    texto, fim = "", False
    while True:
        i = texto.find("{")
        if i >= 0:
            try:
                obj, j = ler(texto, i)
                yield obj
                texto = texto[j:]
                continue
            except json.JSONDecodeError:
                if fim:
                    raise
        else:
            texto = ""
            if fim:
                return
        dados = binario.read(bloco)
        fim = not dados
        texto += decodificar(dados, fim)
