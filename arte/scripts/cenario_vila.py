"""Estrada, vila ao longe, pedras do mar e as plantas que o jogo espalha pelo terreno."""
import numpy as np

from cenario_casa import X, Y, Z, _pedras, misto_v
from cenario_cais import pneu
from oficina import TAU, Obra, _quads, _virada, degrau, misto, normais, nuvem, rgb, unidade

FERRO = '#39444a'


def rocha(o, p, r, cor='#6a6d68', detalhe=2, aspera=0.35, semente=0.0, var=0.12):
    """Bloco de pedra: icosaedro dividido e empurrado por ruído, com faces quebradas."""
    f = (1 + 5 ** 0.5) / 2
    v = unidade(np.array([(-1, f, 0), (1, f, 0), (-1, -f, 0), (1, -f, 0), (0, -1, f), (0, 1, f), (0, -1, -f), (0, 1, -f), (f, 0, -1), (f, 0, 1), (-f, 0, -1), (-f, 0, 1)], float))
    t = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
    for _ in range(detalhe):
        v3 = v[t]
        m = unidade((v3 + np.roll(v3, -1, 1)) / 2)
        n = len(t)
        k = np.arange(n * 6).reshape(n, 6)
        v = np.concatenate([v3, m], 1).reshape(-1, 3)
        t = np.concatenate([k[:, [0, 3, 5]], k[:, [3, 1, 4]], k[:, [5, 4, 2]], k[:, [3, 4, 5]]])
        chave, volta = np.unique(np.round(v, 5), axis=0, return_inverse=True)
        v, t = chave, volta.reshape(-1)[t]
    lascas = nuvem(v * 1.3 + semente * 7.7, 3)
    lascas = np.round(lascas * 7) / 7 * 0.6 + lascas * 0.4  # planos de quebra
    w = v * (1 + (lascas - 0.5) * 2 * aspera)[:, None] * np.asarray(r, float)
    c = misto(cor, '#8f8f82', degrau(0.2, 0.9, normais(w, t)[:, 1]))
    o.por(w + p, t, c, 'pedra', w[:, [0, 2]] + w[:, [1, 1]] * 0.7, var=var)


# ------------------------------------------------------------------ estrada


def carro(o):
    """Um hatch comum de aluguel, com barro na saia. Frente para +X, centro no chão."""
    cor, vidro = '#7f959c', '#2b3940'
    linha = [(-2.1, 0.62), (-2.08, 0.9), (-1.95, 1.0), (-1.3, 1.42), (-0.7, 1.49), (0.25, 1.46), (0.95, 1.04), (1.8, 0.93), (2.05, 0.8), (2.12, 0.55)]
    cintura = [0.6, 0.86, 0.93, 0.95, 0.95, 0.95, 0.95, 0.88, 0.76, 0.53]
    meia = [0.74, 0.8, 0.82, 0.84, 0.85, 0.85, 0.84, 0.8, 0.76, 0.7]
    teto = [0.7, 0.72, 0.68, 0.62, 0.62, 0.62, 0.7, 0.68, 0.66, 0.62]
    G = []
    for (x, y), c, m, t in zip(linha, cintura, meia, teto):
        G.append([(x, 0.3, m * 0.94), (x, 0.42, m), (x, (0.42 + c) / 2 + 0.05, m * 1.02), (x, c, m), (x, max(c, y - 0.05), t + 0.02), (x, y, t - 0.08), (x, y + 0.012, 0)])
    G = np.array(G)
    lado = G * [1, 1, -1]
    G = np.concatenate([G, lado[:, ::-1][:, 1:]], 1)
    janelas = {(i, j) for i in (3, 4) for j in (3, 8)} | {(5, j) for j in (4, 5, 6, 7)} | {(2, j) for j in (4, 5, 6, 7)}
    n = normais(G.reshape(-1, 3), _quads(*(lambda k: (k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]))(np.arange(G.shape[0] * G.shape[1]).reshape(G.shape[:2]))))
    centro = G.reshape(-1, 3) - [0, 0.8, 0]
    if (n * centro).sum(1).mean() < 0:
        n = -n
    for i in range(G.shape[0] - 1):
        for j in range(G.shape[1] - 1):
            q = np.array([G[i, j], G[i + 1, j], G[i + 1, j + 1], G[i, j + 1]])
            k = [i * G.shape[1] + j, (i + 1) * G.shape[1] + j, (i + 1) * G.shape[1] + j + 1, i * G.shape[1] + j + 1]
            f = np.array([[0, 1, 2], [0, 2, 3]])
            if (i, j) in janelas:  # moldura da cor do carro e o vidro recuado
                m = q.mean(0)
                d = m + (q - m) * 0.86
                for a in range(4):
                    b = (a + 1) % 4
                    w = np.array([q[a], q[b], d[b], d[a]])
                    o.por(w, _virada(w, f, n[k]), cor, 'esmalte', w[:, :2], n[k])
                o.por(d, _virada(d, f, n[k]), vidro, 'vidro_escuro', d[:, :2], n[k])
            else:
                o.por(q, _virada(q, f, n[k]), cor, 'esmalte', q[:, :2], n[k], var=0.03)
    for x in (-2.1, 2.12):  # fecho da frente e da traseira
        i = 0 if x < 0 else -1
        P = [[(x, y, z) for z in np.linspace(-1, 1, 5) * meia[i]] for y in (0.3, linha[i][1] + 0.01)]
        o.pano(P, cor, 'esmalte', olha=(np.sign(x), 0, 0))
        s = np.sign(x)
        o.bloco((x - 0.05, 0.3, -0.78), (x + s * 0.06, 0.5, 0.78), '#3c4448', 'borracha', 0.02)
        o.bloco((x + s * 0.06, 0.34, -0.24), (x + s * 0.07, 0.45, 0.24), '#c8c9c0', 'esmalte', 0.003)
    for s in (-1, 1):
        o.torno([(0.0, 0.03), (0.09, 0.025), (0.105, 0.0)], '#e6e2cf', 'louca', 14, (2.07, 0.68, s * 0.56), 'x')
        o.bloco((-2.13, 0.68, s * 0.52), (-2.06, 0.84, s * 0.74), '#a13a30', 'louca', 0.01)
        for x in (-0.62, 0.42):  # frestas das portas e maçanetas
            o.bloco((x - 0.006, 0.42, s * 0.846), (x + 0.006, 0.94, s * 0.866), '#3a464b', 'borracha', 0.002)
        for x in (-0.42, 0.62):
            o.bloco((x - 0.07, 0.83, s * 0.85), (x + 0.07, 0.86, s * 0.885), '#3c4448', 'borracha', 0.006)
        o.bloco((0.72, 0.98, s * 0.8), (0.86, 1.1, s * 1.0), cor, 'esmalte', 0.03)
        o.bloco((-1.35, 0.27, s * 0.78), (1.3, 0.37, s * 0.85), '#5d4c38', 'terra', 0.02)
        for x in (-1.3, 1.25):
            o.torno([(0.0, -0.02), (0.37, -0.02), (0.37, 0.0)] if s > 0 else [(0.0, 0.02), (0.37, 0.02), (0.37, 0.0)], '#1f2426', 'borracha', 18, (x, 0.36, s * 0.85), 'z')
            with o.em((x, 0.32, s * 0.82), x=90):
                pneu(o)
            o.torno([(0.0, 0.1), (0.1, 0.09), (0.19, 0.05), (0.2, 0.0)] if s > 0 else [(0.0, -0.1), (0.1, -0.09), (0.19, -0.05), (0.2, 0.0)], '#a3aaa8', 'metal', 16, (x, 0.32, s * 0.82), 'z')


def estrada():
    o = Obra(41)
    with o.em((14.0, 8.0, -14.0)):
        carro(o)
    # Placa de madeira na beira da estrada.
    with o.em((20.5, 7.9, -11.2), y=205):
        for x in (-0.55, 0.55):
            o.tubo([(x, -0.3, -0.05), (x, 1.75, -0.05)], 0.055, '#6b5644', 'madeira', 8)
        for y in (1.1, 1.38):
            o.bloco((-0.85, y, -0.01), (0.85, y + 0.27, 0.03), '#c5b691', 'pintura', 0.01, 0.4)
        o.texto('FAROL', (-0.12, 1.38, 0.031), 0.3, '#3d5a63', 'pintura')
        o.bloco((0.46, 1.36, 0.03), (0.68, 1.4, 0.034), '#3d5a63', 'pintura', 0.001)
        with o.em((0.68, 1.38, 0.032), z=45):
            o.bloco((-0.055, -0.055, 0), (0.055, 0.055, 0.003), '#3d5a63', 'pintura', 0.001)
    return o, lambda cor, v, n, ceu: misto_v(cor, rgb('#6d5a42'), degrau(8.75, 8.25, v[:, 1]) * degrau(0.35, 0.65, nuvem(v * 3, 3)) * 0.55)


# --------------------------------------------------------------------- vila


def casinha(o, L, P, H, parede, telha, porta, janelas, alpendre=False):
    """Casa de vila, de frente para +Z, com alicerce fundo para qualquer barranco."""
    for p, eu, w in (((-L / 2, -3, P / 2), X, L), ((L / 2, -3, P / 2), (0, 0, -1), P), ((L / 2, -3, -P / 2), (-1, 0, 0), L), ((-L / 2, -3, -P / 2), Z, P)):
        o.plano(p, eu, Y, w, H + 3, lambda u, v: misto_v(np.tile(rgb(parede), (len(u), 1)), rgb('#7d776a'), degrau(3.5, 2.9, v)), seg=1.3)
    ang = np.arctan2(1.25, P / 2)
    for s in (-1, 1):
        ev = np.array([0, np.sin(ang), -s * np.cos(ang)])
        q = np.array([0, H - 0.18, s * (P / 2 + 0.36)])
        comp = (P / 2 + 0.36) / np.cos(ang)
        linhas = 4
        with o.eixos(q - np.array([s * (L / 2 + 0.3), 0, 0]), (s, 0, 0), ev):
            for i in range(linhas):  # fiadas largas: de longe, telha é listra
                n = int(L / 1.1)
                for j in range(n):
                    w = (L + 0.6) / n
                    o.tabua(j * w, (j + 1) * w + 0.02, i * comp / linhas, (i + 1) * comp / linhas + 0.03, 0.09 - 0.004 * i, misto(telha, '#6d4234', o.g.uniform(0, 0.7)), 'telha', 0.05, 9, 0.05, 0.12)
    for s in (-1, 1):
        T = np.array([(s * L / 2, H, P / 2), (s * L / 2, H, -P / 2), (s * L / 2, H + 1.16, 0)])
        m = np.tile([float(s), 0, 0], (3, 1))
        o.por(T, _virada(T, np.array([[0, 1, 2]]), m), parede, 'reboco', T[:, [2, 1]], m)
    o.bloco((porta - 0.5, 0, P / 2 - 0.02), (porta + 0.5, 2.15, P / 2 + 0.03), '#5d7a82', 'pintura', 0.01)
    o.bloco((porta - 0.42, 0, P / 2 + 0.03), (porta + 0.42, 2.05, P / 2 + 0.05), '#6d4f3a', 'madeira', 0.01)
    for lado, u in janelas:
        z = P / 2 if lado == 'f' else -P / 2
        s = 1 if lado == 'f' else -1
        o.bloco((u - 0.56, 0.9, z - 0.02 * s), (u + 0.56, 2.1, z + 0.035 * s), '#d8d2bd', 'pintura', 0.01)
        with o.solta('acesa'):
            o.pano([[(u - 0.45, 1.0, z + 0.04 * s), (u + 0.45, 1.0, z + 0.04 * s)], [(u - 0.45, 2.0, z + 0.04 * s), (u + 0.45, 2.0, z + 0.04 * s)]], '#5d6d70', 'lampada', olha=(0, 0, s))
        o.bloco((u - 0.025, 1.0, z), (u + 0.025, 2.0, z + 0.055 * s), '#d8d2bd', 'pintura', 0.004)
    if alpendre:
        with o.eixos((-L / 2, H - 0.85, P / 2 + 1.7), X, (0, 0.55, -1.7)):
            for j in range(6):
                o.bloco((j * L / 6, 0, 0), ((j + 1) * L / 6, 1.8, 0.05), misto(telha, '#6d4234', o.g.uniform(0, 0.7)), 'telha', 0.015, tom=0.1)
        for x in (-L / 2 + 0.1, 0, L / 2 - 0.1):
            o.bloco((x - 0.06, -2, P / 2 + 1.5), (x + 0.06, H - 0.8, P / 2 + 1.62), '#7d6a55', 'madeira', 0.01)


def cada(nome):
    """Uma peça por arquivo lógico: a vila é montada pelo jogo, que conhece o terreno."""
    o = Obra(sum(map(ord, nome)))
    VILA[nome](o)
    return o, None


def capela(o):
    casinha(o, 5.2, 8.5, 4.2, '#d9d4c5', '#9a5038', 0, [])
    o.bloco((-1.1, 0, 4.2), (1.1, 6.6, 6.0), '#d9d4c5', 'reboco', 0.03, 1.5, tom=0.0)
    for s in (-1, 1):
        with o.eixos((-1.3 * s, 6.55, 5.1 + s * 1.05), (s, 0, 0), (0, 1.5, -s * 1.05)):
            o.bloco((0, 0, 0), (2.6, 1.85, 0.08), '#8c4a38', 'telha', 0.02)
    for a, b in (((-0.04, 8.0, 5.06), (0.04, 9.1, 5.14)), ((-0.3, 8.62, 5.06), (0.3, 8.7, 5.14))):
        o.bloco(a, b, FERRO, 'ferro', 0.01)
    o.bloco((-0.62, 0, 5.98), (0.62, 2.5, 6.03), '#5a4636', 'madeira', 0.02)
    with o.solta('acesa'):
        o.torno([(0.0, 0.01), (0.42, 0.01)][::-1], '#7d8d90', 'lampada', 16, (0, 4.4, 6.0), 'z')


def poste(o):
    o.tubo([(0, -1, 0), (0.03, 3, 0), (0, 6.6, 0)], [0.12, 0.1, 0.08], '#6b5a48', 'madeira', 7)
    o.bloco((-0.7, 6.1, -0.05), (0.7, 6.2, 0.05), '#6b5a48', 'madeira', 0.01)
    for x in (-0.6, 0.6):
        o.torno([(0.0, 0.14), (0.035, 0.12), (0.05, 0.04), (0.03, 0.0)], '#7d8f8c', 'louca', 8, (x, 6.2, 0))
    o.tubo([(0, 5.4, 0), (0.6, 5.75, 0), (0.95, 5.7, 0)], 0.022, FERRO, 'ferro', 5)
    o.torno([(0.05, 0.12), (0.2, 0.0), (0.18, -0.01), (0.0, 0.05)], '#4f6568', 'esmalte', 10, (1.0, 5.6, 0))
    with o.solta('acesa'):
        o.torno([(0.0, -0.06), (0.06, -0.03), (0.06, 0.03), (0.0, 0.05)], '#c8c2ae', 'lampada', 8, (1.0, 5.58, 0))


def mourao(o):
    """Um lance de cerca: mourão torto e três fios até o próximo, a 2,6 m em +X."""
    with o.em((0, 0, 0), z=3, x=-2):
        o.bloco((-0.055, -0.5, -0.05), (0.055, 1.12, 0.05), '#7a6954', 'madeira', 0.02, 0.4, torto=0.012)
    for y in (0.4, 0.7, 1.0):
        o.tubo([(0, y, 0.055), (1.3, y - 0.05, 0.055), (2.6, y, 0.055)], 0.006, '#7d776d', 'ferro', 3, tampas=False)


# ------------------------------------------------------------------ plantas


def tufo(o, folhas, alto, abre, larg, cores, flor=None):
    for i in range(folhas):
        a = i * 2.399 + o.g.uniform(-0.3, 0.3)
        h, r = alto * o.g.uniform(0.6, 1.0), abre * o.g.uniform(0.5, 1.0)
        d, lado = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)])
        raiz = d * o.g.uniform(0.01, 0.07)
        t = np.array([0, 0.5, 1.0])
        eixo = raiz + d * (r * t ** 1.8)[:, None] + np.outer(h * (t - 0.18 * t ** 3), Y)
        w = larg * np.array([1.0, 0.8, 0.0])
        v = np.array([eixo[0] - lado * w[0], eixo[0] + lado * w[0], eixo[1] - lado * w[1], eixo[1] + lado * w[1], eixo[2]])
        f = np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4]])
        # Normal para cima: o capim recebe luz como o chão em que está.
        n = unidade(np.tile(np.array([0, 1.0, 0]), (5, 1)) + d * 0.35)
        c = misto(cores[0], cores[1], o.g.uniform()) * np.array([0.62, 0.62, 0.95, 0.95, 1.2])[:, None]
        o.por(v, f, c, 'planta', np.array([[0, 0], [0, 1], [0.5, 0], [0.5, 1], [1, 0.5]]) * larg * 2, n)
        if flor and i % 4 == 0:
            o.torno([(0.0, 0.0), (0.022, 0.012), (0.012, 0.03), (0.0, 0.034)], flor, 'planta', 5, eixo[2])


def arbusto(o, cor=('#4a5f3c', '#6f8248')):
    for i in range(5):
        a = i * 2.4
        p = np.array([np.cos(a) * 0.36, 0.34 + 0.16 * (i % 3), np.sin(a) * 0.32])
        folhagem(o, p, o.g.uniform(0.36, 0.48), cor, 26)


def folhagem(o, p, r, cor, n):
    """Tufo de folhas soltas em volta de uma bola: silhueta picada, sem recorte de textura."""
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        d = np.array([np.cos(a) * (1 - y * y) ** 0.5, y * 0.85 + 0.1, np.sin(a) * (1 - y * y) ** 0.5])
        q = p + d * r * o.g.uniform(0.75, 1.05)
        t = unidade(np.cross(d, o.g.normal(size=3)))
        b = unidade(np.cross(d, t))
        s = r * o.g.uniform(0.42, 0.62)
        v = np.array([q - t * s + d * s * 0.2, q - b * s * 0.42, q + t * s + d * s * 0.35, q + b * s * 0.42])
        c = misto(cor[0], cor[1], o.g.uniform() * 0.6 + max(0, d[1]) * 0.4)
        nn = np.tile(unidade(d + [0, 0.4, 0]), (4, 1))
        o.por(v, _virada(v, np.array([[0, 1, 2], [0, 2, 3]]), nn), c, 'planta', np.array([[0, 0.05], [0.05, 0], [0.1, 0.05], [0.05, 0.1]]), nn)


def coqueiro(o):
    curva = lambda t: np.array([0.9 * max(t, 0) ** 1.7, 6.2 * t, 0.2 * np.sin(t * 3)])
    P = [curva(t) for t in np.linspace(-0.08, 1, 12)]
    o.tubo(P, np.linspace(0.19, 0.1, 12), '#8a7a62', 'barro', 8)
    topo = curva(1.0)
    for i in range(13):
        a, cai = i * 2.399, 0.5 + 0.5 * ((i * 7) % 5) / 4
        d, lado = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)])
        t = np.linspace(0, 1, 9)
        L = o.g.uniform(2.0, 2.5)
        eixo = topo + d * (L * t * (1 - 0.18 * t * cai))[:, None] + np.outer(0.75 * t - 2.1 * cai * t ** 2, Y)
        cor = misto('#5a7140', '#8a9450', o.g.uniform())
        for s in (-1, 1):
            for j in range(8):  # folíolos
                p, q = eixo[j], eixo[j + 1]
                w = 0.52 * np.sin(np.pi * min(1, (j + 1.4) / 9.5)) ** 0.6
                ponta = (p + q) / 2 + lado * s * w + d * 0.22 - np.array(Y) * w * 0.55
                v = np.array([p, q, ponta])
                m = np.tile(unidade(np.array([0, 1.0, 0]) + lado * s * 0.5), (3, 1))
                f = _virada(v, np.array([[0, 1, 2]]), m)
                uv = np.array([[0, 0], [0.2, 0], [0.1, 0.5]])
                o.por(v, f, cor, 'planta', uv, m)
    for i in range(5):
        a = i * 1.26
        rocha(o, topo + [np.cos(a) * 0.2, -0.2, np.sin(a) * 0.2], 0.14, '#7d6b3c', 1, 0.05)


VILA = {
    'casa_a': lambda o: casinha(o, 7, 5.6, 2.8, '#cbbf9f', '#a0563c', -1.2, [('f', 1.6), ('t', -1.5), ('t', 1.5)]),
    'casa_b': lambda o: casinha(o, 6, 5, 2.7, '#8fa9a6', '#94503a', 1.4, [('f', -1.2), ('t', 0.0)], True),
    'casa_c': lambda o: casinha(o, 8.4, 5.8, 2.9, '#c79f8a', '#a65f42', 0, [('f', -2.6), ('f', 2.6), ('t', -2), ('t', 2)]),
    'capela': capela,
    'poste': poste,
    'cerca': mourao,
    'capim_a': lambda o: tufo(o, 8, 0.42, 0.24, 0.02, ('#6f7a48', '#98955a')),
    'capim_b': lambda o: tufo(o, 7, 0.24, 0.2, 0.018, ('#5d7044', '#86904f')),
    'capim_c': lambda o: tufo(o, 7, 0.34, 0.2, 0.018, ('#66754a', '#8f9156'), '#d9cfa4'),
    'arbusto': arbusto,
    'pedra_a': lambda o: rocha(o, (0, 0.1, 0), (0.62, 0.42, 0.5), '#7a7c74', 1, 0.35, 1),
    'pedra_b': lambda o: rocha(o, (0, 0.05, 0), (0.45, 0.36, 0.6), '#6d6f69', 1, 0.45, 5),
    'coqueiro': coqueiro,
}


def mar():
    """Pedra da Moça e a boia que marca o canal."""
    o = Obra(53)
    for p, r, d, s in (((-21, 0.6, 112), (3.4, 2.6, 2.8), 3, 2), ((-20.2, 2.9, 112.3), (1.5, 2.3, 1.3), 3, 9), ((-19.9, 5.0, 112.4), (0.75, 0.85, 0.7), 2, 4), ((-24.5, -0.1, 110.5), (1.9, 1.0, 1.4), 2, 7), ((-17.3, -0.2, 114), (2.0, 0.9, 1.5), 2, 11)):
        rocha(o, p, r, '#454b4a', d, 0.3, s)
    with o.solta('flutua_boia', (7.5, 0, 107)):
        with o.em((7.5, -0.1, 107)):
            o.torno([(0.0, -0.4), (0.55, -0.3), (0.7, 0.0), (0.68, 0.28), (0.5, 0.36), (0.0, 0.38)], '#a8402f', 'pintura', 18)
            for a in np.linspace(0, TAU, 5)[:-1]:
                o.tubo([(np.cos(a) * 0.42, 0.34, np.sin(a) * 0.42), (np.cos(a) * 0.12, 1.9, np.sin(a) * 0.12)], 0.03, '#a8402f', 'pintura', 6)
            for y, r in ((0.95, 0.3), (1.5, 0.2)):
                o.tubo([(np.cos(a) * r, y, np.sin(a) * r) for a in np.linspace(0, TAU, 13)[:-1]], 0.022, '#a8402f', 'pintura', 5, fechado=True)
            o.torno([(0.14, 1.88), (0.14, 1.94), (0.09, 1.95), (0.09, 2.12), (0.0, 2.18)], '#d8cfae', 'esmalte', 12)
    return o, lambda cor, v, n, ceu: misto_v(cor, rgb('#1f2c26'), degrau(1.2, 0.2, v[:, 1]) * (v[:, 0] < 0) * 0.7)
