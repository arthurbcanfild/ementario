"""Coleta os acórdãos do TJSC na pesquisa nova (eproc), de 09/10/2025 em diante.

Continua de onde o portal antigo parou (coleta/tjsc.py). A pesquisa é a mesma do TRF4, e o leitor
é o de coleta/trf4.py. Casos de família e crimes sexuais que o tribunal publica entram, sempre com
os nomes escondidos; fica de fora o que o texto diz correr em segredo de justiça.

Grava em base própria (TJSC-novo); o workflow tira dela o que o informativo já trouxe (coleta/repetidos_tjsc.py).

Uso: python3 coleta/tjsc_novo.py [--horas 5] [--semana AAAA-MM-DD] [--base arquivo]
"""
import sys

import trf4

if __name__ == "__main__":
    sys.exit(trf4.main("TJSC", arquivo="TJSC-novo", desde="2025-10-09"))
