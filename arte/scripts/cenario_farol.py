"""O farol: torre caiada, escada em caracol, sala da lanterna e varandim."""
import numpy as np

from cenario_casa import X, Y, Z, lampada, misto_v
from cenario_cais import caixote, rolo, tambor
from oficina import TAU, Obra, _quads, _virada, degrau, misto, nuvem, rgb, unidade

C = np.array([60.0, 0.0, 10.0])
Y0, Y1 = 12.0, 33.14
DENTRO, FERRO, VERMELHO, CAL = 2.45, '#46525a', '#9c4034', '#cfc8b5'
VOLTA = 28 * (33.28 - 12) / 112  # altura de uma volta da escada
PORTA = dict(a=np.pi, meia=0.55 / DENTRO, y0=12.0, y1=14.2)
FRESTAS = [dict(a=np.radians(68), meia=0.17 / DENTRO, y0=y, y1=y + 0.95) for y in 12 + VOLTA * (68 / 360 + np.arange(4)) + 1.35]
fora_em = lambda y: 3.0 - 0.28 * (y - 12) / 21.1
ponto = lambda r, a, y: np.stack(np.broadcast_arrays(C[0] + r * np.cos(a), y, C[2] + r * np.sin(a)), -1)


def casca(o, raio, y0, y1, cor, vaos, dentro=False, na=44, seg=0.6):
    """Parede redonda em grade, com vãos. `raio` e `cor` dependem da altura."""
    A = np.linspace(0, TAU, na + 1)
    ys = np.linspace(y0, y1, int((y1 - y0) / seg) + 1)
    for v in vaos:
        for k in (v['a'] - v['meia'], v['a'] + v['meia']):
            A = np.append(A[np.abs(A - k) > 0.04], k)
        for k in (v['y0'], v['y1']):
            if y0 < k < y1:
                ys = np.append(ys[np.abs(ys - k) > 0.14], k)
    A, ys = np.unique(A), np.unique(np.append(ys, (y0, y1)))
    a, y = np.meshgrid(A, ys, indexing='ij')
    v = ponto(raio(y), a, y).reshape(-1, 3)
    n = np.stack([np.cos(a), 0 * a, np.sin(a)], -1).reshape(-1, 3) * (-1 if dentro else 1)
    ma, my = (A[:-1] + A[1:]) / 2, (ys[:-1] + ys[1:]) / 2
    cheio = np.ones((len(ma), len(my)), bool)
    for q in vaos:
        cheio &= ~((np.abs(ma - q['a']) < q['meia'])[:, None] & ((my > q['y0']) & (my < q['y1']))[None])
    k = np.arange(a.size).reshape(a.shape)
    f = _quads(*[x[cheio] for x in (k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])])
    o.por(v, _virada(v, f, n), cor(a.ravel(), y.ravel()), 'reboco', np.stack([a * 2.6, y], -1).reshape(-1, 2), n)


def batente(o, v, cor):
    """Os quatro lados do vão, na espessura da parede."""
    a0, a1, y0, y1 = v['a'] - v['meia'], v['a'] + v['meia'], v['y0'], v['y1']
    r = lambda y: (DENTRO, fora_em(y))
    meio = unidade(np.array([np.cos(v['a']), 0, np.sin(v['a'])]))
    lado = np.array([-meio[2], 0, meio[0]])
    for a, m in ((a0, lado), (a1, -lado)):
        o.pano([[ponto(q, a, y) for q in np.linspace(*r(y), 3)] for y in np.linspace(y0, y1, 5)], cor, 'reboco', olha=m)
    for y, m in ((y0, Y), (y1, (0, -1, 0))):
        o.pano([[ponto(q, a, y) for q in np.linspace(*r(y), 3)] for a in np.linspace(a0, a1, 4)], cor, 'reboco', olha=m)


def torre(o):
    def fora(a, y):
        faixa = np.floor((y - 12) / (21.1 / 9)).astype(int) % 2
        borda = nuvem(np.stack([a * 6, y * 3, 0 * a], -1), 2) - 0.5
        faixa = np.floor((y + borda * 0.05 - 12) / (21.1 / 9)).astype(int) % 2
        c = misto_v(np.tile(rgb(CAL), (len(y), 1)), rgb(VERMELHO), faixa.astype(float))
        escorre = nuvem(np.stack([a * 9, y * 0.35, 0 * a + 7], -1), 3)
        return misto_v(c, rgb('#8a7f6c'), degrau(0.5, 0.8, escorre) * 0.5)

    def por_dentro(a, y):
        c = misto('#b9b7a6', '#a5a89c', nuvem(np.stack([a * 3, y * 0.6, 0 * a], -1), 3))
        barra = degrau(13.32, 13.28, y)
        return misto_v(misto_v(c, rgb('#5f7d80'), barra), rgb('#6f6a58'), degrau(12.5, 12.0, y) * 0.5)
    # Um anel de vértices em cada troca de faixa deixa a pintura com borda limpa.
    casca(o, fora_em, 11.4, 33.1, fora, [PORTA, *FRESTAS], seg=21.1 / 54)
    with o.sem_sombra():
        casca(o, lambda y: 0 * y + DENTRO, Y0, Y1, por_dentro, [PORTA, *FRESTAS], True, seg=0.5)
    for v in (PORTA, *FRESTAS):
        batente(o, v, '#b5b09c')
    # Vidro e cruzeta das frestas; peitoril por fora.
    for v in FRESTAS:
        with o.eixos(ponto(2.62, v['a'], v['y0']), (-np.sin(v['a']), 0, np.cos(v['a'])), Y):
            o.pano([[(-0.17, 0, 0), (0.17, 0, 0)], [(-0.17, 0.95, 0), (0.17, 0.95, 0)]], '#a9c2c4', 'vidro', dupla=False)
            for a, b in (((-0.012, 0, -0.012), (0.012, 0.95, 0.012)), ((-0.17, 0.46, -0.012), (0.17, 0.484, 0.012))):
                o.bloco(a, b, FERRO, 'ferro', 0.004)
            o.bloco((-0.26, -0.09, -0.4), (0.26, 0.0, -0.16), '#a39c88', 'pedra', 0.015)
    # Soco de pedra, soleira e degraus, porta escancarada.
    n = 26
    for k, (y0, y1, r) in enumerate(((11.3, 11.82, 3.42), (11.82, 12.28, 3.3))):
        for i in range(n):
            a0, a1 = (i + k * 0.5) / n * TAU, (i + k * 0.5 + 0.96) / n * TAU
            if abs((a0 + a1) / 2 % TAU - np.pi) < 0.3:
                continue
            o.setor(2.9, r + o.g.uniform(-0.03, 0.03), y0, y1 + o.g.uniform(-0.02, 0.02), a0, a1, 2, misto('#8d887a', '#6f7470', o.g.uniform()), 'pedra', (C[0], C[2]), faces=('topo', 'fora', 'pontas'))
    for x, y in ((56.0, 11.94), (56.45, 11.99)):
        o.bloco((x, 11.4, 9.2), (x + 0.75, y, 10.8), '#8d887a', 'pedra', 0.03, 0.4, torto=0.015)
    for s in (-1, 1):
        for i in range(6):
            o.bloco((56.9, 12 + i * 0.37, 10 + s * 0.56), (57.12, 12.36 + i * 0.37, 10 + s * (0.86 if i % 2 else 0.76)), misto('#a39c88', '#8d887a', o.g.uniform()), 'pedra', 0.02)
    o.bloco((56.88, 14.2, 9.08), (57.14, 14.55, 10.92), '#a39c88', 'pedra', 0.025, 0.5)
    with o.em((56.98, 12.02, 9.44), y=62):
        for i in range(5):
            o.bloco((-0.025, 0, -1.06 + i * 0.212), (0.025, 2.14, -0.855 + i * 0.212), '#4f6d74', 'pintura', 0.006, 0.5)
        for y in (0.25, 1.0, 1.75):
            o.bloco((0.025, y, -1.04), (0.055, y + 0.12, -0.02), FERRO, 'ferro', 0.006)


def base(o):
    # Lajes em anéis, sobre a terra escura.
    with o.sem_sombra():
        o.setor(0, DENTRO, 11.9, 11.985, 0, TAU, 32, '#454239', 'terra', (C[0], C[2]), faces=('topo',))
        for r0, r1, n in ((0.0, 0.42, 1), (0.44, 1.05, 7), (1.07, 1.72, 12), (1.74, 2.45, 17)):
            for i in range(n):
                a0, a1 = i / n * TAU + r0, (i + 1) / n * TAU + r0 - (0.018 / max(r1, 0.3) if n > 1 else 0)
                o.setor(r0, r1, 11.98, 12 + o.g.uniform(-0.005, 0.003), a0, a1, 24 if n == 1 else 3, misto('#7d7a6e', '#66675f', o.g.uniform()), 'pedra', (C[0], C[2]), faces=('topo',), nv=2)
    # Encostados na parede: barril, caixote, corda, vassoura, quadro de força.
    with o.em((58.45, 12, 11.55)):
        o.torno([(0.0, 0.0), (0.2, 0.0), (0.245, 0.2), (0.255, 0.36), (0.245, 0.52), (0.2, 0.72), (0.18, 0.72), (0.18, 0.69), (0.0, 0.69)], '#7d5f42', 'madeira', 18)
        for y, r in ((0.1, 0.226), (0.25, 0.252), (0.48, 0.25), (0.62, 0.226)):
            o.torno([(r + 0.002, y - 0.02), (r + 0.008, y), (r + 0.002, y + 0.02)], FERRO, 'ferro', 18)
    with o.em((60.0, 0, 11.75), y=6):
        caixote(o, (-0.3, 12, -0.2), (0.3, 12.42, 0.2))
    tambor(o, (61.0, 12, 8.05), '#8a6a3c', 0.2, 0.5)
    with o.em(ponto(2.42, np.radians(222), 13.95), y=48):
        rolo(o, (0, 0, 0), 0.2, 4, 0.016)
    with o.em(ponto(2.4, np.radians(200), 13.5), y=70):
        o.bloco((-0.16, 0, 0), (0.16, 0.42, 0.1), '#5d6b66', 'esmalte', 0.01)
        o.bloco((-0.13, 0.03, 0.1), (0.13, 0.39, 0.11), '#6b7a74', 'esmalte', 0.006)
        o.tubo([(0, 0.42, 0.04), (0, 1.4, 0.03)], 0.012, FERRO, 'ferro', 6)
    with o.em((58.95, 12, 7.95), x=-9, z=5):
        o.tubo([(0, 0.2, 0), (0, 1.45, 0)], 0.013, '#a5824f', 'madeira', 6)
        o.bloco((-0.13, 0, -0.03), (0.13, 0.22, 0.03), '#b09a5c', 'corda', 0.01)
    # Gancho do boné.
    with o.em((58.0, 13.78, 8.8), y=59):
        o.tubo([(0, 0, -0.06), (0, -0.02, 0.05), (0, 0.03, 0.08)], 0.009, FERRO, 'ferro', 6)


def escada(o):
    n, ri, re = 112, 1.1, 2.4
    passo = (33.28 - 12) / n
    d = TAU / 28
    aro = lambda r, dy, i: ponto(r, i * d, 12 + i * passo + dy)
    I = np.arange(0, n + 1)
    with o.sem_sombra():
        for i in range(n):
            y = 12 + (i + 1) * passo
            a0, a1 = i * d - 0.02, (i + 1) * d + 0.015
            P = [[ponto(r, a, y) for r in (ri, (ri + re) / 2, re)] for a in np.linspace(a0, a1, 3)]
            uv = [[(r * 0.9, a * 1.8) for r in (ri, (ri + re) / 2, re)] for a in np.linspace(a0, a1, 3)]
            o.pano(P, '#323b41', 'grelha', dupla=False, uv=uv)
    for i in range(n):  # bocel de cada degrau
        y = 12 + (i + 1) * passo
        o.tubo([ponto(ri, i * d - 0.02, y - 0.012), ponto(re, i * d - 0.02, y - 0.012)], 0.021, '#98a2a2', 'ferro', 4, tampas=False)
    for r, s in ((ri, -1), (re, 1)):  # banzos
        for lado in (-1, 1):
            q = r + 0.012 * lado
            f = np.stack([aro(q, 0.03, I), aro(q, 0.21, I)])
            m = np.stack([np.cos(I * d), 0 * I, np.sin(I * d)], -1) * lado
            v = f.reshape(-1, 3)
            k = np.arange(2 * (n + 1)).reshape(2, -1)
            nn = np.concatenate([m, m])
            o.por(v, _virada(v, _quads(k[0, :-1], k[0, 1:], k[1, 1:], k[1, :-1]), nn), FERRO, 'ferro', np.stack([np.tile(I * d * r, 2), np.repeat([0, 0.18], n + 1)], 1), nn)
    # Corrimão do vão: gasto e claro de tanta mão.
    o.tubo([aro(ri, 0.98, i) for i in I], 0.022, '#a9a08a', 'metal', 6)
    o.tubo([aro(ri, 0.55, i) for i in I], 0.009, FERRO, 'ferro', 4)
    for i in range(0, n + 1, 2):
        o.tubo([aro(ri, 0.12, i), aro(ri, 0.98, i)], 0.011, FERRO, 'ferro', 4, tampas=False)
    # Pingos de cera, de dez em dez degraus.
    for i in range(6, n, 10):
        for k in range(4):
            p = ponto(o.g.uniform(1.4, 2.0), (i + o.g.uniform(0.25, 0.75)) * d, 12 + (i + 1) * passo)
            o.torno([(o.g.uniform(0.012, 0.03), 0.0), (0.01, 0.006), (0.0, 0.007)], '#e2d9bd', 'louca', 6, p)
    # Travessas de ferro, com a lâmpada pendurada no vão.
    for id_, y in (('farol_base', 14.4), ('escada_meio', 25)):
        topo = y + 1.9
        o.tubo([(58.9, topo + 0.2, 10), (60, topo, 10), (61.1, topo + 0.2, 10)], 0.006, '#26282a', 'borracha', 4)
        o.tubo([(60, y + 0.1, 10), (60, topo, 10)], 0.006, '#26282a', 'borracha', 4)
        lampada(o, id_, (60, y + 0.1, 10), 0.13)


def lanterna(o):
    c = (C[0], C[2])
    P = '#66727a'
    y0, y1 = 33.14, 33.28
    a0, a1 = np.radians(35), np.radians(325)
    # Piso de chapa, com o vão da escada.
    for k in range(10):
        b0, b1 = a0 + (a1 - a0) * k / 10, a0 + (a1 - a0) * (k + 1) / 10
        o.setor(1.1, 2.45, y0, y1, b0 + 0.004, b1 - 0.004, 4, misto(P, '#5b5a55', o.g.uniform()), 'ferro', c, nv=3, faces=('topo', 'fundo') if 0 < k < 9 else 'todas')
    o.setor(0, 1.1, y0, y1, 0, TAU, 28, '#5f696e', 'ferro', c)
    # Varandim: chapa, mísulas, grade.
    for k in range(18):
        b0, b1 = k / 18 * TAU, (k + 1) / 18 * TAU
        o.setor(2.4, 3.9, y0, y1, b0 + 0.003, b1 - 0.003, 3, misto('#59656c', '#6b6257', o.g.uniform()), 'ferro', c, nv=2, faces=('topo', 'fundo', 'fora'))
        with o.em(ponto(0, 0, 0) * 0 + C, y=-np.degrees(b0)):
            linha = [(2.72, 32.1), (2.8, 32.12), (3.15, 32.62), (3.7, 33.0), (3.8, 33.13), (2.72, 33.13)]
            for z, s in ((-0.04, -1), (0.04, 1)):
                v = np.array([(x, y, z) for x, y in linha])
                f = np.array([[5, 0, 1], [5, 1, 2], [5, 2, 3], [5, 3, 4]])
                nn = np.tile([0, 0, float(s)], (6, 1))
                o.por(v, _virada(v, f, nn), '#5d686d', 'ferro', v[:, :2], nn)
            o.pano([[(x, y, z) for z in (-0.04, 0.04)] for x, y in linha[:5]], '#5d686d', 'ferro', olha=(0.7, -0.7, 0))
    o.setor(2.7, 3.02, 31.85, 32.1, 0, TAU, 40, CAL, 'reboco', c, faces=('topo', 'fora', 'fundo'))
    volta = lambda r, y, n=56: [ponto(r, a, y) for a in np.linspace(0, TAU, n + 1)[:-1]]
    for y, r, m in ((34.3, 0.024, 'metal'), (33.98, 0.011, 'ferro'), (33.66, 0.011, 'ferro'), (33.36, 0.011, 'ferro')):
        o.tubo(volta(3.82, y), r, '#7d857f' if m == 'metal' else FERRO, m, 6 if m == 'metal' else 4, fechado=True)
    for k in range(36):
        o.tubo([ponto(3.82, k / 36 * TAU, 33.28), ponto(3.82, k / 36 * TAU, 34.3)], 0.017 if k % 3 == 0 else 0.01, FERRO, 'ferro', 5, tampas=False)
    for frase, da in (('H', 1.2), ('I', -0.6)):  # riscadas na grade, perto da porta
        a = np.radians(131 + da)
        with o.em(ponto(3.795, a, 34.3), y=90 - np.degrees(a) + 180):
            o.texto(frase, (0, 0, 0.002), 0.035, '#a4552f', 'ferro', esp=0.0006)
    # Gaiola: montantes, base de chapa, vidros, porta baixa.
    r = 2.45
    porta = np.radians(115)
    for k in range(12):
        b0, b1 = k / 12 * TAU, (k + 1) / 12 * TAU
        p0, p1 = ponto(r, b0, 33.28), ponto(r, b1, 33.28)
        L = np.linalg.norm(p1 - p0)
        o.tubo([p0, p0 + [0, 3.12, 0]], 0.038, '#54616a', 'ferro', 7)
        # Olhando de dentro: X local segue o ângulo, Z local aponta para o centro.
        with o.eixos(p1, p0 - p1, Y):
            tem_porta = b0 < porta < b1
            metal = k == 10  # a parede dos riscos de lápis
            chapa = 2.35 if metal else 0.55
            if not tem_porta:
                o.bloco((0.03, 0, -0.02), (L - 0.03, chapa, 0.015), '#b7bdaf' if metal else '#7d8a86', 'esmalte' if metal else 'ferro', 0.006, 0.4)
                for x in np.arange(0.1, L - 0.05, 0.15):
                    for y in (0.05, chapa - 0.05):
                        o.torno([(0.011, 0.0), (0.008, 0.006), (0.0, 0.008)], '#6d777a', 'ferro', 6, (x, y, 0.015), 'z')
            else:
                o.bloco((L - 0.12, 0, -0.02), (L, 3.12, 0.02), '#7d8a86', 'ferro', 0.006, 0.6)
                o.bloco((0, 0, -0.02), (L - 0.12 - 0.9, 3.12, 0.02), '#7d8a86', 'ferro', 0.006, 0.6)
                o.bloco((0, 1.75, -0.02), (L, 1.85, 0.02), '#7d8a86', 'ferro', 0.006, 0.6)
                chapa = 1.85
                with o.em((L - 0.14, 0.03, -0.03), y=168):  # folha aberta para fora, encostada na gaiola
                    o.bloco((-0.86, 0, -0.018), (0, 1.7, 0.018), '#6b7f84', 'ferro', 0.008, 0.5)
                    o.torno([(0.028, 0.0), (0.028, 0.03), (0.0, 0.035)], '#b08a3e', 'latao', 12, (-0.76, 0.85, 0.018), 'z')
            for y in (chapa, 1.9 if chapa < 1.8 else None, 3.08):
                if y:
                    o.bloco((0.02, y - 0.018, -0.022), (L - 0.02, y + 0.018, 0.022), '#54616a', 'ferro', 0.005)
            o.pano([[(0.03, chapa, 0), (L - 0.03, chapa, 0)], [(0.03, 3.08, 0), (L - 0.03, 3.08, 0)]], '#b4cccc', 'vidro', dupla=False)
    # Cúpula, forro e para-raios.
    perfil = [(2.9, 36.32), (2.92, 36.4), (2.7, 36.62), (2.2, 37.1), (1.5, 37.62), (0.75, 38.0), (0.34, 38.16), (0.3, 38.36), (0.34, 38.46), (0.2, 38.62), (0.06, 38.7), (0.03, 39.6), (0.0, 39.75)]
    o.torno(perfil, '#8a3b30', 'ferro', 28, C)
    with o.sem_sombra():
        o.torno([(0.0, 37.55), (1.3, 37.3), (2.1, 36.75), (2.5, 36.42), (2.9, 36.32)], '#7d7a70', 'ferro', 28, C)
    for k in range(12):
        a = k / 12 * TAU
        o.tubo([ponto(x + 0.015, a, y + 0.01) for x, y in perfil[1:7]], 0.022, '#6f2f28', 'ferro', 4)
    lampada(o, 'lanterna', (59, 36.1, 10.8), 0.1, 1.1)
    # Banquinho de criança e a tábua baixa onde fica o pires.
    with o.em((61.38, 33.28, 11.25), y=30):
        o.bloco((-0.17, 0.19, -0.11), (0.17, 0.215, 0.11), '#a5774c', bisel=0.008)
        for x in (-0.13, 0.13):
            o.bloco((x - 0.012, 0, -0.09), (x + 0.012, 0.19, 0.09), '#8a6240', bisel=0.006)
    with o.em((60.9, 33.28, 11.7), y=-14):
        o.bloco((-0.2, 0, -0.13), (0.2, 0.115, 0.13), '#7d5f42', bisel=0.01, seg=0.2)
    # Pano dos vidros e balde, no canto.
    with o.em((58.2, 33.28, 8.75)):
        o.torno([(0.0, 0.01), (0.1, 0.01), (0.135, 0.25), (0.14, 0.255), (0.13, 0.25), (0.095, 0.02)], '#8a9698', 'metal', 14)
        o.pano([[(0.14 * np.cos(a) * k, 0.255 - 0.12 * max(0, k - 0.9) * 8 + 0.01 * np.sin(a * 5), 0.14 * np.sin(a) * k) for a in np.linspace(0.2, 1.6, 7)] for k in (0.7, 0.95, 1.05)], '#c7b48a', 'tecido')


def sujar(cor, v, n, ceu):
    x, y, z = (v - C).T
    # Um caminho limpo no pó: da porta ao pé da escada.
    chao = (np.abs(y - 12) < 0.03) & (np.hypot(x, z) < 2.5)
    d = np.full(len(v), 9.0)
    linha = np.array([(-2.6, 0.0), (-1.2, -0.1), (-0.2, -0.7), (0.5, -1.4), (1.5, -1.0), (1.9, -0.1)])
    for a, b in zip(linha[:-1], linha[1:]):
        t = np.clip(((np.stack([x, z], 1) - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = np.minimum(d, np.hypot(x - a[0] - (b - a)[0] * t, z - a[1] - (b - a)[1] * t))
    return misto_v(cor, rgb('#a59f8c'), chao * degrau(0.22, 0.5, d + (nuvem(v * 5, 2) - 0.5) * 0.2) * 0.6)


def farol():
    o = Obra(31)
    torre(o)
    with o.solta('miolo'):
        base(o)
        escada(o)
    lanterna(o)
    return o, sujar
