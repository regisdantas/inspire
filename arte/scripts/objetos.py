"""Os objetos da história, um GLB por id lógico, com a origem onde o mapa os põe.

O nó `aceso` só aparece quando o objeto está aceso; o material `lampada` brilha nessa hora.
"""
import os

import numpy as np

from cenario_cais import CORDA, FERRO, boia, cabeco, caixote, pneu, rolo
from cenario_casa import X, Y, Z, misto_v
from comum import EXPORTADOS
from gltf import Glb
from oficina import TAU, Obra, _quads, _virada, degrau, misto, normais, nuvem, rgb, unidade

LATAO, FOLHA, TINTA, LOUCA = '#b08a3e', '#e2d8bc', '#3c4250', '#d9d4c4'


def linhas(o, x0, x1, z0, n, passo, cor=TINTA, y=0.0, g=None):
    """Linhas de escrita no plano XZ, com fim irregular."""
    g = g or o.g
    for i in range(n):
        fim = x1 - g.uniform(0, 0.35) * (x1 - x0) * (1 if i % 4 == 3 else 0.2)
        z = z0 + i * passo
        o.pano([[(x0, y, z), (fim, y, z)], [(x0, y, z + passo * 0.22), (fim, y, z + passo * 0.22)]], cor, 'papel', olha=Y)


def papel(o, a, b, cor=FOLHA, y=0.0, esp=0.0012):
    o.bloco((a[0], y, a[1]), (b[0], y + esp, b[1]), cor, 'papel', 0.0003, tom=0.03)


# --------------------------------------------------------------------- casa


def mala(o):
    c = '#7a4438'
    o.bloco((-0.25, 0.03, -0.095), (0.25, 0.37, 0.095), c, 'tecido', 0.028, 0.12, tom=0)
    for y in (0.1, 0.3):
        o.bloco((-0.254, y, -0.099), (0.254, y + 0.022, 0.099), '#4a2a22', 'borracha', 0.004)
    o.bloco((-0.2, 0.06, 0.094), (0.2, 0.25, 0.106), '#84503f', 'tecido', 0.012, 0.12)
    o.bloco((-0.19, 0.228, 0.105), (0.19, 0.234, 0.109), LATAO, 'latao', 0.001)
    o.tubo([(-0.075, 0.37, 0), (-0.065, 0.41, 0), (0.065, 0.41, 0), (0.075, 0.37, 0)], 0.011, '#33211c', 'borracha', 7)
    for x in (-0.21, 0.21):
        for z in (-0.07, 0.07):
            o.torno([(0.0, -0.012), (0.026, -0.012), (0.026, 0.012), (0.0, 0.012)], '#26282a', 'borracha', 10, (x, 0.026, z), 'x')
    with o.em((0.09, 0.4, 0.03), x=18, z=-12):  # a etiqueta de ida e volta
        o.bloco((-0.028, -0.15, 0), (0.028, 0.0, 0.0015), '#e9e4d2', 'papel', 0.0004)
        o.bloco((-0.024, -0.05, 0.0015), (0.024, -0.03, 0.002), '#3f6f8a', 'papel', 0.0001)
        for i in range(7):
            o.bloco((-0.02 + i * 0.006, -0.13, 0.0015), (-0.0175 + i * 0.006, -0.09, 0.002), '#2c3036', 'papel', 0.0001)


def xicara(o, x, z, asa=0, cheia=True, remendo=False):
    with o.em((x, 0, z), y=asa):
        o.torno([(0.0, 0.002), (0.045, 0.002), (0.068, 0.012), (0.07, 0.015), (0.045, 0.008), (0.0, 0.008)], '#c9c4b2', 'louca', 20)
        o.torno([(0.0, 0.009), (0.022, 0.009), (0.024, 0.014), (0.036, 0.034), (0.041, 0.072), (0.038, 0.072), (0.033, 0.036), (0.0, 0.02)], LOUCA, 'louca', 20)
        o.torno([(0.0415, 0.058), (0.0415, 0.064)], '#4f7f8c', 'louca', 20)
        if cheia:
            o.torno([(0.0, 0.0585), (0.037, 0.0585)][::-1], '#3a2418', 'vidro_escuro', 16)
        o.tubo([(0.037, 0.06, 0), (0.06, 0.06, 0), (0.066, 0.042, 0), (0.052, 0.026, 0), (0.033, 0.028, 0)], 0.0045, LOUCA, 'louca', 7)
        if remendo:
            for p in ((0.046, 0.062, 0), (0.042, 0.026, 0)):
                o.torno([(0.0, -0.004), (0.006, 0.0), (0.0, 0.004)], '#8a6a3c', 'latao', 7, p)


def xicaras(o):
    xicara(o, -0.18, 0.05, 160)
    xicara(o, 0.22, -0.06, 8, remendo=True)


def xicaras_quebradas(o):
    xicara(o, -0.18, 0.05, 160)
    y = -0.776
    P = [[(0.98 + np.cos(a) * r * (1 + 0.3 * np.sin(a * 3 + 1)), y, np.sin(a) * r * (0.8 + 0.2 * np.sin(a * 5))) for a in np.linspace(0, TAU, 23)] for r in (0.19, 0.1, 0.001)]
    o.pano(P, '#3a2418', 'vidro_escuro', olha=Y)
    for i in range(11):
        a, r = i * 2.4, 0.05 + 0.021 * i
        with o.em((0.97 + np.cos(a) * r, y + 0.004, np.sin(a) * r), y=i * 71, x=o.g.uniform(-24, 24), z=o.g.uniform(-24, 24)):
            s = o.g.uniform(0.014, 0.032)
            v = np.array([(-s, 0, -s * 0.7), (s * 1.1, 0.004, -s * 0.3), (0.2 * s, 0.008, s)])
            for w, m in ((v, 1), (v - [0, 0.0025, 0], -1)):
                n = np.tile([0, float(m), 0], (3, 1))
                o.por(w, _virada(w, np.array([[0, 1, 2]]), n), LOUCA if i % 3 else '#4f7f8c', 'louca', w[:, [0, 2]], n)
    with o.em((1.06, y + 0.03, 0.12), z=100, y=30):
        o.tubo([(0.0, 0.03, 0), (0.024, 0.03, 0), (0.03, 0.012, 0), (0.016, -0.004, 0)], 0.0045, LOUCA, 'louca', 7)


def louca(o):
    # Escorredor à direita da cuba, com os pratos que já estão limpos.
    with o.em((0.62, 0, -0.02)):
        for z in (-0.13, 0.13):
            o.tubo([(-0.2, 0.012, z), (0.2, 0.012, z)], 0.006, '#9aa3a2', 'metal', 5)
            o.tubo([(-0.2, 0.012, z), (-0.2, 0.1, z), (0.2, 0.1, z), (0.2, 0.012, z)], 0.005, '#9aa3a2', 'metal', 5)
        for i in range(6):
            with o.em((-0.15 + i * 0.055, 0.125, 0), z=78):
                o.torno([(0.0, 0.0), (0.06, 0.0), (0.108, 0.013), (0.112, 0.011), (0.062, -0.006), (0.0, -0.006)], LOUCA if i % 2 else '#a9c0c0', 'louca', 20)
    # Tigela na água, espuma e bucha.
    with o.em((-0.02, -0.09, 0.0), z=8):
        o.torno([(0.0, 0.0), (0.05, 0.0), (0.11, 0.05), (0.13, 0.1), (0.124, 0.1), (0.1, 0.05), (0.0, 0.012)], '#6d959c', 'esmalte', 20)
    for i in range(16):
        a, r = i * 2.4, 0.03 + 0.014 * i
        s = o.g.uniform(0.012, 0.03)
        p = (np.clip(np.cos(a) * r, -0.26, 0.26), -0.098, np.clip(np.sin(a) * r, -0.17, 0.17))
        o.torno([(s, 0.0), (s * 0.8, s * 0.5), (0.0, s * 0.75)], '#dfe9e6', 'louca', 7, p)
    with o.em((-0.42, 0.0, 0.1), y=20):
        o.bloco((-0.045, 0, -0.03), (0.045, 0.03, 0.03), '#c9a440', 'tecido', 0.006)
    o.torno([(0.0, 0.0), (0.03, 0.0), (0.031, 0.1), (0.028, 0.1), (0.026, 0.01), (0.0, 0.01)], '#b9d0cc', 'vidro', 12, (-0.42, 0.0, -0.08))


def _lata(o, tampa=True):
    with o.em((0, -0.05, 0)):
        o.torno([(0.0, 0.002), (0.112, 0.002), (0.117, 0.006), (0.117, 0.115)] + ([] if tampa else [(0.113, 0.115), (0.113, 0.02), (0.0, 0.02)]), '#a24a3d', 'esmalte', 26)
        o.torno([(0.1178, 0.03), (0.1178, 0.09)], '#d9c79a', 'esmalte', 26)
        for i in range(8):
            a = i / 8 * TAU
            with o.em((np.sin(a) * 0.118, 0.06, np.cos(a) * 0.118), y=np.degrees(a)):
                o.torno([(0.0, 0.001), (0.018, 0.001), (0.018, 0.0)], '#8a3b30', 'esmalte', 9, eixo='z')


def _tampa_da_lata(o):
    o.torno([(0.121, 0.0), (0.121, 0.024), (0.115, 0.03), (0.03, 0.033), (0.0, 0.033)], '#b9543f', 'esmalte', 26)
    o.torno([(0.085, 0.0335), (0.09, 0.0335)][::-1], '#d9c79a', 'esmalte', 26)
    o.torno([(0.0, 0.0), (0.118, 0.0)], '#c9b48a', 'metal', 26)


def lata(o):
    _lata(o)
    with o.em((0, 0.055, 0)):
        _tampa_da_lata(o)


def lata_aberta(o):
    _lata(o, False)
    with o.em((-0.17, 0.045, 0.02), z=66):
        _tampa_da_lata(o)
    o.torno([(0.0, -0.028), (0.112, -0.028)][::-1], '#e0d5bb', 'papel', 20)
    for x, z in ((0.05, 0.03), (0.02, -0.05), (0.075, -0.02)):
        o.torno([(0.0, 0.0), (0.028, 0.0), (0.03, 0.006), (0.0, 0.01)], '#c08a4a', 'terra', 12, (x, -0.027, z))


def chave(o):
    c = '#5b5650'
    o.torno([(0.016, -0.0035), (0.027, -0.0035), (0.029, 0.0), (0.027, 0.0035), (0.016, 0.0035)], c, 'ferro', 14, eixo='z')
    o.tubo([(0, -0.024, 0), (0, -0.105, 0)], 0.005, c, 'ferro', 8)
    o.bloco((0.002, -0.1, -0.003), (0.028, -0.082, 0.003), c, 'ferro', 0.001)
    o.bloco((0.002, -0.078, -0.003), (0.02, -0.068, 0.003), c, 'ferro', 0.001)
    P = [(0, 0.02, 0.002), (0.012, 0.05, 0.006), (0.03, 0.06, 0.004), (0.036, 0.03, 0.006), (0.028, -0.02, 0.008), (0.034, -0.06, 0.006)]
    o.tubo(P, 0.0028, '#3f6f9a', 'corda', 5)
    o.tubo([(0, 0.02, 0.002), (-0.016, 0.045, 0.004), (-0.02, 0.0, 0.007), (-0.012, -0.045, 0.008)], 0.0028, '#3f6f9a', 'corda', 5)


def _folha_da_porta(o, inteira=True):
    """Folha de 0,88 × 2,08 com a dobradiça na origem, para +X e frente em +Z."""
    c = '#6d8a86'
    L, H = 0.88, 2.07
    o.bloco((0.005, 0.01, -0.016), (L, H, 0.016), c, 'pintura', 0.004, 0.4, 1, tom=0)
    for s in (-1, 1):
        for a, b in (((0.005, 0.01), (0.12, H)), ((L - 0.115, 0.01), (L, H)), ((0.12, 0.01), (L - 0.115, 0.2)), ((0.12, 0.9), (L - 0.115, 1.04)), ((0.12, H - 0.13), (L - 0.115, H))):
            o.bloco((*a, s * 0.016), (*b, s * 0.028), c, 'pintura', 0.005, 0.5, tom=0.03)
        for y0, y1 in ((0.24, 0.86), (1.08, H - 0.17)):
            o.bloco((0.17, y0, s * 0.012), (L - 0.165, y1, s * 0.022), misto(c, '#8fa9a0', 0.4), 'pintura', 0.009, tom=0.02)
        o.bloco((L - 0.095, 0.93, s * 0.028), (L - 0.045, 1.13, s * 0.033), LATAO, 'latao', 0.004)
        o.torno([(0.012, 0.0), (0.01, 0.022), (0.026, 0.034), (0.03, 0.05), (0.022, 0.062), (0.0, 0.066)] if s > 0 else [(0.012, 0.0), (0.01, -0.022), (0.026, -0.034), (0.03, -0.05), (0.022, -0.062), (0.0, -0.066)], '#cda552', 'latao', 16, (L - 0.07, 1.06, s * 0.031), 'z')
        o.torno([(0.0, 0.001), (0.007, 0.001)] if s > 0 else [(0.007, -0.001), (0.0, -0.001)], '#1f1a14', 'borracha', 8, (L - 0.07, 0.97, s * 0.0335), 'z')
    for y in (0.25, 1.8):
        o.tubo([(0, y, 0), (0, y + 0.1, 0)], 0.011, '#4a4f50', 'ferro', 7)
    if not inteira:  # lascas onde a fechadura cedeu
        for i in range(7):
            o.bloco((L - 0.03 - 0.02 * (i % 3), 0.86 + i * 0.045, -0.02), (L + 0.045 - 0.012 * (i % 2), 0.875 + i * 0.045, 0.02), '#b98d5c', 'madeira', 0.004)


def porta(o):
    with o.em((-0.44, 0, 0)):
        _folha_da_porta(o)


def porta_aberta(o):
    with o.em((-0.44, 0, 0), y=100):
        _folha_da_porta(o)


def porta_arrombada(o):
    with o.em((-0.44, 0.02, 0.02), y=62, z=-3.5, x=2):
        _folha_da_porta(o, False)
    o.bloco((0.44, 0.84, -0.03), (0.475, 1.24, 0.03), '#b98d5c', 'madeira', 0.006, 0.1, torto=0.02)
    for i in range(9):
        with o.em((0.1 + 0.32 * np.cos(i * 2.4), 0.008, -0.25 + 0.3 * np.sin(i * 2.4)), y=i * 47):
            o.bloco((-0.05 - 0.008 * i, 0, -0.008), (0.05, 0.012, 0.008), '#b98d5c' if i % 2 else '#6d8a86', 'madeira', 0.004)


def contrato(o):
    with o.em((0.012, -0.005, 0.008), y=5):
        papel(o, (-0.105, -0.148), (0.105, 0.148), '#d8d0b8')
    papel(o, (-0.105, -0.148), (0.105, 0.148), '#e9e3cf', -0.0035)
    linhas(o, -0.08, 0.08, -0.095, 13, 0.0125, '#7d7a72', -0.0018)
    linhas(o, -0.05, 0.05, -0.12, 1, 0.022, '#3c4250', -0.0018)
    for x in (-0.08, 0.015):
        o.bloco((x, -0.002, 0.118), (x + 0.065, -0.0018, 0.1192), '#3c4250', 'papel', 0.0001)
    # A linha de Iara já está assinada.
    t = np.linspace(0, 1, 26)
    o.tubo(np.stack([0.018 + 0.055 * t, 0 * t - 0.0012, 0.112 + 0.007 * np.sin(t * 27) * (1 - t * 0.6)], 1), 0.0007, '#26407a', 'papel', 3)
    with o.em((0.1, 0.003, 0.05), y=24):
        o.tubo([(0, 0, -0.072), (0, 0, 0.055), (0, 0, 0.068)], [0.0045, 0.0045, 0.0012], '#26375c', 'esmalte', 8)
        o.bloco((-0.0015, 0.004, -0.07), (0.0015, 0.0062, -0.03), LATAO, 'latao', 0.0004)


def _cortina(o, largura):
    """No plano YZ, voltada para −X (o lado da cozinha)."""
    o.tubo([(0, 0.72, -0.78), (0, 0.72, 0.78)], 0.012, '#5a4030', 'madeira', 8)
    for z in (-0.79, 0.79):
        o.torno([(0.0, -0.022), (0.02, 0.0), (0.0, 0.022)], '#5a4030', 'madeira', 10, (0, 0.72, z))
    for s in (-1, 1):
        n = 33
        u = np.linspace(0, 1, n)
        z = s * (0.74 - largura * u)
        P, cor = [], []
        for k in np.linspace(1, 0, 11):
            y = 0.71 - 1.46 * (1 - k)
            dobra = 0.03 * np.sin(u * largura * 62 + 0.6 * np.sin(k * 5)) * (0.55 + 0.45 * (1 - k))
            abre = 1 + 0.10 * (1 - k) * (1 if largura < 0.4 else 0)
            P.append(np.stack([dobra, np.full(n, y) + 0.008 * np.cos(u * 40), s * (0.74 - largura * u * abre)], 1))
            suja = np.exp(-((k - 0.33) / 0.1) ** 2) * degrau(0.55, 0.95, u)
            cor.append(misto('#c9b283', '#8a7448', suja * 0.9))
        P, cor = np.array(P), np.array(cor).reshape(-1, 3)
        # A cor varia por ponto: a barra está encardida na altura da mão.
        a, b = P.shape[:2]
        k = np.arange(a * b).reshape(a, b)
        f = _quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])
        v = P.reshape(-1, 3)
        m = normais(v, f)
        if m[:, 0].mean() > 0:
            f, m = f[:, ::-1], -m
        uv = np.stack([v[:, 1], np.tile(u * largura * 1.8, a)], 1)
        o.por(v, f, cor, 'tecido', uv, m)
        o.por(v - m * 0.004, f[:, ::-1], cor * 0.9, 'tecido', uv, -m)
        for i in range(0, n, 4):
            o.tubo([(np.cos(a) * 0.019, 0.72 + np.sin(a) * 0.019, z[i]) for a in np.linspace(0, TAU, 9)[:-1]], 0.003, LATAO, 'latao', 4, fechado=True)


def vela(o):
    o.torno([(0.0, -0.004), (0.045, -0.004), (0.066, 0.008), (0.069, 0.012), (0.045, 0.004), (0.0, 0.004)], '#8fa5a3', 'louca', 20)
    o.torno([(0.034, 0.004), (0.031, 0.03), (0.03, 0.115), (0.026, 0.124), (0.02, 0.119), (0.0, 0.116)], '#e6dcbe', 'louca', 16)
    for a, y0, r in ((0.3, 0.07, 0.006), (1.7, 0.045, 0.007), (3.1, 0.08, 0.005), (4.4, 0.03, 0.008), (5.4, 0.06, 0.006)):
        q = lambda y: (np.cos(a) * 0.0315, y, np.sin(a) * 0.0315)
        o.tubo([q(0.12), q((0.12 + y0) / 2), q(y0)], [r * 0.5, r * 0.8, r], '#ece3c8', 'louca', 6)
    o.tubo([(0, 0.116, 0), (0.001, 0.128, 0), (0.004, 0.136, 0)], 0.0016, '#2b241e', 'corda', 4)
    with o.solta('aceso', (0, 0.13, 0)):
        o.torno([(0.0, -0.002), (0.007, 0.006), (0.0085, 0.014), (0.005, 0.03), (0.0, 0.048)], '#ffdf9a', 'lampada', 9, (0.002, 0.13, 0))


def celular(o):
    o.bloco((-0.0365, -0.076, -0.0045), (0.0365, 0.076, 0.0045), '#23262c', 'esmalte', 0.0035, tom=0)
    o.bloco((-0.033, -0.07, 0.0043), (0.033, 0.07, 0.0052), '#1a2026', 'vidro_escuro', 0.0003, tom=0)
    o.bloco((-0.028, 0.045, -0.0062), (-0.008, 0.068, -0.004), '#14161a', 'vidro_escuro', 0.002, tom=0)
    with o.solta('aceso'):
        o.bloco((-0.0325, -0.0695, 0.0052), (0.0325, 0.0695, 0.0056), '#5d7c94', 'lampada', 0.0001, tom=0)
        o.torno([(0.0, 0.0006), (0.013, 0.0006)][::-1], '#e4eef4', 'lampada', 16, (0, 0.03, 0.0053), 'z')
        o.texto('Pai', (0, 0.006, 0.0058), 0.016, '#f4f8fa', 'lampada', esp=0.0001)
        o.texto('1:12', (0, -0.016, 0.0058), 0.012, '#dfeaf2', 'lampada', esp=0.0001)
        for i in range(17):
            h = 0.003 + 0.006 * abs(np.sin(i * 1.7))
            o.bloco((-0.026 + i * 0.0031, -0.036 - h, 0.0056), (-0.0245 + i * 0.0031, -0.036 + h, 0.0059), '#e4eef4', 'lampada', 0.0001, tom=0)


def pagina(o):
    """Folha arrancada: ainda guarda as dobras em quatro."""
    n = 13
    u, w = np.linspace(-0.075, 0.075, n), np.linspace(-0.105, 0.105, 15)
    P = []
    for y in w:
        x = u.copy()
        x[0] += 0.004 * np.sin(y * 260) + 0.003 * np.sin(y * 610)
        P.append(np.stack([x, np.full(n, y), 0.012 * np.exp(-np.abs(u) / 0.012) * -0.4 + 0.01 * np.exp(-abs(y) / 0.015) * -0.4 + 0.004 * np.sin(u * 30 + y * 12)], 1))
    o.pano(np.array(P)[::-1], '#e4d8b4', 'papel', esp=0.0008)
    with o.eixos((0, 0.105, 0.003), X, (0, 0, 1)):
        with o.em((0, 0, 0)):
            linhas(o, -0.058, 0.062, 0.018, 13, 0.0135, '#5a5f70')


def _corpo_do_lampiao(o, vidro=True):
    c = '#b98f43'
    o.torno([(0.0, -0.235), (0.066, -0.235), (0.074, -0.225), (0.076, -0.19), (0.07, -0.172), (0.035, -0.162), (0.03, -0.15), (0.044, -0.145), (0.046, -0.13), (0.0, -0.13)], c, 'latao', 20)
    o.torno([(0.0, -0.012), (0.045, -0.012), (0.05, 0.0), (0.043, 0.012), (0.03, 0.022), (0.03, 0.034), (0.036, 0.038), (0.022, 0.052), (0.0, 0.056)], c, 'latao', 20)
    for s in (-1, 1):
        o.tubo([(s * 0.066, -0.175, 0), (s * 0.08, -0.12, 0), (s * 0.08, -0.03, 0), (s * 0.05, 0.005, 0)], 0.0065, c, 'latao', 7)
    o.torno([(0.0, 0.012), (0.012, 0.01), (0.012, 0.0)], '#8f6d2f', 'latao', 9, (0.045, -0.2, 0.062), 'z')
    if vidro:
        o.torno([(0.036, -0.13), (0.05, -0.105), (0.052, -0.075), (0.04, -0.03), (0.036, -0.012)], '#cfe0dc', 'vidro', 16)
    o.bloco((-0.008, -0.13, -0.002), (0.008, -0.108, 0.002), '#d8cdb0', 'tecido', 0.0005)


def _alca(o):
    a = np.linspace(0, np.pi, 11)
    o.tubo(np.stack([np.cos(a) * 0.082, -0.03 + np.sin(a) * 0.12, 0 * a], 1), 0.004, '#8f6d2f', 'ferro', 6)


def lampiao(o):
    _corpo_do_lampiao(o)
    _alca(o)
    with o.solta('aceso', (0, -0.1, 0)):
        o.torno([(0.0, -0.01), (0.012, 0.004), (0.013, 0.016), (0.007, 0.036), (0.0, 0.054)], '#ffdf9a', 'lampada', 9, (0, -0.1, 0))


def lampiao_quebrado(o):
    with o.em((0.03, 0.078, 0), z=83, y=20):
        with o.em((0, 0.1, 0)):
            _corpo_do_lampiao(o, False)
            _alca(o)
    P = [[(0.16 + np.cos(a) * r * (1 + 0.25 * np.sin(a * 3)), 0.002, 0.05 + np.sin(a) * r) for a in np.linspace(0, TAU, 19)] for r in (0.17, 0.08, 0.001)]
    o.pano(P, '#5a4a34', 'vidro_escuro', olha=Y)
    for i in range(12):
        with o.em((0.12 + 0.2 * np.cos(i * 2.4) * (0.3 + i / 14), 0.004, 0.04 + 0.2 * np.sin(i * 2.4) * (0.3 + i / 14)), y=i * 61, x=o.g.uniform(-15, 15)):
            s = o.g.uniform(0.014, 0.034)
            v = np.array([(-s, 0, -s * 0.5), (s, 0.003, -s * 0.2), (0, 0.004, s * 0.8)])
            o.por(v, np.array([[0, 2, 1]]), '#cfe0dc', 'louca', v[:, [0, 2]], np.tile([0, 1.0, 0], (3, 1)))


def diario(o):
    c = '#4a3a30'
    with o.em((0, -0.018, 0)):
        o.bloco((-0.1, 0.0, -0.135), (0.1, 0.004, 0.135), c, 'tecido', 0.0015, tom=0)
        with o.em((-0.1, 0.032, 0), z=1.6):  # não fecha direito: falta volume no fim
            o.bloco((0, 0, -0.135), (0.2, 0.004, 0.135), c, 'tecido', 0.0015, tom=0)
            o.texto('FAROL', (0.1, 0.0042, -0.05), 0.034, LATAO, 'latao', x=-90, esp=0.0003)
            o.bloco((0.03, 0.004, 0.03), (0.17, 0.0044, 0.032), LATAO, 'latao', 0.0001)
        o.bloco((-0.104, 0.0, -0.135), (-0.097, 0.036, 0.135), '#7a4a34', 'tecido', 0.003, tom=0)
        o.bloco((-0.097, 0.004, -0.129), (0.094, 0.030, 0.129), '#dccfa8', 'papel', 0.002, tom=0)
        for y in (0.011, 0.018, 0.025):
            o.bloco((-0.09, y, 0.1288), (0.0935, y + 0.0008, 0.1294), '#a8986c', 'papel', 0.0001)


def diario_aberto(o):
    with o.em((0, -0.018, 0)):
        o.bloco((-0.205, 0.0, -0.137), (0.205, 0.004, 0.137), '#4a3a30', 'tecido', 0.0015, 0.1, tom=0)
        u = np.linspace(0, 1, 13)
        for s, alto in ((-1, 0.026), (1, 0.011)):
            curva = 0.004 + alto * np.sin(np.pi * np.minimum(1, u * 0.52 + 0.06)) ** 0.7 * (1 - u ** 5 * 0.5)
            curva[0] = 0.006
            P = [[(s * 0.196 * a, h, z) for a, h in zip(u, curva)] for z in np.linspace(-0.13, 0.13, 3)]
            o.pano(P, '#e4d8b4', 'papel', olha=Y)
            for i in range(14):  # escrita que segue a curva da página
                fim = 11 if i % 5 else 7
                z = -0.105 + i * 0.0155
                o.pano([[(s * 0.196 * a, h + 0.0008, z + d) for a, h in zip(u[2:fim], curva[2:fim])] for d in (0, 0.0028)], '#5a5f70', 'papel', olha=Y)
        for i in range(3):  # tocos das folhas arrancadas
            o.pano([[(0.004 + 0.002 * i, 0.012, z), (0.012 + 0.005 * np.sin(z * 190 + i), 0.022 + 0.002 * i, z)] for z in np.linspace(-0.128, 0.128, 22)], '#efe6c8', 'papel')


def cama(o):
    e = '#6a4a33'
    L0, L1, W = -0.75, 1.13, 0.5
    for x, h in ((L0, 1.02), (L1, 0.62)):
        for z in (-W, W):
            o.torno([(0.032, 0.0), (0.028, 0.06), (0.034, 0.12), (0.034, h - 0.1), (0.024, h - 0.08), (0.036, h - 0.04), (0.026, h), (0.0, h + 0.015)], e, 'madeira', 12, (x, 0, z))
        for y0, y1 in ((0.24, 0.42), (h - 0.24, h - 0.13)):
            o.bloco((x - 0.014, y0, -W), (x + 0.014, y1, W), e, 'madeira', 0.006, 0.4)
        for z in np.linspace(-W + 0.12, W - 0.12, 6):
            o.bloco((x - 0.009, 0.42, z - 0.018), (x + 0.009, h - 0.24, z + 0.018), e, 'madeira', 0.004)
    for z in (-W, W):
        o.bloco((L0, 0.25, z - 0.014), (L1, 0.38, z + 0.014), e, 'madeira', 0.006, 0.5)
    o.bloco((L0 + 0.02, 0.36, -W + 0.02), (L1 - 0.02, 0.53, W - 0.02), '#d8d1bd', 'tecido', 0.03, 0.3, tom=0)
    # Colcha esticada, dobra do lençol e a marca funda no travesseiro.

    def manta(x0, x1, y, cai, cor, folga):
        linhas_ = []
        for x in np.linspace(x0, x1, 15):
            f = 0.006 * np.sin(x * 21) + 0.004 * np.sin(x * 43 + 1)
            linhas_.append([(x, y - cai, -W - folga - f), (x, y - cai * 0.45, -W - folga + f), (x, y - 0.03, -W - folga + 0.012), (x, y, -W + 0.03)] + [(x, y + 0.004 * np.sin(z * 9 + x * 7), z) for z in np.linspace(-W + 0.15, W - 0.15, 7)] + [(x, y, W - 0.03), (x, y - 0.03, W + folga - 0.012), (x, y - cai * 0.45, W + folga - f), (x, y - cai, W + folga + f)])
        o.pano(linhas_, cor, 'tecido')
    manta(-0.28, L1 - 0.03, 0.548, 0.3, '#5f8190', 0.012)
    manta(-0.31, -0.08, 0.562, 0.24, '#e3ddcb', 0.02)
    u, w = np.linspace(-1, 1, 13), np.linspace(-1, 1, 15)
    for s in (1, -1):
        P = [[(-0.52 + 0.17 * a, 0.57 + s * 0.075 * max(0, (1 - a ** 4) * (1 - b ** 6)) ** 0.5 - (0.05 * np.exp(-((a * 1.6) ** 2 + (b * 2.2) ** 2)) if s > 0 else 0), 0.34 * b) for b in w] for a in u]
        o.pano(P, '#e9e4d4', 'tecido', olha=(0, s, 0))


# --------------------------------------------------------------------- cais


def rede(o):
    """A rede cai do colo de quem remenda, espalha no chão e sobe até o gancho da viga."""
    P, C = [], []
    for a in np.linspace(0, 1, 13):  # do colo (−X) para longe
        linha = []
        for b in np.linspace(-1, 1, 13):
            x = -0.34 + 1.35 * a
            colo = 0.52 * np.exp(-((a / 0.2) ** 2)) * np.exp(-(b * 0.9) ** 2)
            monte = 0.13 * np.exp(-((a - 0.5) / 0.22) ** 2 - (b / 0.6) ** 2) * (1 + 0.5 * np.sin(b * 9 + a * 11))
            linha.append((x + 0.05 * np.sin(b * 5), max(0.012, colo + monte + 0.02 * np.sin(a * 23 + b * 17)), (0.32 + 0.4 * a) * b + 0.05 * np.sin(a * 9)))
        P.append(linha)
    P = np.array(P)
    o.pano(P, '#a09a72', 'rede', dupla=False)
    o.pano(P * [1, 0.6, 1.04] + [0.03, 0.004, 0.02], '#7d7a5c', 'rede', dupla=False)
    # A ponta que vai ao gancho.
    a, b = P[-1, 9], np.array([0.72, 2.85, 0.02])
    Q = []
    for t in np.linspace(0, 1, 9):
        c = P[-1, 6] * (1 - t) + b * t + np.array([0.12, -0.25, 0]) * np.sin(np.pi * t)
        larg = 0.62 * (1 - t) ** 1.6 + 0.03
        Q.append([c + [0.02 * np.sin(k * 7 + t * 5), 0, larg * k] for k in np.linspace(-1, 1, 9)])
    o.pano(Q, '#a09a72', 'rede', dupla=False)
    o.tubo([b - [0, 0.12, 0], b, b + [0, 0.12, 0.01]], 0.02, CORDA, 'corda', 6)
    o.tubo([b + [0, 0.06, 0], b + [0.03, 0.1, 0], b + [0.02, 0.17, 0]], 0.007, FERRO, 'ferro', 5)
    borda = P[:, 0]
    o.tubo(borda + [0, 0.012, 0], 0.011, CORDA, 'corda', 5)
    for i in range(1, 13, 2):
        boia(o, borda[i] + [0, 0.045, -0.02], '#b9683a' if i % 4 == 1 else '#cbbf9c', 0.038)
    with o.em((0.02, 0.32, 0.12), x=70, y=30):  # agulha de remendo, com o fio
        o.bloco((-0.011, -0.09, -0.002), (0.011, 0.09, 0.002), '#c79a5a', 'madeira', 0.002)
        o.tubo([(0, 0.06, 0.004), (0.004, -0.05, 0.005), (0.05, -0.12, 0.02)], 0.002, '#d8cfae', 'corda', 4)


def corda(o):
    """A corda de Anselmo, de frente para dentro do galpão."""
    with o.em((0, 0, 0), y=180):
        rolo(o, (0, 0, 0), 0.23, 4.5, 0.023, '#b0905a', False, 0.05)
        t = np.linspace(0, 1, 15)
        # O laço que ainda guarda a forma de um peito.
        a = np.linspace(-0.4, TAU - 0.9, 22)
        o.tubo(np.stack([0.1 + 0.17 * np.sin(a), -0.83 + 0.24 * np.cos(a), 0.05 + 0.03 * np.sin(a * 2)], 1), 0.023, '#a88650', 'corda', 6)
        o.torno([(0.0, -0.05), (0.034, -0.04), (0.04, 0.0), (0.034, 0.04), (0.0, 0.05)], '#a88650', 'corda', 9, (0.04, -0.57, 0.05))
        o.tubo([(-0.1, -0.42, 0.06), (-0.13, -0.6, 0.07), (-0.12, -0.8, 0.06)], 0.023, '#b0905a', 'corda', 6)
        o.torno([(0.0, 0.002), (0.024, 0.002), (0.024, 0.0)][::1], '#e0cfa0', 'corda', 8, (-0.12, -0.801, 0.06))


def rolo_corda(o):
    def pilha(c, R, voltas, r, cor):
        k = np.linspace(0, voltas, int(voltas * 16))
        raio = R + 0.02 * np.sin(k * 9)
        with o.em(c):
            o.tubo(np.stack([np.cos(k * TAU) * raio, r + k * r * 1.65, np.sin(k * TAU) * raio], 1), r, cor, 'corda', 6)
    pilha((0.0, -0.1, 0.0), 0.26, 4, 0.022, '#7d705a')
    pilha((0.02, 0.05, 0.01), 0.23, 5, 0.022, '#c9ab70')
    pilha((-0.1, -0.1, -0.52), 0.2, 3, 0.02, '#6f6a5a')
    o.tubo([(0.25, -0.05, 0.02), (0.36, -0.085, 0.12), (0.42, -0.085, 0.3), (0.3, -0.085, 0.42)], 0.02, '#7d705a', 'corda', 6)


def _volta_do_corpo(a, b, folga, pontos=44):
    """Contorno do tronco de Helena num corte inclinado, do ombro `a` à cintura `b`, com folga."""
    g = Glb(os.path.join(EXPORTADOS, 'personagens', 'helena.glb'))
    a, b = np.array(a), np.array(b)
    u = unidade((a - b)[None])[0]
    n = unidade(np.cross(u, Z)[None])[0]
    braco = [any(k in x for k in ('arm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')) for x in g.nomes]
    cortes = []
    for no in g.j['nodes']:
        if 'mesh' not in no:
            continue
        juntas = np.array([braco[j] for j in g.j['skins'][no['skin']]['joints']])
        for p in g.j['meshes'][no['mesh']]['primitives']:
            at = p['attributes']
            v, f = g.acessor(at['POSITION']), g.acessor(p['indices']).astype(int).reshape(-1, 3)
            no_braco = (juntas[g.acessor(at['JOINTS_0']).astype(int)] * g.acessor(at['WEIGHTS_0'])).sum(1)
            t = v[f[(no_braco[f] < 0.35).all(1)]] - (a + b) / 2
            for desvio in (-0.045, -0.015, 0.015, 0.045):
                k = t @ n - desvio
                for i, j in ((0, 1), (1, 2), (2, 0)):
                    m = k[:, i] * k[:, j] < 0
                    w = (k[m, i] / (k[m, i] - k[m, j]))[:, None]
                    cortes.append(t[m, i] * (1 - w) + t[m, j] * w)
    q = np.concatenate(cortes)
    q = np.stack([np.maximum(q @ u, -np.linalg.norm(a - b) / 2 - 0.02), q @ Z], 1)
    # Distância do centro à borda do casco convexo, direção por direção.
    ang = np.linspace(0, TAU, 181)[:-1]
    apoio = (q @ np.stack([np.cos(ang), np.sin(ang)])).max(0) + folga
    volta = np.linspace(0, TAU, pontos + 1)[:-1]
    dif = np.cos(volta[:, None] - ang[None])
    raio = np.where(dif > 0.05, apoio / np.maximum(dif, 0.05), 9).min(1)
    return (a + b) / 2, u, n, volta, raio


def corda_no_ombro(o):
    """A corda enrolada a tiracolo, no espaço do corpo de Helena: do ombro esquerdo à cintura."""
    r = 0.0155
    c, u, n, volta, raio = _volta_do_corpo((0.085, 1.36, 0.0), (-0.17, 0.93, 0.0), r)
    frente = np.array(Z, float)
    ponto = lambda a, k, d: c + (u * np.cos(a) + frente * np.sin(a)) * k + n * d
    for i, (d, fora) in enumerate([(-0.047, 0), (-0.016, 0.001), (0.016, 0), (0.047, 0.002), (-0.031, 0.026), (0.001, 0.027), (0.032, 0.026)]):
        # Embaixo o peso abre as voltas e as afasta do corpo.
        cai = np.clip(-np.cos(volta), 0, 1) ** 2
        solto = fora + cai * (0.012 + 0.012 * (i % 3)) + 0.003 * np.sin(volta * 3 + i * 2.1)
        lado = d * (1 + 0.35 * cai) + 0.004 * np.sin(volta * 2 + i * 1.7)
        P = [ponto(a, k + s, e) for a, k, s, e in zip(volta, raio, solto, lado)]
        o.tubo(P, r, misto('#c4a268', '#a8864e', (i * 0.37) % 1), 'corda', 6, fechado=True)
    # A ponta dá três voltas no feixe, na altura do peito, e sobra.
    a = 1.9
    k = np.interp(a, volta, raio) + 0.012
    meio, fora = ponto(a, k, 0), u * np.cos(a) + frente * np.sin(a)
    ao_longo = np.cross(fora, n)
    laco = [meio + n * 0.074 * np.cos(t) + fora * 0.036 * np.sin(t) + ao_longo * (t / TAU * 0.03 - 0.045) for t in np.linspace(0, TAU * 3.3, 46)]
    fim = laco[-1]
    o.tubo(laco + [fim + [-0.01, -0.05, 0.02], fim + [-0.012, -0.12, 0.018], fim + [-0.004, -0.17, 0.012]], r * 0.92, '#cdb07a', 'corda', 6)


def corda_esticada(o):
    """Da ponta do píer para dentro d'água: a mesma corda, em uso."""
    t = np.linspace(0, 1, 22)
    P = np.stack([0.8 + 0.8 * t + 0.1 * np.sin(t * 9) * (1 - t), 0.2 - 2.0 * t ** 1.2 - 0.25 * np.sin(np.pi * t), -0.2 + 8.2 * t], 1)
    volta = [(0.8 + 0.11 * np.cos(a), -0.05 + a * 0.012, -0.2 + 0.11 * np.sin(a)) for a in np.linspace(0, TAU * 2.6, 30)]
    o.tubo(volta + P[1:].tolist(), 0.023, '#b0905a', 'corda', 6)


def carta(o):
    with o.em((0, -0.0185, 0)):
        L, W = 0.33, 0.22
        P = [[(x, 0.0012 + 0.006 * max(0, abs(x) / L - 0.86) * 6 + 0.0015 * np.sin(x * 14 + z * 9), z) for x in np.linspace(-L, L, 13)] for z in np.linspace(-W, W, 7)]
        o.pano(P, '#ddd0a6', 'papel', olha=Y)
        # Costa em ocre, profundidades em azul, rosa dos ventos.
        costa = [(-L + 0.02, -W + 0.02), (-0.2, -W + 0.09), (-0.12, -0.1), (0.0, -0.135), (0.1, -0.09), (0.2, -0.12), (L - 0.02, -0.07)]
        topo = [(x, -W + 0.015) for x, _ in costa]
        o.pano([[(x, 0.0034, z) for x, z in topo], [(x, 0.0034, z) for x, z in costa]], '#b99a62', 'papel', olha=Y)
        for k, c in ((0.03, '#8fb0ac'), (0.075, '#a9c0b4'), (0.13, '#bccab4')):
            o.pano([[(x, 0.0036, z + k + 0.012 * np.sin(x * 20 + k * 50)) for x, z in costa], [(x, 0.0036, z + k + 0.004 + 0.012 * np.sin(x * 20 + k * 50)) for x, z in costa]], misto(c, '#4f7a86', 0.5), 'papel', olha=Y)
        for a in range(8):
            with o.em((0.24, 0.0038, 0.13), y=a * 45):
                l = 0.045 if a % 2 == 0 else 0.025
                v = np.array([(-0.005, 0, 0), (0.005, 0, 0), (0, 0, l)])
                n = np.tile([0, 1.0, 0], (3, 1))
                o.por(v, _virada(v, np.array([[0, 1, 2]]), n), '#8a4a38', 'papel', v[:, [0, 2]], n)
        # A pedra, a boia, e o traço a lápis que passa entre as duas.
        o.torno([(0.0, 0.0008), (0.011, 0.0008)][::-1], '#3a3f42', 'papel', 9, (-0.1, 0.0036, 0.06))
        o.torno([(0.006, 0.0008), (0.009, 0.0008)][::-1], '#a8402f', 'papel', 12, (0.03, 0.0036, 0.045))
        t = np.linspace(0, 1, 13)
        o.tubo(np.stack([-0.05 + 0.03 * np.sin(t * 3), 0 * t + 0.0042, -0.09 + 0.27 * t], 1), 0.0011, '#33333a', 'papel', 3)
        o.texto('só aqui', (0.035, 0.0042, 0.1), 0.028, '#33333a', x=-90, esp=0.0002)
        for x in (-L + 0.015, L - 0.015):
            for z in (-W + 0.015, W - 0.015):
                o.torno([(0.0, 0.012), (0.006, 0.011), (0.006, 0.009), (0.0015, 0.009), (0.0015, 0.0)][::-1], '#6d6a62', 'ferro', 7, (x, 0.001, z))
        with o.em((0.12, 0.0075, -0.03), y=64):
            o.tubo([(0, 0, -0.08), (0, 0, 0.07), (0, 0, 0.085)], [0.0035, 0.0035, 0.0006], '#c79a3a', 'pintura', 6)


def radio(o):
    c = '#4a5458'
    with o.em((0, -0.02, 0)):
        o.bloco((-0.18, 0.012, -0.1), (0.18, 0.175, 0.095), c, 'esmalte', 0.012, tom=0)
        o.bloco((-0.17, 0.022, 0.093), (0.17, 0.165, 0.101), '#2e3538', 'esmalte', 0.004, tom=0)
        for i in range(6):  # alto-falante
            o.bloco((-0.155, 0.04 + i * 0.018, 0.1), (-0.06, 0.047 + i * 0.018, 0.1035), '#1c2022', 'borracha', 0.001)
        o.bloco((-0.045, 0.1, 0.1), (0.06, 0.152, 0.1035), '#20262a', 'vidro_escuro', 0.002, tom=0)
        for x, r in ((0.115, 0.024), (-0.02, 0.013), (0.03, 0.013)):
            y = 0.075 if x > 0.1 else 0.062
            o.torno([(r, 0.0), (r * 0.92, 0.022), (0.0, 0.024)], '#191c1e', 'borracha', 14, (x, y, 0.101), 'z')
        with o.em((0.115, 0.082, 0.126), z=28):  # a fita no botão do canal
            o.bloco((-0.045, -0.009, -0.001), (0.045, 0.009, 0.001), '#cfc39a', 'papel', 0.0005)
        for x in (-0.14, 0.14):
            o.bloco((x - 0.02, 0, -0.08), (x + 0.02, 0.014, 0.08), '#191c1e', 'borracha', 0.004)
        o.tubo([(0.15, 0.17, -0.06), (0.16, 0.62, -0.07)], [0.005, 0.002], '#9aa3a2', 'metal', 6)
        # Microfone no gancho e o fio enrolado.
        o.bloco((0.19, 0.05, 0.02), (0.235, 0.15, 0.075), '#22272a', 'borracha', 0.01, tom=0)
        for i in range(4):
            o.bloco((0.197, 0.115 + i * 0.007, 0.0745), (0.228, 0.118 + i * 0.007, 0.077), '#0f1112', 'borracha', 0.0005)
        k = np.linspace(0, 1, 74)
        eixo = np.stack([0.21 - 0.12 * k, 0.05 - 0.036 * np.sin(np.pi * np.minimum(1, k * 1.3)), 0.06 + 0.075 * np.sin(np.pi * k)], 1)
        o.tubo(eixo + np.stack([0 * k, np.sin(k * 80) * 0.007, np.cos(k * 80) * 0.007], 1), 0.0024, '#17191a', 'borracha', 4)
        with o.solta('aceso'):
            o.bloco((-0.04, 0.104, 0.1035), (0.055, 0.148, 0.1045), '#8a4a18', 'lampada', 0.0002, tom=0)
            o.torno([(0.0, 0.004), (0.004, 0.0)][::-1], '#ff8a4a', 'lampada', 8, (0.08, 0.135, 0.101), 'z')


def holofote(o):
    o.torno([(0.0, 0.05), (0.16, 0.045), (0.19, 0.02), (0.19, 0.0)][::-1], FERRO, 'ferro', 18)
    o.tubo([(0, 0.03, 0), (0, 1.04, 0)], [0.05, 0.042], '#5d5048', 'ferro', 10)
    o.tubo([(-0.24, 1.3, 0), (-0.24, 1.12, 0), (-0.12, 1.03, 0), (0.12, 1.03, 0), (0.24, 1.12, 0), (0.24, 1.3, 0)], 0.018, '#6b5a4c', 'ferro', 7)
    with o.em((0, 1.3, 0), x=7):
        o.torno([(0.0, -0.2), (0.09, -0.19), (0.16, -0.11), (0.2, 0.02), (0.21, 0.1), (0.225, 0.105), (0.225, 0.135), (0.205, 0.135), (0.2, 0.11)], '#7a6a5a', 'ferro', 24, eixo='z')
        o.torno([(0.2, 0.108), (0.0, 0.108)], '#6d7a7c', 'vidro_escuro', 24, eixo='z')
        for a in range(4):
            with o.em((0, 0, 0.14), z=a * 45):
                o.bloco((-0.21, -0.004, 0), (0.21, 0.004, 0.006), FERRO, 'ferro', 0.001)
        for i in range(4):
            o.torno([(0.105 + i * 0.03, -0.168 + i * 0.034), (0.125 + i * 0.03, -0.163 + i * 0.034), (0.112 + i * 0.03, -0.148 + i * 0.034)], '#5d5048', 'ferro', 20, eixo='z')
        o.tubo([(0.2, 0, -0.02), (0.31, 0, -0.02), (0.31, -0.11, -0.02), (0.36, -0.11, -0.02)], 0.011, '#8d9296', 'metal', 6)
        o.cilindro((0.35, -0.11, -0.02), (0.42, -0.11, -0.02), 0.017, '#7d5838', 'madeira', 8)
        with o.solta('aceso'):
            o.torno([(0.196, 0.112), (0.0, 0.112)], '#fff3d6', 'lampada', 24, eixo='z')
    with o.em((0.26, 0, -0.22), y=18):  # bateria
        o.bloco((-0.12, 0, -0.08), (0.12, 0.19, 0.08), '#33403f', 'borracha', 0.01, tom=0)
        for x, c in ((-0.07, '#a8402f'), (0.07, '#22272a')):
            o.cilindro((x, 0.19, 0), (x, 0.215, 0), 0.014, '#9aa3a2', 'metal', 8)
            o.tubo([(x, 0.21, 0), (x * 0.6, 0.27, 0.06), (-0.2, 0.14, 0.16), (-0.25, 0.55, 0.2)], 0.006, c, 'borracha', 5)


def barco(o):
    """Boa Hora: casco azul e branco, casaria pequena e aberta, proa para +Z."""
    azul, branco = '#3f7486', '#ded8c4'
    zs = np.array([-3.2, -2.6, -1.6, -0.5, 0.6, 1.5, 2.2, 2.75, 3.12, 3.3])
    boca = np.array([0.86, 0.98, 1.07, 1.1, 1.07, 0.96, 0.76, 0.5, 0.22, 0.02])
    borda = np.array([1.02, 0.98, 0.95, 0.95, 1.0, 1.1, 1.24, 1.38, 1.5, 1.58])
    quilha = np.array([-0.3, -0.38, -0.42, -0.42, -0.4, -0.34, -0.2, 0.05, 0.5, 1.0])
    # Seções do casco: quilha, bojo, linha d'água, faixa, borda.
    t = np.array([0, 0.18, 0.42, 0.62, 0.72, 0.74, 0.88, 1.0])
    abre = np.array([0.0, 0.62, 0.86, 0.93, 0.955, 0.957, 0.985, 1.0])
    cores = ['#7d3a30', '#7d3a30', '#7d3a30', azul, azul, branco, branco, branco]

    def ponto(i, k, s):
        y = quilha[i] + (borda[i] - quilha[i]) * t[k]
        return np.array([s * boca[i] * abre[k] ** (1 + 0.5 * max(0, zs[i]) / 3.3), y, zs[i] + 0.16 * t[k] * (i == len(zs) - 1)])
    for s in (-1, 1):
        G = np.array([[ponto(i, k, s) for i in range(len(zs))] for k in range(len(t))])
        k = np.arange(G.shape[0] * G.shape[1]).reshape(G.shape[:2])
        v = G.reshape(-1, 3)
        f = _quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])
        n = normais(v, f)
        if (n[:, 0] * s).mean() < 0:
            f, n = f[:, ::-1], -n
        uv = np.stack([v[:, 2], v[:, 1]], 1)
        # Cada faixa de tinta é uma peça: a borda entre as cores fica limpa.
        for a in range(len(t) - 1):
            c = [('#7d3a30', 2), (azul, 4), (branco, 7)]
            cor = next(x for x, ate in c if a < ate)
            m = np.isin(f // len(zs), [a, a + 1]).all(1)
            o.por(v, f[m], cor, 'pintura', uv, n, 0.09)
        dentro = v * [0.95, 1, 0.985]
        m = (f // len(zs) >= 3).all(1)
        o.por(dentro, f[m][:, ::-1], '#b9b39c', 'pintura', uv, -n, 0.08)
        o.tubo(G[-1] + [0, 0.02, 0], 0.045, '#8a6a48', 'madeira', 7)
        o.tubo(G[4] * [1.012, 1, 1], 0.022, '#c9a440', 'pintura', 5)
    P = np.array([[ponto(0, k, s) for k in range(len(t))] for s in (-1, 1)])
    o.pano(P, azul, 'pintura', olha=(0, 0, -1))
    o.pano(P[:, 3:] + [0, 0, 0.05], '#b9b39c', 'pintura', olha=Z)
    o.tubo([ponto(9, k, 1) * [0, 1, 1] + [0, 0, 0.03] for k in range(len(t))], 0.05, '#8a6a48', 'madeira', 6)
    # O remendo comprido a estibordo (−X), pintado por cima.
    def costado(z, y):
        i = np.interp(z, zs, np.arange(len(zs)))
        a = int(min(i, len(zs) - 2))
        w = i - a
        k = lambda j: np.interp(y, [ponto(j, q, 1)[1] for q in range(len(t))], [ponto(j, q, 1)[0] for q in range(len(t))])
        return -(k(a) * (1 - w) + k(a + 1) * w)
    for r in range(3):
        for z0, z1 in ((-1.55 + r * 0.16, -0.35 + r * 0.05), (-0.33 + r * 0.05, 0.95 - r * 0.12)):
            y0 = 0.02 + r * 0.135
            P = [[(costado(z, y) - 0.022, y, z) for z in np.linspace(z0, z1, 6)] for y in (y0, y0 + 0.128)]
            o.pano(P, misto('#5c92a0', azul, o.g.uniform(0, 0.6)), 'pintura', olha=(-1, 0, 0))
            for z in np.linspace(z0 + 0.05, z1 - 0.05, 5):
                for y in (y0 + 0.03, y0 + 0.1):
                    o.torno([(0.0, 0.0), (0.011, 0.004), (0.011, 0.008)][::-1], '#8a5a3c', 'ferro', 5, (costado(z, y) - 0.026, y, z), 'x')
    # Convés de tábuas.
    for i in range(12):
        x0 = -0.96 + i * 0.16
        meio = abs(x0 + 0.08)
        z1 = 3.0 - 1.9 * max(0, meio) ** 2.4 * 1.15
        o.bloco((x0 + 0.004, 0.72, -3.12), (x0 + 0.156, 0.76, z1), '#9a7f5c', bisel=0.005, seg=0.8, tom=0.12)
    # Nome na proa, dos dois lados.
    for s in (-1, 1):
        a, b = np.array([ponto(5, 6, s), ponto(7, 6, s)])
        d = unidade(b - a) * -s
        with o.eixos((a + b) / 2 + np.array([s * 0.045, 0.015, 0]), d, unidade(np.array([s * 0.12, 1.0, 0]))):
            o.texto('BOA HORA', (0, 0, 0.02), 0.2, '#33525e', 'pintura', esp=0.004)
    # Casaria aberta: meia parede, quatro montantes, teto.
    y0, y1, y2 = 0.76, 1.5, 2.62
    z0, z1, w = -0.45, 1.05, 0.62
    for a, b in (((-w, z1 - 0.04), (w, z1)), ((-w, z0), (-w + 0.04, z1)), ((w - 0.04, z0), (w, z1)), ((-w, z0), (-0.28, z0 + 0.04)), ((0.28, z0), (w, z0 + 0.04))):
        o.bloco((a[0], y0, a[1]), (b[0], y1, b[1]), branco, 'pintura', 0.008, 0.4)
        o.bloco((a[0] - 0.012, y1, a[1] - 0.012), (b[0] + 0.012, y1 + 0.035, b[1] + 0.012), azul, 'pintura', 0.008, 0.6)
    for x in (-w + 0.03, w - 0.03):
        for z in (z0 + 0.03, z1 - 0.03):
            o.bloco((x - 0.035, y1, z - 0.035), (x + 0.035, y2, z + 0.035), branco, 'pintura', 0.008)
    o.bloco((-0.022, y1, z1 - 0.045), (0.022, y2, z1 - 0.005), branco, 'pintura', 0.006)
    for x0, x1 in ((-w + 0.07, -0.025), (0.025, w - 0.07)):
        o.pano([[(x0, y1 + 0.03, z1 - 0.025), (x1, y1 + 0.03, z1 - 0.025)], [(x0, y2 - 0.02, z1 - 0.025), (x1, y2 - 0.02, z1 - 0.025)]], '#b4cccc', 'vidro', dupla=False)
    o.bloco((-w - 0.14, y2, z0 - 0.2), (w + 0.14, y2 + 0.07, z1 + 0.24), '#a8493c', 'pintura', 0.02, 0.5)
    # Leme, painel, bússola.
    o.bloco((-0.5, 1.28, z1 - 0.26), (0.5, 1.36, z1 - 0.04), '#8a6240', bisel=0.01)
    with o.em((0, 1.36, z1 - 0.32), x=-14):
        o.torno([(0.15 + 0.012 * np.cos(a), 0.012 * np.sin(a)) for a in np.linspace(0, TAU, 7)], '#8a6240', 'madeira', 18, eixo='z', quina=80)
        for k in range(3):
            with o.em((0, 0, 0), z=k * 60):
                o.tubo([(-0.2, 0, 0), (0.2, 0, 0)], 0.008, '#8a6240', 'madeira', 6)
    # Mastro, com a lâmpada; antena; turcos de rede; guincho; caixas; cabos.
    o.tubo([(0, y2, -0.1), (0, 4.0, -0.16)], [0.045, 0.028], '#8a6a48', 'madeira', 8)
    o.tubo([(0, 3.5, -0.14), (0, 2.9, -2.0), (0, 1.0, -3.15)], 0.008, '#33393b', 'corda', 4)
    o.tubo([(0, 3.7, -0.15), (0, 2.6, 1.9), (0, 1.62, 3.25)], 0.008, '#33393b', 'corda', 4)
    o.torno([(0.04, 0.0), (0.04, 0.02), (0.02, 0.15), (0.0, 0.16)], FERRO, 'ferro', 10, (0, 4.05, -0.16))
    with o.solta('lampada_do_mastro'):
        o.torno([(0.0, 0.0), (0.035, 0.01), (0.035, 0.09), (0.0, 0.1)], '#d8cfae', 'lampada', 10, (0, 3.96, -0.16))
    o.tubo([(0.45, y2, 0.3), (0.47, 4.3, 0.26)], [0.008, 0.003], '#9aa3a2', 'metal', 5)
    for s in (-1, 1):
        o.tubo([(s * 0.8, 0.8, -2.7), (s * 0.8, 1.75, -2.72), (s * 0.55, 2.0, -2.75), (0, 2.08, -2.76)], 0.028, FERRO, 'ferro', 7)
        o.tubo([ponto(j, 7, s) * [0.96, 1, 1] + [0, h, 0] for j, h in ((5, 0.03), (6, 0.38), (7, 0.42), (8, 0.42), (9, 0.4))], 0.016, '#9aa3a2', 'metal', 6)
    with o.em((0, 0.76, -1.75)):
        for x in (-0.3, 0.3):
            o.bloco((x - 0.03, 0, -0.14), (x + 0.03, 0.42, 0.14), '#4a6a72', 'ferro', 0.01)
        o.torno([(0.16, -0.26), (0.17, -0.24), (0.09, -0.22), (0.09, 0.22), (0.17, 0.24), (0.16, 0.26)], '#5d686d', 'ferro', 14, (0, 0.3, 0), 'x')
        o.torno([(0.1 + 0.014 * abs(np.sin(k * 2.2)), k * 0.018 - 0.2) for k in range(23)], CORDA, 'corda', 12, (0, 0.3, 0), 'x', quina=80)
    caixote(o, (0.45, 0.76, -1.2), (0.92, 1.05, -0.62), '#8d7a52')
    caixote(o, (-0.9, 0.76, -1.35), (-0.45, 1.05, -0.8), '#6f8a86')
    P = [[(np.cos(a) * r * (1 + 0.15 * np.sin(a * 5)), 0.77 + h * (1 + 0.1 * np.sin(a * 3)), -2.6 + np.sin(a) * r * 0.7) for a in np.linspace(0, TAU, 17)] for r, h in ((0.55, 0.0), (0.48, 0.14), (0.28, 0.24), (0.01, 0.27))]
    o.pano(P, '#8f8a68', 'tecido', olha=Y)
    o.pano(np.array(P) * [1.03, 1.02, 1.0], '#6f6b50', 'rede', dupla=False)
    for i in range(5):
        boia(o, (0.4 * np.cos(i * 1.3), 0.98, -2.6 + 0.28 * np.sin(i * 1.3)), '#b9683a' if i % 2 else '#cbbf9c', 0.05)
    with o.em((0.65, 1.12, z0 - 0.03), y=180):
        o.torno([(0.2 + 0.045 * np.cos(a), 0.04 + 0.04 * np.sin(a)) for a in np.linspace(0, TAU, 9)], '#c65a38', 'pintura', 20, eixo='z', quina=80)
    for z in (-1.9, 0.3):
        for s in (-1, 1):
            x = np.interp(z, zs, boca)
            with o.em((s * (x + 0.1), 0.5, z), z=90):
                pneu(o)
            o.tubo([(s * (x + 0.12), 0.82, z), (s * (x + 0.02), 1.0, z)], 0.012, CORDA, 'corda', 5)


# -------------------------------------------------------------------- farol


def latas(o):
    for x, y, z, g, c in ((0, 0, 0, 8, '#6f7f5b'), (0.3, 0, 0.05, -6, '#66755a'), (0.14, 0.372, 0.02, 14, '#8a4538')):
        with o.em((x, y, z), y=g):
            o.bloco((-0.125, 0, -0.125), (0.125, 0.345, 0.125), c, 'ferro', 0.014, 0.18, tom=0)
            for h in (0.02, 0.325):
                o.bloco((-0.129, h, -0.129), (0.129, h + 0.012, 0.129), misto(c, '#30332c', 0.3), 'ferro', 0.005, tom=0)
            o.tubo([(-0.06, 0.34, 0), (-0.055, 0.372, 0), (0.055, 0.372, 0), (0.06, 0.34, 0)], 0.007, FERRO, 'ferro', 6)
            o.torno([(0.022, 0.0), (0.022, 0.018), (0.0, 0.02)], LATAO, 'latao', 12, (0.085, 0.343, 0.085))
            for a in (0, 90, 180, 270):
                with o.em((0, 0, 0), y=a):
                    o.bloco((-0.085, 0.1, 0.1255), (0.085, 0.26, 0.127), '#d2c59a', 'papel', 0.0005, tom=0)
                    if a % 180 == 0:
                        o.texto('QUEROSENE', (0, 0.215, 0.128), 0.026, '#5a2f28', esp=0.0004)
                        o.texto('20 L', (0, 0.15, 0.128), 0.045, '#5a2f28', esp=0.0004)


def bone(o):
    """Pendurado pela tira, com a copa para fora da parede."""
    with o.em((0.03, -0.06, 0.02), y=59):
        with o.em((0, 0, 0), x=62):
            copa = [[(np.cos(a) * r * 0.094, h, np.sin(a) * r * 0.108) for a in np.linspace(0, TAU, 25)] for r, h in ((1, 0.0), (1.03, 0.04), (0.92, 0.082), (0.6, 0.108), (0.01, 0.114))]
            o.pano(copa, '#3f5f7d', 'tecido', olha=Y)
            o.pano(np.array(copa) * 0.96, '#8a7a5c', 'tecido', olha=(0, -1, 0))
            o.torno([(0.0, 0.006), (0.011, 0.003), (0.009, 0.0)], '#2f4860', 'tecido', 9, (0, 0.113, 0))
            aba = [[(np.sin(a) * (0.092 + 0.012 * k), 0.004 - 0.022 * k * k + 0.012 * np.cos(a) * k, np.cos(a) * 0.105 + 0.075 * k * max(0, np.cos(a)) ** 0.6) for a in np.linspace(-1.2, 1.2, 13)] for k in np.linspace(0, 1, 5)]
            o.pano(aba, '#2f4860', 'tecido')
            for a in np.linspace(0, TAU, 7)[:-1]:
                o.tubo([(np.cos(a) * r * 0.095, h + 0.0015, np.sin(a) * r * 0.109) for r, h in ((1.03, 0.04), (0.92, 0.082), (0.6, 0.108), (0.05, 0.1145))], 0.0014, '#2f4860', 'corda', 3)


def marcas(o):
    """Alturas de H e de I, ano a ano, riscadas na chapa curva da lanterna."""
    with o.em((-0.136, 0, 0.136), y=-45):
        g = np.random.default_rng(8)
        for x, letra, dia, n, topo in ((-0.17, 'H', '22/8', 8, 0.32), (0.13, 'I', '5/11', 8, 0.02)):
            for i in range(n):
                y = topo - (n - 1 - i) * 0.083 + g.uniform(-0.008, 0.008)
                with o.em((x, y, 0), z=g.uniform(-2, 2)):
                    o.bloco((-0.06, -0.0025, 0), (0.05, 0.0025, 0.0015), '#2c2c30', 'papel', 0.0004)
                    o.texto(letra, (-0.082, 0.0, 0.001), 0.038, '#2c2c30', esp=0.0004)
                    o.texto(dia, (0.088, 0.0, 0.001), 0.024, '#44444a', esp=0.0004)


def lente(o):
    """Lente de Fresnel: anéis de prisma em volta do bojo, em armação de latão."""
    o.torno([(0.0, 0.0), (0.5, 0.0), (0.48, 0.04), (0.4, 0.08), (0.37, 0.4), (0.44, 0.46), (0.44, 0.5), (0.0, 0.5)], '#5d6a66', 'ferro', 28)
    # Trilho de bronze: limpo do lado do mar (+Z), com crosta do lado da terra.
    for k in range(28):
        a0, a1 = k / 28 * TAU, (k + 1) / 28 * TAU
        mar = (np.sin((a0 + a1) / 2) + 1) / 2
        o.setor(0.46, 0.64, 0.5, 0.56, a0, a1, 1, misto('#6f7d62', '#c79a4a', degrau(0.35, 0.65, mar)), 'latao', faces=('topo', 'fora', 'dentro', 'fundo'))
    for k in range(6):
        a = k / 6 * TAU
        o.torno([(0.0, -0.03), (0.035, -0.03), (0.035, 0.03), (0.0, 0.03)], '#9aa3a2', 'metal', 10, (np.cos(a) * 0.55, 0.585, np.sin(a) * 0.55), 'x')
    o.torno([(0.46, 0.62), (0.62, 0.62), (0.62, 0.67), (0.46, 0.67)], LATAO, 'latao', 32)
    raio = lambda y: 0.54 - 0.5 * abs((y - 1.32) / 1.1) ** 2.6
    for i in range(15):  # prismas
        y = 0.71 + i * 0.087
        r = raio(y)
        bojo = 0.045 if 5 <= i <= 9 else 0.075
        dobra = np.sign(1.32 - y) * 0.022
        o.torno([(r - 0.06, y - 0.036), (r + bojo - 0.03, y - 0.03 + dobra), (r + bojo, y + dobra), (r + bojo - 0.03, y + 0.03 + dobra), (r - 0.06, y + 0.036), (r - 0.06, y - 0.036)], '#b5d8d0', 'cristal', 30, quina=20)
    for k in range(8):  # costelas
        a = (k + 0.5) / 8 * TAU
        P = [(np.cos(a) * (raio(y) + 0.07), y, np.sin(a) * (raio(y) + 0.07)) for y in np.linspace(0.66, 2.02, 12)]
        o.tubo(P, 0.016, LATAO, 'latao', 6)
    o.torno([(0.4, 2.0), (0.42, 2.03), (0.26, 2.1), (0.12, 2.13), (0.07, 2.2), (0.0, 2.22)], LATAO, 'latao', 28)
    o.torno([(0.0, 0.5), (0.1, 0.5), (0.05, 0.6), (0.04, 1.05), (0.11, 1.08), (0.11, 1.16), (0.0, 1.17)], '#8f6d2f', 'latao', 16)
    o.torno([(0.06, 1.17), (0.075, 1.25), (0.06, 1.42), (0.045, 1.5)], '#e8efe8', 'cristal', 14)
    with o.solta('aceso'):
        o.torno([(0.0, 1.16), (0.045, 1.2), (0.05, 1.3), (0.03, 1.42), (0.0, 1.52)], '#ffe9b8', 'lampada', 14)


def fosforos(o):
    with o.em((0, -0.005, 0)):
        o.torno([(0.0, 0.0), (0.04, 0.0), (0.066, 0.011), (0.069, 0.013), (0.04, 0.005), (0.0, 0.005)], LOUCA, 'louca', 20)
        for i in range(7):
            with o.em((0.02 * np.cos(i * 2.4), 0.009 + 0.002 * (i % 3), 0.02 * np.sin(i * 2.4)), y=i * 53, z=4):
                o.bloco((-0.018, -0.001, -0.001), (0.01, 0.001, 0.001), '#d2b584', 'madeira', 0.0003)
                o.bloco((0.01, -0.0013, -0.0013), (0.018, 0.0013, 0.0013), '#1f1c1a', 'borracha', 0.0003)
        with o.em((0.03, 0.006, 0.052), y=24):
            o.bloco((-0.027, 0, -0.019), (0.027, 0.014, 0.019), '#a8453a', 'papel', 0.001)
            o.bloco((-0.0272, 0.002, -0.0192), (0.0272, 0.012, -0.0185), '#5a4a3c', 'papel', 0.0002)
            o.bloco((-0.018, 0.014, -0.012), (0.018, 0.0143, 0.012), '#d9c79a', 'papel', 0.0001)


OBJETOS = {
    'mala': mala, 'xicaras': xicaras, 'xicaras_quebradas': xicaras_quebradas, 'louca': louca, 'lata': lata, 'lata_aberta': lata_aberta,
    'chave': chave, 'porta': porta, 'porta_aberta': porta_aberta, 'porta_arrombada': porta_arrombada, 'contrato': contrato,
    'cortina': lambda o: _cortina(o, 0.24), 'cortina_fechada': lambda o: _cortina(o, 0.75), 'vela': vela, 'celular': celular, 'pagina': pagina,
    'lampiao': lampiao, 'lampiao_quebrado': lampiao_quebrado, 'diario': diario, 'diario_aberto': diario_aberto, 'cama': cama, 'rede': rede,
    'corda': corda, 'rolo_corda': rolo_corda, 'corda_no_ombro': corda_no_ombro, 'corda_esticada': corda_esticada, 'carta': carta, 'radio': radio, 'cabeco': cabeco,
    'holofote': holofote, 'barco': barco, 'latas': latas, 'bone': bone, 'marcas': marcas, 'lente': lente, 'fosforos': fosforos,
}


def objeto(nome):
    o = Obra(sum(map(ord, nome)))
    OBJETOS[nome](o)
    return o, None
