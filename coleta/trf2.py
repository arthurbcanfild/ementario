"""Coleta os acórdãos do TRF2 (só os processos do Espírito Santo) na pesquisa pública.

O tribunal usa a mesma pesquisa do TRF4 (eproc): o leitor é o de coleta/trf4.py.

Uso: python3 coleta/trf2.py [--horas 5] [--semana AAAA-MM-DD] [--maximo N] [--base arquivo]
"""
import sys

import trf4

if __name__ == "__main__":
    sys.exit(trf4.main("TRF2"))
