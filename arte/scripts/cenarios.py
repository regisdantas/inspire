"""Gera cenários, plantas e objetos em arte/exportados/.

blender -b --python arte/scripts/cenarios.py -- [casa porta_da_rua cais farol estrada mar terreno objetos] [--rapido]
"""
import importlib
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from comum import EXPORTADOS, argumentos, limpar  # noqa: E402

CONJUNTOS = {
    'casa': ('cenario_casa', 'casa'),
    'porta_da_rua': ('cenario_casa', 'porta_da_rua'),
    'cais': ('cenario_cais', 'cais'),
    'farol': ('cenario_farol', 'farol'),
    'estrada': ('cenario_vila', 'estrada'),
    'mar': ('cenario_vila', 'mar'),
}


def gerar(pasta, id_, obra, sujar, raios):
    t = time.time()
    obra.terminar(os.path.join(EXPORTADOS, pasta, f'{id_}.glb'), raios=raios, sujar=sujar)
    print(f'  {pasta}/{id_}: {time.time() - t:.1f} s')


if __name__ == '__main__':
    a = argumentos()
    limpar()
    raios = 8 if '--rapido' in a else 24
    pedidos = [x for x in a if not x.startswith('--')] or [*CONJUNTOS, 'terreno', 'objetos']
    for id_ in pedidos:
        if id_ == 'terreno':  # vila e plantas, que o jogo espalha
            from cenario_vila import VILA, cada
            for nome in VILA:
                gerar('terreno', nome, *cada(nome), raios)
        elif id_ == 'objetos':
            from objetos import OBJETOS, objeto
            for nome in OBJETOS:
                gerar('objetos', nome, *objeto(nome), raios)
        else:
            modulo, funcao = CONJUNTOS[id_]
            gerar('conjuntos', id_, *getattr(importlib.import_module(modulo), funcao)(), raios)
