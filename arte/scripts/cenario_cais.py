"""O cais: galpão de tábuas, pátio de pedra e o píer."""
import numpy as np

from cenario_casa import X, Y, Z, lampada, misto_v
from oficina import TAU, Obra, degrau, misto, nuvem, rgb

TABUA, VIGA, ZINCO, FERRO, CORDA = '#83725c', '#5a4636', '#8b918d', '#39444a', '#a88c5c'


def parede(o, a, b, y0, y1, cor, buracos=(), topo=None):
    """Tábuas em pé de `a` a `b` (x, z). O lado visível é o de Y × (b − a)."""
    a, b = np.array([a[0], y0, a[1]], float), np.array([b[0], y0, b[1]], float)
    L = np.linalg.norm(b - a)
    with o.eixos(a, Y, b - a):
        v = 0.0
        while v < L - 0.01:
            d = min(o.g.uniform(0.15, 0.24), L - v)
            alto = (topo(a + (b - a) * (v + d / 2) / L) if topo else y1) - y0
            trechos = [(0.0, alto)]
            for u0, u1, v0, v1 in buracos:
                if v + d > v0 + 0.02 and v < v1 - 0.02:
                    trechos = [t for p, q in trechos for t in ((p, min(q, u0)), (max(p, u1), q)) if t[1] - t[0] > 0.02]
            c = misto(cor, '#6d6f68', o.g.uniform(0, 0.6))
            for p, q in trechos:
                o.tabua(p, q, v + 0.004, v + d - 0.004, o.g.uniform(-0.008, 0.008), c, seg=0.6, tom=0.12)
            v += d


def rolo(o, p, R=0.24, voltas=5, r=0.017, cor=CORDA, prego=True, desce=0.12, n=14):
    """Corda enrolada e pendurada num prego, de frente para +Z."""
    with o.em(p):
        P = []
        for i in range(int(voltas * n)):
            a = i / n * TAU
            k = i / n
            P.append((np.sin(a) * (R + 0.012 * np.sin(k * 5)), np.cos(a) * R * 1.12 - R - 0.02 * np.cos(k * 3), 0.03 + 0.018 * k + 0.012 * np.sin(k * 7)))
        P.append((R * 0.7, -R * 2 - desce, 0.05))
        o.tubo(P, r, cor, 'corda', 5)
        if prego:
            o.tubo([(0, 0.05, -0.02), (0, 0.035, 0.14)], 0.009, FERRO, 'ferro', 5)


def boia(o, p, cor, r=0.09):
    with o.em(p):
        o.torno([(0.0, -r * 1.4), (r * 0.7, -r * 1.2), (r, -r * 0.6), (r, r * 0.6), (r * 0.7, r * 1.2), (0.0, r * 1.4)], cor, 'pintura', 10)


def rede_pendurada(o, a, b, y, queda, cor='#7d7a5c', boias=True):
    """Rede em ondas entre dois pontos (x, z), pendurada pela borda de cima."""
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    fora = np.array([-(b - a)[1], (b - a)[0]]) / L
    P = []
    for k in np.linspace(0, 1, 6):
        linha = []
        for u in np.linspace(0, 1, 15):
            q = a + (b - a) * u + fora * (0.05 + 0.05 * np.sin(u * 17 + k * 2) * (0.4 + k))
            solta = 0.22 * np.abs(np.sin(u * np.pi * 3)) * -1
            linha.append((q[0], y + solta * (1 - k * 0.4) - queda * k * (0.85 + 0.15 * np.sin(u * 8)), q[1]))
        P.append(linha)
    o.pano(P, cor, 'rede', dupla=False)
    o.tubo(P[0], 0.012, CORDA, 'corda', 5)
    if boias:
        for i in (2, 5, 9, 12):
            boia(o, P[0][i], '#b9683a' if i % 2 else '#d0c5a4', 0.05)


def caixote(o, a, b, cor='#8a7048'):
    a, b = np.array(a, float), np.array(b, float)
    h = (b - a)[1]
    n = max(3, int(h / 0.16))
    for i in range(n):
        y0 = a[1] + h * i / n + 0.008
        y1 = a[1] + h * (i + 1) / n - 0.008
        for p, q in (((a[0], y0, b[2] - 0.018), (b[0], y1, b[2])), ((a[0], y0, a[2]), (b[0], y1, a[2] + 0.018)), ((a[0], y0, a[2]), (a[0] + 0.018, y1, b[2])), ((b[0] - 0.018, y0, a[2]), (b[0], y1, b[2]))):
            o.bloco(p, q, cor, bisel=0.004, tom=0.13)
    for x in (a[0], b[0]):
        for z in (a[2], b[2]):
            s, t = np.sign(x - (a + b)[0] / 2), np.sign(z - (a + b)[2] / 2)
            o.bloco((x - s * 0.05, a[1], z - t * 0.05), (x + s * 0.015, b[1], z + t * 0.015), misto(cor, VIGA, 0.4), bisel=0.006)
    m = int((b - a)[2] / 0.2)
    for i in range(m):
        z = a[2] + (b - a)[2] * i / m
        o.bloco((a[0], b[1] - 0.02, z + 0.006), (b[0], b[1], z + (b - a)[2] / m - 0.006), cor, bisel=0.004, tom=0.12)


def tambor(o, p, cor='#3f5f63', r=0.33, h=0.9):
    o.torno([(0.0, h - 0.02), (r * 0.94, h - 0.02), (r * 0.96, h), (r, h - 0.01), (r, h * 0.68), (r * 1.03, h * 0.66), (r, h * 0.64), (r, h * 0.36), (r * 1.03, h * 0.34), (r, h * 0.32), (r, 0.0)][::-1], cor, 'ferro', 20, p)


def cabeco(o, p=(0, 0, 0)):
    """Cabeço de amarração, polido de tanta corda."""
    with o.em(p):
        o.bloco((-0.17, 0, -0.17), (0.17, 0.025, 0.17), FERRO, 'ferro', 0.008)
        o.torno([(0.1, 0.02), (0.085, 0.06), (0.075, 0.2), (0.09, 0.27), (0.13, 0.31), (0.135, 0.35), (0.1, 0.385), (0.0, 0.395)], '#59646a', 'metal', 16)
        for x in (-0.125, 0.125):
            for z in (-0.125, 0.125):
                o.torno([(0.018, 0.02), (0.018, 0.035), (0.0, 0.038)], FERRO, 'ferro', 6, (x, 0, z))


def galpao(o):
    topo, beira = 5.55, 4.62
    aba = lambda q: beira - 0.02 + (topo - beira) * (1 - min(1, abs(q[2] - 43) / 3.15))
    vao = (0, 2.4)
    # Por dentro.
    parede(o, (-24, 40), (-30, 40), 1.6, 4.62, TABUA)
    parede(o, (-30, 46), (-24, 46), 1.6, 4.62, TABUA)
    parede(o, (-30, 40), (-30, 46), 1.6, None, TABUA, topo=aba)
    parede(o, (-24, 46), (-24, 40), 1.6, None, TABUA, [(*vao, 1.8, 4.2)], aba)
    # Por fora, mais cinza.
    with o.sem_sombra():
        parede(o, (-30.12, 39.88), (-23.88, 39.88), 1.3, 4.62, '#7d7566')
        parede(o, (-23.88, 46.12), (-30.12, 46.12), 1.3, 4.62, '#7d7566')
        parede(o, (-30.12, 46.12), (-30.12, 39.88), 1.3, None, '#7d7566', topo=aba)
        parede(o, (-23.88, 39.88), (-23.88, 46.12), 1.3, None, '#7d7566', [(0, 2.7, 1.92, 4.32)], aba)
    # Batente do portão e folhas de correr abertas, do lado de fora.
    for z in (41.8, 44.2):
        o.bloco((-24.03, 1.6, z - 0.06), (-23.85, 4.05, z + 0.06), VIGA, bisel=0.012, seg=0.6)
    o.bloco((-24.03, 3.98, 41.7), (-23.85, 4.12, 44.3), VIGA, bisel=0.012, seg=0.6)
    o.bloco((-23.86, 4.14, 40.0), (-23.8, 4.2, 46.0), FERRO, 'ferro', 0.006, 1.0)
    for z0 in (40.15, 44.35):
        parede(o, (-23.78, z0), (-23.78, z0 + 1.5), 1.68, 4.08, '#5f7f82')
        for y in (1.95, 3.7):
            o.bloco((-23.78, y, z0 + 0.03), (-23.745, y + 0.13, z0 + 1.47), '#54727a', 'pintura', seg=0.6)
    # Estrutura.
    for x, z in ((-29.92, 40.08), (-29.92, 45.92), (-24.08, 40.08), (-24.08, 45.92), (-28, 40.08), (-26, 40.08), (-28, 45.92), (-26, 45.92)):
        o.bloco((x - 0.07, 1.6, z - 0.07), (x + 0.07, 4.6, z + 0.07), VIGA, bisel=0.012, seg=0.6, torto=0.006)
    for z in (40.08, 45.92):
        o.bloco((-30, 4.5, z - 0.08), (-24, 4.64, z + 0.08), VIGA, bisel=0.012, seg=0.6)
        o.bloco((-30, 2.85, z - 0.05), (-24, 2.95, z + 0.05), VIGA, bisel=0.01, seg=0.6)
    for x in (-28, -26):
        o.bloco((x - 0.07, 4.5, 40), (x + 0.07, 4.66, 46), VIGA, bisel=0.014, seg=0.6, torto=0.008)
        o.bloco((x - 0.06, 4.64, 42.93), (x + 0.06, topo - 0.05, 43.07), VIGA, bisel=0.01)
    for x in (-30, -28, -26, -24):
        for s in (-1, 1):
            d = np.array([0, topo - beira, -s * 3.15])
            with o.eixos((x - 0.05, beira - 0.06, 43 + s * 3.15), X, d):
                o.bloco((0, 0, -0.06 if s > 0 else -0.06), (0.1, np.linalg.norm(d), 0.06), VIGA, bisel=0.01, seg=0.8)
    # Zinco ondulado: chapas com idade diferente.
    for s in (-1, 1):
        chapas = 9
        for i in range(chapas):
            x0, x1 = -30.35 + 6.7 * i / chapas, -30.35 + 6.7 * (i + 1) / chapas + 0.05
            velha = o.g.uniform()
            c = misto(ZINCO, '#8d6a4c', velha ** 2 * 0.8)
            u = np.linspace(x0, x1, 33)
            for k0, k1, alto in ((-0.12, 0.56, 0.0), (0.5, 1.02, 0.012)):
                P = [[(x, beira + 0.05 + (topo - beira) * k + 0.016 * np.sin((x + 30) * TAU / 0.1) + alto, 43 + s * 3.15 * (1 - k)) for x in u] for k in (k0, k1)]
                o.pano(P, c, 'ferro', olha=Y)
                with o.sem_sombra():
                    o.pano(np.array(P) - [0, 0.006, 0], c * 0.8, 'ferro', olha=(0, -1, 0))
    o.bloco((-30.4, topo + 0.06, 42.85), (-23.6, topo + 0.09, 43.15), '#7d7468', 'ferro', 0.01, 0.8)


def bancada(o):
    for i in range(5):
        z0 = 40.06 + i * 0.187
        o.bloco((-29.7, 2.42, z0), (-27.1, 2.48, z0 + 0.182), '#8d6c45', bisel=0.006, seg=0.4, tom=0.12)
    for x in (-29.62, -28.4, -27.18):
        for z in (40.12, 40.92):
            o.bloco((x - 0.045, 1.6, z - 0.045), (x + 0.045, 2.42, z + 0.045), VIGA, bisel=0.01)
    o.bloco((-29.65, 1.88, 40.1), (-27.15, 1.92, 40.92), '#6f5538', seg=0.5)
    o.bloco((-29.66, 2.3, 40.94), (-27.14, 2.42, 40.97), '#7a5c3a', seg=0.5)
    # Marcas de copo, sobrepostas.
    for x, z in ((-28.42, 40.88), (-28.36, 40.92), (-28.47, 40.85)):
        o.torno([(0.032, 0.0006), (0.039, 0.0006)][::-1], '#4a3322', 'madeira', 18, (x, 2.4805, z))
    # Painel de ferramentas.
    o.bloco((-29.6, 2.98, 40.0), (-27.3, 3.85, 40.03), '#6f5a40', seg=0.4)
    F, C = '#87908f', '#8a5a34'
    with o.em((-29.3, 3.4, 40.05)):  # serrote
        o.pano([[(0.0, 0.05, 0), (0.42, 0.02, 0)], [(0.0, -0.09, 0), (0.42, -0.03, 0)]], F, 'metal', olha=Z)
        o.bloco((-0.12, -0.09, -0.008), (0.01, 0.06, 0.014), C, bisel=0.012)
    for x in (-28.68, -28.52):  # martelos
        with o.em((x, 3.42, 40.05)):
            o.tubo([(0, -0.2, 0), (0, 0.1, 0)], 0.012, C, 'madeira', 7)
            o.bloco((-0.055, 0.08, -0.016), (0.055, 0.12, 0.018), FERRO, 'ferro', 0.006)
    for i, h in enumerate((0.26, 0.23, 0.2, 0.17)):  # chaves de boca
        with o.em((-28.3 + i * 0.09, 3.52, 40.042)):
            o.bloco((-0.009, -h, -0.003), (0.009, 0, 0.005), F, 'metal', 0.003)
            o.torno([(0.012, 0.006), (0.022, 0.006), (0.022, -0.002)], F, 'metal', 10, (0, 0.012, 0), 'z')
            o.torno([(0.009, 0.006), (0.017, 0.006), (0.017, -0.002)], F, 'metal', 10, (0, -h - 0.008, 0), 'z')
    with o.em((-27.75, 3.45, 40.05)):  # arco de pua
        o.tubo([(0, 0.18, 0), (0, 0.08, 0), (0.09, 0.07, 0), (0.09, -0.05, 0), (0, -0.06, 0), (0, -0.2, 0)], 0.009, FERRO, 'ferro', 6)
    # Torno de bancada, potes, caneca, serra.
    with o.em((-27.35, 2.48, 40.72)):
        o.bloco((-0.07, 0, -0.09), (0.07, 0.05, 0.09), '#4a6a72', 'ferro', 0.01)
        o.bloco((-0.055, 0.05, -0.08), (0.055, 0.15, -0.01), '#4a6a72', 'ferro', 0.01)
        o.bloco((-0.055, 0.05, 0.03), (0.055, 0.15, 0.09), '#4a6a72', 'ferro', 0.01)
        o.cilindro((0, 0.07, 0.09), (0, 0.07, 0.2), 0.011, F, 'metal', 8)
        o.cilindro((-0.09, 0.07, 0.19), (0.09, 0.07, 0.19), 0.006, F, 'metal', 6)
    for x, z, c, h in ((-29.55, 40.25, '#b9a684', 0.13), (-29.4, 40.2, '#7f9a8e', 0.1), (-29.52, 40.45, '#a8603c', 0.11), (-27.75, 40.2, '#c8c2ae', 0.14)):
        o.torno([(0.0, 0.0), (0.045, 0.0), (0.045, h), (0.048, h), (0.048, h + 0.02), (0.0, h + 0.022)], c, 'esmalte', 12, (x, 2.48, z))
    with o.em((-29.25, 2.48, 40.62)):
        o.torno([(0.0, 0.0), (0.036, 0.0), (0.04, 0.09), (0.036, 0.09), (0.032, 0.05), (0.0, 0.05)], '#c4b896', 'esmalte', 12)
    with o.em((-27.68, 2.484, 40.62), y=24):  # a nota do querosene, dobrada
        o.bloco((-0.05, 0, -0.07), (0.05, 0.004, 0.07), '#d8cfae', 'papel', 0.001)
        o.bloco((-0.048, 0.004, -0.07), (0.048, 0.014, -0.002), '#cfc4a0', 'papel', 0.002)
    # Debaixo: caixa de ferramentas, lata, estopa.
    o.bloco((-29.4, 1.92, 40.3), (-28.85, 2.15, 40.62), '#8c3f30', 'esmalte', 0.012)
    o.tubo([(-29.25, 2.15, 40.46), (-29.22, 2.21, 40.46), (-29.03, 2.21, 40.46), (-29.0, 2.15, 40.46)], 0.009, FERRO, 'ferro', 5)
    tambor(o, (-28.2, 1.92, 40.5), '#8a6a3c', 0.13, 0.3)
    tambor(o, (-27.8, 1.92, 40.45), '#5f7a86', 0.11, 0.24)


def dentro(o):
    bancada(o)
    caixote(o, (-29.8, 1.6, 44.6), (-28.9, 2.4, 45.7))
    caixote(o, (-29.7, 2.4, 44.8), (-29.1, 2.95, 45.5), '#9a7f54')
    tambor(o, (-24.55, 1.6, 40.55))
    # Banqueta do Tomé.
    o.torno([(0.0, 0.41), (0.17, 0.41), (0.19, 0.425), (0.19, 0.44), (0.17, 0.45), (0.0, 0.45)], '#8a6a48', 'madeira', 16, (-27.3, 1.6, 43.2))
    for a in (45, 165, 285):
        d = np.array([np.cos(np.radians(a)), 0, np.sin(np.radians(a))])
        o.tubo([np.array([-27.3, 2.02, 43.2]) + d * 0.1, np.array([-27.3, 1.6, 43.2]) + d * 0.19], [0.018, 0.015], VIGA, 'madeira', 7)
    rede_pendurada(o, (-29.93, 41.4), (-29.93, 44.4), 4.0, 1.7)
    rede_pendurada(o, (-28.9, 45.86), (-29.8, 45.86), 4.2, 1.0, '#8f8a68', False)
    # Muitas cordas juntas; a de Anselmo fica sozinha, mais adiante.
    for x, y, R, c in ((-28.55, 3.75, 0.2, CORDA), (-28.05, 3.55, 0.24, '#8f7a54'), (-27.6, 3.8, 0.19, '#7d8a7c'), (-28.3, 2.75, 0.17, '#b59a68')):
        with o.em((x, y, 45.9), y=180):
            rolo(o, (0, 0, 0), R, 4, 0.016, c)
    # Remos, arpão e vara no canto; salva-vidas; covo; balde.
    for x, g, h in ((-24.35, 5, 2.4), (-24.5, 8, 2.3)):
        with o.em((x, 1.62, 45.55), x=6, z=g):
            o.tubo([(0, 0, 0), (0, h * 0.72, 0)], 0.021, '#a5824f', 'madeira', 7)
            o.bloco((-0.08, h * 0.7, -0.012), (0.08, h, 0.012), '#b98f58', bisel=0.01, seg=0.25)
    with o.em((-25.1, 3.55, 40.06)):
        o.torno([(0.29 + 0.065 * np.cos(a), 0.05 + 0.05 * np.sin(a)) for a in np.linspace(0, TAU, 9)], '#cfc6ae', 'pintura', 24, eixo='z', quina=80)
        for k in range(4):
            o.torno([(0.29 + 0.07 * np.cos(a), 0.05 + 0.055 * np.sin(a)) for a in np.linspace(0, TAU, 9)], '#b84f33', 'pintura', 3, eixo='z', arco=(k / 4 + 0.09, k / 4 + 0.16), quina=80)
    with o.em((-26.0, 1.6, 40.45)):
        o.torno([(0.0, 0.01), (0.11, 0.01), (0.15, 0.28), (0.155, 0.285), (0.145, 0.28), (0.105, 0.02)], '#7f8a8a', 'metal', 16)
        o.tubo([(-0.15, 0.27, 0), (-0.12, 0.2, 0.12), (0, 0.17, 0.165), (0.12, 0.2, 0.12), (0.15, 0.27, 0)], 0.005, FERRO, 'ferro', 5)
    with o.em((-25.55, 1.6, 45.55), y=20):
        o.pano([[(np.cos(a) * r, y, np.sin(a) * r) for a in np.linspace(0, TAU, 15)] for r, y in ((0.27, 0.0), (0.27, 0.3), (0.2, 0.45), (0.09, 0.5))], '#7d6a44', 'rede', dupla=False)
        for y, r in ((0.01, 0.27), (0.3, 0.27), (0.5, 0.09)):
            o.tubo([(np.cos(a) * r, y, np.sin(a) * r) for a in np.linspace(0, TAU, 15)[:-1]], 0.012, '#8a7048', 'madeira', 5, fechado=True)
    # Lâmpada nua.
    o.tubo([(-27, 4.2, 43), (-27, 4.55, 43), (-28, 4.52, 43.2)], 0.007, '#26282a', 'borracha', 5)
    o.torno([(0.0, 0.1), (0.018, 0.1), (0.022, 0.02), (0.02, 0.0)], '#2a2c2c', 'borracha', 10, (-27, 4.15, 43))
    with o.solta('luz_galpao', (-27, 4.1, 43)):
        o.torno([(0.0, -0.05), (0.03, -0.04), (0.04, -0.01), (0.028, 0.03), (0.016, 0.055)], '#fff0cf', 'lampada', 12, (-27, 4.1, 43))


def patio(o):
    with o.sem_sombra():
        o.tabuado((-30, 1.6, 46), X, (0, 0, -1), 6, 6, '#7a624a', larg=(0.2, 0.28), folga=0.01, emendas=2.4, tom=0.14, seg=0.6, desnivel=0.004)
        o.plano((-24, 1.57, 47.05), X, (0, 0, -1), 5.45, 6.6, '#4f4b42', 'terra', seg=0.6)
        o.tabuado((-23.95, 1.6, 47), X, (0, 0, -1), 5.35, 6.5, '#8b8576', 'pedra', larg=(0.34, 0.62), folga=0.035, emendas=0.62, tom=0.14, seg=0.5, bisel=0.03, torto=0.012, desnivel=0.008)
    for p, eu, L in (((-23.9, 1.0, 47.02), X, 2.95), ((-18.58, 1.0, 47.0), (0, 0, -1), 6.6)):
        with o.eixos(p, eu, Y):
            x = 0.0
            while x < L:
                l = min(o.g.uniform(0.35, 0.7), L - x)
                o.bloco((x + 0.01, 0, -0.25), (x + l - 0.01, 0.61, 0.0), misto('#8b8576', '#6f7470', o.g.uniform()), 'pedra', 0.03, 0.4, torto=0.015)
                x += l
    # Encostados na parede do galpão, fora do caminho.
    caixote(o, (-23.7, 1.6, 45.35), (-23.15, 2.05, 45.95))
    caixote(o, (-23.68, 2.05, 45.42), (-23.22, 2.4, 45.88), '#7d6a4a')
    with o.em((-23.35, 1.6, 40.8), x=78, y=60):
        pneu(o)
    with o.em((-23.45, 1.64, 41.2), x=90):
        pneu(o)
    with o.em((-19.1, 1.6, 41.6), y=30):  # âncora velha
        o.tubo([(0, 0.05, 0), (0.75, 0.32, 0)], 0.032, '#5d5048', 'ferro', 8)
        o.tubo([(-0.12, 0.42, 0.3), (-0.08, 0.14, 0.18), (0, 0.05, 0), (-0.08, 0.03, -0.18), (-0.12, 0.03, -0.38)], [0.02, 0.034, 0.04, 0.034, 0.02], '#5d5048', 'ferro', 8)
        o.torno([(0.05, 0.0), (0.065, 0.012), (0.08, 0.0), (0.065, -0.012), (0.05, 0.0)], '#5d5048', 'ferro', 12, (0.82, 0.34, 0), 'z')


def pneu(o):
    o.torno([(0.2, -0.07), (0.28, -0.09), (0.32, -0.06), (0.33, 0.0), (0.32, 0.06), (0.28, 0.09), (0.2, 0.07), (0.19, 0.0), (0.2, -0.07)], '#2b2f31', 'borracha', 16, quina=70)


def pier(o):
    def cores(i, u, v, g):
        c = misto('#8d7d67', '#6d6a60', g.uniform())
        return misto(c, '#b08d60', 1.0 if g.uniform() < 0.05 else 0.0)
    # Tábuas atravessadas, cada uma com a sua ponta.
    z = 47.0
    while z < 72:
        d = min(o.g.uniform(0.15, 0.2), 72 - z)
        a, b = o.g.uniform(-0.05, 0.03), o.g.uniform(-0.03, 0.05)
        c = cores(0, 0, 0, o.g) * (1 + o.g.uniform(-0.1, 0.1))
        y = 1.4 + o.g.uniform(-0.007, 0.003)
        o.bloco((-21 + a, y - 0.05, z + 0.006), (-18.6 + b, y, z + d - 0.006), c, bisel=0.007, eixo=0, torto=0.004)
        z += d
    for x in (-20.85, -19.8, -18.75):
        o.bloco((x - 0.07, 1.13, 47), (x + 0.07, 1.345, 72), VIGA, bisel=0.015, seg=1.0)
    for i, z in enumerate(range(48, 73, 4)):
        z = z + 0.11
        for s, x in ((-1, -20.99), (1, -18.61)):
            alto = 1.95 if i % 3 == 0 else 1.22
            o.tubo([(x, -3, z), (x + 0.02 * s, 0.4, z), (x, alto, z)], [0.15, 0.135, 0.125], '#6b5a48', 'madeira', 9)
            if i % 3 == 0:
                o.tubo([(x + np.cos(a) * 0.145, 1.55 + a * 0.004, z + np.sin(a) * 0.145) for a in np.linspace(0, TAU * 3, 28)], 0.014, CORDA, 'corda', 5)
        o.bloco((-21.1, 0.95, z - 0.06), (-18.5, 1.13, z + 0.06), VIGA, bisel=0.012, seg=0.8)
        for s in (-1, 1):
            with o.em((-19.8, 0.15, z + s * 0.09), z=s * 34):
                o.bloco((-1.35, -0.05, -0.03), (1.35, 0.05, 0.03), VIGA, bisel=0.008, seg=0.8)
    o.bloco((-20.98, 1.4, 71.83), (-18.62, 1.52, 71.97), '#7a6a54', bisel=0.015, seg=0.6)
    # Pneus de encosto do lado do barco.
    for z in (59.3, 62.6, 65.2):
        with o.em((-18.42, 0.85, z), z=90, y=0):
            pneu(o)
        o.tubo([(-18.42, 1.15, z), (-18.52, 1.41, z), (-18.8, 1.42, z)], 0.012, CORDA, 'corda', 5)
    cabeco(o, (-20.8, 1.4, 60.55))
    cabeco(o, (-18.85, 1.4, 54.4))
    cabeco(o, (-18.85, 1.4, 64.6))
    # Escada para o barco.
    for dz in (0, 0.42):
        o.tubo([(-18.5, -0.6, 60.6 + dz), (-18.5, 1.95, 60.6 + dz), (-18.62, 2.05, 60.6 + dz), (-18.78, 1.95, 60.6 + dz), (-18.78, 1.4, 60.6 + dz)], 0.02, '#6d767a', 'ferro', 6)
    for y in np.arange(-0.3, 1.4, 0.28):
        o.tubo([(-18.5, y, 60.6), (-18.5, y, 61.02)], 0.014, '#6d767a', 'ferro', 5)
    # Poste com a lâmpada.
    o.tubo([(-18.72, 1.3, 48), (-18.74, 3.2, 48), (-18.7, 4.95, 48)], [0.075, 0.068, 0.055], '#6b5a48', 'madeira', 9)
    o.tubo([(-18.7, 4.82, 48), (-18.85, 4.98, 48), (-19, 4.94, 48), (-19, 4.86, 48)], 0.014, FERRO, 'ferro', 6)
    lampada(o, 'pier', (-19, 4.69, 48), 0.17, None, '#38545a')
    o.tubo([(-18.72, 4.9, 47.98), (-20.6, 4.55, 47), (-23.85, 4.75, 45.4)], 0.008, '#26282a', 'borracha', 4)


def sujar(cor, v, n, ceu):
    x, y, z = v.T
    m = nuvem(v * [1.6, 1.6, 1.6] + 4, 3)
    fora = (x > -23.8) | (x < -30.05) | (z > 46.05) | (z < 39.95)
    # Limo onde a maré alcança, maresia no resto, óleo no chão do galpão.
    limo = degrau(0.75, 0.25, y) * fora
    cor = misto_v(cor, rgb('#2f3b2c'), limo * 0.8)
    cor = misto_v(cor, rgb('#7c7f70'), fora * degrau(0.55, 0.8, m) * 0.3)
    chao = (~fora) * (np.abs(y - 1.6) < 0.03)
    return misto_v(cor, rgb('#33291f'), chao * degrau(0.5, 0.75, m) * 0.6)


def cais():
    o = Obra(23)
    patio(o)
    galpao(o)
    with o.solta('miolo'):
        dentro(o)
    pier(o)
    return o, sujar
