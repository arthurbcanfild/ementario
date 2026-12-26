"""Coleta os acórdãos do TRF2 (Rio de Janeiro e Espírito Santo) na pesquisa pública.

O tribunal usa a mesma pesquisa do TRF4 (eproc): o leitor é o de coleta/trf4.py.

Uso: python3 coleta/trf2.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import sys

import trf4

if __name__ == "__main__":
    sys.exit(trf4.main("TRF2", marca="trf2-todos"))
