"""Peças de personagem: rosto, olhos, cabelo, roupa e calçado. Cada função devolve uma ou mais Partes."""
import numpy as np

from corpo import EXPRESSOES, OLHARES, PELE, raio_ate, vestir
from malha import (Parte, alisar, bordas, bvh, curvatura, degrau, grade, normais, nuvem, oclusao, recorte, ruido, unidade,
                   uv_grade, virar)

#: Onde cada coisa mora no atlas (x0, y0, x1, y1).
CAIXAS = {
    'rosto': (0.012, 0.512, 0.488, 0.992),
    'saia': (0.507, 0.007, 0.993, 0.148),
    'gola': (0.507, 0.157, 0.743, 0.203),
    'cinto': (0.507, 0.209, 0.743, 0.235),
    'peito': (0.757, 0.157, 0.993, 0.333),
    'sapato': (0.507, 0.242, 0.743, 0.333),
    'cabelo': (0.007, 0.007, 0.243, 0.288),
    'barba': (0.412, 0.007, 0.493, 0.288),
    'olho': (0.257, 0.007, 0.373, 0.123),
    'boca': (0.257, 0.137, 0.323, 0.203),
    'dente': (0.333, 0.137, 0.373, 0.203),
    'escuro': (0.257, 0.213, 0.277, 0.233),
    'metal': (0.283, 0.213, 0.303, 0.233),
    'calota': (0.257, 0.242, 0.403, 0.288),
}
LADOS = (('l', 1), ('r', -1))


def rgb(hexa):
    h = hexa.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mistura(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) else t
    return a * (1 - t) + b * t


def caixa_de(nome, uv):
    x0, y0, x1, y1 = CAIXAS[nome]
    return (uv[:, 0] - x0) / (x1 - x0), (uv[:, 1] - y0) / (y1 - y0)


def pincelada(p, escala, forca, n=5):
    """Tinta em camadas: manchas alongadas com poucos tons, como pincel largo."""
    r = nuvem(np.asarray(p) * escala, 3)
    t = np.clip((r - 0.25) / 0.5, 0, 1) * n
    passo = (np.floor(t) + degrau(0.3, 0.7, t - np.floor(t))) / n
    return 1 + (passo - 0.5) * 2 * forca


def chapado(cor):
    return lambda p, n, d, uv: np.tile(rgb(cor), (len(p), 1))


# ---------------------------------------------------------------- pele


def _uv_do_rosto(c, v, f, uv_original):
    """Cilindro em volta da cabeça, com o rosto ocupando três quartos da largura."""
    x0, y0, x1, y1 = CAIXAS['rosto']
    q = v[f]
    teta = np.arctan2(q[..., 0], -(q[..., 1] - c.centro[1]))
    meio = np.arctan2(q[..., 0].mean(1), -(q[..., 1].mean(1) - c.centro[1]))
    teta = teta + np.where(teta - meio[:, None] > np.pi, -2 * np.pi, 0) + np.where(meio[:, None] - teta > np.pi, 2 * np.pi, 0)
    t = np.abs(teta) / np.pi
    u = 0.5 + 0.5 * np.sign(teta) * np.where(t < 0.5, 1.5 * t, 0.5 + 0.5 * t)
    z0, z1 = v[:, 2].min(), v[:, 2].max()
    s = (q[..., 2] - z0) / (z1 - z0)
    uv = np.stack([x0 + u * (x1 - x0), y0 + s * (y1 - y0)], -1)
    # O avesso da boca tem ilha própria no desenho original: vai para o seu canto do atlas.
    dentro = (uv_original[..., 0] > 0.75).all(1) & (uv_original[..., 1] < 0.145).all(1)
    a0, b0, a1, b1 = CAIXAS['boca']
    boca = (uv_original - [0.75, 0.005]) / [0.18, 0.14] * [a1 - a0, b1 - b0] + [a0, b0]
    uv[dentro] = np.clip(boca[dentro], [a0, b0], [a1, b1])
    return uv, dentro


def rosto(c, tom, corte_do_pescoco=0.045):
    """Cabeça e pescoço, com a boca por dentro."""
    v = c.v[:PELE]
    pescoco = c.osso['neck_01'][0]
    perto = np.linalg.norm((v - pescoco) * [1, 1, 1.4], axis=1) < 0.125
    manter = np.isin(c.dono, ['head', 'neck_01'])[:PELE] | (perto & (v[:, 2] > pescoco[2] - corte_do_pescoco - 0.06))
    f, usados, faces = recorte(c.pele, manter)
    vv = c.v[usados]
    uv, dentro = _uv_do_rosto(c, vv, f, c.uv_pele[faces])
    labios = np.zeros(len(c.v))
    labios[c.grupos['lips']] = 1
    couro = np.zeros(len(c.v))
    couro[c.grupos['scalp']] = 1
    n = normais(vv, f)
    ceu = oclusao(vv, n, c.arvore, 20, 0.09)
    cilios = np.concatenate([c.v[c.grupos[f'helper-{s}-eyelashes-{k}']] for s in 'lr' for k in (1, 2)])
    cilios = cilios[cilios[:, 2] > c.olho[2] - 0.001]
    dist = np.sqrt(((vv[:, None] - cilios[None]) ** 2).sum(-1)).min(1)
    ex = c.olho[0]
    a = np.abs(vv[:, 0])
    bochecha = np.exp(-(((a - ex * 1.28) / 0.021) ** 2 + ((vv[:, 2] - (c.olho[2] * 0.52 + c.boca[2] * 0.48)) / 0.017) ** 2)) * (vv[:, 1] < c.centro[1])
    ponta = np.exp(-(np.linalg.norm(vv - c.nariz, axis=1) / 0.016) ** 2)
    orelhas = np.zeros(len(c.v))
    orelhas[c.grupos['ears']] = 1
    fora = np.ones(len(vv))
    fora[np.unique(f[dentro])] = 0
    rubor = np.clip(bochecha + ponta * 0.8 + orelhas[usados] * 0.8, 0, 1) * fora
    pele_ = Parte(vv, f, uv, c.w[usados], _pintar_rosto(c, tom), {k: c.formas[k][usados] for k in EXPRESSOES},
                  dict(labios=labios[usados], couro=couro[usados], ceu=ceu, cilio=dist, rubor=rubor, curva=curvatura(vv, f)), rubor,
                  lambda x: np.hypot(x[:, 0], x[:, 1] - c.centro[1]))
    # A ilha da boca é pintada à parte, para não disputar os mesmos pontos do rosto.
    return pele_


def _pintar_rosto(c, tom):
    base, quente, sombra, labio, pelo = (rgb(tom[k]) for k in ('pele', 'quente', 'sombra', 'labio', 'pelo'))
    ex, _, ez = c.olho
    x0, y0, x1, y1 = CAIXAS['boca']
    grossa, arco = tom.get('sobrancelha', (0.0036, 0.021))

    def pintar(p, n, d, uv):
        x, z = np.abs(p[:, 0]), p[:, 2]
        frente = degrau(0.1, -0.35, n[:, 1])
        cor = np.tile(base, (len(p), 1))
        cor = mistura(cor, sombra, 0.62 * degrau(0.95, 0.35, d['ceu']))
        cor = mistura(cor, quente, 0.42 * d['rubor'])
        # Planos do rosto: luz na testa, no osso do nariz e na bochecha; sombra sob o maxilar e nas têmporas.
        cor = cor * (1 + 0.05 * degrau(ez + 0.02, ez + 0.055, z) * frente)[:, None]
        cor = cor * (1 + 0.09 * np.exp(-((x / 0.006) ** 2 + ((z - (ez * 0.6 + c.nariz[2] * 0.4)) / 0.02) ** 2)))[:, None]
        cor = mistura(cor, sombra, 0.4 * degrau(c.queixo + 0.018, c.queixo - 0.012, z) * (0.4 + 0.6 * degrau(0.0, -0.5, n[:, 2])))
        cor = mistura(cor, sombra, 0.22 * degrau(ex * 1.5, ex * 2.1, x) * frente)
        cor = cor * (1 + np.clip(d['curva'] * 0.55, -0.12, 0.09))[:, None]
        # Pálpebra e olheira.
        ox, oz = (x - ex) / 0.021, (z - ez)
        palpebra = np.exp(-(ox ** 2 + ((oz - 0.0115) / 0.0055) ** 2)) * frente
        cor = mistura(cor, sombra, 0.5 * palpebra)
        cor = mistura(cor, sombra * [1, 0.95, 1.05], tom.get('olheira', 0.2) * np.exp(-(ox ** 2 + ((oz + 0.0125) / 0.005) ** 2)) * frente)
        # Lábios, com a linha do meio mais escura.
        cor = mistura(cor, labio, tom.get('forca_do_labio', 0.8) * degrau(0.25, 0.75, d['labios']))
        cor = mistura(cor, sombra * 0.55, 0.75 * np.exp(-((z - c.boca[2] - 0.0005) / 0.0014) ** 2) * degrau(c.meia_boca * 1.05, c.meia_boca * 0.85, x) * frente * degrau(0.3, 0.8, d['labios']))
        # Barba por fazer, rugas e sardas pedidas pela ficha.
        if 'rugas' in tom:
            sulco = np.exp(-(((x - (c.meia_boca * 1.05 + (z - c.boca[2]) * -0.1 + 0.004)) / 0.0022) ** 2)) * degrau(c.boca[2] - 0.004, c.boca[2] + 0.01, z) * degrau(c.nariz[2] + 0.012, c.nariz[2], z)
            testa = sum(np.exp(-((z - ez - h - 0.003 * np.cos(x * 60)) / 0.0011) ** 2) for h in (0.037, 0.046, 0.055)) * degrau(0.04, 0.02, x)
            pe = sum(np.exp(-((oz - 0.002 - k * (x - ex - 0.017)) / 0.0011) ** 2) for k in (0.45, 0.0, -0.45)) * degrau(ex + 0.017, ex + 0.021, x) * degrau(ex + 0.036, ex + 0.026, x)
            cor = mistura(cor, sombra * 0.85, np.clip(tom['rugas'] * (sulco + testa + pe), 0, 0.8) * frente)
        cor = cor * pincelada(p, [70, 70, 55], 0.045)[:, None]
        cor = cor * (1 + 0.03 * (nuvem(p * 260, 2) - 0.5))[:, None]
        if tom.get('sardas'):
            pinta = degrau(0.78, 0.86, ruido(p * 330)) * np.exp(-(((x - ex * 0.8) / 0.03) ** 2 + ((z - c.nariz[2] - 0.012) / 0.014) ** 2))
            cor = mistura(cor, sombra, tom['sardas'] * pinta)
        # Sobrancelha: arco que afina para fora, com falhas de pelo.
        t = np.clip((x - ex * 0.42) / (ex * 1.62 - ex * 0.42), 0, 1)
        meio = ez + arco + tom.get('curva_da_sobrancelha', 0.006) * np.sin(t * 2.3) - 0.004 * t ** 2
        larg = grossa * (1 - 0.72 * t ** 1.6) * degrau(-0.02, 0.10, (x - ex * 0.42) / ex)
        fio = 1 + 0.5 * (ruido(np.stack([x * 420 - z * 300, z * 60, p[:, 1] * 0], 1)) - 0.5)
        sob = degrau(1.15, 0.7, np.abs(z - meio) / np.maximum(larg * fio, 1e-5)) * degrau(ex * 1.66, ex * 1.58, x) * frente
        cor = mistura(cor, pelo, 0.9 * sob)
        # Cílio pintado na linha da pálpebra.
        cor = mistura(cor, rgb('#231714'), 0.85 * degrau(0.0015, 0.0006, d['cilio']))
        # Raiz do cabelo.
        cor = mistura(cor, pelo * 0.8, tom.get('raiz', 0.9) * degrau(0.35, 0.8, d['couro'] + 0.35 * (nuvem(p * 120, 2) - 0.5)))
        boca = (uv[:, 0] >= x0 - 1e-3) & (uv[:, 0] <= x1 + 1e-3) & (uv[:, 1] >= y0 - 1e-3) & (uv[:, 1] <= y1 + 1e-3)
        cor[boca] = rgb('#4a1d1b')
        return cor

    return pintar


def olhos(c, iris):
    """Globos com íris pintada; o olhar é uma forma de expressão, como a boca."""
    partes = []
    aneis, gomos, abre = 11, 18, np.radians(112)
    for s, nome in ((1, 'l'), (-1, 'r')):
        centro = c.olho * [s, 1, 1]
        r = c.raio_do_olho * 1.0
        a = np.linspace(0, 1, aneis) ** 0.9 * abre
        b = np.arange(gomos) / gomos * 2 * np.pi
        A, B = np.meshgrid(a, b, indexing='ij')
        d = np.stack([np.sin(A) * np.cos(B), -np.cos(A), np.sin(A) * np.sin(B)], -1).reshape(-1, 3)
        v = centro + d * r
        f = virar(grade(aneis, gomos, True))
        x0, y0, x1, y1 = CAIXAS['olho']
        raio = (A / abre * 0.5).reshape(-1)
        plano = np.stack([(x0 + x1) / 2 + raio * np.cos(B).reshape(-1) * (x1 - x0), (y0 + y1) / 2 + raio * np.sin(B).reshape(-1) * (y1 - y0)], -1)
        formas = {}
        for k, (sobe, vira) in OLHARES.items():
            gx, gz = np.radians(sobe), np.radians(vira)
            rx = np.array([[1, 0, 0], [0, np.cos(gx), -np.sin(gx)], [0, np.sin(gx), np.cos(gx)]])
            rz = np.array([[np.cos(gz), -np.sin(gz), 0], [np.sin(gz), np.cos(gz), 0], [0, 0, 1]])
            formas[k] = (d @ (rz @ rx).T - d) * r
        w = np.tile(c.pesos(head=1), (len(v), 1))
        partes.append(Parte(v, f, plano[f], w, _pintar_olho(iris) if s == 1 else None, formas))
        for k in (1, 2):
            g = c.grupos[f'helper-{nome}-eyelashes-{k}']
            marca = np.zeros(len(c.v), bool)
            marca[g] = True
            marca &= c.v[:, 2] > c.olho[2] - 0.002  # só os de cima
            ff, us, _ = recorte(c.f, marca)
            if not len(ff):
                continue
            x0, y0, x1, y1 = CAIXAS['escuro']
            uv = np.full(ff.shape + (2,), [(x0 + x1) / 2, (y0 + y1) / 2]) + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.004
            partes.append(Parte(c.v[us], ff, uv, np.tile(c.pesos(head=1), (len(us), 1)), None,
                                {n: c.formas[n][us] for n in ('piscar', 'olhos_abertos', 'olhos_apertados')}))
    dentes = np.zeros(len(c.v), bool)
    dentes[np.concatenate([c.grupos['helper-upper-teeth'], c.grupos['helper-lower-teeth']])] = True
    f, us, _ = recorte(c.f, dentes)
    x0, y0, x1, y1 = CAIXAS['dente']
    uv = np.full(f.shape + (2,), [(x0 + x1) / 2, (y0 + y1) / 2]) + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.012
    partes.append(Parte(c.v[us], f, uv, np.tile(c.pesos(head=1), (len(us), 1)), chapado('#cfc4ae'),
                        {n: c.formas[n][us] for n in ('boca_aberta',)}))
    return partes


def _pintar_olho(iris):
    cor_iris = rgb(iris)

    def pintar(p, n, d, uv):
        u, v = caixa_de('olho', uv)
        x, y = u - 0.5, v - 0.5
        r = np.hypot(x, y) * 112 / 0.5  # graus a partir do centro da pupila
        a = np.arctan2(y, x)
        cor = np.tile(rgb('#ece4d6'), (len(u), 1))
        cor = mistura(cor, rgb('#c79f8c'), 0.55 * degrau(48, 82, r))
        cor = mistura(cor, rgb('#7f6a63'), 0.45 * degrau(0.06, 0.2, y))
        raios = 0.8 + 0.4 * ruido(np.stack([a * 9, r * 0.05, r * 0], 1))
        dentro = cor_iris * (raios * (0.95 + 0.6 * degrau(0.09, -0.1, y)))[:, None]
        cor = mistura(cor, dentro, degrau(34, 31.5, r))
        cor = mistura(cor, cor_iris * 0.28, np.exp(-((r - 31) / 3.2) ** 2))
        cor = mistura(cor, rgb('#120c0b'), degrau(15.5, 13.5, r))
        brilho = np.hypot(x + 0.045, y - 0.055)
        cor = mistura(cor, np.ones(3), degrau(0.027, 0.02, brilho))
        return mistura(cor, np.ones(3), 0.35 * degrau(0.02, 0.01, np.hypot(x - 0.05, y + 0.055)))

    return pintar


def maos(c, tom, ate=0.80):
    """Mãos e a parte do antebraço que a manga deixa ver."""
    v = c.v[:PELE]
    manter = np.zeros(PELE, bool)
    for lado, s in LADOS:
        perto = (v[:, 0] * s > 0.15) & (c.dono[:PELE] != 'upperarm') & np.isin(c.dono[:PELE], ['lowerarm', 'hand', 'thumb_01', 'thumb_02', 'thumb_03', *[f'{d}_0{k}' for d in ('index', 'middle', 'ring', 'pinky') for k in (1, 2, 3)]])
        manter |= perto & (c.no_braco(v, lado) > ate)
    f, us, faces = recorte(c.pele, manter)
    o = c.uv_pele[faces]
    mao = o[..., 1].max(1) < 0.21
    uv = (o - [0.355, 0.0]) + [0.004, 0.297]
    # Antebraço à mostra: reaproveita a ilha do corpo, que ali não tem roupa.
    uv[~mao] = uv_do_corpo(o[~mao])
    unhas = np.zeros(len(c.v))
    unhas[c.grupos['fingernails']] = 1
    vv = c.v[us]
    ceu = oclusao(vv, c.n[us], c.arvore, 16, 0.05)
    base, quente, sombra = rgb(tom['pele']), rgb(tom['quente']), rgb(tom['sombra'])
    pontas = np.isin(c.dono[us], ['index_03', 'middle_03', 'ring_03', 'pinky_03', 'thumb_03']).astype(float)
    agua = tom.get('maos_vermelhas', 0.0)

    def pintar(p, n, d, uv_):
        cor = np.tile(base, (len(p), 1))
        cor = mistura(cor, sombra, 0.6 * degrau(0.9, 0.3, d['ceu']))
        cor = mistura(cor, quente, np.clip(0.25 * d['pontas'] + agua * d['mao'], 0, 0.7))
        cor = cor * (1 + np.clip(d['curva'] * 0.5, -0.12, 0.08))[:, None]
        cor = mistura(cor, mistura(base, np.array([0.95, 0.8, 0.75]), 0.45), 0.7 * degrau(0.4, 0.8, d['unhas']))
        return cor * pincelada(p, [70, 70, 55], 0.05)[:, None]

    so_mao = (~np.isin(c.dono[us], ['lowerarm'])).astype(float)
    return Parte(vv, f, uv, c.w[us], pintar, {}, dict(ceu=ceu, pontas=pontas, unhas=unhas[us], curva=curvatura(vv, f), mao=so_mao))


def uv_do_corpo(o):
    return (o - [0.0, 0.13]) * 0.652 + [0.505, 0.42]


# ---------------------------------------------------------------- tecido


def tecido(cor, trama=(26, 26, 9), forca=0.07, desenho=None, gasto=0.0):
    """Pano pintado: dobra escura, quina clara, pincelada no fio e os desenhos próprios da peça."""
    base = rgb(cor)
    escuro = base * [0.42, 0.44, 0.52]
    claro = np.clip(base * 1.22 + 0.05, 0, 1)

    def pintar(p, n, d, uv):
        c = np.tile(base, (len(p), 1))
        c = c * pincelada(p, trama, forca)[:, None]
        if desenho:
            c = desenho(c, p, n, d, uv)
        ceu = d.get('ceu', np.ones(len(p)))
        c = mistura(c, c * escuro / np.maximum(base, 0.02), 0.85 * degrau(0.92, 0.25, ceu))
        k = d.get('curva', np.zeros(len(p)))
        c = mistura(c, c * 0.62, np.clip(-k * 1.6, 0, 0.55))
        c = mistura(c, claro, np.clip(k * (1.1 + gasto * 2), 0, 0.4 + gasto * 0.4))
        c = c * (1 + 0.10 * np.clip(n[:, 2], -0.6, 0.8))[:, None]
        return c

    return pintar


def peca(c, v, f, uv, w, pinta, arvores=None, formas=None, **dados):
    """Fecha uma Parte de roupa com céu e curvatura já medidos."""
    n = normais(v, f)
    propria = bvh(v, f)
    ceu = oclusao(v, n, propria, 18, 0.12)
    if arvores:
        ceu = np.minimum(ceu, np.min([oclusao(v, n, a, 14, 0.10, 5) for a in arvores], 0))
    return Parte(v, f, uv, w, pinta, formas or {}, dict(ceu=ceu, curva=curvatura(v, f), **dados))


def forro(c, v, f, uv, w, para_dentro=0.007, fundo=0.03):
    """Espessura nas bocas da roupa: a barra dobra para dentro, em tom escuro."""
    n = normais(v, f)
    x0, y0, x1, y1 = CAIXAS['escuro']
    vs, fs, us, ws = [v], [f], [uv], [w]
    total = len(v)
    e = vizinhas_internas(v, f)
    for laco in bordas(f):
        p, k = v[laco], len(laco)
        dentro = unidade(e[laco] - p)
        a = p - n[laco] * para_dentro
        b = a + dentro * fundo - n[laco] * para_dentro * 0.4
        g = np.array([(laco[i], laco[(i + 1) % k], total + (i + 1) % k, total + i) for i in range(k)])
        h = np.array([(total + i, total + (i + 1) % k, total + k + (i + 1) % k, total + k + i) for i in range(k)])
        g = np.concatenate([g, h])
        # O laço já vem no sentido que deixa a dobra virada para fora.
        vs += [a, b]
        ws += [w[laco], w[laco]]
        fs.append(g)
        us.append(np.full((len(g), 4, 2), [(x0 + x1) / 2, (y0 + y1) / 2]) + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.004)
        total += 2 * k
    return np.concatenate(vs), np.concatenate(fs), np.concatenate(us), np.concatenate(ws)


def vizinhas_internas(v, f):
    from malha import vizinhos

    e = vizinhos(len(v), f)
    s = np.zeros_like(v)
    np.add.at(s, e[:, 0], v[e[:, 1]])
    np.add.at(s, e[:, 1], v[e[:, 0]])
    return s / np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]


def cortar_em(v, f, destino, vale):
    """Endireita as bordas: `destino(p)` diz quanto falta, em vetor, para cada ponto do laço chegar ao corte."""
    v = v.copy()
    for laco in bordas(f):
        if vale(v[laco].mean(0)):
            v[laco] += destino(v[laco])
    return v


def veste(c, manter, folga, voltas, pinta, barras=(), dobra=None, arvores=None, **extra):
    """Peça colada ao corpo (casaco, camisa, calça), com barras retas e espessura."""
    v, f, us, faces = vestir(c, manter, folga, voltas, dobra)
    for destino, vale in barras:
        v = cortar_em(v, f, destino, vale)
    uv = uv_do_corpo(c.uv_pele[faces])
    v, f, uv, w = forro(c, v, f, uv, c.w[us])
    return peca(c, v, f, uv, w, pinta, arvores, **extra)


def barra_z(z, onde):
    return (lambda p: np.stack([p[:, 0] * 0, p[:, 1] * 0, z - p[:, 2]], 1), onde)


def barra_do_braco(c, lado, t):
    a, b = c.osso[f'lowerarm_{lado}'][0], c.osso[f'hand_{lado}'][0]
    s = 1 if lado == 'l' else -1
    return (lambda p: (t - c.no_braco(p, lado))[:, None] * (b - a), lambda m: m[0] * s > 0.24)


def dobras(c, forca=0.004):
    """Pregas onde o pano sobra: cotovelo, axila e joelho."""

    def f(p):
        d = (nuvem(p * [14, 14, 26], 3) - 0.5) * forca * 1.3
        for lado, s in LADOS:
            deste = p[:, 0] * s > 0
            t = c.no_braco(p, lado)
            anel = np.exp(-((t - 0.02) / 0.35) ** 2) * (p[:, 0] * s > 0.2)
            d = d + deste * anel * forca * np.sin(t * 34 + 3 * ruido(p * 30))
            joelho = c.osso[f'calf_{lado}'][0]
            k = np.exp(-((p[:, 2] - joelho[2]) / 0.07) ** 2) * (np.abs(p[:, 0] - joelho[0]) < 0.12)
            d = d + deste * k * forca * 0.8 * np.sin((p[:, 2] - joelho[2]) * 150 + 4 * ruido(p * 24))
        return d

    return f


def anel(c, arvores, perfil, pinta, caixa, w, colunas=40, abertura=0.0, eixo=(0, 0), junta=None, onda=None, avesso=True, teto=None, cai=False):
    """Superfície em volta do corpo. `perfil`: linhas (z(teta), folga(teta)); `abertura` em radianos na frente.

    `cai`: pano que pende do quadril; cobre as reentrâncias em vez de segui-las e nunca volta para dentro.
    """
    fechada = abertura == 0
    t = np.linspace(abertura, 2 * np.pi - abertura, colunas + (0 if fechada else 1), endpoint=not fechada)
    linhas, maior = [], 0
    for z, folga in perfil:
        zs = z(t) if callable(z) else np.full(len(t), z)
        fs = folga(t) if callable(folga) else np.full(len(t), folga)
        r = np.array([raio_ate(arvores, a, b, eixo) for a, b in zip(zs, t)])
        if teto is not None:
            r = np.minimum(r, teto(t))
        if cai:
            # Corda entre vizinhos: o pano esticado passa por cima da reentrância. A primeira linha fica colada.
            q, dt = r, t[1] - t[0]
            for k in (7, 5, 3, 2, 1) * 3:
                e, d = np.roll(q, k), np.roll(q, -k)
                if not fechada:
                    e[:k], d[-k:] = q[:k], q[-k:]
                q = np.maximum(q, 2 * e * d * np.cos(k * dt) / (e + d))
            r = r + (q - r) * degrau(0, 0.4, len(linhas) / (len(perfil) - 1))
            r = maior = np.maximum(maior * 0.99 if len(linhas) else r, r)
        r = alisar_volta(r, 2 if fechada else 1, fechada) + fs
        if onda is not None:
            r = r + onda(t, zs)
        linhas.append(np.stack([eixo[0] + np.sin(t) * r, eixo[1] - np.cos(t) * r, zs], 1))
    v = np.concatenate(linhas)
    f = grade(len(perfil), len(t), fechada)
    uv = uv_grade(len(perfil), len(t), CAIXAS[caixa] if isinstance(caixa, str) else caixa, fechada)
    ww = w(v)
    # Vale para fora o lado do anel mais largo.
    n, largo = normais(v, f), int(np.argmax([np.hypot(l[:, 0] - eixo[0], l[:, 1] - eixo[1]).mean() for l in linhas]))
    faixa = slice(largo * len(t), (largo + 1) * len(t))
    if (n[faixa, 0] * (v[faixa, 0] - eixo[0]) + n[faixa, 1] * (v[faixa, 1] - eixo[1])).sum() < 0:
        f, uv = virar(f), uv[:, [0, 3, 2, 1]]
    if avesso:
        v, f, uv, ww = com_avesso(v, f, uv, ww, forrado=caixa != 'gola')
    return peca(c, v, f, uv, ww, pinta, junta, lin=np.tile(np.repeat(np.linspace(0, 1, len(perfil)), len(t)), 2 if avesso else 1),
                ang=np.tile(np.tile(t, len(perfil)), 2 if avesso else 1))


def alisar_volta(r, voltas, fechada):
    for _ in range(voltas):
        a, b = np.roll(r, 1), np.roll(r, -1)
        if not fechada:
            a[0], b[-1] = r[0], r[-1]
        r = 0.5 * r + 0.25 * (a + b)
    return r


def alisar_linha(p, voltas=2):
    for _ in range(voltas):
        p = np.concatenate([p[:1], 0.25 * p[:-2] + 0.5 * p[1:-1] + 0.25 * p[2:], p[-1:]])
    return p


def com_avesso(v, f, uv, w, grosso=0.004, forrado=True):
    """Segunda face por dentro, para pano solto ter os dois lados e espessura. Sem forro, o avesso é o mesmo pano."""
    n = normais(v, f)
    k = len(v)
    lacos = bordas(f)
    fs = [f, virar(f) + k]
    x0, y0, x1, y1 = CAIXAS['escuro']
    meio = np.array([(x0 + x1) / 2, (y0 + y1) / 2]) + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.004
    if not forrado:  # um retalho no canto da própria peça, que fica escondido
        meio = uv.reshape(-1, 2).min(0) + 0.005 + (meio - meio.mean(0))
    us = [uv, np.tile(meio, (len(f), 1, 1))]
    for laco in lacos:
        m = len(laco)
        g = np.array([(laco[i], laco[(i + 1) % m], laco[(i + 1) % m] + k, laco[i] + k) for i in range(m)])
        fs.append(g)
        us.append(np.tile(meio, (len(g), 1, 1)))
    return np.concatenate([v, v - n * grosso]), np.concatenate(fs), np.concatenate(us), np.concatenate([w, w])


def painel(c, arvores, pontos, folga, pinta, caixa, w, grosso=0.004, de_tras=False):
    """Pano aplicado sobre a roupa: grade (linhas, colunas, 2) de pontos (x, z) projetada de frente."""
    L, C, _ = pontos.shape
    v = np.zeros((L * C, 3))
    s = 1 if not de_tras else -1
    for i, (x, z) in enumerate(pontos.reshape(-1, 2)):
        y = None
        for a in arvores:
            r = a.ray_cast((float(x), -1.0 * s, float(z)), (0, s, 0), 2.0)
            if r[0] is not None:
                y = r[0][1] if y is None else (min(y, r[0][1]) if s > 0 else max(y, r[0][1]))
        v[i] = (x, y if y is not None else np.nan, z)
    y = v[:, 1].reshape(L, C)
    cheias = [i for i in range(L) if (~np.isnan(y[i])).any()]
    for i in cheias:
        ok = ~np.isnan(y[i])
        y[i] = np.interp(np.arange(C), np.nonzero(ok)[0], y[i][ok])
    for i in set(range(L)) - set(cheias):  # fora da roupa: continua a linha mais próxima
        y[i] = y[min(cheias, key=lambda k: abs(k - i))]
    fl = folga if np.ndim(folga) else np.full((L, C), folga)
    v[:, 1] = (y - s * fl).reshape(-1)
    f = grade(L, C)
    uv = uv_grade(L, C, CAIXAS[caixa] if isinstance(caixa, str) else caixa)
    if normais(v, f)[:, 1].mean() * s > 0:
        f, uv = virar(f), uv[:, [0, 3, 2, 1]]
    v2, f, uv, ww = com_avesso(v, f, uv, w(v), grosso)
    return peca(c, v2, f, uv, ww, pinta, None)


def botao(c, arvores, x, z, raio, folga=0.004, w=None, de_tras=False):
    """Pastilha arredondada pousada na roupa."""
    s = -1 if de_tras else 1
    ys = [r[0][1] for a in arvores for r in [a.ray_cast((x, -1.0 * s, z), (0, s, 0), 2.0)] if r[0] is not None]
    y = (min(ys) if s > 0 else max(ys)) - s * folga
    t = np.arange(8) / 8 * 2 * np.pi
    v = [np.stack([x + np.cos(t) * raio * k, np.full(8, y - s * h), z + np.sin(t) * raio * k], 1) for k, h in ((1, -0.004), (0.92, 0.002), (0.5, 0.0035), (0.02, 0.0035))]
    v = np.concatenate(v)
    f = grade(4, 8, True)
    if normais(v, f)[:, 1].mean() * s > 0:
        f = virar(f)
    x0, y0, x1, y1 = CAIXAS['metal']
    uv = np.full((len(f), 4, 2), [(x0 + x1) / 2, (y0 + y1) / 2]) + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.004
    return Parte(v, f, uv, w(v), None)


# ---------------------------------------------------------------- cabelo


def mecha(pontos, largura, espessura, cima, tom=1, lados=6, caixa='cabelo'):
    """Tufo de cabelo: tubo achatado que afina na ponta. `tom` escolhe a faixa clara, média ou escura."""
    pontos = np.asarray(pontos, float)
    K = len(pontos)
    t = unidade(np.gradient(pontos, axis=0))
    cima = np.broadcast_to(np.asarray(cima, float), pontos.shape)
    lado = unidade(np.cross(t, cima))
    norm = unidade(np.cross(lado, t))
    a = np.arange(lados) / lados * 2 * np.pi
    larg = np.interp(np.linspace(0, 1, K), np.linspace(0, 1, len(largura)), largura)
    esp = np.interp(np.linspace(0, 1, K), np.linspace(0, 1, len(espessura)), espessura)
    v = pontos[:, None] + lado[:, None] * (np.cos(a)[None, :, None] * larg[:, None, None] / 2) + norm[:, None] * (np.sin(a)[None, :, None] * esp[:, None, None] / 2)
    f = grade(K, lados, True)
    x0, y0, x1, y1 = CAIXAS[caixa]
    faixa = (x1 - x0) / 3
    uv = uv_grade(K, lados, (x0 + faixa * tom + 0.004, y0, x0 + faixa * (tom + 1) - 0.004, y1), True)
    v = v.reshape(-1, 3)
    if np.einsum('ij,ij->', normais(v, f), v - np.repeat(pontos, lados, 0)) < 0:
        f = virar(f)
        uv = uv[:, [0, 3, 2, 1]]
    return v, f, uv


def juntar_mechas(c, lista, pesos, pinta, formas=()):
    vs, fs, us, n = [], [], [], 0
    for v, f, uv in lista:
        vs.append(v), fs.append(np.where(f >= 0, f + n, -1)), us.append(uv)
        n += len(v)
    v, f, uv = np.concatenate(vs), np.concatenate(fs), np.concatenate(us)
    d = {}
    if formas:
        _, d = c.herdar(v, formas)
    return Parte(v, f, uv, pesos(v), pinta, d)


def fios(cor, caixa='cabelo', claro=1.35):
    """Fios ao longo da mecha, em três faixas de tom, com raiz e ponta mais escuras."""
    base = rgb(cor)

    def pintar(p, n, d, uv):
        u, v = caixa_de(caixa, uv)
        faixa = np.clip(np.floor(u * 3), 0, 2)
        k = np.stack([u * 95, v * 2.6, faixa * 7], 1)
        fio = nuvem(k, 3)
        tom = np.array([0.62, 0.86, 1.12])[faixa.astype(int)]
        c = base * (tom * (0.62 + 0.76 * fio))[:, None]
        brilho = np.exp(-((v - 0.36 - 0.05 * (ruido(np.stack([u * 40, v * 0, v * 0], 1)) - 0.5)) / 0.13) ** 2)
        c = mistura(c, np.clip(base * claro + 0.07, 0, 1), 0.42 * brilho * degrau(0.35, 0.75, fio))
        return c * (0.72 + 0.28 * degrau(0.0, 0.22, v))[:, None] * (1 - 0.22 * degrau(0.75, 1.0, v))[:, None]

    return pintar


def calota(c, folga, cor, linha=None, volume=None):
    """Couro cabeludo levantado: a massa do cabelo por baixo das mechas."""
    marca = np.zeros(PELE, bool)
    marca[c.grupos['scalp'][c.grupos['scalp'] < PELE]] = True
    if linha is not None:
        marca = linha(c.v[:PELE]) & np.isin(c.dono[:PELE], ['head', 'neck_01']) & (c.n[:, 2] > -2)
        orelha = np.zeros(PELE, bool)
        orelha[c.grupos['ears'][c.grupos['ears'] < PELE]] = True
        marca &= ~orelha
    f, us, _ = recorte(c.pele, marca)
    v0, n0 = c.v[us], c.n[us]
    d = np.full(len(us), folga) if volume is None else folga + volume(v0)
    v = alisar(v0 + n0 * d[:, None], f, 4)
    for laco in bordas(f):
        v[laco] = v0[laco] - n0[laco] * 0.002
    x0, y0, x1, y1 = CAIXAS['calota']
    q = v[f]
    a = np.arctan2(q[..., 0], q[..., 1] - c.centro[1]) / np.pi * 0.5 + 0.5
    zz = (q[..., 2] - v[:, 2].min()) / np.ptp(v[:, 2])
    a = np.where(np.ptp(a, axis=1)[:, None] > 0.5, np.where(a < 0.5, a + 1, a), a)
    uv = np.stack([x0 + np.clip(a, 0, 1) * (x1 - x0), y0 + zz * (y1 - y0)], -1)
    base = rgb(cor)

    def pintar(p, n, dd, uv_):
        fio = nuvem(np.stack([np.arctan2(p[:, 0], p[:, 1]) * 26, p[:, 2] * 14, p[:, 1] * 14], 1), 3)
        return base * (0.5 + 0.65 * fio)[:, None]

    return Parte(v, f, uv, c.w[us], pintar, {k: c.formas[k][us] for k in ('sobrancelha_sobe', 'sobrancelha_desce', 'sobrancelha_triste')})


def sobre_o_cranio(c, a, b, n, folga, arco=0.0):
    """Caminho de a até b rente à cabeça, com `folga` crescente e um leve arco para cima."""
    s = np.linspace(0, 1, n)
    saida, cima = [], []
    for t in s:
        p = a + (b - a) * t + np.array([0, 0, arco * np.sin(np.pi * t)])
        dir_ = unidade(p - c.centro)
        r = c.arvore.ray_cast((c.centro + dir_ * 0.5).tolist(), (-dir_).tolist(), 0.5)
        q = np.array(r[0]) if r[0] is not None else p
        h = folga(t) if callable(folga) else folga
        saida.append(q + dir_ * h)
        cima.append(dir_)
    return np.array(saida), np.array(cima)


# ---------------------------------------------------------------- calçado


def sapato(c, lado, s, comprimento, largura, altura, sola, bico, pinta, cano=None, salto=0.0, larg_cano=0.0):
    """Calçado em anéis ao longo do pé. `cano`: altura do cano, para botas."""
    tornozelo, bola = c.osso[f'foot_{lado}'][0], c.osso[f'ball_{lado}'][0]
    dir_ = unidade((bola - tornozelo) * [1, 1, 0])
    vira = np.array([-dir_[1], dir_[0], 0])  # para a esquerda do pé
    calcanhar = tornozelo * [1, 1, 0] - dir_ * comprimento * 0.27
    aneis, lados = 15, 16
    linhas = []
    ts = np.concatenate([[0.0, 0.015, 0.05], np.linspace(0.12, 0.9, aneis - 6), [0.955, 0.985, 1.0]])
    a = np.arange(lados) / lados * 2 * np.pi
    for t in ts:
        redondo = np.sqrt(max(0, 1 - (max(0, t - 0.72) / 0.28) ** 2.3)) * np.sqrt(max(0, 1 - (max(0, 0.13 - t) / 0.13) ** 2.4))
        redondo = max(redondo, 0.03)
        meia = largura / 2 * (0.76 + 0.24 * np.sin(np.pi * np.clip((t - 0.12) / 0.95, 0, 1))) * redondo
        peito = np.interp(t, [0, 0.18, 0.36, 0.55, 0.78, 1], [altura, altura * 1.02, altura * 0.98, altura * 0.66, bico, bico * 0.62])
        topo = sola + (peito - sola) * (0.35 + 0.65 * redondo)
        ergue = salto * degrau(0.55, 0.3, t)
        x, z = np.cos(a), np.sin(a)
        zz = np.where(z > 0, sola + (topo - sola) * np.abs(z) ** 0.72, sola * (1 - np.abs(z) ** 0.35)) + ergue * (z > -0.6)
        xx = np.sign(x) * np.abs(x) ** 0.72 * meia * (1 - 0.16 * np.clip(z, 0, 1)) - s * 0.006 * np.sin(np.pi * t)
        if redondo <= 0.03:  # as pontas fecham de vez
            zz = zz.mean() + (zz - zz.mean()) * 0.04
        base = calcanhar + dir_ * comprimento * t
        linhas.append(base + vira * xx[:, None] + np.array([0, 0, 1]) * zz[:, None])
    v = np.concatenate(linhas)
    f = grade(len(ts), lados, True)
    if np.einsum('ij,ij->', normais(v, f), v - np.repeat(np.array([l.mean(0) for l in linhas]), lados, 0)) < 0:
        f = virar(f)
    cx = CAIXAS['sapato']
    uv = uv_grade(len(ts), lados, (cx[0], cx[1], cx[0] + (cx[2] - cx[0]) * 0.6, cx[3]), True)
    if (f[0] != grade(len(ts), lados, True)[0]).any():
        uv = uv[:, [0, 3, 2, 1]]
    t_v = np.repeat(ts, lados)
    pe, ponta, perna = c.pesos(**{f'foot_{lado}': 1}), c.pesos(**{f'ball_{lado}': 1}), c.pesos(**{f'calf_{lado}': 1})
    k = degrau(0.62, 0.78, t_v)[:, None]
    w = pe * (1 - k) + ponta * k
    if cano:
        joelho = c.osso[f'calf_{lado}'][0]
        L2, zs = [], np.concatenate([np.linspace(altura * 0.72, cano, 8), [cano + 0.002, cano - 0.03]])
        for i, z in enumerate(zs):
            q = np.clip((z - tornozelo[2]) / (joelho[2] - tornozelo[2]), -0.2, 1)
            centro = tornozelo + (joelho - tornozelo) * q
            gordo = larg_cano * (0.86 + 0.16 * degrau(0.1, 0.3, z)) + 0.0035 * np.sin(z * 70)
            r = np.full(lados, gordo if i < 8 else gordo - 0.006)
            fundo = 1.18 - 0.1 * degrau(0.1, 0.25, z)
            L2.append(centro * [1, 1, 0] + [0, 0, z] + vira * (np.cos(a) * r)[:, None] + dir_ * (np.sin(a) * r * fundo)[:, None])
        v2 = np.concatenate(L2)
        g = grade(len(zs), lados, True)
        u2 = uv_grade(len(zs), lados, (cx[0] + (cx[2] - cx[0]) * 0.62, cx[1], cx[2], cx[3]), True)
        fora = np.repeat(np.array([l.mean(0) for l in L2]), lados, 0)
        if np.einsum('ij,ij->', normais(v2, g)[: lados * 7], (v2 - fora)[: lados * 7]) < 0:
            g, u2 = virar(g), u2[:, [0, 3, 2, 1]]
        k2 = degrau(tornozelo[2] - 0.02, tornozelo[2] + 0.07, v2[:, 2])[:, None]
        v, f, uv = np.concatenate([v, v2]), np.concatenate([f, g + len(v)]), np.concatenate([uv, u2])
        w = np.concatenate([w, pe * (1 - k2) + perna * k2])
        t_v = np.concatenate([t_v, np.full(len(v2), 0.2)])
    return peca(c, v, f, uv, w, pinta, None, ao_longo=t_v)
