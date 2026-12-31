"""Ambientes e efeitos de Maré de Dentro, em `arte/exportados/sons/`.

Mistura gravações CC0 (origem em arte/LICENCAS.md) com síntese.
Uso: blender -b --python arte/scripts/sons.py -- <pasta das gravações> [nomes...]
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from som import *  # noqa: E402,F403

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', 'exportados', 'sons')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
fita = Gravacoes(args[0])
so = set(args[1:])


def onda(k, tom):
    """Uma das quatro ondas gravadas, sem corte seco nas pontas."""
    x = fita(f'wave_0{k % 4 + 1}_cc0-18363__jasinski__alkaibeach', tom)
    return x * envelope(len(x), 0.35, 1.2)[:, None]


# ------------------------------------------------------------------- laços


def mar_perto(g):
    """Ondas quebrando na areia e nas estacas, uma a cada cinco ou seis segundos."""
    s = 27.0
    m, n = Mesa(s, True), int(s * R)
    fundo = filtrar(ruido(g, n, 0.7), faixa(45, 420))
    m.x += estereo(fundo * onda_lenta(g, n, (3, 5, 7), 0.5) * 0.10)
    for k, em in enumerate((0.6, 6.1, 11.0, 16.9, 22.2)):
        sobe = int(R * g.uniform(1.6, 2.2))
        dura = int(R * g.uniform(5.2, 6.4))
        t = np.arange(dura)
        e = np.where(t < sobe, (t / sobe) ** 2.2, np.exp(-(t - sobe) / R / 1.35))
        e *= np.clip((dura - t) / (0.8 * R), 0, 1)
        for p in (-0.6, 0.6):
            corpo_da_onda = filtrar(ruido(g, dura, 0.45), faixa(120, 2600, 1))
            espuma = filtrar(ruido(g, dura), faixa(1800, 7500, 1)) * np.roll(e, int(0.35 * R)) ** 1.6
            m.por(corpo_da_onda * e * 0.075 + espuma * 0.022, em, onde=p + g.uniform(-0.2, 0.2))
        m.por(onda(k, 0.86), em + sobe / R - 0.9, 1.9)
    return nivelar(m.x, -25)


def mar_longe(g):
    """A mesma praia, ouvida de dentro de casa ou do alto do farol: só o peso das ondas."""
    s = 24.0
    n = int(s * R)
    x = [filtrar(ruido(g, n, 0.8), faixa(40, 380)) * onda_lenta(g, n, (4, 5), 0.75) ** 1.5
         + filtrar(ruido(g, n, 0.4), faixa(300, 1400, 1)) * onda_lenta(g, n, (4, 5, 7), 0.9) ** 2 * 0.22
         for _ in range(2)]
    x = np.stack(x, 1)
    return nivelar(x * 0.7 + x.mean(1, keepdims=True) * 0.3, -27)


def mar_bravo(g):
    """Ressaca: rugido que não para e pancadas na pedra."""
    s = 26.0
    m, n = Mesa(s, True), int(s * R)
    for p in (-0.7, 0.7):
        rugido = filtrar(ruido(g, n, 0.75), faixa(35, 900)) * onda_lenta(g, n, (5, 7, 9), 0.45)
        chiado = filtrar(ruido(g, n, 0.3), faixa(900, 5200, 1)) * onda_lenta(g, n, (5, 7, 11), 0.7) ** 1.6
        m.por(rugido * 0.16 + chiado * 0.045, onde=p)
    for k, em in enumerate((1.2, 4.9, 9.4, 12.6, 17.8, 21.7)):
        dura = int(R * 3.4)
        t = np.arange(dura) / R
        estouro = filtrar(ruido(g, dura, 0.9), baixa(160)) * np.clip(t / 0.05, 0, 1) * morrer(t, 0.38)
        agua = filtrar(ruido(g, dura, 0.3), faixa(500, 6000, 1)) * np.clip(t / 0.22, 0, 1) * morrer(t, 0.55)
        m.por(estouro * 0.30 + agua * 0.10, em, g.uniform(0.6, 1), g.uniform(-0.7, 0.7))
        m.por(onda(k + 1, 0.62), em, 2.2)
    return nivelar(m.x, -21)


def agua_no_pier(g):
    """Marola batendo nas estacas e no casco."""
    s = 19.0
    m, n = Mesa(s, True), int(s * R)
    base = em_circulo(np.tile(fita('sfx100v2_loop_water_01', 0.7), (4, 1)), s)
    m.x += filtrar(base, baixa(1500)) * 0.5 * onda_lenta(g, n, (4, 6, 9), 0.7)[:, None]
    gorgolejo = fita('loop_water_02', 0.55)
    m.por(filtrar(gorgolejo, baixa(1200), cauda=0.1), 2.0, 0.5).por(filtrar(gorgolejo, baixa(900), cauda=0.1), 11.0, 0.5)
    for em in np.arange(0.4, s, 1.35):
        nome = ('bubble_01', 'bubble_02', 'splash_04')[g.integers(3)]
        x = filtrar(fita(nome, g.uniform(0.4, 0.62)), baixa(900), cauda=0.2)
        m.por(x, em + g.uniform(0, 0.8), g.uniform(0.04, 0.14))
    return nivelar(m.x, -27)


def vento_brando(g):
    s = 23.0
    n = int(s * R)
    x = np.stack([filtrar(ruido(g, n, 0.6), faixa(120, 900, 1)) for _ in range(2)], 1)
    x = x * onda_lenta(g, n, (2, 3, 5), 0.75)[:, None]
    folhas = np.stack([filtrar(ruido(g, n, 0.1), faixa(2200, 6500, 1)) for _ in range(2)], 1)
    return nivelar(x + folhas * onda_lenta(g, n, (3, 5, 8, 13), 1)[:, None] ** 2 * 0.10, -29)


def vento_forte(g):
    """Rajadas com assobio nos fios e na grade."""
    s = 25.0
    m, n = Mesa(s, True), int(s * R)
    rajada = onda_lenta(g, n, (2, 3, 5, 7), 0.75)
    for p in (-0.7, 0.7):
        m.por(filtrar(ruido(g, n, 0.7), faixa(60, 750, 1)) * rajada * 0.16, onde=p)
        m.por(filtrar(ruido(g, n, 0.3), faixa(700, 3200, 1)) * rajada ** 2 * 0.03, onde=p)
    for media, largura, forca, p in ((310, 30, 0.05, -0.4), (520, 26, 0.035, 0.5), (840, 40, 0.014, 0.1)):
        x, f = assobio(g, n, media, 0.45, largura)
        alto = np.clip((f / media - 0.8) * 1.6, 0, 1) ** 1.5  # quanto mais forte, mais agudo
        m.por(x * alto * rajada * forca, onde=p)
    return nivelar(m.x, -23)


def vento_na_fresta(g):
    """O vento de fora, ouvido pela janela mal fechada."""
    s = 22.0
    m, n = Mesa(s, True), int(s * R)
    rajada = onda_lenta(g, n, (2, 3, 5), 0.85)
    m.x += estereo(filtrar(ruido(g, n, 0.8), faixa(50, 320)) * rajada * 0.15)
    for media, largura, forca, p in ((230, 14, 0.09, -0.5), (365, 12, 0.05, 0.4)):
        x, f = assobio(g, n, media, 0.35, largura, (2, 3, 5, 7))
        m.por(x * rajada ** 2 * forca, onde=p)
    return nivelar(m.x, -28)


def chuva_fora(g):
    x = em_circulo(fita('2'), 23.0, 2.5)
    perto = em_circulo(fita('1', 1.0), 23.0, 2.5)
    return nivelar(filtrar(x, baixa(9000, 1)) + perto * 0.9, -23)


def chuva_no_telhado(g):
    """Chuva em telha de barro, com o forro no meio, e uma calha que pinga."""
    s = 24.0
    m, n = Mesa(s, True), int(s * R)
    m.x += filtrar(em_circulo(fita('1', 0.92), s, 2.5), baixa(1500, 1), corpo((230, 260, 1.4), (620, 500, 0.9), (1500, 2600, 0.5))) * 1.3
    pingos = np.zeros(n)
    k = g.integers(0, n, 2600)
    pingos[k] = g.exponential(1, len(k))
    h = tempo(0.05)
    for f, forca in ((410, 0.5), (720, 0.4), (1180, 0.22)):
        grao = np.sin(TAU * f * h) * morrer(h, 0.006)
        eco = np.fft.irfft(np.fft.rfft(np.roll(pingos, int(f))) * np.fft.rfft(grao, n), n)
        m.por(eco * forca * 0.05, onde=g.uniform(-0.6, 0.6))
    for em in np.arange(0.8, s, 1.7):
        t = tempo(0.25)
        gota = np.sin(TAU * (900 * t + 1500 * t ** 2)) * morrer(t, 0.018)
        m.por(gota, em + g.uniform(-0.05, 0.05), g.uniform(0.006, 0.014), 0.55)
    return nivelar(m.x, -26)


def chiado_de_telefone(g):
    """A linha da caixa postal: banda estreita, vento no bocal e estalos."""
    s = 11.0
    n = int(s * R)
    x = filtrar(ruido(g, n, 0.2), faixa(380, 3100, 4)) * 0.03
    x += filtrar(ruido(g, n, 0.6), faixa(300, 900, 3)) * onda_lenta(g, n, (2, 3, 5, 8), 1) ** 2 * 0.06
    estalos = np.zeros(n)
    k = g.integers(0, n, 60)
    estalos[k] = g.normal(0, 1, len(k))
    x += filtrar(estalos, faixa(500, 3000)) * 0.5
    t = np.arange(n) / R
    x += np.sin(TAU * 60 * t) * 0.002
    return nivelar(estereo(x), -31)


# ------------------------------------------------------------------- corpo


def coracao(g):
    m = Mesa(0.95)
    for em, f, forca in ((0.02, 52, 1.0), (0.30, 62, 0.62)):
        t = tempo(0.4)
        grave = np.sin(TAU * (f * t - 22 * t ** 2)) * np.clip(t / 0.012, 0, 1) * morrer(t, 0.045)
        pele = filtrar(ruido(g, len(t), 0.8), faixa(60, 260)) * morrer(t, 0.022) * 0.16
        m.por(grave + pele, em, forca)
    return pico(filtrar(m.x, baixa(260)), 0.85)


def folego(g):
    """Uma respiração: entra pela boca, segura, sai mais longa e mais grave."""
    m = Mesa(3.0)
    for em, dura, picos, forca in (
        (0.05, 1.05, ((900, 500, 1), (1900, 700, 0.9), (3400, 1200, 0.5)), 0.7),
        (1.35, 1.45, ((620, 420, 1.2), (1350, 600, 0.7), (2700, 900, 0.3)), 1.0),
    ):
        n = int(dura * R)
        e = np.sin(np.pi * np.linspace(0, 1, n) ** 0.7) ** 1.4
        m.por(filtrar(ruido(g, n, 0.2), corpo(*picos), alta(250)) * e, em, forca * 0.1)
    return pico(m.x, 0.6)


# ----------------------------------------------------------- sons do mapa


def cantar(g, notas, tom=1.0):
    """Voz de homem por formantes. Cada nota: (altura em Hz, segundos, vogal)."""
    VOGAIS = {'a': (720, 1180, 2500), 'é': (560, 1720, 2450), 'ê': (400, 1950, 2550), 'ô': (430, 800, 2400),
              'u': (320, 700, 2300), 'm': (240, 1000, 2100)}
    total = sum(d for _, d, _ in notas)
    n = int(total * R)
    f0, F, forca = np.zeros(n), np.zeros((n, 3)), np.zeros(n)
    i = 0
    for f, d, v in notas:
        k = min(n, i + int(d * R))
        f0[i:k], F[i:k] = f or 146.8, VOGAIS.get(v, VOGAIS['a'])
        forca[i:k] = 0 if v == '-' else 0.45 if v == 'm' else 1
        i = k
    f0[i:], F[i:] = f0[i - 1], F[i - 1]
    liso = lambda x, s: np.convolve(np.pad(x, int(s * R), mode='edge'), np.hanning(int(s * R) * 2 + 1) / (s * R), 'valid')[:n]
    f0 = 2 ** liso(np.log2(f0), 0.07)
    F = np.stack([liso(F[:, c], 0.06) for c in range(3)], 1)
    forca = liso(forca, 0.05)
    t = np.arange(n) / R
    vibra = liso(forca, 0.35) ** 2 * 0.011 * np.sin(TAU * 5.1 * t + np.sin(TAU * 0.4 * t))
    f0 = f0 * tom * (1 + vibra + liso(g.standard_normal(n), 0.03) * 0.10)
    fase = np.cumsum(f0) / R
    x = np.zeros(n)
    for k in range(1, 30):
        f = f0 * k
        ganho = sum(a / np.sqrt(1 + ((f - F[:, c]) / (b / 2)) ** 2) for c, (a, b) in enumerate(((1, 95), (0.6, 130), (0.3, 190))))
        x += np.sin(TAU * k * fase + k * k * 0.7) * ganho * k ** -0.9 * (f < 4200)
    sopro = filtrar(ruido(g, n, 0.3), faixa(600, 3500)) * 0.03
    return (x + sopro) * forca


def canto_do_cais(g):
    """Toada feita para a novela, ouvida do outro lado da praia."""
    D, E_, F_, G_, A, C = 146.8, 164.8, 174.6, 196.0, 220.0, 130.8
    b = 0.86
    verso = [(D, 0.4 * b, 'm'), (F_, 2.2 * b, 'ê'), (G_, 0.5 * b, 'é'), (A, 1.9 * b, 'a'), (G_, 0.6 * b, 'a'), (F_, 0.9 * b, 'é'),
             (0, 0.7 * b, '-'), (F_, 0.5 * b, 'a'), (E_, 0.5 * b, 'é'), (D, 0.6 * b, 'ê'), (F_, 0.9 * b, 'ê'), (E_, 0.5 * b, 'ê'),
             (C, 0.6 * b, 'u'), (D, 2.6 * b, 'ô')]
    x = np.concatenate([cantar(g, verso), np.zeros(int(0.2 * R))])
    x = filtrar(x, alta(140), baixa(1700, 1))
    return pico(ecoar(lado(x, -0.25), sala(g, 2.6, 2600, 0.06), 0.75)[:int(15.5 * R)], 0.55)


def motor_da_lente(g):
    """Contator, o motor pega rotação, a engrenagem canta e ele some ao fundo."""
    s = 7.5
    t = tempo(s)
    giro = 1 - np.exp(-t / 0.9)
    f = 14 + 34 * giro
    fase = np.cumsum(f) / R
    x = sum(np.sin(TAU * k * fase + k) / k ** 0.9 for k in range(1, 16))
    x = filtrar(x, corpo((95, 90, 1.2), (240, 160, 0.9), (560, 300, 0.4)))
    dentes = np.maximum(0, np.sin(TAU * fase * 0.5)) ** 18 * filtrar(ruido(g, len(t), 0.2), faixa(700, 3800))
    x = x / x.std() * 0.10 * (0.25 + 0.75 * giro) + dentes * 0.05 * giro
    x *= np.clip(t / 0.15, 0, 1) * np.clip((s - t) / 3.2, 0, 1) ** 1.5
    m = Mesa(s).por(x, 0.25)
    m.por(fita('metal_close_01', 0.7), 0.0, 0.5).por(fita('switch_02', 0.8), 0.0, 0.4)
    return pico(ecoar(m.x, sala(g, 1.8, 2400), 0.35)[:int(s * R)], 0.7)


def porta_batendo(g):
    m = Mesa(2.6)
    m.por(fita('door_01', 0.8, (0.9, 2.2)), 0.0, 0.5)
    m.por(fita('slam_02', 0.72), 0.86, 1.0).por(fita('slam_04', 0.6), 0.87, 0.8)
    t = tempo(0.5)
    m.por(np.sin(TAU * (68 * t - 30 * t ** 2)) * morrer(t, 0.07), 0.87, 0.7)
    for k in range(6):  # a vidraça treme
        m.por(filtrar(fita('glass_02', 1.3), alta(1500)), 0.95 + k * 0.055, 0.05 * 0.7 ** k)
    return pico(ecoar(m.x, sala(g, 0.8, 3000), 0.3)[:int(2.6 * R)], 0.88)


def porta_arrombada(g):
    m = Mesa(3.4)
    m.por(fita('slam_04', 0.62), 0.05, 0.75).por(fita('wood_cracking_03', 0.7), 0.10, 0.4)
    m.por(fita('slam_02', 0.62), 0.92, 1.0).por(fita('wood_breaking_01', 0.66), 0.95, 0.9)
    m.por(fita('wood_breaking_02', 0.75), 1.02, 0.7, ).por(fita('wood_cracking_04', 0.6), 1.12, 0.5)
    m.por(fita('glass_05', 0.9), 1.10, 0.55).por(fita('glass_04', 0.85), 1.32, 0.35).por(fita('sfx100v2_glass_05', 0.9), 1.5, 0.25)
    m.por(fita('wood_falling_05', 0.7), 1.55, 0.4).por(fita('metal_falling_01', 0.9), 1.75, 0.12)
    return pico(ecoar(m.x, sala(g, 0.9, 3500), 0.3)[:int(3.4 * R)], 0.9)


def batidas_na_porta(g):
    m = Mesa(2.4)
    for em, forca in ((0.05, 0.85), (0.50, 0.8), (0.98, 1.0)):
        m.por(fita('wood_hit_09', g.uniform(0.80, 0.84)), em, forca).por(fita('wood_hammer_02', 0.7), em + 0.004, forca * 0.35)
    return pico(ecoar(filtrar(m.x, baixa(2200, 1)), sala(g, 0.7, 2500), 0.35)[:int(2.4 * R)], 0.8)


def celular_vibrando(g):
    m = Mesa(4.6)
    for em in (0.05, 1.65, 3.25):
        t = tempo(1.05)
        e = np.clip(t / 0.05, 0, 1) * np.clip((1.05 - t) / 0.06, 0, 1)
        fase = np.cumsum(158 + 6 * np.clip(t / 0.08, 0, 1) + 1.2 * np.sin(TAU * 6 * t)) / R
        motor = np.sin(TAU * fase) + 0.4 * np.sin(TAU * 2 * fase + 1) + 0.25 * np.sin(TAU * 3 * fase)
        # Quica na madeira a cada volta do motor, um pouco fora do compasso.
        quica = np.maximum(0, np.sin(TAU * fase + 0.6 * np.sin(TAU * 11 * t))) ** 10
        tampo = filtrar(ruido(g, len(t), 0.2) * quica, corpo((330, 200, 1), (780, 380, 0.7), (1900, 900, 0.4)))
        m.por((motor * 0.10 + tampo * 0.55) * e, em)
    return pico(ecoar(m.x, sala(g, 0.4, 2600), 0.2)[:int(4.6 * R)], 0.7)


def corda_esticando(g):
    """Fibra molhada: solta, prende, solta. Cada estalo é um degrau da corda."""
    s = 4.2
    t = tempo(s)
    m = Mesa(s)
    ritmo = np.interp(t, (0, 0.5, 1.6, 2.4, 3.0, s), (18, 46, 88, 130, 70, 22))
    fase = np.cumsum(ritmo * (1 + 0.25 * filtrar(ruido(g, len(t)), baixa(14)))) / R
    pulso = np.diff(np.floor(fase), prepend=0).clip(0, 1) * g.uniform(0.4, 1, len(t))
    x = filtrar(pulso, corpo((260, 120, 1), (640, 190, 1.1), (1150, 260, 0.8), (2300, 700, 0.35)))
    e = np.interp(t, (0, 0.35, 1.2, 2.5, 3.1, s), (0, 0.5, 0.8, 1, 0.45, 0))
    m.por(x / np.abs(x).max() * e, 0, 0.5)
    m.por(fita('tree_creak', 0.8, (0.0, 2.6)), 0.3, 2.2).por(fita('wood_squeak_01', 0.6), 2.35, 0.25)
    return pico(ecoar(m.x, sala(g, 0.8, 2800), 0.2)[:int(s * R)], 0.75)


def madeira_quebrando(g):
    m = Mesa(6.2)
    for em, nome, tom, forca in (
        (0.0, 'wood_cracking_04', 0.5, 0.6), (0.35, 'wood_breaking_02', 0.55, 0.8), (0.8, 'wood_cracking_03', 0.5, 0.6),
        (1.15, 'wood_breaking_01', 0.45, 1.0), (1.25, 'slam_02', 0.45, 0.9), (1.75, 'wood_falling_05', 0.55, 0.7),
        (2.3, 'wood_breaking_01', 0.6, 0.8), (2.45, 'wood_hit_09', 0.45, 0.8), (3.0, 'wood_falling_06', 0.6, 0.5),
        (3.5, 'wood_falling_02', 0.5, 0.5),
    ):
        m.por(fita(nome, tom), em, forca, )
    for em, tom in ((1.7, 0.6), (2.8, 0.5), (3.9, 0.65)):
        m.por(fita('splash_04', tom), em, 0.5)
    m.por(onda(0, 0.6), 0.6, 2.5)
    return pico(ecoar(m.x, sala(g, 1.4, 3000), 0.3)[:int(6.2 * R)], 0.9)


def buzina(g):
    m = Mesa(3.4)
    for em, dura in ((0.05, 0.32), (0.70, 0.8)):
        t = tempo(dura)
        x = sum(np.sin(TAU * f * k * t + k * d) / k ** 0.75 for f, d in ((415, 0.3), (523, 1.1)) for k in range(1, 9))
        m.por(filtrar(x * np.clip(t / 0.02, 0, 1) * np.clip((dura - t) / 0.05, 0, 1), corpo((520, 500, 1), (1500, 1300, 0.9))), em)
    return pico(ecoar(filtrar(m.x, baixa(2300, 1)), sala(g, 1.3, 2400, 0.09), 0.3)[:int(3.4 * R)], 0.5)


def vento(g):
    s = 7.0
    n = int(s * R)
    t = np.arange(n) / R
    e = np.interp(t, (0, 2.4, 3.6, s), (0, 1, 0.8, 0)) ** 1.6
    x = np.stack([filtrar(ruido(g, n, 0.7), faixa(70, 1100, 1)) for _ in range(2)], 1) * 0.16
    a, f = assobio(g, n, 360, 0.4, 22, (1, 2, 3))
    return pico((x + lado(a, 0.2) * 0.06) * e[:, None], 0.75)


def pagina_lida(g):
    m = Mesa(2.2)
    m.por(fita('paper_02', 0.8), 0.05, 0.9).por(fita('paper_04', 0.85), 0.62, 0.8).por(fita('paper_01', 0.75), 1.35, 0.35)
    return pico(ecoar(m.x, sala(g, 0.5, 4000), 0.15)[:int(2.2 * R)], 0.5)


# ------------------------------------------- objetos, passos e avulsos


def curto(*camadas, eco=0.18, alto=0.7, segundos=1.4):
    """Um efeito de poucas gravações: (nome, tom, quando, força)."""
    def fazer(g):
        m = Mesa(segundos)
        for nome, tom, em, forca in camadas:
            m.por(fita(nome, tom), em, forca)
        return pico(ecoar(m.x, sala(g, 0.55, 3500), eco)[:int(segundos * R)], alto)
    return fazer


def rangido(nome, tom, corta):
    return lambda g: pico(ecoar(filtrar(fita(nome, tom, corta), alta(120), baixa(3200, 1)), sala(g, 0.7, 2600), 0.35), 0.5)


def gaivota(nome, tom=1.0):
    return lambda g: pico(ecoar(filtrar(fita(nome, tom), alta(500), baixa(5000, 1)), sala(g, 2.2, 3500, 0.07), 0.6), 0.5)


def trovao(corta, tom, seco):
    """Estalo (se perto), rolar grave e o eco do costão."""
    def fazer(g):
        x = fita('rain-thunder', tom, corta)
        x = filtrar(x, alta(28), baixa(1400 if seco else 420, 1))
        t = np.arange(len(x)) / R
        x *= np.clip((len(x) / R - t) / 3.0, 0, 1)[:, None]
        m = Mesa(len(x) / R + 1.5).por(x)
        if seco:
            m.por(fita('sfx100v2_thunder_01', 0.8), 0.0, 0.7)
        return pico(ecoar(m.x, sala(g, 3.0, 900, 0.1), 0.45)[:len(m.x)], 0.9 if seco else 0.7)
    return fazer


LACOS = [mar_perto, mar_longe, mar_bravo, agua_no_pier, vento_brando, vento_forte, vento_na_fresta, chuva_fora,
         chuva_no_telhado, chiado_de_telefone]
DO_MAPA = [canto_do_cais, motor_da_lente, porta_batendo, porta_arrombada, batidas_na_porta, celular_vibrando, corda_esticando,
           madeira_quebrando, buzina, vento, pagina_lida]
AVULSOS = {
    'corpo/coracao': coracao,
    'corpo/folego': folego,
    'objetos/louca_quebrando': curto(('dishes_01', 0.9, 0.0, 0.8), ('glass_05', 0.8, 0.05, 0.7), ('dishes_04', 0.85, 0.32, 0.5), ('glass_04', 1.0, 0.5, 0.2), alto=0.8),
    'objetos/porta_abrindo': curto(('lock_open_01', 0.9, 0.0, 0.35), ('door_01', 0.85, 0.35, 0.9), segundos=3.2, alto=0.5),
    'objetos/lata': curto(('metal_open_01', 0.8, 0.0, 0.7), ('metal_03', 1.1, 0.12, 0.4), alto=0.45),
    'objetos/papel': curto(('paper_02', 0.9, 0.0, 1.0), alto=0.4, segundos=1.0),
    'objetos/fosforo': curto(('sfx100v2_air_02', 1.25, 0.05, 1.0), ('switch_01', 1.6, 0.0, 0.3), alto=0.4, eco=0.1),
    'objetos/corda_no_chao': curto(('sfx100v2_footstep_02', 0.6, 0.0, 1.0), ('wood_hit_08', 0.6, 0.05, 0.3), alto=0.5),
    'objetos/interruptor': curto(('switch_02', 0.85, 0.0, 1.0), alto=0.4, segundos=0.8),
    'objetos/vidro_quebrando': curto(('glass_05', 0.9, 0.0, 0.9), ('sfx100v2_glass_03', 0.9, 0.08, 0.5), ('metal_falling_02', 1.0, 0.1, 0.3), alto=0.75),
    'avulsos/rangido_1': rangido('tree_creak', 0.75, (0.0, 1.7)),
    'avulsos/rangido_2': rangido('tree_creak', 0.62, (3.6, 5.4)),
    'avulsos/rangido_3': rangido('door_02', 0.6, (0.6, 2.4)),
    'avulsos/estalo_1': curto(('wood_cracking_01', 0.5, 0.0, 1.0), alto=0.3, eco=0.4),
    'avulsos/estalo_2': curto(('wood_hit_05', 0.55, 0.0, 1.0), alto=0.3, eco=0.4),
    'avulsos/gaivota_1': gaivota('ambiente_5', 0.92),
    'avulsos/gaivota_2': gaivota('longe_2', 0.95),
    'avulsos/gaivota_3': gaivota('ambiente_6', 0.88),
    'avulsos/trovao_1': trovao((20.5, 31.0), 1.0, True),
    'avulsos/trovao_2': trovao((20.5, 33.0), 0.8, False),
    'avulsos/trovao_3': trovao((23.0, 33.0), 0.65, False),
}
for i in range(1, 5):
    AVULSOS[f'passos/madeira_{i}'] = curto((f'sfx100v2_footstep_wood_0{i}', 0.92, 0.0, 1.0), ('wood_hit_08', 0.55 + i * 0.03, 0.02, 0.10), alto=0.5, segundos=0.6)
    AVULSOS[f'passos/ferro_{i}'] = curto((f'metal_0{(5, 6, 8, 9)[i - 1]}', 0.8, 0.0, 0.5), (f'sfx100v2_footstep_wood_0{i}', 0.9, 0.0, 0.6), alto=0.4, eco=0.5, segundos=1.0)
for i in range(1, 4):
    AVULSOS[f'passos/pedra_{i}'] = curto((f'sfx100v2_footstep_0{i % 2 + 1}', 0.88 + i * 0.05, 0.0, 1.0), eco=0.45, alto=0.4, segundos=0.8)
    AVULSOS[f'passos/terra_{i}'] = curto((f'sfx100v2_footstep_wet_0{i}', 0.8, 0.0, 1.0), eco=0.0, alto=0.35, segundos=0.6)

TUDO = {f'lacos/{f.__name__}': (f, True) for f in LACOS} | {f'mapa/{f.__name__}': (f, False) for f in DO_MAPA} | {k: (f, False) for k, f in AVULSOS.items()}
if __name__ == '__main__':
    periodos_em = os.path.join(SAIDA, 'lacos.json')
    periodos = json.load(open(periodos_em)) if os.path.exists(periodos_em) else {}
    for i, (nome, (fazer, laco)) in enumerate(TUDO.items()):
        if so and not any(nome.endswith(q) or nome.startswith(q) for q in so):
            continue
        x = fazer(np.random.default_rng(2241 + i))
        gravar(os.path.join(SAIDA, nome + '.ogg'), x, 96 if laco else 112, laco)
        if laco:
            periodos[nome] = len(x) / R
        kb = os.path.getsize(os.path.join(SAIDA, nome + '.ogg')) / 1024
        print(f'{nome:30} {len(x) / R:6.2f}s {kb:6.0f} KB')
    json.dump(dict(sorted(periodos.items())), open(periodos_em, 'w'), indent=1)
