"""A casa do faroleiro: varanda, cozinha, corredor e o quarto de Anselmo."""
import numpy as np

from oficina import TAU, Obra, degrau, misto, nuvem, rgb, unidade

CAL, BARRADO, AZUL = '#cfc8b4', '#557c86', '#4f7a86'
VERDE, CREME, ESCURO, MEL, CINZA = '#8fa9a0', '#d8d2bd', '#523c2c', '#a5774c', '#75817a'
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def _moldura(o, u0, u1, v0, v1, p, eu, ev, cor, larg=0.09, esp=0.022, peitoril=True, embaixo=True):
    """Guarnição de porta ou janela em volta de um vão."""
    with o.eixos(p, eu, ev):
        o.bloco((u0 - larg, v0 - (larg if embaixo else 0), 0), (u0, v1, esp), cor, 'pintura', eixo=1)
        o.bloco((u1, v0 - (larg if embaixo else 0), 0), (u1 + larg, v1, esp), cor, 'pintura', eixo=1)
        o.bloco((u0 - larg - 0.02, v1, 0), (u1 + larg + 0.02, v1 + larg * 1.15, esp + 0.008), cor, 'pintura')
        if embaixo:
            o.bloco((u0 - larg - 0.03, v0 - 0.045, 0), (u1 + larg + 0.03, v0, esp + (0.05 if peitoril else 0.0)), cor, 'pintura')
            o.bloco((u0 - larg, v0 - larg * 1.3, 0), (u1 + larg, v0 - 0.045, esp), cor, 'pintura')


def _janela(o, a, b, y0, y1, fixo, eixo, cor):
    """Batentes na espessura da parede, com montante e travessa finos."""
    L = b - a
    with o.eixos((a, y0, fixo) if eixo == 'x' else (fixo, y0, a), X if eixo == 'x' else Z, Y):
        for u in (0, L):
            o.bloco((u - 0.02, 0, -0.08), (u + 0.02, y1 - y0, 0.08), cor, 'pintura')
        for v in (0, y1 - y0):
            o.bloco((0, v - 0.02, -0.08), (L, v + 0.02, 0.08), cor, 'pintura')
        o.bloco((L / 2 - 0.022, 0, -0.02), (L / 2 + 0.022, y1 - y0, 0.02), cor, 'pintura')
        for k in (0.36, 0.68):
            for u in (0, L / 2):
                o.bloco((u + 0.02, (y1 - y0) * k - 0.010, -0.012), (u + L / 2 - 0.02, (y1 - y0) * k + 0.010, 0.012), cor, 'pintura')


def paredes(o):
    norte = [(1.85, 3.05, 1.0, 2.1)]
    leste = [(1.5, 2.7, 1.0, 2.15)]
    # Dentro: caiado claro em cima, lambri pintado embaixo, na cozinha; ocre no quarto.
    tom = lambda a, b: lambda u, v: misto(a, b, degrau(1.2, 2.8, v))
    cozinha, quarto = tom('#c3cbbf', '#b3bdb1'), tom('#b9ab8d', '#a3977e')
    o.plano((-1.44, 8, -1.5), X, Y, 7.44, 2.8, cozinha)
    o.plano((6, 8, -1.5), Z, Y, 5.5, 2.8, cozinha, buracos=leste)
    o.plano((6, 8, 4), (-1, 0, 0), Y, 7.44, 2.8, cozinha, buracos=[(4.55, 5.45, -1, 2.1)])
    o.plano((-1.44, 8, 4), (0, 0, -1), Y, 5.5, 2.8, cozinha, buracos=[(2.05, 2.95, -1, 2.1)])
    o.plano((-6, 8, -1.5), X, Y, 4.44, 2.8, quarto, buracos=[(1.7, 2.9, 1.0, 2.1)])
    o.plano((-1.56, 8, -1.5), Z, Y, 5.5, 2.8, quarto, buracos=[(2.55, 3.45, -1, 2.1)])
    o.plano((-1.56, 8, 4), (-1, 0, 0), Y, 4.44, 2.8, quarto)
    o.plano((-6, 8, 4), (0, 0, -1), Y, 5.5, 2.8, quarto)
    with o.solta('miolo'):
        lambris(o)
    # Fora: cal gasta, com barrado azul que sobe da umidade.
    _por_fora(o)


def lambris(o):
    A = 0.96
    for p, eu, L, vaos in (
        ((-1.44, 8, 3.982), (0, 0, -1), 5.482, [(2.0, 3.0)]),
        ((6, 8, 3.982), (-1, 0, 0), 7.44, [(4.5, 5.5)]),
        ((5.982, 8, -1.0), Z, 5.0, []),
        ((-1.44, 8, -1.482), X, 2.15, []),
    ):
        with o.eixos(p, eu, Y):
            u = 0.0
            while u < L - 0.02:
                if not any(a < u + 0.05 < b for a, b in vaos):
                    with o.sem_sombra():
                        ripa(o, u, min(u + 0.1, L), 0.1, A, 0.014, VERDE)
                u += 0.1
            for a, b in _trechos(L, vaos):
                o.bloco((a, A, -0.004), (b, A + 0.035, 0.034), VERDE, 'pintura', 0.008)
                o.bloco((a, 0, 0.012), (b, 0.11, 0.026), VERDE, 'pintura')
    # Rodapé do quarto.
    for p, eu, L, vaos in (((-6, 8, -1.5), X, 4.44, []), ((-1.56, 8, -1.5), Z, 5.5, [(2.5, 3.5)]), ((-1.56, 8, 4), (-1, 0, 0), 4.44, []), ((-6, 8, 4), (0, 0, -1), 5.5, [])):
        with o.eixos(p, eu, Y):
            for a, b in _trechos(L, vaos):
                o.bloco((a, 0, 0), (b, 0.12, 0.018), ESCURO)


def _por_fora(o):
    def cal(u, v):
        c = misto(BARRADO, CAL, degrau(0.86, 0.88, v))
        gasto = degrau(0.62, 0.78, nuvem(np.stack([u * 1.6, v * 1.6, u * 0 + 3], -1), 4))
        c = misto_v(c, rgb('#a39a86'), gasto * 0.45)
        return misto_v(c, rgb('#8b8371'), degrau(0.35, 0.0, v) * 0.55)
    o.plano((-6.15, 7.45, 4.15), X, Y, 12.3, 3.45, lambda u, v: cal(u, v - 0.55), buracos=[(6.7, 7.6, -1, 2.65)])
    o.plano((6.15, 7.45, 4.15), (0, 0, -1), Y, 5.8, 3.45, lambda u, v: cal(u, v - 0.55), buracos=[(2.95, 4.15, 1.55, 2.7)])
    o.plano((6.15, 7.45, -1.65), (-1, 0, 0), Y, 12.3, 3.45, lambda u, v: cal(u, v - 0.55), buracos=[(9.25, 10.45, 1.55, 2.65)])
    o.plano((-6.15, 7.45, -1.65), Z, Y, 5.8, 3.45, lambda u, v: cal(u, v - 0.55))
    # Vãos.
    _janela(o, -4.3, -3.1, 9.0, 10.1, -1.575, 'x', AZUL)
    _janela(o, 0, 1.2, 9.0, 10.15, 6.075, 'z', AZUL)
    _moldura(o, 1.7, 2.9, 1.0, 2.1, (-6, 8, -1.5), X, Y, '#6e5a45')
    _moldura(o, 1.5, 2.7, 1.0, 2.15, (6, 8, -1.5), Z, Y, '#7f9a96')
    _moldura(o, 2.95, 4.15, 1.0, 2.15, (6.15, 8, 4.15), (0, 0, -1), Y, AZUL)
    _moldura(o, 9.25, 10.45, 1.0, 2.1, (6.15, 8, -1.65), (-1, 0, 0), Y, AZUL)
    for p, eu, u in (((6, 8, 4), (-1, 0, 0), 4.55), ((-6.15, 8, 4.15), X, 6.7)):
        _moldura(o, u, u + 0.9, 0, 2.1, p, eu, Y, AZUL if eu == X else '#7f9a96', embaixo=False)
    _moldura(o, 2.05, 2.95, 0, 2.1, (-1.44, 8, 4), (0, 0, -1), Y, '#7f9a96', embaixo=False)
    _moldura(o, 2.55, 3.45, 0, 2.1, (-1.56, 8, -1.5), Z, Y, '#6e5a45', embaixo=False)
    for a, b in (((0.53, 8, 4.0), (0.56, 10.1, 4.15)), ((1.44, 8, 4.0), (1.47, 10.1, 4.15)), ((0.53, 10.08, 4.0), (1.47, 10.11, 4.15))):
        o.bloco(a, b, AZUL, 'pintura')
    for a, b in (((-1.56, 8, 1.03), (-1.44, 10.1, 1.06)), ((-1.56, 8, 1.94), (-1.44, 10.1, 1.97)), ((-1.56, 10.08, 1.03), (-1.44, 10.11, 1.97))):
        o.bloco(a, b, '#7f9a96', 'pintura')
    o.bloco((0.5, 7.98, 3.98), (1.5, 8.022, 4.2), ESCURO)
    o.bloco((-1.58, 7.98, 1.0), (-1.42, 8.018, 2.0), ESCURO)


def ripa(o, u0, u1, v0, v1, z, cor):
    """Ripa de lambri em pé."""
    with o.eixos((0, 0, 0), Y, (-1, 0, 0)):
        o.tabua(v0, v1, -u1, -u0, z, cor, 'pintura', 0.007, 0.45, 0.012, 0.04)


def misto_v(a, b, t):
    return a * (1 - t[:, None]) + b * t[:, None]


def _trechos(L, vaos):
    pontos, saida = [0.0], []
    for a, b in vaos:
        saida.append((pontos[-1], a))
        pontos.append(b)
    return saida + [(pontos[-1], L)]


def pisos_e_teto(o):
    o.tabuado((-6.1, 8, 4.1), X, (0, 0, -1), 12.2, 5.7, '#86613f', larg=(0.13, 0.19), emendas=2.6, tom=0.13, seg=0.55, desnivel=0.0015)
    # Forro com barrotes aparentes.
    o.tabuado((6.1, 10.8, -1.6), Z, (-1, 0, 0), 5.7, 12.2, '#8f8064', larg=(0.2, 0.28), tom=0.08, seg=0.8, esp=0.03)
    for x in np.arange(-5.4, 6.0, 1.35):
        if abs(x + 1.5) > 0.12:
            o.bloco((x - 0.055, 10.66, -1.5), (x + 0.055, 10.8, 4.0), '#6b5138', bisel=0.012, seg=0.8, tom=0.1)


def assoalho_da_varanda(o):
    # Tábuas pintadas de cinza, gastas no caminho da porta, e três novas, sem tinta.
    novas = {45, 47, 48}

    def cores(i, u, v, g):
        if i in novas:
            return '#b98d58'
        passo = np.exp(-((v - 7.1) / 1.0) ** 2)
        return misto('#7d837c', '#8d7759', np.clip(g.uniform(0, 0.5) + passo * 0.6, 0, 1))
    o.tabuado((-6.15, 8, 4.2), Z, X, 2.95, 12.3, CINZA, larg=(0.13, 0.17), folga=0.009, cores=cores, seg=0.5, desnivel=0.003, esp=0.035, tom=0.07)
    for z in (4.4, 5.7, 7.0):
        o.bloco((-6.1, 7.8, z - 0.05), (6.1, 7.955, z + 0.05), ESCURO, seg=1.0)
    # Baldrame de pedra e degrau.
    _pedras(o, (-6.15, 7.3, 7.05), X, 12.3, 0.52)
    _pedras(o, (6.12, 7.3, 7.1), (0, 0, -1), 8.7, 0.5)
    _pedras(o, (-6.12, 7.3, -1.6), Z, 8.7, 0.5)
    for k, (z0, y) in enumerate(((7.1, 7.9), (7.42, 7.78))):
        o.bloco((-1.7, 7.4, z0), (1.6, y, z0 + 0.36), '#8d8778', 'pedra', 0.02, 0.4, tom=0.05, torto=0.01)


def _pedras(o, p, eu, L, H):
    with o.eixos(p, eu, Y):
        y = 0
        while y < H - 0.03:
            h = min(o.g.uniform(0.13, 0.2), H - y)
            x = -o.g.uniform(0, 0.2)
            while x < L:
                l = o.g.uniform(0.2, 0.46)
                o.tabua(max(x, 0) + 0.006, min(x + l, L) - 0.006, y + 0.005, y + h - 0.005, o.g.uniform(-0.01, 0.025), misto('#8f8a7c', '#6f7470', o.g.uniform()), 'pedra', 0.022, 1, 0.05, 0.1, torto=0.008)
                x += l
            y += h


def telhados(o):
    # Duas águas, com a cumeeira no eixo X, e a água da varanda.
    topo, zc = 12.35, 1.25
    ang = np.arctan2(1.42, 3.3)
    H = 3.72
    for s in (1, -1):
        z0 = zc + s * np.cos(ang) * H
        y0 = topo - np.sin(ang) * H
        ev = np.array([0, np.sin(ang), -s * np.cos(ang)])
        eu = np.array([s, 0, 0], float)
        with o.sem_sombra(), o.solta('telhado'):
            o.telhado((-6.5 * s, y0 + 0.03, z0), eu, ev, 13.0, H)
        o.tabuado((6.45 * s, y0, z0), -eu, ev, 12.9, H, '#6d5640', larg=(0.24, 0.3), seg=2.0, esp=0.03)
        for x in (-6.45, 6.41):
            with o.eixos((x, y0 - 0.09, z0), eu, ev):
                o.bloco((0 if s > 0 else -0.04, 0, 0), (0.04 if s > 0 else 0, H, 0.12), AZUL, 'pintura', seg=0.8)
    for i in range(33):
        with o.em((-6.45 + i * 0.4, topo + 0.035, zc), z=90):
            o.torno([(0.105, -0.23), (0.092, 0.2)], misto('#9a5038', '#7a4030', o.g.uniform()), 'telha', 7, arco=(-0.27, 0.27))
    # Oitões.
    for x, s in ((6.15, 1), (-6.15, -1)):
        ts = np.linspace(-1, 1, 15)
        P = np.array([[(x, 10.85 + (topo - 10.95) * (1 - abs(t)) * k, zc - s * t * 3.05) for t in ts] for k in np.linspace(0, 1, 6)])
        o.pano(P, CAL, 'reboco', dupla=True)
        with o.em((x + s * 0.02, 11.45, zc), z=90):
            o.torno([(0.0, 0.03), (0.2, 0.03), (0.2, 0.0)], '#38474a', 'pintura', 18) if s > 0 else o.torno([(0.0, -0.03), (0.2, -0.03), (0.2, 0.0)], '#38474a', 'pintura', 18)
            o.torno([(0.2, 0.05), (0.26, 0.05), (0.26, 0.0)] if s > 0 else [(0.2, -0.05), (0.26, -0.05), (0.26, 0.0)], AZUL, 'pintura', 18)
    a2 = np.arctan2(0.5, 3.35)
    H2 = 3.42
    p = np.array([-6.5, 10.60, 7.5])
    ev = np.array([0, np.sin(a2), -np.cos(a2)])
    with o.sem_sombra(), o.solta('telhado'):
        o.telhado(p + [0, 0.04, 0], X, ev, 13.0, H2)
    o.tabuado(p + [12.96, 0.012, 0], (-1, 0, 0), ev, 12.92, H2, '#7d6a50', larg=(0.2, 0.26), seg=1.2)
    for x in np.arange(-6.2, 6.4, 0.95):  # caibros
        with o.eixos(p + [x + 6.5, -0.016, 0.02], X, ev):
            o.bloco((-0.03, 0.03, -0.09), (0.03, H2, 0), '#6d5640', seg=1.0, tom=0.1)
    o.bloco((-6.15, 10.41, 6.86), (6.15, 10.55, 7.0), CINZA, 'pintura', 0.012, 0.8)
    # Chaminé do fogão.
    o.bloco((1.8, 11.2, -1.0), (2.3, 12.75, -0.5), '#a49a86', 'reboco', 0.02, 0.3, torto=0.008)
    o.bloco((1.74, 12.75, -1.06), (2.36, 12.83, -0.44), '#8b8371', 'pedra', 0.015)


def varanda(o):
    for x in (-5.98, -1.93, 1.77, 5.97):
        o.bloco((x - 0.07, 8.0, 6.86), (x + 0.07, 10.42, 7.0), CINZA, 'pintura', 0.016, 0.4, torto=0.006)
        o.bloco((x - 0.1, 8.0, 6.83), (x + 0.1, 8.16, 7.03), CINZA, 'pintura', 0.014)
        for s in (-1, 1):
            if abs(x + s * 0.4) < 6.2:
                with o.em((x + s * 0.24, 10.2, 6.93), z=s * 45):
                    o.bloco((-0.028, -0.32, -0.03), (0.028, 0.32, 0.03), CINZA, 'pintura')

    def grade(a, b, eu, p):
        with o.eixos(p, eu, Y):
            o.bloco((a, 0.87, -0.055), (b, 0.95, 0.055), CINZA, 'pintura', 0.018, 0.6)
            o.bloco((a, 0.12, -0.03), (b, 0.19, 0.03), CINZA, 'pintura', 0.01, 0.8)
            n = int((b - a) / 0.135)
            for i in range(1, n):
                u = a + (b - a) * i / n
                o.bloco((u - 0.017, 0.19, -0.017), (u + 0.017, 0.87, 0.017), CINZA, 'pintura', 0.005, eixo=1, tom=0.09)
    grade(1.84, 5.9, X, (0, 8, 6.93))
    grade(-5.91, -2.0, X, (0, 8, 6.93))
    grade(0.0, 2.7, (0, 0, -1), (5.98, 8, 6.86))
    grade(0.0, 2.7, (0, 0, -1), (-5.98, 8, 6.86))
    # Banco comprido.
    for k, z in enumerate((4.36, 4.5, 4.64, 4.78)):
        o.bloco((-4, 8.41, z - 0.062), (-2, 8.45, z + 0.062), misto(MEL, '#8d7759', k / 5), seg=0.5, torto=0.003)
    for k, y in enumerate((8.62, 8.78)):
        o.bloco((-4, y, 4.27), (-2, y + 0.1, 4.3), MEL, seg=0.5)
    for x in (-3.85, -2.15):
        o.bloco((x - 0.035, 8, 4.29), (x + 0.035, 8.93, 4.36), ESCURO)
        o.bloco((x - 0.035, 8, 4.74), (x + 0.035, 8.41, 4.81), ESCURO)
        o.bloco((x - 0.03, 8.33, 4.36), (x + 0.03, 8.41, 4.76), ESCURO)
    # Botas de borracha, com lama na sola.
    for dx, gz in ((1.76, 8), (1.94, -14)):
        with o.em((dx, 8, 4.42), y=gz):
            _bota(o)
    # Capacho, vaso de barro e samambaia, boias penduradas, luminária.
    o.pano([[(0.62 + 0.76 * u, 8.012 + 0.004 * np.sin(u * 40), 4.3 + 0.45 * w) for u in np.linspace(0, 1, 12)] for w in np.linspace(0, 1, 6)], '#8a7146', 'tecido', olha=Y)
    for x, z, k in ((5.45, 4.65, 1.0), (-5.3, 6.35, 0.85), (2.55, 4.55, 0.7)):
        with o.em((x, 8, z), escala=k):
            _vaso(o)
    for x, y, c in ((-0.55, 9.55, '#c4552f'), (-0.72, 9.33, '#d8c9a2'), (-0.48, 9.2, '#3f7280')):
        with o.em((x, y, 4.24)):
            o.torno([(0.0, -0.13), (0.06, -0.12), (0.09, -0.06), (0.09, 0.06), (0.06, 0.12), (0.0, 0.13)], c, 'pintura', 12)
        o.tubo([(x, y + 0.13, 4.24), (x * 0.5 - 0.3, 9.95, 4.2)], 0.007, '#a88c5c', 'corda', 5)
    o.torno([(0.0, 0.06), (0.05, 0.05), (0.05, 0.0), (0.02, -0.02)], '#38474a', 'ferro', 10, (1.9, 10.32, 4.21))
    o.tubo([(1.9, 10.32, 4.16), (1.9, 10.38, 4.3), (1.9, 10.36, 4.45)], 0.012, '#38474a', 'ferro')
    lampada(o, 'varanda', (1.9, 10.24, 4.5), 0.11)
    # Varal de rede e remo encostado.
    with o.em((-5.75, 8.02, 4.55), z=7, x=-9):
        o.tubo([(0, 0.0, 0), (0, 1.9, 0)], 0.018, '#9a7a4f', 'madeira', 7)
        o.bloco((-0.075, 1.75, -0.012), (0.075, 2.3, 0.012), '#9a7a4f', bisel=0.01, seg=0.2)


def _bota(o):
    o.torno([(0.062, 0.05), (0.058, 0.12), (0.066, 0.26), (0.072, 0.31), (0.066, 0.31), (0.055, 0.2)], '#39463d', 'borracha', 12)
    P = [[(np.cos(a) * r * (0.05 if z < 0.03 else 0.048), max(0.012, 0.035 + np.sin(a) * r * h), z) for a in np.linspace(0, TAU, 11)] for z, r, h in ((-0.07, 0.5, 0.04), (-0.055, 1.0, 0.06), (0.03, 1.05, 0.075), (0.1, 1.05, 0.055), (0.16, 0.95, 0.042), (0.195, 0.5, 0.03))]
    o.pano(P, '#39463d', 'borracha', dupla=False)
    o.bloco((-0.052, 0, -0.07), (0.052, 0.018, 0.19), '#5b4a35', 'terra', 0.008)


def _vaso(o):
    o.torno([(0.0, 0.0), (0.12, 0.0), (0.155, 0.22), (0.185, 0.225), (0.19, 0.29), (0.165, 0.29), (0.155, 0.25), (0.0, 0.25)], '#a65b3c', 'barro', 16, cores=['#a65b3c'] * 6 + ['#3f3226'])
    for i in range(20):
        a, L = i * 2.4, o.g.uniform(0.38, 0.62)
        t = np.linspace(0, 1, 7)
        sobe, vai = o.g.uniform(0.3, 0.6), o.g.uniform(0.6, 1.0)
        cx = np.stack([np.cos(a) * L * vai * t, 0.25 + L * (sobe * 2.2 * t - 1.5 * sobe * t ** 2.2 - 0.25 * t ** 2), np.sin(a) * L * vai * t], 1)
        lado = np.array([-np.sin(a), 0, np.cos(a)])
        w = 0.05 * np.sin(np.pi * np.clip(t * 0.9 + 0.08, 0, 1)) ** 0.7
        P = np.stack([cx - lado * w[:, None] + [0, -0.012, 0], cx, cx + lado * w[:, None] + [0, -0.012, 0]], 1)
        o.pano(P, misto('#54703f', '#7d9450', o.g.uniform()), 'folha')


def lampada(o, id_, p, r=0.16, fio=None, cor='#46615f'):
    p = np.asarray(p, float)
    if fio:
        o.tubo([p + [0, 0.12, 0], p + [0, fio, 0]], 0.006, '#2a2a28', 'borracha', 5)
        o.torno([(0.0, 0.03), (0.045, 0.02), (0.05, 0.0)], '#d5cfbd', 'louca', 12, p + [0, fio - 0.03, 0])
    o.torno([(0.018, 0.16), (0.03, 0.13), (0.045, 0.1), (r * 0.6, 0.075), (r, 0.0), (r * 0.985, -0.004), (r * 0.58, 0.066), (0.03, 0.09)], cor, 'esmalte', 20, p, cores=[cor] * 4 + [cor, '#e8e0c8', '#e8e0c8', '#e8e0c8'])
    with o.solta('luz_' + id_, p):
        o.torno([(0.0, -0.045), (0.028, -0.035), (0.037, -0.008), (0.026, 0.028), (0.014, 0.05), (0.014, 0.075)], '#fff0cf', 'lampada', 12, p)


def cozinha(o):
    # ------------------------------------------------ bancada da pia
    zf, zb = -0.95, -1.48
    corpo = '#7f9c95'
    for a, b, portas in ((2.5, 4.6, 4), (4.7, 5.95, 2)):
        o.bloco((a, 8.0, zb), (b, 8.09, zf - 0.05), '#39443f', 'pintura')
        o.bloco((a, 8.09, zb), (b, 8.84, zf - 0.024), corpo, 'pintura', 0.006, 0.5)
        n = portas
        for i in range(n):
            x0, x1 = a + 0.03 + (b - a - 0.06) * i / n, a + 0.03 + (b - a - 0.06) * (i + 1) / n
            o.bloco((x0 + 0.08, 8.205, zf - 0.03), (x1 - 0.08, 8.725, zf - 0.012), corpo, 'pintura', 0.002, tom=0.04)
            for q0, q1 in (((x0 + 0.012, 8.13), (x0 + 0.075, 8.8)), ((x1 - 0.075, 8.13), (x1 - 0.012, 8.8)), ((x0 + 0.075, 8.13), (x1 - 0.075, 8.2)), ((x0 + 0.075, 8.73), (x1 - 0.075, 8.8))):
                o.bloco((*q0, zf - 0.01), (*q1, zf + 0.006), corpo, 'pintura', 0.004)
            px = x1 - 0.05 if i % 2 == 0 else x0 + 0.05
            o.torno([(0.0, 0.03), (0.014, 0.026), (0.016, 0.016), (0.007, 0.006), (0.01, 0.0)], '#b08a3e', 'latao', 10, (px, 8.55, zf + 0.005), 'z')
    pedra = '#b7b3a4'
    for x0, x1, z0, z1 in ((2.47, 3.08, -1.5, -0.91), (3.72, 4.63, -1.5, -0.91), (3.08, 3.72, -1.5, -1.42), (3.08, 3.72, -1.0, -0.91), (4.68, 5.98, -1.5, -0.96)):
        o.bloco((x0, 8.86, z0), (x1, 8.9, z1), pedra, 'pedra', 0.008, 0.25, tom=0.02)
    # Cuba de louça.
    for a, b in (((3.08, 8.66, -1.42), (3.10, 8.895, -1.0)), ((3.70, 8.66, -1.42), (3.72, 8.895, -1.0)), ((3.08, 8.66, -1.42), (3.72, 8.895, -1.40)), ((3.08, 8.66, -1.02), (3.72, 8.895, -1.0)), ((3.08, 8.64, -1.42), (3.72, 8.67, -1.0))):
        o.bloco(a, b, '#d9ddd4', 'louca', 0.006, 0.12, tom=0.0)
    o.pano([[(3.10 + 0.6 * u, 8.80, -1.40 + 0.38 * w) for u in np.linspace(0, 1, 5)] for w in np.linspace(1, 0, 4)], '#9fb8b6', 'agua', olha=Y)
    # Torneira e água correndo.
    o.torno([(0.032, 0.0), (0.03, 0.015), (0.016, 0.025), (0.015, 0.09)], '#9aa3a2', 'metal', 12, (3.4, 8.9, -1.46))
    o.tubo([(3.4, 8.98, -1.46), (3.4, 9.13, -1.455), (3.4, 9.19, -1.42), (3.4, 9.2, -1.36), (3.4, 9.17, -1.32), (3.4, 9.13, -1.315)], 0.013, '#9aa3a2', 'metal', 8)
    for s in (-1, 1):
        o.tubo([(3.4 + s * 0.02, 8.98, -1.46), (3.4 + s * 0.09, 9.0, -1.46)], 0.012, '#9aa3a2', 'metal', 6)
    o.cilindro((3.4, 9.13, -1.315), (3.4, 8.8, -1.31), 0.008, '#cfe0de', 'agua', 6)
    # Azulejos, alguns com desenho azul.
    with o.sem_sombra():
        _azulejos(o)
    o.bloco((1.6, 9.509, -1.5), (5.95, 9.53, -1.48), '#7f9a96', 'pintura')
    _fogao(o)
    _geladeira(o)
    _prateleira(o)
    _mesa(o)
    for x, z, g in ((1.95, 1.9, 90), (4.5, 1.9, -90), (3.2, 3.05, 180), (3.2, 0.8, 0)):
        with o.em((x, 8, z), y=g):
            cadeira(o)
    # Folhinha: junho do ano passado nunca foi arrancado.
    with o.eixos((-1.436, 9.28, 2.47), (0, 0, -1), Y):
        o.bloco((0, 0, 0), (0.36, 0.5, 0.006), '#e4dcc4', 'papel', 0.001)
        o.bloco((0.015, 0.25, 0.006), (0.345, 0.485, 0.008), '#6d98a0', 'papel', 0.0005)
        o.bloco((0.015, 0.25, 0.008), (0.345, 0.32, 0.009), '#c9a56a', 'papel', 0.0005)
        o.bloco((0.22, 0.30, 0.009), (0.245, 0.43, 0.01), '#e8e0cc', 'papel', 0.0005)
        o.texto('JUNHO', (0.18, 0.222, 0.007), 0.045, '#8c3b2c', esp=0.0005)
        for i in range(30):
            c, l = (i + 5) % 7, (i + 5) // 7
            o.bloco((0.03 + c * 0.044, 0.165 - l * 0.034, 0.006), (0.052 + c * 0.044, 0.185 - l * 0.034, 0.0072), '#8c3b2c' if c == 0 else '#55504a', 'papel', 0.0002)
        o.tubo([(0.1, 0.5, 0.003), (0.18, 0.56, 0.003), (0.26, 0.5, 0.003)], 0.002, '#3a342c', 'corda', 4)
    # Retratos, no corredor e na parede da mesa.
    for u, v, l, a, c in ((0.75, 1.55, 0.3, 0.38, '#c9b98e'), (1.2, 1.72, 0.22, 0.28, '#9fb0a4')):
        _retrato(o, (-1.44, 8, 4), (0, 0, -1), u, v, l, a, c)
    _retrato(o, (6, 8, 4), (-1, 0, 0), 1.6, 1.5, 0.62, 0.42, '#86a3a6', mar=True)
    # Cabideiro perto da porta da rua, com um casaco de chuva.
    with o.eixos((6, 8, 4), (-1, 0, 0), Y):
        o.bloco((3.35, 1.62, 0), (4.2, 1.72, 0.022), MEL)
        for u in (3.45, 3.68, 3.9, 4.1):
            o.tubo([(u, 1.68, 0.02), (u, 1.66, 0.07), (u, 1.7, 0.095)], 0.008, '#38474a', 'ferro', 6)
        _casaco(o, (3.66, 1.66, 0.075), '#6d7f56')
        o.pano([[(4.02 + 0.13 * w + 0.02 * np.sin(k * 3), 1.67 - 0.55 * k, 0.075 + 0.02 * np.sin(w * 9 + k)) for w in np.linspace(0, 1, 9)] for k in np.linspace(0, 1, 6)], '#c7b48a', 'tecido')
    lampada(o, 'cozinha', (3.2, 10.02, 1.75), 0.2, 0.78)
    lampada(o, 'corredor', (-0.6, 10.2, 1.5), 0.13, 0.6)
    # Tapete de retalhos no corredor.
    tapete(o, (-0.35, 8.006, 1.55), 1.5, 0.75)


def _retrato(o, p, eu, u, v, l, a, cor, mar=False):
    with o.eixos(p, eu, Y):
        for x0, y0, x1, y1 in ((u - l / 2 - 0.03, v - a / 2 - 0.03, u + l / 2 + 0.03, v - a / 2), (u - l / 2 - 0.03, v + a / 2, u + l / 2 + 0.03, v + a / 2 + 0.03), (u - l / 2 - 0.03, v - a / 2, u - l / 2, v + a / 2), (u + l / 2, v - a / 2, u + l / 2 + 0.03, v + a / 2)):
            o.bloco((x0, y0, 0), (x1, y1, 0.025), ESCURO, bisel=0.007)
        o.bloco((u - l / 2, v - a / 2, 0), (u + l / 2, v + a / 2, 0.01), cor, 'papel', 0.001)
        if mar:
            o.bloco((u - l / 2, v - a / 2, 0.01), (u + l / 2, v - a * 0.08, 0.0115), '#3d6470', 'papel', 0.0003)
            o.bloco((u + l * 0.12, v - a * 0.08, 0.0115), (u + l * 0.17, v + a * 0.3, 0.0125), '#d9d2bd', 'papel', 0.0003)
            o.bloco((u + l * 0.05, v - a * 0.12, 0.0115), (u + l * 0.34, v - a * 0.02, 0.013), '#5c6a48', 'papel', 0.0003)
        else:  # duas meninas e o pai, em sépia
            for dx, h, c in ((-0.16, 0.55, '#6b4a3a'), (0.08, 0.42, '#7d6350'), (0.27, 0.33, '#59433a')):
                x = u + dx * l
                o.bloco((x - l * 0.09, v - a / 2, 0.01), (x + l * 0.09, v - a / 2 + a * h * 0.72, 0.0115), c, 'papel', 0.0003)
                with o.em((x, v - a / 2 + a * h * 0.84, 0.0112)):
                    o.torno([(0.0, 0.001), (l * 0.075, 0.001), (l * 0.075, 0.0)], '#b98d6a', 'papel', 10, eixo='z')


def _casaco(o, p, cor):
    p = np.array(p)
    linhas = []
    for k in np.linspace(0, 1, 9):
        larg = 0.05 + 0.17 * min(1, k * 5) + 0.05 * k
        linhas.append([p + [larg * np.sin(a) * 1.0, -0.98 * k + 0.02 * np.cos(a), 0.012 + (0.05 + 0.03 * k) * np.cos(a) + 0.012 * np.sin(a * 7 + k * 3)] for a in np.linspace(-1.55, 1.55, 17)])
    o.pano(np.array(linhas), cor, 'tecido')


def tapete(o, c, L, W, y=0):
    cores = ['#8c4a3a', '#c9b48a', '#4f7280', '#7d8a5a', '#b9814a', '#6b4a58']
    with o.em(c, y=y):
        n = 12
        for i in range(n):
            x0, x1 = -L / 2 + L * i / n, -L / 2 + L * (i + 1) / n
            P = [[(x, 0.008 + 0.004 * np.sin(w * 11 + i), w * W / 2 + 0.012 * np.sin(i * 5)) for x in np.linspace(x0, x1, 3)] for w in np.linspace(1, -1, 9)]
            o.pano(P, cores[(i * 5 + i // 3) % 6], 'tecido', olha=Y, var=0.1)


def _azulejos(o):
    for i in range(29):
        for k in range(4):
            x, y = 1.62 + i * 0.151, 8.905 + k * 0.151
            if x > 5.9:
                continue
            o.tabua(x, x + 0.147, y, y + 0.147, -1.489, '#cfd3c8' if (i + k) % 2 else '#c2ccc8', 'louca', 0.004, 1, 0.008, 0.05)
            if (i + k) % 2 == 0:
                c, m = np.array([x + 0.0735, y + 0.0735, -1.4884]), 0.05
                o.pano([[c + [-m, 0, 0], c + [0, -m, 0]], [c + [0, m, 0], c + [m, 0, 0]]], '#5e8a9a', 'louca', olha=Z)


def _fogao(o):
    e = '#d6d0c0'
    o.bloco((1.66, 8.06, -1.48), (2.4, 8.86, -0.95), e, 'esmalte', 0.018, 0.4, tom=0.0)
    for x in (1.72, 2.34):
        for z in (-1.4, -1.0):
            o.cilindro((x, 8, z), (x, 8.07, z), 0.02, '#38403f')
    o.bloco((1.7, 8.2, -0.955), (2.36, 8.66, -0.935), e, 'esmalte', 0.01, tom=0.0)
    o.bloco((1.82, 8.3, -0.94), (2.24, 8.54, -0.93), '#23282a', 'esmalte', 0.004)
    o.tubo([(1.78, 8.62, -0.935), (1.78, 8.62, -0.895), (2.28, 8.62, -0.895), (2.28, 8.62, -0.935)], 0.011, '#9aa3a2', 'metal', 6)
    for i in range(5):
        x = 1.76 + i * 0.135
        o.torno([(0.0, 0.03), (0.021, 0.028), (0.024, 0.0)], '#2c3130', 'borracha', 12, (x, 8.77, -0.95), 'z')
    o.bloco((1.65, 8.86, -1.49), (2.41, 8.9, -0.93), '#c4c0b2', 'esmalte', 0.008, tom=0.0)
    o.bloco((1.66, 8.9, -1.49), (2.4, 9.12, -1.465), e, 'esmalte', 0.01, tom=0.0)
    for x, z in ((1.86, -1.33), (2.2, -1.33), (1.86, -1.07), (2.2, -1.07)):
        o.torno([(0.0, 0.012), (0.035, 0.012), (0.045, 0.0)], '#2c3130', 'ferro', 14, (x, 8.9, z))
        for a in range(4):
            with o.em((x, 8.922, z), y=a * 45):
                o.bloco((-0.095, 0, -0.005), (0.095, 0.01, 0.005), '#2c3130', 'ferro', 0.002)
    # Chaleira.
    with o.em((1.86, 8.932, -1.3), y=35):
        o.torno([(0.0, 0.0), (0.1, 0.0), (0.112, 0.03), (0.1, 0.1), (0.06, 0.14), (0.035, 0.148), (0.03, 0.155), (0.0, 0.16)], '#5f8790', 'esmalte', 18)
        o.torno([(0.0, 0.025), (0.012, 0.02), (0.01, 0.0)], '#2c3130', 'borracha', 8, (0, 0.158, 0))
        o.tubo([(0.09, 0.05, 0), (0.15, 0.09, 0), (0.175, 0.14, 0)], [0.022, 0.015, 0.01], '#5f8790', 'esmalte', 8)
        o.tubo([(-0.07, 0.12, 0), (-0.075, 0.2, 0), (0, 0.24, 0), (0.075, 0.2, 0), (0.07, 0.12, 0)], 0.008, '#2c3130', 'borracha', 6)
    # Panela de barro com tampa.
    with o.em((2.2, 8.932, -1.08)):
        o.torno([(0.0, 0.0), (0.09, 0.0), (0.125, 0.04), (0.13, 0.09), (0.12, 0.1)], '#7a4632', 'barro', 18)
        o.torno([(0.128, 0.1), (0.09, 0.125), (0.02, 0.14), (0.015, 0.155), (0.022, 0.165), (0.0, 0.17)], '#6d3d2c', 'barro', 18)


def _geladeira(o):
    c = '#9dbab6'
    o.bloco((0.72, 8.07, -1.46), (1.36, 9.58, -0.92), c, 'esmalte', 0.05, 0.3, tom=0.0)
    o.bloco((0.73, 9.2, -0.925), (1.35, 9.56, -0.875), c, 'esmalte', 0.03, 0.3, tom=0.0)
    o.bloco((0.73, 8.13, -0.925), (1.35, 9.18, -0.875), c, 'esmalte', 0.03, 0.3, tom=0.0)
    for y0, y1 in ((9.26, 9.42), (8.88, 9.12)):
        o.tubo([(0.8, y0, -0.88), (0.8, y0, -0.845), (0.8, y1, -0.845), (0.8, y1, -0.88)], 0.011, '#b9bdb6', 'metal', 6)
    for x in (0.8, 1.28):
        o.cilindro((x, 8, -1.0), (x, 8.08, -1.0), 0.025, '#38403f')
    o.torno([(0.0, 0.016), (0.03, 0.01), (0.03, 0.0)], '#c9a15b', 'latao', 12, (1.04, 9.48, -0.875), 'z')
    for x, y, k in ((1.1, 8.95, '#d6cba9'), (0.98, 8.72, '#c98f6a')):
        with o.em((x, y, -0.8745), z=o.g.uniform(-6, 6)):
            o.bloco((-0.05, -0.07, 0), (0.05, 0.07, 0.002), k, 'papel', 0.0005)
    # Em cima: cesto de vime e rádio velho de pilha.
    with o.em((1.02, 9.58, -1.2)):
        for i in range(6):
            o.tubo([(np.cos(a) * (0.13 + i * 0.008), 0.012 + i * 0.022, np.sin(a) * (0.1 + i * 0.007)) for a in np.linspace(0, TAU, 21)[:-1]], 0.012, misto('#a8854f', '#8a6a3c', i % 2), 'corda', 5, fechado=True)
        o.pano([[(np.cos(a) * r, 0.1 + 0.03 * np.cos(r * 9), np.sin(a) * r * 0.8) for a in np.linspace(0, TAU, 13)] for r in (0.12, 0.06, 0.001)], '#c9c0a4', 'tecido', olha=Y)


def _prateleira(o):
    o.bloco((4.6, 9.36, -1.5), (5.95, 9.4, -1.14), MEL, bisel=0.008, seg=0.4)
    for x in (4.75, 5.8):
        o.tubo([(x, 9.18, -1.48), (x, 9.355, -1.48), (x, 9.355, -1.2)], 0.009, '#38474a', 'ferro', 6)
        o.tubo([(x, 9.2, -1.475), (x, 9.35, -1.24)], 0.007, '#38474a', 'ferro', 6)
    for x, r, h, c in ((4.72, 0.05, 0.13, '#c8c2ae'), (4.86, 0.045, 0.1, '#7f9a8e'), (4.99, 0.04, 0.085, '#b9724a'), (5.5, 0.05, 0.16, '#c8c2ae')):
        o.torno([(0.0, 0.0), (r, 0.0), (r * 1.05, h * 0.5), (r * 0.95, h), (r * 0.98, h + 0.006), (r * 0.98, h + 0.024), (0.0, h + 0.028)], c, 'louca', 14, (x, 9.4, -1.3), cores=[c] * 4 + [ESCURO] * 3)
    for i in range(4):  # pratos em pé
        with o.em((5.68 + i * 0.045, 9.51, -1.33), z=80):
            o.torno([(0.0, 0.0), (0.06, 0.0), (0.105, 0.014), (0.11, 0.012), (0.06, -0.006), (0.0, -0.006)], '#d3d0c0' if i % 2 else '#a9c0c0', 'louca', 18)
    for i, c in enumerate(('#d3ccb6', '#8fb0ae', '#c47f56')):  # canecas penduradas
        x = 4.95 + i * 0.26
        o.tubo([(x, 9.36, -1.3), (x, 9.33, -1.3), (x + 0.02, 9.315, -1.3)], 0.004, '#b08a3e', 'latao', 5)
        with o.em((x + 0.05, 9.24, -1.3), z=20):
            o.torno([(0.0, -0.04), (0.036, -0.04), (0.04, 0.04), (0.036, 0.04), (0.032, -0.03), (0.0, -0.03)], c, 'esmalte', 14)
            o.tubo([(-0.036, 0.025, 0), (-0.065, 0.02, 0), (-0.065, -0.015, 0), (-0.036, -0.022, 0)], 0.006, c, 'esmalte', 6)
    # No armário: filtro de barro e garrafa térmica.
    with o.em((5.7, 8.9, -1.26)):
        o.torno([(0.0, 0.0), (0.1, 0.0), (0.115, 0.03), (0.12, 0.2), (0.125, 0.215), (0.118, 0.23), (0.12, 0.4), (0.11, 0.42)], '#b0633f', 'barro', 18)
        o.torno([(0.128, 0.42), (0.12, 0.44), (0.05, 0.46), (0.02, 0.475), (0.022, 0.495), (0.0, 0.5)], '#a0573a', 'barro', 18)
        o.tubo([(0, 0.06, 0.115), (0, 0.06, 0.16), (0, 0.045, 0.165)], 0.009, '#d5cfbd', 'louca', 6)
    with o.em((5.38, 8.9, -1.25)):
        o.torno([(0.0, 0.0), (0.055, 0.0), (0.058, 0.02), (0.056, 0.22), (0.04, 0.26), (0.035, 0.265)], '#8c4a3a', 'esmalte', 14)
        o.torno([(0.036, 0.265), (0.036, 0.32), (0.0, 0.325)], '#c8c2ae', 'louca', 14)
    with o.em((4.95, 8.9, -1.22), y=12):  # tábua e pão
        o.bloco((-0.19, 0, -0.12), (0.17, 0.022, 0.12), MEL, bisel=0.008)
        o.torno([(0.0, -0.13), (0.045, -0.11), (0.06, -0.03), (0.058, 0.05), (0.035, 0.12), (0.0, 0.13)], '#b5783f', 'terra', 12, (0, 0.065, 0), 'x')


def _mesa(o):
    for i in range(6):
        z0 = 1.35 + i * 1.1 / 6
        o.bloco((2.56, 8.735, z0 + 0.002), (3.94, 8.775, z0 + 1.1 / 6 - 0.002), '#a67c50', bisel=0.005, seg=0.3, tom=0.08)
    for x0, x1 in ((2.45, 2.555), (3.945, 4.05)):
        o.bloco((x0, 8.733, 1.35), (x1, 8.777, 2.45), '#94693f', bisel=0.008, seg=0.3)
    o.bloco((2.54, 8.63, 1.43), (3.96, 8.735, 1.455), '#7d5836', seg=0.4)
    o.bloco((2.54, 8.63, 2.345), (3.96, 8.735, 2.37), '#7d5836', seg=0.4)
    for x in (2.54, 3.935):
        o.bloco((x, 8.63, 1.45), (x + 0.025, 8.735, 2.35), '#7d5836', seg=0.4)
    for x in (2.56, 3.94):
        for z in (1.46, 2.34):
            o.tubo([(x, 8.0, z), (x, 8.1, z), (x, 8.5, z), (x, 8.56, z), (x, 8.62, z)], [0.022, 0.028, 0.038, 0.03, 0.038], '#7d5836', 'madeira', 10)
            o.bloco((x - 0.038, 8.61, z - 0.038), (x + 0.038, 8.735, z + 0.038), '#7d5836', bisel=0.004)
    # Marcas do uso: um pano de crochê no centro.
    P = [[(3.25 + np.cos(a) * r * (1 + 0.06 * (r > 0.14) * np.cos(a * 12)), 8.7785 + 0.0008 * (r < 0.1), 1.92 + np.sin(a) * r * (1 + 0.06 * (r > 0.14) * np.cos(a * 12))) for a in np.linspace(0, TAU, 49)] for r in (0.16, 0.13, 0.085, 0.04, 0.001)]
    o.pano(P, '#a8a48c', 'tecido', olha=Y)


def cadeira(o, cor=MEL):
    """De frente para +Z, com o centro do assento na origem."""
    for x in (-0.17, 0.17):
        o.tubo([(x * 1.1, 0, 0.18), (x, 0.43, 0.165)], [0.016, 0.02], cor, 'madeira', 8)
        o.tubo([(x * 1.1, 0, -0.22), (x, 0.43, -0.175), (x, 0.7, -0.2), (x * 0.96, 0.96, -0.24)], [0.016, 0.02, 0.018, 0.014], cor, 'madeira', 8)
        o.tubo([(x * 1.06, 0.18, 0.175), (x * 1.06, 0.18, -0.2)], 0.011, cor, 'madeira', 6)
    o.tubo([(-0.18, 0.24, 0.172), (0.18, 0.24, 0.172)], 0.011, cor, 'madeira', 6)
    # Assento de palhinha, com moldura.
    P = [[(0.205 * u * (1 - 0.06 * (w < 0)), 0.45 - 0.012 * (1 - u * u) * (1 - w * w), 0.2 * w) for u in np.linspace(-1, 1, 9)] for w in np.linspace(1, -1, 9)]
    o.pano(P, '#c2a067', 'corda', olha=Y, uv=[[(0.3 * u, 9 * w) for u in np.linspace(-1, 1, 9)] for w in np.linspace(1, -1, 9)])
    for a, b in (((-0.21, 0.42, 0.18), (0.21, 0.45, 0.21)), ((-0.2, 0.42, -0.21), (0.2, 0.45, -0.18)), ((-0.21, 0.42, -0.2), (-0.185, 0.45, 0.2)), ((0.185, 0.42, -0.2), (0.21, 0.45, 0.2))):
        o.bloco(a, b, cor, bisel=0.008)
    for y, z in ((0.62, -0.192), (0.76, -0.207), (0.9, -0.23)):
        P = [[(0.17 * u, y + h, z - 0.018 * (1 - u * u)) for u in np.linspace(-1, 1, 7)] for h in (0.032, -0.032)]
        o.pano(P[::-1], cor, 'madeira', esp=0.012)


def quarto(o):
    e = '#6a4a33'
    # Escrivaninha sob a janela.
    o.bloco((-4.42, 8.725, -1.5), (-2.98, 8.76, -0.83), e, bisel=0.008, seg=0.35)
    for x in (-4.38, -3.42):
        o.bloco((x, 8.05, -1.45), (x + 0.38, 8.725, -0.88), e, seg=0.4)
        for k in range(3):
            y = 8.09 + k * 0.21
            o.bloco((x + 0.02, y, -0.885), (x + 0.36, y + 0.195, -0.868), misto(e, MEL, 0.12), bisel=0.007)
            o.torno([(0.0, 0.024), (0.013, 0.02), (0.006, 0.006), (0.012, 0.0)], '#b08a3e', 'latao', 10, (x + 0.19, y + 0.1, -0.868), 'z')
    o.bloco((-4.0, 8.62, -0.9), (-3.42, 8.725, -0.88), e)
    # Na mesa: luminária, tinteiro, conchas, régua. O retângulo do caderno fica livre.
    with o.em((-4.2, 8.76, -1.24)):
        o.torno([(0.0, 0.0), (0.07, 0.0), (0.065, 0.02), (0.015, 0.03), (0.012, 0.24)], '#b08a3e', 'latao', 16)
        o.torno([(0.05, 0.36), (0.1, 0.24), (0.096, 0.236), (0.047, 0.35)], '#6d8a72', 'esmalte', 18)
    o.torno([(0.0, 0.0), (0.028, 0.0), (0.03, 0.03), (0.014, 0.045), (0.014, 0.055), (0.0, 0.056)], '#2a3440', 'vidro_escuro', 12, (-3.16, 8.76, -1.3))
    with o.em((-3.28, 8.762, -1.02), y=22):
        o.bloco((-0.15, 0, -0.012), (0.15, 0.004, 0.012), MEL, bisel=0.001)
    for x, z, r in ((-3.12, -1.12, 0.03), (-4.05, -1.4, 0.022)):
        o.torno([(0.0, 0.0), (r, 0.006), (r * 0.7, r * 0.7), (0.0, r)], '#d9c9ad', 'louca', 9, (x, 8.76, z))
    with o.em((-2.72, 8, -0.28), y=-38):
        cadeira(o, e)
    # Estante de livros de bordo.
    for x in (-5.95, -5.325):
        o.bloco((x, 8, -1.48), (x + 0.025, 9.9, -0.92), e, seg=0.5)
    o.bloco((-5.95, 8, -1.49), (-5.3, 9.9, -1.475), misto(e, '#30241b', 0.4), seg=0.5)
    cores = ['#6b3f34', '#3f5a5e', '#7d7048', '#574a5a', '#8a6a3c', '#33424a', '#7f4a38']
    for k, y in enumerate((8.05, 8.5, 8.92, 9.33, 9.87)):
        o.bloco((-5.93, y, -1.48), (-5.32, y + 0.025, -0.93), e, seg=0.4)
        if k == 4:
            break
        x, teto = -5.91, (8.5, 8.92, 9.33, 9.87)[k] - y - 0.06
        while x < -5.42:
            if k in (1, 3) and -5.72 < x < -5.58:
                x += 0.2
                continue
            l, h = o.g.uniform(0.022, 0.05), min(teto, o.g.uniform(0.24, 0.33))
            with o.em((x + l / 2, y + 0.025, -1.2), z=o.g.uniform(-3, 3)):
                c = cores[o.g.integers(len(cores))]
                o.bloco((-l / 2, 0, -0.12), (l / 2, h, 0.1 + o.g.uniform(-0.02, 0.02)), c, 'tecido', 0.004)
                o.bloco((-l / 2 - 0.0004, h * 0.75, 0.05), (l / 2 + 0.0004, h * 0.79, 0.1205), '#b99a5a', 'latao', 0.0002)
            x += l + 0.003
    # Miniatura do barco e uma concha, nas prateleiras.
    with o.em((-5.63, 8.56, -1.12), y=90):
        o.pano([[(0.13 * t, 0.045 - 0.04 * np.cos(a) * (1 - t * t) ** 0.5 + 0.02 * t * t, 0.035 * np.sin(a) * (1 - t * t * 0.97) ** 0.6) for a in np.linspace(-1.5, 1.5, 7)] for t in np.linspace(-1, 1, 9)], '#4f7a86', 'pintura')
        o.bloco((-0.05, 0.045, -0.02), (0.02, 0.085, 0.02), '#d9d2bd', 'pintura')
        o.cilindro((0.03, 0.04, 0), (0.03, 0.2, 0), 0.003, MEL, 'madeira', 5)
    # Criado-mudo com o rádio-relógio, ao lado da cama.
    o.bloco((-5.96, 8.05, 1.35), (-5.55, 8.52, 1.78), e, seg=0.3)
    o.bloco((-5.99, 8.52, 1.32), (-5.52, 8.55, 1.81), e)
    o.bloco((-5.56, 8.3, 1.39), (-5.54, 8.47, 1.74), misto(e, MEL, 0.15), bisel=0.006)
    o.torno([(0.0, 0.0), (0.035, 0.0), (0.045, 0.1), (0.04, 0.1), (0.032, 0.01), (0.0, 0.01)], '#b9d0cc', 'vidro', 12, (-5.68, 8.55, 1.66))
    o.bloco((-5.9, 8.55, 1.42), (-5.78, 8.63, 1.58), '#7a3f34', 'esmalte', 0.012)
    # Cabide atrás da porta, onde pende o lampião.
    with o.eixos((-1.56, 8, 2.05), Z, Y):
        o.bloco((0.1, 1.72, 0), (1.05, 1.81, 0.022), e)
        for u in (0.2, 0.45, 0.7, 0.92):
            o.tubo([(u, 1.77, 0.02), (u, 1.745, 0.08), (u, 1.78, 0.11)], 0.008, '#38474a', 'ferro', 6)
        _casaco(o, (0.92, 1.74, 0.08), '#40505c')
        with o.em((0.92, 1.8, 0.075), x=62):
            o.torno([(0.0, 0.1), (0.07, 0.095), (0.095, 0.05), (0.1, 0.0), (0.17, -0.012), (0.17, -0.018), (0.1, -0.008)], '#c2a868', 'corda', 18)
    # Quadros: o farol a lápis e a carta da costa.
    _retrato(o, (-6, 8, 4), (0, 0, -1), 1.15, 1.72, 0.5, 0.62, '#d2c8aa')
    _retrato(o, (-1.56, 8, 4), (-1, 0, 0), 2.2, 1.65, 0.9, 0.6, '#b7b48e', mar=True)
    # Cortinas da janela norte.
    o.tubo([(-4.5, 10.2, -1.44), (-2.9, 10.2, -1.44)], 0.012, ESCURO, 'madeira', 8)
    for x0, x1 in ((-4.45, -4.18), (-3.22, -2.95)):
        P = [[(x0 + (x1 - x0) * u, 10.19 - 1.28 * k, -1.44 + 0.028 * np.sin(u * 19 + k) * (0.6 + 0.4 * k)) for u in np.linspace(0, 1, 17)] for k in np.linspace(1, 0, 7)]
        o.pano(P, '#9f9a7c', 'tecido')
    tapete(o, (-4.1, 8.006, 2.55), 1.0, 0.65, 90)
    # Baú aos pés da parede e botinas.
    o.bloco((-5.9, 8, 0.0), (-5.35, 8.38, 0.85), '#7d5c3c', bisel=0.012, seg=0.25)
    o.bloco((-5.93, 8.38, -0.03), (-5.32, 8.46, 0.88), '#6b4c30', bisel=0.02, seg=0.25)
    for z in (0.12, 0.68):
        o.bloco((-5.935, 8.0, z), (-5.31, 8.465, z + 0.05), '#38403f', 'ferro', 0.003)
    lampada(o, 'quarto', (-3.8, 10.05, 1.2), 0.17, 0.75, '#7d7452')


def sujar(cor, v, n, ceu):
    """Maresia: escorre do beiral, sobe do chão, some onde a mão passa."""
    fora = (v[:, 2] > 4.12) | (v[:, 2] < -1.62) | (np.abs(v[:, 0]) > 6.12)
    baixo = degrau(8.4, 7.6, v[:, 1]) * fora
    m = nuvem(v * [2.2, 0.6, 2.2] + 9, 3)
    k = np.clip(baixo * 0.35 + fora * degrau(0.6, 0.8, m) * 0.25, 0, 1)
    return misto_v(cor, rgb('#6b6a58'), k)


def casa():
    o = Obra(11)
    # `miolo` some para quem está longe; `telhado`, para quem está dentro.
    with o.sem_sombra():
        assoalho_da_varanda(o)
        with o.solta('miolo'):
            pisos_e_teto(o)
    paredes(o)
    telhados(o)
    varanda(o)
    with o.solta('miolo'):
        cozinha(o)
        quarto(o)
    return o, sujar


def porta_da_rua():
    """Folha com o eixo na origem, para +X. Pintada de azul por fora, gasta no trinco."""
    o = Obra(5)
    L, H = 0.88, 2.08
    for i in range(5):
        o.bloco((0.01 + L * i / 5, 0.01, -0.02), (0.008 + L * (i + 1) / 5, H, 0.02), '#4f7280', 'pintura', 0.005, 0.4, 1, tom=0.05)
    for y in (0.22, 1.02, 1.78):
        for s in (-1, 1):
            o.bloco((0.03, y, s * 0.02), (L - 0.02, y + 0.13, s * 0.038), '#46687a', 'pintura', 0.006, 0.4)
    for s in (-1, 1):
        o.torno([(0.0, 0.05), (0.024, 0.044), (0.028, 0.03), (0.012, 0.018), (0.022, 0.0)], '#b08a3e', 'latao', 14, (L - 0.09, 1.0, 0.038 if s > 0 else -0.088), 'z') if s > 0 else o.torno([(0.022, 0.05), (0.012, 0.032), (0.028, 0.02), (0.024, 0.006), (0.0, 0.0)], '#b08a3e', 'latao', 14, (L - 0.09, 1.0, -0.088), 'z')
    for y in (0.3, 1.8):
        o.bloco((-0.01, y, 0.018), (0.2, y + 0.04, 0.043), '#38403f', 'ferro', 0.004)
    return o, None
