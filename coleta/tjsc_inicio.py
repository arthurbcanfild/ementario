"""Coleta os acórdãos do TJSC que faltavam no começo dos cinco anos, até 21/11/2022.

O portal antigo (coleta/tjsc.py) foi lido só até 22/11/2022, pelo limite de tamanho de quando havia um
repositório só. A pesquisa nova tem esse período também. Depois de completa, não precisa rodar de novo.

Uso: python3 coleta/tjsc_inicio.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import sys

import trf4

if __name__ == "__main__":
    sys.exit(trf4.main("TJSC", arquivo="TJSC-inicio", ultimo="2022-11-21"))
