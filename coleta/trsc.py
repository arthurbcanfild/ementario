"""Coleta os acórdãos das turmas recursais dos juizados especiais de Santa Catarina, na pesquisa nova do TJSC.

São cerca de 30 mil por ano. Ficam em base e sigla próprias (TRSC), para não mudar os números das câmaras do TJSC.
As decisões de um juiz só não entram.

Uso: python3 coleta/trsc.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import sys

import trf4

if __name__ == "__main__":
    sys.exit(trf4.main("TRSC"))
