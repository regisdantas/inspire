"""Gera arte/exportados/personagens/<quem>.glb: corpo do MPFB (CC0) com proporção, roupa, cabelo e pintura nossos.

blender -b --python arte/scripts/personagens.py -- helena [--fotos PASTA] [--rapido]
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy
import numpy as np

import comum
import pecas as P
from corpo import EXPRESSOES, PELE, Corpo, raio_ate
from malha import Atlas, bvh, degrau, material_pintado, montar, normais, nuvem, ruido, unidade

FACE = tuple(EXPRESSOES)
MANDIBULA = ('boca_aberta', 'sorriso', 'boca_triste', 'bico', 'labios_apertados')

FICHAS = {
    'helena': dict(
        altura=1.68, cabeca=1.09, iris='#5b4a2c',
        medidas=dict(gender=0.0, age=0.56, muscle=0.42, weight=0.42, proportions=0.72, height=0.5, cupsize=0.35, firmness=0.5,
                     race=dict(asian=0.1, caucasian=0.55, african=0.35)),
        detalhes={'head-oval': 0.6, 'l-eye-scale-incr': 0.75, 'r-eye-scale-incr': 0.75, 'nose-scale-horiz-decr': 0.25, 'nose-scale-depth-decr': 0.2,
                  'chin-triangle': 0.25, 'l-cheek-bones-incr': 0.5, 'r-cheek-bones-incr': 0.5, 'l-cheek-volume-decr': 0.35, 'r-cheek-volume-decr': 0.35,
                  'mouth-scale-vert-decr': 0.3, 'mouth-upperlip-height-decr': 0.25, 'neck-scale-horiz-decr': 0.35, 'l-ear-wing-decr': 0.5, 'r-ear-wing-decr': 0.5},
        tom=dict(pele='#c99676', quente='#c4694f', sombra='#7f4c40', labio='#a3564a', pelo='#2a1d1a', sobrancelha=(0.0031, 0.0205),
                 curva_da_sobrancelha=0.0065, olheira=0.2)),
    'iara': dict(
        altura=1.63, cabeca=1.10, iris='#4a2f1c',
        medidas=dict(gender=0.0, age=0.45, muscle=0.46, weight=0.5, proportions=0.66, height=0.45, cupsize=0.45, firmness=0.6,
                     race=dict(asian=0.35, caucasian=0.3, african=0.35)),
        detalhes={'head-round': 0.5, 'l-eye-scale-incr': 0.85, 'r-eye-scale-incr': 0.85, 'nose-scale-vert-decr': 0.25, 'nose-scale-depth-decr': 0.15,
                  'mouth-upperlip-volume-incr': 0.5, 'mouth-lowerlip-volume-incr': 0.5, 'l-cheek-volume-incr': 0.4, 'r-cheek-volume-incr': 0.4,
                  'neck-scale-horiz-decr': 0.2, 'l-ear-wing-decr': 0.5, 'r-ear-wing-decr': 0.5},
        tom=dict(pele='#b9805d', quente='#b8583d', sombra='#6e3f31', labio='#a04c40', pelo='#33201a', sobrancelha=(0.0036, 0.0205),
                 curva_da_sobrancelha=0.005, olheira=0.12, sardas=0.5, maos_vermelhas=0.5)),
    'tome': dict(
        altura=1.74, cabeca=1.08, iris='#4d5a58',
        medidas=dict(gender=1.0, age=0.86, muscle=0.5, weight=0.64, proportions=0.42, height=0.52, cupsize=0.5, firmness=0.5,
                     race=dict(asian=0.2, caucasian=0.4, african=0.4)),
        detalhes={'head-square': 0.35, 'nose-scale-horiz-incr': 0.3, 'nose-hump-incr': 0.3, 'nose-volume-incr': 0.3, 'l-ear-scale-incr': 0.3, 'r-ear-scale-incr': 0.3,
                  'l-eye-bag-incr': 0.4, 'r-eye-bag-incr': 0.4, 'l-eye-scale-incr': 0.7, 'r-eye-scale-incr': 0.7, 'l-hand-scale-incr': 0.35, 'r-hand-scale-incr': 0.35},
        tom=dict(pele='#a5714f', quente='#b0573c', sombra='#5f3a2c', labio='#8d5241', pelo='#dcd8cd', sobrancelha=(0.0046, 0.019),
                 curva_da_sobrancelha=0.003, olheira=0.25, rugas=0.55, raiz=0.0, forca_do_labio=0.55)),
}


# ---------------------------------------------------------------- medidas de cada corpo


class Medidas:
    """Alturas de referência no corpo pronto."""

    def __init__(self, c):
        self.pescoco = c.osso['neck_01'][0]
        self.ombro = c.osso['upperarm_l'][0]
        self.cintura = c.osso['spine_02'][0][2] + 0.01
        self.quadril = c.osso['thigh_l'][0][2]
        self.joelho = c.osso['calf_l'][0][2]
        self.tornozelo = c.osso['foot_l'][0][2]


def tronco_e_bracos(c, z_barra, punho, gola):
    """Pele coberta por casaco ou camisa."""
    v = c.v[:PELE]
    dono = c.dono[:PELE]
    m = Medidas(c)
    corpo = np.isin(dono, ['spine_01', 'spine_02', 'spine_03', 'clavicle', 'pelvis', 'upperarm', 'thigh', 'neck_01']) & (v[:, 2] > z_barra)
    corpo &= ~((dono == 'neck_01') & (np.linalg.norm((v - m.pescoco) * [1, 1, 1.2], axis=1) < 0.0))
    alto = v[:, 2] - (m.pescoco[2] + gola + 0.28 * (v[:, 1] - m.pescoco[1]))
    corpo &= ~((np.abs(v[:, 0]) < 0.115) & (alto > 0))
    for lado, s in P.LADOS:
        corpo |= (dono == 'lowerarm') & (v[:, 0] * s > 0) & (c.no_braco(v, lado) < punho)
    return corpo


def pernas(c, z_topo, z_barra):
    v = c.v[:PELE]
    return np.isin(c.dono[:PELE], ['pelvis', 'thigh', 'calf', 'spine_01', 'foot']) & (v[:, 2] < z_topo) & (v[:, 2] > z_barra)


def barras_da_calca(c, z):
    return [P.barra_z(z, lambda m: m[2] < z + 0.12)]


def pesos_de_saia(c, z_topo, z_barra, solta=0.85, meia=0.075):
    """Saia de casaco ou avental: presa no quadril, embaixo acompanha a coxa do seu lado.

    Na frente, vira na altura da virilha, como a própria perna: ao sentar, o pano deita sobre a coxa.
    """
    pelve, le, ld = c.pesos(pelvis=1), c.pesos(thigh_l=1), c.pesos(thigh_r=1)
    virilha = c.osso['thigh_l'][0][2]

    def f(v):
        atras = solta * degrau(z_topo, z_barra + (z_topo - z_barra) * 0.25, v[:, 2])
        frente = degrau(virilha + 0.085, virilha - 0.055, v[:, 2])
        k = degrau(0.03, -0.05, v[:, 1])
        t = (atras * (1 - k) + frente * k)[:, None]
        e = degrau(-meia, meia, v[:, 0])[:, None]
        return pelve * (1 - t) + (le * e + ld * (1 - e)) * t

    return f


def teto_do_pescoco(c, m, sobra):
    """A gola segue o pescoço, não o ombro: mede onde o pescoço já é cilindro."""
    eixo = (0, m.pescoco[1] + 0.006)
    alto = m.pescoco[2] + 0.055
    t0 = np.linspace(-np.pi, np.pi, 41)
    r = P.alisar_volta(np.array([raio_ate([c.arvore], alto - 0.02 * np.cos(a), a, eixo) for a in t0]), 3, True)
    return lambda t: np.interp((t + np.pi) % (2 * np.pi) - np.pi, t0, r) + sobra


# ---------------------------------------------------------------- Helena


def helena(c, tom):
    m = Medidas(c)
    escuro, creme = '#35424f', P.rgb('#d9ccb4')
    z_barra = m.quadril - 0.03
    decote = m.pescoco[2] - 0.17
    cor_do_casaco = P.rgb(escuro)

    def desenho(cor, p, n, d, uv):
        x, z = p[:, 0], p[:, 2]
        na_frente = degrau(0.15, -0.25, n[:, 1])
        abre = np.clip((z - decote) / (m.pescoco[2] - decote), 0, 1.4) * 0.062
        v_ = degrau(abre + 0.002, abre - 0.002, np.abs(x)) * na_frente * (z > decote)
        blusa = creme * P.pincelada(p, [30, 30, 12], 0.06)[:, None]
        blusa = P.mistura(blusa, blusa * 0.55, np.exp(-(np.abs(x) / 0.0022) ** 2))
        cor = P.mistura(cor, blusa, v_)
        fecho = np.exp(-((x - 0.014 - (abre * 0)) / 0.0018) ** 2) * na_frente * (z <= decote + 0.004)
        cor = P.mistura(cor, cor * 0.4, fecho)
        for lado, s in P.LADOS:
            t = c.no_braco(p, lado)
            deste = (x * s > 0.24)
            cor = P.mistura(cor, cor * 0.5, 0.8 * np.exp(-((t - 0.80) / 0.012) ** 2) * deste)
        costura = np.exp(-((np.abs(x) - 0.158) / 0.0022) ** 2) * (z > m.ombro[2] - 0.13) * (z < m.ombro[2] + 0.09)
        return P.mistura(cor, cor * 0.55, 0.6 * costura)

    pano = P.tecido(escuro, desenho=desenho, forca=0.08)
    dobra = P.dobras(c, 0.0045)
    calca = P.veste(c, pernas(c, m.cintura, m.tornozelo - 0.005), 0.009, 8, P.tecido('#2a2c35', forca=0.07), barras_da_calca(c, m.tornozelo + 0.012), dobra)
    casaco = P.veste(
        c, tronco_e_bracos(c, z_barra, 0.93, 0.03),
        lambda v: 0.013 + 0.006 * degrau(m.ombro[2] - 0.05, m.cintura, v[:, 2]) * (np.abs(v[:, 0]) < 0.2) + 0.004 * (np.abs(v[:, 0]) > 0.24), 14, pano,
        [P.barra_do_braco(c, 'l', 0.95), P.barra_do_braco(c, 'r', 0.95), P.barra_z(z_barra, lambda x: abs(x[0]) < 0.1 and x[2] < m.cintura)], dobra)
    roupa = [bvh(casaco.v, casaco.f), bvh(calca.v, calca.f)]

    z_saia = m.joelho + 0.13
    linhas = [(z, 0.004 + 0.052 * k ** 1.2) for k in np.linspace(0, 1, 9) for z in [m.cintura + 0.012 + (z_saia - m.cintura - 0.012) * k]]

    def pregas(t, z):
        k = degrau(m.cintura, z_saia, z)
        return k * (0.009 * np.sin(t * 7 + 0.6) + 0.006 * np.sin(t * 13 + 2.0) - 0.004 * np.exp(-((np.abs(t - np.pi)) / 0.1) ** 2) * 3)

    def desenho_da_saia(cor, p, n, d, uv):
        cor = P.mistura(cor, cor * 0.55, 0.9 * np.exp(-((d['lin'] - 0.955) / 0.006) ** 2))
        bolso = (np.abs(np.abs(p[:, 0]) - 0.115) < 0.055) & (n[:, 1] < 0.1)
        z = m.quadril + 0.035
        linha = np.exp(-((p[:, 2] - z) / 0.0028) ** 2) + np.exp(-((p[:, 2] - z + 0.045) / 0.0028) ** 2) * 0.8
        return P.mistura(cor, cor * 0.45, 0.8 * np.clip(linha, 0, 1) * bolso)

    saia = P.anel(c, roupa, linhas, P.tecido(escuro, desenho=desenho_da_saia, forca=0.08), 'saia', pesos_de_saia(c, m.cintura, z_saia, 0.8),
                  52, 0.05, (0, 0.0), None, pregas, cai=True)
    # Cinto por cima da emenda entre o casaco e a saia.
    com_saia = roupa + [bvh(saia.v, saia.f)]
    tronco = lambda v: np.tile(c.pesos(spine_01=0.45, spine_02=0.35, pelvis=0.2), (len(v), 1))
    z = m.cintura + 0.006
    cinto = P.anel(c, com_saia, [(z + h, d) for h, d in ((0.022, 0.001), (0.021, 0.007), (0, 0.0085), (-0.021, 0.007), (-0.022, 0.001))],
                   P.tecido('#262f3b', forca=0.05), 'cinto', tronco, 40, 0, avesso=False)
    fivela = P.painel(c, [bvh(cinto.v, cinto.f)], _grade_xz(-0.024, 0.024, z - 0.026, z + 0.026, 3, 3), 0.004, None, 'metal', tronco, 0.006)
    ponta = P.painel(c, com_saia + [bvh(cinto.v, cinto.f)], _grade_xz(0.022, 0.05, z - 0.20, z + 0.004, 8, 3, 0.02), 0.006, None, 'cinto',
                     pesos_de_saia(c, m.cintura, z_saia, 0.8), 0.004)

    # Gola virada: sobe na nuca, abre na frente e desce em lapela.
    zg = lambda t: m.pescoco[2] + 0.012 - 0.036 * (np.cos(t) * 0.5 + 0.5)
    base = [bvh(casaco.v, casaco.f), c.arvore]
    alto = lambda t: 0.040 - 0.012 * (np.cos(t) * 0.5 + 0.5)
    perfil = [(lambda t: zg(t) - 0.012, 0.000), (lambda t: zg(t) + alto(t) * 0.55, 0.009), (lambda t: zg(t) + alto(t), 0.013), (lambda t: zg(t) + alto(t) * 1.02, 0.018),
              (lambda t: zg(t) + alto(t) * 0.55, 0.030), (lambda t: zg(t) - 0.002, 0.026), (lambda t: zg(t) - 0.024, 0.014)]
    peito = lambda v: np.tile(c.pesos(spine_03=0.9, neck_01=0.1), (len(v), 1))
    gola = P.anel(c, base, perfil, P.tecido(escuro, forca=0.06), 'gola', peito, 34, 0.42, (0, m.pescoco[1] + 0.006), None, None, True, teto_do_pescoco(c, m, 0.014))
    partes = [calca, casaco, saia, cinto, fivela, ponta, gola]
    for s in (1, -1):
        partes.append(P.painel(c, base, _lapela(m, decote, s), 0.006, P.tecido(escuro, forca=0.06), 'peito', peito, 0.005))
    botoes = [P.botao(c, [bvh(casaco.v, casaco.f)], 0.034 * k, z, 0.0085, 0.004, peito) for z in np.linspace(m.cintura + 0.07, decote - 0.028, 2) for k in (1, -1)]
    botoes += [P.botao(c, [bvh(saia.v, saia.f)], 0.036, z, 0.0085, 0.004, pesos_de_saia(c, m.cintura, z_saia, 0.8)) for z in (m.quadril + 0.01, m.quadril - 0.08)]
    botoes[0].pinta = P.chapado('#8f7a4d')
    partes += botoes
    couro = _couro('#6a3029')
    for lado, s in P.LADOS:
        partes.append(P.sapato(c, lado, s, 0.236, 0.082, 0.062, 0.013, 0.036, couro if s == 1 else None, salto=0.018))
    return partes, _cabelo_de_helena(c, tom)


def _grade_xz(x0, x1, z0, z1, linhas, colunas, desvio=0.0):
    """Pontos (x, z) de cima para baixo; `desvio` inclina a barra para o lado."""
    g = np.zeros((linhas, colunas, 2))
    for i in range(linhas):
        k = i / (linhas - 1)
        g[i, :, 0] = np.linspace(x0, x1, colunas) + desvio * k
        g[i, :, 1] = z1 + (z0 - z1) * k
    return g


def _lapela(m, decote, s):
    """Triângulo de pano do pescoço ao fecho, com o bico da lapela."""
    L, C = 9, 5
    g = np.zeros((L, C, 2))
    topo = m.pescoco[2] - 0.008
    for i in range(L):
        k = i / (L - 1)
        z = topo + (decote - 0.012 - topo) * k
        dentro = 0.060 * (1 - k) + 0.004
        fora = dentro + np.interp(k, [0, 0.22, 0.34, 1], [0.030, 0.050, 0.060, 0.012])
        g[i, :, 0] = s * np.linspace(dentro, fora, C)
        g[i, :, 1] = z + np.linspace(0, 0.012 * (1 - k), C)
    return g


def _couro(cor, sola='#2a201c', altura_da_sola=0.012):
    pano = P.tecido(cor, (40, 40, 40), 0.06)

    def pintar(p, n, d, uv):
        c = pano(p, n, d, uv)
        c = P.mistura(c, np.clip(P.rgb(cor) * 1.5 + 0.08, 0, 1), 0.35 * degrau(0.55, 0.95, n[:, 2]) * degrau(0.6, 0.85, d['ao_longo']))
        return P.mistura(c, P.rgb(sola), degrau(altura_da_sola + 0.002, altura_da_sola - 0.001, p[:, 2]))

    return pintar


def _linha_do_cabelo(c, testa=0.062, tempora=0.02, nuca=-0.055):
    """Quem está atrás da linha do cabelo: testa, têmpora, contorno da orelha e nuca."""
    ez = c.olho[2]

    def dentro(v):
        x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]
        teta = np.arctan2(x, -(y - c.centro[1]))
        limite = np.interp(teta, [0, 0.55, 0.95, 1.25, 1.55, 1.9, 2.4, np.pi],
                           [ez + testa, ez + testa - 0.004, ez + 0.034, ez + tempora, ez + 0.012, c.orelha[2] - 0.012, c.orelha[2] + nuca * 0.75, c.orelha[2] + nuca])
        return z > limite

    return dentro


def _raizes(c, testa, tempora, n, recuo=0.004):
    """Pontos na linha do cabelo, da testa à nuca, dos dois lados."""
    ez = c.olho[2]
    saida = []
    for teta in np.linspace(-np.pi * 0.93, np.pi * 0.93, n):
        a = abs(teta)
        z = np.interp(a, [0, 0.55, 0.95, 1.25, 1.55, 1.9, 2.4, np.pi],
                      [ez + testa, ez + testa - 0.004, ez + 0.034, ez + tempora, ez + 0.016, c.orelha[2] - 0.004, c.orelha[2] - 0.036, c.orelha[2] - 0.05])
        r = raio_ate([c.arvore], z, teta, (0, c.centro[1]))
        saida.append((teta, np.array([np.sin(teta) * (r + recuo), c.centro[1] - np.cos(teta) * (r + recuo), z])))
    return saida


def _cabelo_de_helena(c, tom):
    g = np.random.default_rng(11)
    cor = '#33231f'
    pinta = P.fios(cor, claro=1.7)
    no_craneo = lambda v: np.tile(c.pesos(head=1), (len(v), 1))
    coque = np.array([0, c.orelha[1] + 0.098, c.orelha[2] + 0.012])
    r = c.arvore.ray_cast((0, 0.6, float(coque[2])), (0, -1, 0), 1.2)
    coque[1] = r[0][1] + 0.022
    partes = [P.calota(c, 0.006, cor, _linha_do_cabelo(c))]
    lista = []
    # Mechas puxadas da linha do cabelo até o coque.
    for i, (teta, a) in enumerate(_raizes(c, 0.063, 0.024, 52)):
        a = a + g.normal(0, 0.0012, 3)
        fim = coque + unidade(a - coque) * 0.02 + [0, -0.012, 0]
        alto = 0.030 * np.exp(-(teta / 0.9) ** 2)
        cam, cima = P.sobre_o_cranio(c, a, fim, 11, lambda t, k=g.uniform(0, 0.0035): 0.001 + (0.0085 + k) * np.sin(np.pi * min(1, t * 1.1)) ** 0.7, alto)
        lista.append(P.mecha(cam, [0.010, 0.026, 0.029, 0.022, 0.012], [0.002, 0.007, 0.009, 0.008, 0.006], cima, int(g.integers(0, 3))))
    # Segunda camada no alto, para a massa não ficar lisa.
    for i, x in enumerate(np.linspace(-0.055, 0.055, 7)):
        a, _ = P.sobre_o_cranio(c, np.array([x, c.centro[1] - 0.055, c.topo]), np.array([x, c.centro[1] - 0.04, c.topo]), 2, 0.004)
        cam, cima = P.sobre_o_cranio(c, a[0], coque + [x * 0.3, -0.01, 0.012], 10, lambda t: 0.007 + 0.006 * np.sin(np.pi * t), 0.02)
        lista.append(P.mecha(cam, [0.003, 0.022, 0.026, 0.014], [0.001, 0.007, 0.008, 0.006], cima, (i * 2 + 1) % 3))
    # Coque enrolado.
    for k in range(7):
        a0 = k / 7 * 2 * np.pi
        t = np.linspace(0, 1, 12)
        raio = 0.034 * np.sin(np.pi * (0.12 + 0.80 * t)) ** 0.8
        ang = a0 + t * 2.5
        cam = coque + np.stack([np.cos(ang) * raio, 0.036 * (t - 0.42), np.sin(ang) * raio], 1)
        lista.append(P.mecha(cam, [0.014, 0.027, 0.028, 0.012], [0.010, 0.018, 0.018, 0.010], unidade(cam - coque + 1e-4), k % 3))
    # Fios soltos na têmpora e na nuca: um dia comprido de viagem.
    for s in (1, -1):
        a = np.array([s * 0.066, c.centro[1] - 0.052, c.olho[2] + 0.034])
        for j, (dx, comp) in enumerate(((0.0, 0.085), (0.007, 0.06))):
            t = np.linspace(0, 1, 9)[:, None]
            r0 = raio_ate([c.arvore], a[2], np.arctan2(a[0], -(a[1] - c.centro[1])), (0, c.centro[1]))
            fora = unidade((a - c.centro) * [1, 1, 0])
            p0 = c.centro * [1, 1, 0] + fora * (r0 + 0.004) + [0, 0, a[2] - j * 0.004]
            cam = p0 + fora * (0.010 * np.sin(np.pi * t * 0.9) + 0.004 * t) + np.array([0, -0.006 + dx, 0]) * t + np.array([0, 0, -comp]) * t
            lista.append(P.mecha(cam, [0.006, 0.0075, 0.005, 0.0012], [0.003, 0.0035, 0.0025, 0.0008], fora, 1 + j % 2, 5))
    partes.append(P.juntar_mechas(c, lista, no_craneo, pinta))
    return partes


# ---------------------------------------------------------------- Iara


def iara(c, tom):
    m = Medidas(c)
    z_barra = m.quadril + 0.03
    azul = P.rgb('#51708a')
    a, b = c.osso['upperarm_l'][0], c.osso['lowerarm_l'][0]
    meio, fora = a + (b - a) * 0.45, unidade(np.array([0.62, -0.42, 0.66]))
    emblema = np.array(c.arvore.ray_cast((meio + fora * 0.2).tolist(), (-fora).tolist(), 0.3)[0]) + fora * 0.018

    def desenho(cor, p, n, d, uv):
        x, z = p[:, 0], p[:, 2]
        na_frente = degrau(0.15, -0.25, n[:, 1])
        cor = P.mistura(cor, cor * 0.6, 0.8 * np.exp(-(x / 0.0016) ** 2) * na_frente)
        costura = np.exp(-((np.abs(x) - 0.150) / 0.0022) ** 2) * (z > m.ombro[2] - 0.12) * (z < m.ombro[2] + 0.09)
        cor = P.mistura(cor, cor * 0.7, 0.6 * costura)
        # Emblema da escola bordado na manga esquerda.
        r = np.linalg.norm(p - emblema, axis=1)
        cor = P.mistura(cor, azul, degrau(0.026, 0.0235, r))
        return P.mistura(cor, P.rgb('#e9dfc6'), degrau(0.0035, 0.002, np.abs(r - 0.0135)))

    camisa_cor = '#dcd6c4'
    dobra = P.dobras(c, 0.0045)
    jeans = P.tecido('#4a6580', (55, 55, 14), 0.08, _desenho_de_jeans(c, m), 0.35)
    calca = P.veste(c, pernas(c, m.cintura - 0.01, m.tornozelo + 0.03), 0.007, 7, jeans, barras_da_calca(c, m.tornozelo + 0.042), dobra)
    camisa = P.veste(
        c, tronco_e_bracos(c, z_barra, 0.10, 0.034),
        lambda v: 0.012 + 0.010 * degrau(m.ombro[2] - 0.08, m.cintura, v[:, 2]) * (np.abs(v[:, 0]) < 0.2) + 0.006 * (np.abs(v[:, 0]) > 0.2), 12,
        P.tecido(camisa_cor, desenho=desenho, forca=0.05),
        [P.barra_do_braco(c, 'l', 0.11), P.barra_do_braco(c, 'r', 0.11), P.barra_z(z_barra, lambda x: abs(x[0]) < 0.1 and x[2] < m.cintura)], dobra)
    roupa = [bvh(camisa.v, camisa.f), bvh(calca.v, calca.f)]
    z_fralda = m.quadril - 0.075
    linhas = [(z_barra + 0.03 + (z_fralda - z_barra - 0.03) * k, 0.003 + 0.010 * k) for k in np.linspace(0, 1, 6)]
    onda = lambda t, z: degrau(z_barra, z_fralda, z) * (0.005 * np.sin(t * 8) + 0.003 * np.sin(t * 15 + 1))
    barrinha = lambda cor, p, n, d, uv: P.mistura(cor, cor * 0.7, 0.8 * np.exp(-((d['lin'] - 0.9) / 0.012) ** 2))
    fralda = P.anel(c, roupa, linhas, P.tecido(camisa_cor, desenho=barrinha, forca=0.05), (0.41, 0.485, 0.49, 0.507), pesos_de_saia(c, z_barra, z_fralda, 0.6), 44, 0, (0, 0), None, onda, cai=True)
    partes = [calca, camisa, fralda]
    roupa = roupa + [bvh(fralda.v, fralda.f)]
    # Mangas arregaçadas: dois rolos de pano logo abaixo do cotovelo.
    for lado, s in P.LADOS:
        for t0, gordo in ((0.045, 0.0085), (0.125, 0.0075)):
            partes.append(_rolo(c, lado, t0, gordo, camisa_cor, s == 1 and t0 < 0.1))
    # Colarinho.
    zg = lambda t: m.pescoco[2] + 0.014 - 0.040 * (np.cos(t) * 0.5 + 0.5)
    peito = lambda v: np.tile(c.pesos(spine_03=0.9, neck_01=0.1), (len(v), 1))
    alto = 0.026
    perfil = [(lambda t: zg(t) - 0.012, 0.001), (lambda t: zg(t) + alto * 0.6, 0.007), (lambda t: zg(t) + alto, 0.009), (lambda t: zg(t) + alto, 0.013),
              (lambda t: zg(t) + alto * 0.4, 0.021), (lambda t: zg(t) - 0.012, 0.016)]

    def listra(cor, p, n, d, uv):
        return P.mistura(cor, azul, np.exp(-((d['lin'] - 0.93) / 0.035) ** 2))

    partes.append(P.anel(c, [roupa[0], c.arvore], perfil, P.tecido(camisa_cor, desenho=listra, forca=0.05), 'gola', peito, 32, 0.30, (0, m.pescoco[1] + 0.006), None, None, True, teto_do_pescoco(c, m, 0.012)))

    # Avental: peitilho, saia e tiras.
    barro = '#a9563c'

    def desenho_do_avental(cor, p, n, d, uv):
        molhado = degrau(0.42, 0.6, nuvem(p * [16, 16, 11], 3)) * degrau(m.cintura + 0.06, m.cintura - 0.16, p[:, 2])
        cor = P.mistura(cor, cor * 0.68, 0.7 * molhado)
        return cor

    pano = P.tecido(barro, desenho=desenho_do_avental, forca=0.09)
    z_topo, z_cos, z_fim = m.ombro[2] - 0.105, m.cintura + 0.005, m.joelho + 0.075
    bib = np.zeros((9, 9, 2))
    for i in range(9):
        k = i / 8
        meia = 0.092 + 0.040 * k ** 1.4
        bib[i, :, 0] = np.linspace(-meia, meia, 9)
        bib[i, :, 1] = z_topo + (z_cos - z_topo) * k + 0.008 * (np.linspace(-1, 1, 9) ** 2) * (1 - k)
    tronco = lambda v: _misto(c, v, ((m.cintura, 'spine_01'), (m.cintura + 0.09, 'spine_02'), (m.cintura + 0.2, 'spine_03')))
    partes.append(P.painel(c, roupa, bib, 0.009, pano, 'peito', tronco, 0.004))
    saia_peso = pesos_de_saia(c, z_cos, z_fim, 0.86)
    linhas = [(z_cos + 0.004 + (z_fim - z_cos) * k, 0.010 + 0.022 * k) for k in np.linspace(0, 1, 10)]
    pregas = lambda t, z: degrau(z_cos, z_fim, z) * (0.007 * np.sin(t * 9) + 0.004 * np.sin(t * 17 + 1))
    saia = _saia_da_frente(c, roupa, linhas, pano, saia_peso, pregas)
    partes.append(saia)
    com = roupa + [bvh(saia.v, saia.f)]
    cintura = lambda v: np.tile(c.pesos(spine_01=0.6, pelvis=0.4), (len(v), 1))
    partes.append(P.anel(c, com, [(z_cos + h, d) for h, d in ((0.015, 0.001), (0.014, 0.0055), (-0.014, 0.0055), (-0.015, 0.001))], P.tecido('#93472f', forca=0.05), 'cinto',
                         cintura, 40, 0, avesso=False))
    # Bolso do avental e laço nas costas.
    bolso = lambda cor, p, n, d, uv: P.mistura(cor, cor * 0.55, 0.8 * np.exp(-((p[:, 2] - z_cos + 0.088) / 0.003) ** 2))
    partes.append(P.painel(c, com, _grade_xz(-0.075, 0.075, z_cos - 0.20, z_cos - 0.08, 5, 7), 0.006, P.tecido('#9c4d35', desenho=bolso, forca=0.08),
                           (0.41, 0.293, 0.49, 0.36), saia_peso, 0.004))
    partes += _laco(c, com, z_cos, cintura)
    partes += _tiras(c, roupa, z_topo, z_cos, m)
    lona = _couro('#7a6a58', '#cfc6b2', 0.018)
    for lado, s in P.LADOS:
        partes.append(P.sapato(c, lado, s, 0.236, 0.088, 0.078, 0.019, 0.046, lona if s == 1 else None))
    partes.append(_barra_dobrada(c, m))
    return partes, _cabelo_de_iara(c, tom)


def _misto(c, v, niveis):
    zs = [z for z, _ in niveis]
    w = np.zeros((len(v), len(c.ossos)))
    for k, (_, osso) in enumerate(niveis):
        pico = np.zeros(len(zs))
        pico[k] = 1
        w += np.interp(v[:, 2], zs, pico)[:, None] * c.pesos(**{osso: 1})
    return w


def _desenho_de_jeans(c, m):
    def desenho(cor, p, n, d, uv):
        for lado, s in P.LADOS:
            j = c.osso[f'calf_{lado}'][0]
            gasto = np.exp(-(((p[:, 0] - j[0]) / 0.045) ** 2 + ((p[:, 2] - j[2] - 0.06) / 0.13) ** 2)) * degrau(0.1, -0.5, n[:, 1])
            cor = P.mistura(cor, np.array([0.62, 0.72, 0.80]), 0.32 * gasto)
        fora = np.exp(-(n[:, 1] / 0.05) ** 2) * (np.abs(p[:, 0]) > 0.1) * (p[:, 2] < m.quadril)
        return P.mistura(cor, cor * 0.7, 0.35 * fora)

    return desenho


def _rolo(c, lado, t0, gordo, cor, pintado):
    a, b = c.osso[f'lowerarm_{lado}'][0], c.osso[f'hand_{lado}'][0]
    eixo = unidade(b - a)
    x = unidade(np.cross(eixo, [0, 0, 1]))
    y = np.cross(x, eixo)
    centro = a + (b - a) * t0
    n1, n2 = 18, 7
    v = np.zeros((n2 * n1, 3))
    for i in range(n1):
        ang = i / n1 * 2 * np.pi
        d = x * np.cos(ang) + y * np.sin(ang)
        r = c.arvore.ray_cast((centro + d * 0.2).tolist(), (-d).tolist(), 0.2)
        raio = (0.2 - r[3] if r[0] is not None else 0.045) + 0.012
        for j in range(n2):
            k = j / n2 * 2 * np.pi
            v[j * n1 + i] = centro + d * (raio + np.cos(k) * gordo) + eixo * (np.sin(k) * 0.019 + 0.003 * np.sin(ang * 2 + t0 * 40))
    f = P.grade(n2, n1, True)
    f = np.concatenate([f, [((n2 - 1) * n1 + i, (n2 - 1) * n1 + (i + 1) % n1, (i + 1) % n1, i) for i in range(n1)]])
    fora = v - (centro + np.outer((v - centro) @ eixo, eixo)) - unidade(v - (centro + np.outer((v - centro) @ eixo, eixo))) * 0.0
    meio = centro + unidade(fora) * (np.linalg.norm(fora, axis=1).mean())
    if np.einsum('ij,ij->', normais(v, f), v - meio) < 0:
        f = P.virar(f)
    x0, y0, x1, y1 = 0.41, 0.365, 0.49, 0.40
    base = P.uv_grade(n2 + 1, n1, (x0, y0, x1, y1), True)
    w = np.tile(c.pesos(**{f'lowerarm_{lado}': 0.8, f'upperarm_{lado}': 0.2} if t0 < 0.08 else {f'lowerarm_{lado}': 1}), (len(v), 1))
    return P.peca(c, v, f, base, w, P.tecido(cor, forca=0.05) if pintado else None)


def _barra_dobrada(c, m):
    """Barra virada da calça, um tom mais clara."""
    lista = []
    for lado, _ in P.LADOS:
        q = c.osso[f'foot_{lado}'][0]
        z = m.tornozelo + 0.058
        t = np.arange(16) / 16 * 2 * np.pi
        r = np.array([raio_ate([c.arvore], z, a, (q[0], q[1] + 0.004), 0.09, 0.05) for a in t]) + 0.013
        linhas = [np.stack([q[0] + np.sin(t) * (r + d), q[1] + 0.004 - np.cos(t) * (r + d), np.full(16, z + h)], 1) for h, d in ((0.022, -0.004), (0.022, 0.003), (-0.02, 0.0045), (-0.021, -0.006))]
        v = np.concatenate(linhas)
        lista.append((v, P.virar(P.grade(4, 16, True)), lado))
    v = np.concatenate([a for a, _, _ in lista])
    f = np.concatenate([lista[0][1], lista[1][1] + 64])
    uv = np.tile(P.uv_grade(4, 16, (0.41, 0.405, 0.49, 0.43), True), (2, 1, 1))
    w = np.concatenate([np.tile(c.pesos(**{f'calf_{l}': 1}), (64, 1)) for _, _, l in lista])
    return P.peca(c, v, f, uv, w, P.tecido('#7f97ab', (55, 55, 14), 0.06))


def _saia_da_frente(c, arvores, linhas, pinta, peso, pregas):
    """Meia saia: cobre a frente e um pouco dos lados."""
    t = np.linspace(-1.45, 1.45, 27)
    rows = []
    maior = np.zeros(len(t))
    for z, folga in linhas:
        # Em pé, o pano cai reto da barriga: não entra no vão entre as pernas.
        r = np.array([raio_ate(arvores, z, a) for a in t])
        for _ in range(6):
            r = np.maximum(r, 0.5 * (np.r_[r[0], r[:-1]] + np.r_[r[1:], r[-1]]))
        maior = np.maximum(maior * 0.985, r)
        rr = maior + folga + pregas(t, np.full(len(t), z))
        rows.append(np.stack([np.sin(t) * rr, -np.cos(t) * rr, np.full(len(t), z) - 0.012 * np.cos(t * 1.0) * 0], 1))
    v = np.concatenate(rows)
    f = P.virar(P.grade(len(linhas), len(t)))
    uv = P.uv_grade(len(linhas), len(t), P.CAIXAS['saia'])[:, [0, 3, 2, 1]]
    v, f, uv, w = P.com_avesso(v, f, uv, peso(v))
    return P.peca(c, v, f, uv, w, pinta)


def _laco(c, arvores, z, w):
    r = raio_ate(arvores, z, np.pi)
    no = np.array([0, r + 0.012, z])
    lista = []
    for s in (1, -1):
        t = np.linspace(0, 1, 9)
        ang = t * 2 * np.pi
        cam = no + np.stack([s * (0.034 * (1 - np.cos(ang)) + 0.0), 0.006 + 0.012 * np.sin(np.pi * t), 0.019 * np.sin(ang) - 0.010 * t], 1)
        lista.append(P.mecha(cam, [0.014, 0.022, 0.022, 0.014], [0.004, 0.004, 0.004, 0.004], [0, 0.4, 1.0], 1, 5, 'cabelo'))
        cam = no + np.stack([s * (0.010 + 0.030 * t), 0.004 + 0.006 * np.sin(3 * t), -0.17 * t], 1)
        lista.append(P.mecha(cam, [0.014, 0.026, 0.026, 0.022], [0.004, 0.003, 0.003, 0.003], [0, 1, 0], 1, 5, 'cabelo'))
    parte = P.juntar_mechas(c, lista, w, None)
    return [_no_retalho(parte, '#93472f', c)]


def _no_retalho(parte, cor, c, caixa=(0.41, 0.435, 0.49, 0.455)):
    """Muda uma parte de mechas para um retalho liso do atlas."""
    x0, y0, x1, y1 = caixa
    parte.uv = np.full(parte.uv.shape, 0.0) + [(x0 + x1) / 2, (y0 + y1) / 2] + np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * 0.008
    parte.pinta = P.tecido(cor, forca=0.0)
    return parte


def _tiras(c, arvores, z_topo, z_cos, m):
    """Tiras do avental: sobem ao ombro e cruzam nas costas até o cós."""
    lista = []
    alto = m.ombro[2] + 0.02
    for s in (1, -1):
        pontos = []
        for k in np.linspace(0, 1, 44):
            if k < 0.22:  # peito
                q = k / 0.22
                x, z = s * (0.086 - 0.004 * q), z_topo - 0.006 + (alto - 0.055 - z_topo) * q
                de, para = np.array([x, -0.6, z]), np.array([x, 0.0, z])
            elif k < 0.48:  # por cima do ombro
                a = np.pi * (k - 0.22) / 0.26
                x = s * 0.082
                centro = np.array([x, 0.0, alto - 0.055])
                de, para = centro + np.array([0, -np.cos(a), np.sin(a)]) * 0.6, centro
            else:  # costas, cruzando
                q = (k - 0.48) / 0.52
                x, z = s * (0.080 - 0.150 * q), alto - 0.055 + (z_cos + 0.006 - alto + 0.055) * q
                de, para = np.array([x, 0.6, z]), np.array([x, 0.0, z])
            d = unidade(para - de)
            achou = [a_.ray_cast(de.tolist(), d.tolist(), 1.2) for a_ in arvores]
            achou = [q for q in achou if q[0] is not None]
            if achou:
                q = min(achou, key=lambda q: q[3])
                pontos.append((np.array(q[0]) - d * (0.003 + 0.002 * (s > 0)), -d))
        fora = np.array([d for _, d in pontos])
        cam = P.alisar_linha(np.array([p for p, _ in pontos])) + fora * 0.006
        lista.append(P.mecha(cam, [0.022, 0.022], [0.006, 0.006], fora, 1, 6))
    v = lambda p: _misto(c, p, ((m.cintura, 'spine_01'), (m.cintura + 0.09, 'spine_02'), (m.cintura + 0.2, 'spine_03')))
    return [_no_retalho(P.juntar_mechas(c, lista, v, None), '#93472f', c, (0.41, 0.46, 0.49, 0.48))]


def _cabelo_de_iara(c, tom):
    g = np.random.default_rng(5)
    cor = '#432a20'
    m = Medidas(c)
    pinta = P.fios(cor, claro=1.75)
    partes = [P.calota(c, 0.007, cor, _linha_do_cabelo(c, 0.058, 0.018))]
    nuca = np.array([0, 0, c.orelha[2] - 0.034])
    r = c.arvore.ray_cast((0, 0.6, float(nuca[2])), (0, -1, 0), 1.2)
    nuca[1] = r[0][1] + 0.016
    lista = []
    for i, (teta, a) in enumerate(_raizes(c, 0.058, 0.020, 50)):
        a = a + g.normal(0, 0.0014, 3)
        fim = nuca + np.array([np.sign(teta) * 0.010, -0.006, 0.010])
        cheio = 0.0135 + 0.003 * np.exp(-((abs(teta) - 1.1) / 0.6) ** 2)
        # Risca ao meio: o cabelo abre para os lados e cobre o alto da orelha.
        lado = np.sign(teta) * 0.010 * np.exp(-((abs(teta) - 0.6) / 0.6) ** 2)
        cam, cima = P.sobre_o_cranio(c, a, fim, 12, lambda t, k=g.uniform(0, 0.004): 0.001 + (cheio + k) * np.sin(np.pi * min(1, t * 1.05)) ** 0.75, 0.028 * np.exp(-(teta / 0.8) ** 2))
        cam[:, 0] += lado * np.sin(np.pi * np.linspace(0, 1, 12))
        lista.append(P.mecha(cam, [0.010, 0.027, 0.031, 0.025, 0.014], [0.002, 0.008, 0.011, 0.010, 0.008], cima, int(g.integers(0, 3))))
    for i, x in enumerate(np.linspace(-0.05, 0.05, 7)):
        a, _ = P.sobre_o_cranio(c, np.array([x, c.centro[1] - 0.05, c.topo]), np.array([x, c.centro[1] - 0.04, c.topo]), 2, 0.010)
        cam, cima = P.sobre_o_cranio(c, a[0], nuca + [x * 0.4, -0.004, 0.02], 11, lambda t: 0.010 + 0.007 * np.sin(np.pi * t), 0.02)
        lista.append(P.mecha(cam, [0.003, 0.026, 0.030, 0.016], [0.001, 0.008, 0.010, 0.007], cima, (i * 2 + 1) % 3))
    for s in (1, -1):  # franja comprida que escapa na frente da orelha
        a = np.array([s * 0.060, c.centro[1] - 0.062, c.olho[2] + 0.040])
        fora = unidade((a - c.centro) * [1, 1, 0])
        t = np.linspace(0, 1, 10)[:, None]
        r0 = raio_ate([c.arvore], a[2], np.arctan2(a[0], -(a[1] - c.centro[1])), (0, c.centro[1]))
        p0 = c.centro * [1, 1, 0] + fora * (r0 + 0.005) + [0, 0, a[2]]
        cam = p0 + fora * (0.012 * np.sin(np.pi * t * 0.8) + 0.004 * t) + np.array([0, 0, -0.115]) * t
        lista.append(P.mecha(cam, [0.008, 0.012, 0.009, 0.0015], [0.004, 0.005, 0.004, 0.001], fora, 2, 5))
    partes.append(P.juntar_mechas(c, lista, lambda v: np.tile(c.pesos(head=1), (len(v), 1)), pinta))
    # Trança grossa pelas costas.
    trança, L = [], 0.36
    costas = []
    for t in np.linspace(0, 1, 40):
        z = nuca[2] + 0.012 - L * t
        q = c.arvore.ray_cast((0, 0.6, float(z)), (0, -1, 0), 1.2)
        costas.append((q[0][1] if q[0] is not None else nuca[1]) + 0.030)
    costas = P.alisar_volta(np.array(costas), 12, False)
    costas = np.maximum(costas, nuca[1] - 0.002)
    for k in range(3):
        t = np.linspace(0, 1, 40)
        fase = t * 2 * np.pi * 4.2 + k * 2 * np.pi / 3
        fino = 1 - 0.45 * t
        cam = np.stack([np.sin(fase) * 0.0165 * fino, costas + np.sin(2 * fase) * 0.0085 * fino, nuca[2] + 0.012 - L * t], 1)
        trança.append(P.mecha(cam, [0.020, 0.029, 0.026, 0.020, 0.015], [0.016, 0.021, 0.019, 0.015, 0.011], [0, 1, 0], k, 7))
    z1 = nuca[2] + 0.012 - L
    for k in range(5):  # ponta solta abaixo do elástico
        t = np.linspace(0, 1, 6)
        ang = k / 5 * 2 * np.pi
        cam = np.stack([np.cos(ang) * 0.006 * (1 + t), costas[-1] + np.sin(ang) * 0.004 * (1 + t), z1 + 0.006 - 0.055 * t], 1)
        trança.append(P.mecha(cam, [0.010, 0.013, 0.010, 0.002], [0.008, 0.010, 0.007, 0.002], [0, 1, 0], k % 3, 5))

    def pesos(v):
        k = degrau(nuca[2] - 0.005, nuca[2] - 0.13, v[:, 2])[:, None]
        meio = np.exp(-((v[:, 2] - nuca[2] + 0.05) / 0.04) ** 2)[:, None] * 0.6
        w = c.pesos(head=1) * (1 - k) + c.pesos(spine_03=1) * k
        return w * (1 - meio) + c.pesos(neck_01=1) * meio

    partes.append(P.juntar_mechas(c, trança, pesos, None))
    return partes


# ---------------------------------------------------------------- Tomé


def tome(c, tom):
    m = Medidas(c)
    amarelo = '#c79b34'
    z_barra = m.quadril - 0.055

    def desenho(cor, p, n, d, uv):
        x, z = p[:, 0], p[:, 2]
        na_frente = degrau(0.15, -0.25, n[:, 1])
        aba = np.exp(-((x - 0.030) / 0.0022) ** 2) * na_frente
        cor = P.mistura(cor, cor * 0.45, 0.85 * aba)
        for k in np.linspace(m.cintura - 0.10, m.pescoco[2] - 0.06, 5):
            cor = P.mistura(cor, P.rgb('#5d5a50'), degrau(0.0072, 0.0058, np.hypot(x - 0.012, z - k)) * na_frente)
        costura = np.exp(-((np.abs(x) - 0.185) / 0.0024) ** 2) * (z > m.ombro[2] - 0.14) * (z < m.ombro[2] + 0.09)
        jugo = np.exp(-((z - (m.ombro[2] - 0.045)) / 0.0024) ** 2) * (np.abs(x) < 0.185)
        cor = P.mistura(cor, cor * 0.55, 0.65 * np.clip(costura + jugo, 0, 1))
        # Desbotada de sol nos ombros, encardida de sal e graxa na barra e nos punhos.
        cor = P.mistura(cor, P.rgb('#ddc48a'), 0.42 * degrau(0.25, 0.9, n[:, 2]) * degrau(m.ombro[2] - 0.12, m.ombro[2], z))
        sujo = degrau(0.45, 0.72, nuvem(p * [13, 13, 9], 3)) * degrau(m.cintura + 0.08, z_barra, z)
        for lado, s in P.LADOS:
            sujo = sujo + (x * s > 0.24) * degrau(0.5, 1.0, c.no_braco(p, lado)) * degrau(0.4, 0.7, nuvem(p * 24, 3))
        return P.mistura(cor, P.rgb('#6e5a30'), 0.55 * np.clip(sujo, 0, 1))

    dobra = P.dobras(c, 0.006)
    # A calça entra fundo no cano da bota, justa, para não aparecer vão ao ajoelhar.
    calca = P.veste(c, pernas(c, m.cintura, m.joelho - 0.25), lambda v: -0.016 + 0.027 * degrau(m.joelho - 0.125, m.joelho - 0.085, v[:, 2]), 9, P.tecido('#4d5049', forca=0.09),
                    barras_da_calca(c, m.joelho - 0.22), dobra)
    jaqueta = P.veste(
        c, tronco_e_bracos(c, z_barra, 0.93, 0.036),
        lambda v: 0.020 + 0.010 * degrau(m.ombro[2] - 0.05, m.quadril, v[:, 2]) * (np.abs(v[:, 0]) < 0.24) + 0.004 * (np.abs(v[:, 0]) > 0.24), 16,
        P.tecido(amarelo, (20, 20, 8), 0.07, desenho, 0.5),
        [P.barra_do_braco(c, 'l', 0.96), P.barra_do_braco(c, 'r', 0.96), P.barra_z(z_barra, lambda x: abs(x[0]) < 0.1 and x[2] < m.cintura)], dobra)
    roupa = [bvh(jaqueta.v, jaqueta.f), bvh(calca.v, calca.f)]
    # Aba que cai abaixo do quadril.
    z_fim = m.quadril - 0.15
    linhas = [(m.quadril + 0.02 + (z_fim - m.quadril - 0.02) * k, 0.003 + 0.020 * k) for k in np.linspace(0, 1, 6)]
    onda = lambda t, z: degrau(m.quadril, z_fim, z) * (0.006 * np.sin(t * 6 + 1) + 0.004 * np.sin(t * 11))

    def suja(cor, p, n, d, uv):
        cor = P.mistura(cor, P.rgb('#6e5a30'), 0.5 * degrau(0.4, 0.7, nuvem(p * [13, 13, 9], 3)))
        cor = P.mistura(cor, cor * 0.45, 0.85 * np.exp(-((p[:, 0] - 0.030) / 0.0022) ** 2) * (n[:, 1] < 0))
        return P.mistura(cor, cor * 0.55, 0.9 * np.exp(-((d['lin'] - 0.9) / 0.012) ** 2))

    aba = P.anel(c, roupa, linhas, P.tecido(amarelo, (20, 20, 8), 0.07, suja, 0.5), 'saia', pesos_de_saia(c, m.quadril + 0.03, z_fim, 0.7), 44, 0, (0, 0), None, onda, cai=True)
    partes = [calca, jaqueta, aba]
    com = roupa + [bvh(aba.v, aba.f)]
    bolsos = P.tecido('#bb9130', (20, 20, 8), 0.07, lambda cor, p, n, d, uv: P.mistura(cor, cor * 0.5, 0.8 * np.exp(-((d['aba'] - 0.3) / 0.03) ** 2)) if 'aba' in d else cor, 0.5)
    for s in (1, -1):
        partes.append(P.painel(c, com, _grade_xz(*sorted((s * 0.065, s * 0.165)), m.quadril - 0.075, m.quadril + 0.055, 5, 6), 0.006, bolsos if s == 1 else None,
                               (0.41, 0.293, 0.49, 0.36), pesos_de_saia(c, m.quadril + 0.03, z_fim, 0.35), 0.005))
    peito = lambda v: np.tile(c.pesos(spine_03=0.85, neck_01=0.15), (len(v), 1))
    zg = lambda t: m.pescoco[2] + 0.018 - 0.046 * (np.cos(t) * 0.5 + 0.5)
    perfil = [(lambda t: zg(t) - 0.02, 0.0), (lambda t: zg(t) + 0.018, 0.012), (lambda t: zg(t) + 0.044, 0.017), (lambda t: zg(t) + 0.049, 0.022),
              (lambda t: zg(t) + 0.024, 0.035), (lambda t: zg(t) - 0.008, 0.034), (lambda t: zg(t) - 0.022, 0.020)]
    partes.append(P.anel(c, [roupa[0], c.arvore], perfil, P.tecido('#b8902f', (20, 20, 8), 0.07, None, 0.5), 'gola', peito, 34, 0.34, (0, m.pescoco[1] + 0.006), None, None, True, teto_do_pescoco(c, m, 0.020)))
    # Suéter grosso que aparece no pescoço.
    perfil = [(lambda t: zg(t) - 0.03, 0.002), (lambda t: zg(t) + 0.022, 0.006), (lambda t: zg(t) + 0.034, 0.009), (lambda t: zg(t) + 0.038, 0.005), (lambda t: zg(t) + 0.03, 0.0)]
    trico = lambda cor, p, n, d, uv: cor * (0.82 + 0.3 * (np.sin(d['ang'] * 52) > 0))[:, None]
    partes.append(P.anel(c, [c.arvore], perfil, P.tecido('#4f5d63', desenho=trico, forca=0.05), (0.41, 0.365, 0.49, 0.40), peito, 40, 0, (0, m.pescoco[1] + 0.004), None, avesso=False, teto=teto_do_pescoco(c, m, 0.010)))
    borracha = _couro('#39453d', '#1e2420', 0.022)
    for lado, s in P.LADOS:
        partes.append(P.sapato(c, lado, s, 0.285, 0.108, 0.098, 0.024, 0.064, borracha if s == 1 else None, cano=m.joelho - 0.115, larg_cano=0.074))
    return partes, _cabelo_de_tome(c, tom)


def _cabelo_de_tome(c, tom):
    g = np.random.default_rng(23)
    branco = '#d3cfc4'
    pinta = P.fios(branco, claro=1.12)
    na_cabeca = lambda v: np.tile(c.pesos(head=1), (len(v), 1))
    # Entradas fundas na testa; cheio dos lados e atrás.
    ez = c.olho[2]
    calvo = _linha_do_cabelo(c, 0.092, 0.020, -0.05)
    partes = [P.calota(c, 0.006, '#bdb9ae', calvo, lambda v: 0.007 * nuvem(v * 45, 2))]
    lista = []
    for _ in range(330):
        teta = g.uniform(-np.pi, np.pi)
        z = g.uniform(c.orelha[2] - 0.045, c.topo + 0.004)
        r = raio_ate([c.arvore], z, teta, (0, c.centro[1]), 1.0, 0)
        p = np.array([np.sin(teta) * r, c.centro[1] - np.cos(teta) * r, z])
        if r == 0 or not calvo(p[None] - [0, 0, 0.012])[0] or (abs(abs(teta) - 1.62) < 0.24 and z < c.orelha[2] + 0.036):
            continue
        n = unidade(p - c.centro)
        tras = unidade(np.array([n[0] * 0.4, 0.55, -0.45]) + g.normal(0, 0.35, 3))
        tras = unidade(tras - n * (tras @ n))
        t = np.linspace(0, 1, 5)[:, None]
        comp = g.uniform(0.022, 0.034)
        cam = p + n * (0.004 + 0.0065 * np.sin(np.pi * t * 0.85)) + tras * comp * t
        lista.append(P.mecha(cam, [0.009, 0.019, 0.016, 0.004], [0.005, 0.008, 0.007, 0.002], n, int(g.choice([0, 1, 1, 2, 2])), 4))
    partes.append(P.juntar_mechas(c, lista, na_cabeca, pinta))
    partes += _barba(c, g)
    # Sobrancelhas grossas, em relevo: seguem a testa quando ela mexe.
    tufos = []
    for s in (1, -1):
        for k in np.linspace(0, 1, 9):
            x = s * (c.olho[0] * (0.42 + 1.12 * k))
            z = ez + 0.0195 + 0.004 * np.sin(k * 2.4) - 0.004 * k * k
            q = c.arvore.ray_cast((x, -1.0, z), (0, 1, 0), 2.0)
            p, n = np.array(q[0]), np.array(q[1])
            dir_ = unidade(np.array([s * (0.35 + 0.65 * k), -0.1, 0.75 - 1.0 * k]) + g.normal(0, 0.12, 3))
            t = np.linspace(0, 1, 4)[:, None]
            cam = p + n * (0.0005 + 0.0042 * np.sin(np.pi * t * 0.8)) + dir_ * 0.015 * t
            tufos.append(P.mecha(cam, [0.004, 0.0065, 0.0045, 0.001], [0.003, 0.004, 0.003, 0.001], n, 2, 4))
    partes.append(P.juntar_mechas(c, tufos, na_cabeca, None, ('sobrancelha_sobe', 'sobrancelha_desce', 'sobrancelha_triste')))
    return partes


def _barba(c, g):
    """Barba cheia e curta: massa sob o queixo e tufos por cima, presos à mandíbula."""
    bx, by, bz = c.meia_boca, c.boca[1], c.boca[2]
    v = c.v[:PELE]

    def altura(x):
        """Até onde a barba sobe em cada lado do rosto."""
        return np.interp(np.abs(x), [0, bx * 0.5, bx * 1.0, bx * 1.45, 0.055, 0.075], [bz - 0.0145, bz - 0.0125, bz + 0.002, bz + 0.012, bz + 0.028, c.orelha[2] + 0.006])

    dentro = np.isin(c.dono[:PELE], ['head', 'neck_01']) & (v[:, 2] < altura(v[:, 0])) & (v[:, 2] > c.queixo - 0.022) & (v[:, 1] < c.orelha[1] - 0.006)
    dentro &= ~((np.hypot(v[:, 0], (v[:, 2] - bz) * 2.2) < bx * 0.9) & (v[:, 1] > by + 0.012) & (v[:, 2] > c.queixo + 0.02))
    f, us, _ = P.recorte(c.pele, dentro)
    v0, n0 = c.v[us], c.n[us]
    margem = np.clip((altura(v0[:, 0]) - v0[:, 2]) / 0.022, 0, 1)
    d = 0.002 + 0.0105 * margem ** 0.7 + 0.005 * nuvem(v0 * 60, 2) * margem
    vv = P.alisar(v0 + n0 * d[:, None] + np.array([0, -0.003, -0.004]) * margem[:, None], f, 5)
    formas = {k: c.formas[k][us] for k in MANDIBULA}
    x0, y0, x1, y1 = P.CAIXAS['barba']
    q = vv[f]
    uv = np.stack([x0 + (q[..., 0] + 0.09) / 0.18 * (x1 - x0), y0 + (q[..., 2] - vv[:, 2].min()) / np.ptp(vv[:, 2]) * 0.5 * (y1 - y0)], -1)
    base = P.rgb('#c4bfb3')
    pinta = lambda p, n, dd, u: base * (0.62 + 0.62 * nuvem(p * [170, 170, 45], 3))[:, None]
    massa = Parte_(vv, f, uv, c.w[us], pinta, formas)
    lista = []
    for _ in range(190):
        x = g.uniform(-0.078, 0.078)
        z = g.uniform(c.queixo - 0.006, altura(x) - 0.003)
        q = c.arvore.ray_cast((x, -1.0, z), (0, 1, 0), 2.0)
        if q[0] is None or q[0][1] > c.orelha[1] - 0.012:
            continue
        p, n = np.array(q[0]), np.array(q[1])
        m = np.clip((altura(x) - z) / 0.022, 0.15, 1)
        cai = unidade(np.array([x * 2.2, -0.15, -1.0]) + g.normal(0, 0.16, 3))
        cai = unidade(cai - n * (cai @ n) * 0.8)
        t = np.linspace(0, 1, 5)[:, None]
        cam = p + n * (0.002 + (0.004 + 0.009 * m) * np.sin(np.pi * (0.15 + 0.7 * t))) + cai * g.uniform(0.020, 0.034) * t
        lista.append(P.mecha(cam, [0.006, 0.0125, 0.010, 0.002], [0.004, 0.007, 0.005, 0.0015], n, int(g.integers(1, 3)), 4))
    for s in (1, -1):  # bigode
        for k in np.linspace(0.06, 1, 11):
            x = s * bx * 0.88 * k
            z = bz + 0.0145 - 0.006 * k
            q = c.arvore.ray_cast((x, -1.0, z), (0, 1, 0), 2.0)
            p, n = np.array(q[0]), np.array(q[1])
            dir_ = unidade(np.array([s * (0.25 + 0.75 * k), 0.0, -0.85]) + g.normal(0, 0.05, 3))
            t = np.linspace(0, 1, 5)[:, None]
            cam = p + n * (0.001 + 0.0085 * np.sin(np.pi * (0.1 + 0.62 * t))) + dir_ * (0.016 + 0.010 * k) * t
            lista.append(P.mecha(cam, [0.006, 0.0105, 0.008, 0.002], [0.004, 0.007, 0.005, 0.001], n, 2 if k > 0.3 else 1, 4))
    w = lambda v: np.tile(c.pesos(head=1), (len(v), 1))
    return [massa, P.juntar_mechas(c, lista, w, None, MANDIBULA)]


def Parte_(v, f, uv, w, pinta, formas):
    return P.Parte(v, f, uv, w, pinta, formas)


# ---------------------------------------------------------------- geração

ROUPAS = {'helena': helena, 'iara': iara, 'tome': tome}


def simplificar(o, razao):
    """Reduz só a roupa: o rosto fica inteiro para as expressões."""
    m = o.modifiers.new('reduz', 'DECIMATE')
    m.ratio = razao
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_move_to_index(modifier='reduz', index=0)
    bpy.ops.object.modifier_apply(modifier='reduz')
    # A redução deixa um ou outro vértice sem osso: ele herda do vizinho mais próximo.
    vs = o.data.vertices
    com = [v for v in vs if sum(g.weight for g in v.groups) > 0.05]
    sem = [v for v in vs if sum(g.weight for g in v.groups) <= 0.05]
    if sem:
        p = np.array([v.co for v in com])
        for v in sem:
            perto = com[int(np.linalg.norm(p - np.array(v.co), axis=1).argmin())]
            for g in perto.groups:
                o.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
        print(f'{len(sem)} vértices sem osso corrigidos')


def triangulos_de(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def gerar(quem, fotos=None, rapido=False):
    ficha = FICHAS[quem]
    comum.limpar()
    c = Corpo(ficha['medidas'], ficha['detalhes'], ficha['altura'], ficha['cabeca'])
    c.esqueleto.name = 'esqueleto'
    roupas, cabelos = ROUPAS[quem](c, ficha['tom'])
    ate = 0.10 if quem == 'iara' else 0.84
    rosto = [P.rosto(c, ficha['tom']), *P.olhos(c, ficha['iris']), *[p for p in cabelos if p.formas]]
    corpo = [P.maos(c, ficha['tom'], ate), *roupas, *[p for p in cabelos if not p.formas]]
    atlas = Atlas(1024 if rapido else 2048)
    for p in corpo + rosto:
        if p.pinta:
            atlas.pintar(p)
    # Forros e avessos moram num retalho escuro só.
    s = atlas.lado
    for nome, tom in (('escuro', '#16131a'), ('metal', '#9a8350')):
        x0, y0, x1, y1 = (int(k * s) for k in P.CAIXAS[nome])
        atlas.rgb[y0:y1, x0:x1], atlas.cheio[y0:y1, x0:x1] = P.rgb(tom), True
    atlas.sangrar(8)
    material = material_pintado(quem, atlas.imagem(quem))
    objetos = [montar('rosto', rosto, c.ossos, material, c.esqueleto), montar('corpo', corpo, c.ossos, material, c.esqueleto)]
    simplificar(objetos[1], 0.62)
    print(quem, {o.name: triangulos_de(o) for o in objetos})
    if fotos:
        fotografar(quem, c, fotos, rapido)
        caras(quem, c, objetos[0], fotos)
    # O jogo e o Godot leem daqui onde ficam os olhos (Y para cima, frente em +Z) e a altura.
    c.esqueleto['olhos'] = [float(c.olho[0]), float(c.olho[2]), float(-c.olho[1])]
    c.esqueleto['altura'] = float(c.topo)
    if not rapido:
        comum.exportar([c.esqueleto, *objetos], os.path.join(comum.EXPORTADOS, 'personagens', f'{quem}.glb'), export_skins=True, export_morph=True,
                       export_morph_normal=False, export_try_sparse_sk=True, export_image_format='AUTO', export_attributes=False, export_extras=True,
                       export_vertex_color='ACTIVE', export_all_influences=False)


def fotografar(quem, c, pasta, rapido):
    k = 10 if rapido else 20
    t = (460, 460)
    olho = (0, 0, float(c.olho[2]) - 0.01)
    meio = (0, 0, float(c.topo) * 0.5)
    for i, (az, alvo, d, lente) in enumerate(((0, olho, 1.5, 100), (40, olho, 1.5, 100), (180, (0, 0, olho[2] - 0.1), 1.9, 80), (22, meio, 3.3, 60), (90, meio, 3.3, 60), (200, meio, 3.3, 60))):
        comum.fotografar(os.path.join(pasta, f'{quem}-{i}.png'), alvo, d, az, 3, lente, t, k)


CARAS = {
    'neutra': {}, 'terna': dict(sorriso=0.45, olhos_apertados=0.25, sobrancelha_triste=0.25), 'triste': dict(boca_triste=0.8, sobrancelha_triste=0.9, olhos_apertados=0.3, olhar_baixo=0.5),
    'assustada': dict(olhos_abertos=1, sobrancelha_sobe=0.8, sobrancelha_triste=0.6, boca_aberta=0.35), 'dura': dict(sobrancelha_desce=1, labios_apertados=0.7, olhos_apertados=0.4),
    'dor': dict(piscar=0.75, sobrancelha_triste=1, boca_triste=0.6, nariz_franzido=0.8, boca_aberta=0.2), 'fala': dict(boca_aberta=0.45), 'bico': dict(boca_aberta=0.2, bico=0.7, olhar_esquerda=1),
}


def caras(quem, c, objeto, pasta):
    """Uma foto por expressão, para conferir as formas do rosto."""
    chaves = objeto.data.shape_keys.key_blocks
    for i, (nome, pesos) in enumerate(CARAS.items()):
        for k in chaves[1:]:
            k.value = pesos.get(k.name, 0)
        comum.fotografar(os.path.join(pasta, f'{quem}-cara-{i}-{nome}.png'), (0, 0, float(c.olho[2]) - 0.02), 1.15, 14, 2, 100, (330, 330), 10)
    for k in chaves[1:]:
        k.value = 0


if __name__ == '__main__':
    a = comum.argumentos()
    gerar(a[0], a[a.index('--fotos') + 1] if '--fotos' in a else None, '--rapido' in a)
