"""A trilha de Maré de Dentro: uma peça de 16 compassos em cinco camadas, em `arte/exportados/sons/trilha/`.

Todas têm o mesmo tamanho e tocam juntas; o jogo abre e fecha cada uma conforme a tensão da cena.
O motivo é o sinal do farol na história: três notas curtas e uma longa.
Composta para o projeto. Uso: blender -b --python arte/scripts/trilha.py [-- nomes...]
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from som import *  # noqa: E402,F403

SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'exportados', 'sons')
BPM, COMPASSOS = 58, 16
T = 60 / BPM  # um tempo
TOTAL = COMPASSOS * 4 * T
NOTAS = {n: i for i, n in enumerate(('C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'))}


def hz(nota):
    return 440 * 2 ** ((NOTAS[nota[:-1]] + 12 * (int(nota[-1]) + 1) - 69) / 12)


# Dois compassos por acorde: ré menor que nunca se resolve de todo e volta ao começo pela dominante.
ACORDES = [
    ('D2', ['A3', 'D4', 'E4', 'F4']),
    ('Bb1', ['Bb3', 'D4', 'F4', 'A4']),
    ('F2', ['A3', 'C4', 'F4', 'G4']),
    ('E2', ['G3', 'C4', 'E4', 'G4']),
    ('G2', ['Bb3', 'D4', 'F4', 'A4']),
    ('A1', ['A3', 'D4', 'F4', 'A4']),
    ('Bb1', ['Bb3', 'D4', 'E4', 'A4']),
    ('A1', ['A3', 'D4', 'E4', 'G4']),
]


def feltro(g, f, dura, forca):
    """Piano de armário com feltro nas cordas: ataque macio, agudos que somem cedo."""
    t = tempo(dura)
    x = np.zeros((len(t), 2))
    for c, desvio in ((0, -0.0006), (1, 0.0007)):
        for k in range(1, 13):
            fk = f * k * np.sqrt(1 + 0.00035 * k * k) * (1 + desvio * g.uniform(0.6, 1.4))
            if fk > 7000:
                break
            queda = 2.6 * (220 / f) ** 0.45 / (1 + 0.55 * (k - 1))
            x[:, c] += np.sin(TAU * fk * t + g.uniform(0, 0.4)) * np.exp(-0.62 * (k - 1) * (1.5 - forca * 0.6)) * morrer(t, queda)
    martelo = filtrar(ruido(g, len(t), 0.4), faixa(90, 700)) * morrer(t, 0.018) * 0.10
    x += martelo[:, None]
    return x * (np.clip(t / 0.007, 0, 1) * np.clip((dura - t) / 0.3, 0, 1))[:, None] * forca * 0.22


def cordas(g, f, dura, sobe, desce, escuro=1.6, vozes=5, vibra=0.0):
    """Naipe: várias vozes quase afinadas, cada uma com o seu tremor."""
    t = tempo(dura)
    x = np.zeros((len(t), 2))
    for v in range(vozes):
        p = np.linspace(-0.8, 0.8, vozes)[v] if vozes > 1 else 0
        lento = 1 + 0.0025 * np.sin(TAU * g.uniform(0.1, 0.25) * t + g.uniform(0, TAU)) + g.normal(0, 0.0018)
        lento += vibra * np.clip(t / 0.9 - 0.4, 0, 1) * np.sin(TAU * g.uniform(4.9, 5.5) * t + g.uniform(0, TAU))
        fase = np.cumsum(f * lento) / R + g.uniform()
        y = np.zeros(len(t))
        for k in range(1, 15):
            if f * k > 5200:
                break
            y += np.sin(TAU * k * fase + g.uniform(0, TAU)) * k ** -escuro
        x += lado(y, p)
    return x * envelope(len(t), sobe, desce, 1.4)[:, None] / vozes


def batida_de_couro(g, f, meia, dura=1.6):
    t = tempo(dura)
    x = np.sin(TAU * (f * t + f * 0.035 * (1 - np.exp(-t / 0.03)))) * np.clip(t / 0.006, 0, 1) * morrer(t, meia)
    return x + filtrar(ruido(g, len(t), 0.7), faixa(60, 380)) * morrer(t, 0.03) * 0.12


# ----------------------------------------------------------------- camadas


def cama(g):
    """1. Cordas longas e abafadas: está sempre por baixo."""
    m = Mesa(TOTAL, True)
    trechos = [(i * 8, 8, vozes) for i, (_, vozes) in enumerate(ACORDES[:-1])]
    # No último acorde o ré só desce para o dó sustenido no segundo compasso, junto do piano.
    trechos += [(56, 4, ACORDES[-1][1]), (60, 4, ['A3', 'C#4', 'E4', 'G4'])]
    for em, dura, vozes in trechos:
        for j, n in enumerate(vozes):
            m.por(cordas(g, hz(n), dura * T + (3.2 if dura == 8 else 2.0), 2.6 if dura == 8 else 1.4, 3.4 if dura == 8 else 1.8, 1.9, vibra=0.0015),
                  em * T - 0.9 + j * 0.12, 0.13)
    x = filtrar(m.x, baixa(1500, 1), alta(120, 1))
    return nivelar(ecoar(x, sala(g, 3.4, 3200, 0.03), 0.6, True), -25)


def piano(g):
    """2. O motivo do farol. Três curtas e uma longa, a cada quatro compassos; no meio, quase nada."""
    m = Mesa(TOTAL, True)

    def toca(compasso, tempo_, nota, dura, forca):
        m.por(feltro(g, hz(nota), dura * T, forca), (compasso * 4 + tempo_) * T + g.normal(0, 0.012), 1.0, (hz(nota) / 440 - 1) * 0.25)

    for compasso, curta, longa in ((0, 'A4', 'D5'), (4, 'C5', 'A4'), (8, 'Bb4', 'D5'), (12, 'D5', 'E5')):
        for k in range(3):
            toca(compasso, k * 0.5, curta, 2.2, (0.50, 0.42, 0.46)[k])
        toca(compasso, 1.5, longa, 6, 0.66)
    for compasso, tempo_, nota, forca in (
        (1, 2, 'F4', 0.40), (2, 1, 'A4', 0.45), (2, 3, 'D4', 0.36), (3, 2, 'F4', 0.40), (5, 2, 'G4', 0.42), (6, 1, 'G4', 0.45),
        (6, 2.5, 'E4', 0.38), (7, 2, 'C4', 0.36), (9, 2, 'C5', 0.44), (9, 3, 'Bb4', 0.38), (10, 1, 'A4', 0.45), (11, 0, 'F4', 0.40),
        (13, 2, 'D5', 0.40), (14, 1, 'D5', 0.42), (14, 3, 'E4', 0.36), (15, 1, 'C#5', 0.44),
    ):
        toca(compasso, tempo_, nota, 5, forca)
    for i, (baixo, _) in enumerate(ACORDES):
        toca(i * 2, 0, baixo[:-1] + str(int(baixo[-1]) + 1), 7, 0.42)
    x = filtrar(m.x, baixa(2600, 1), alta(70, 1))
    return nivelar(ecoar(x, sala(g, 2.6, 3600, 0.02), 0.45, True), -27)


def violoncelo(g):
    """3. Uma linha só, grave, que responde ao piano."""
    m = Mesa(TOTAL, True)
    linha = [
        (0, 'D3', 5), (5, 'E3', 1.5), (6.5, 'F3', 3), (10, 'D3', 5), (16, 'C3', 5), (21, 'F3', 2), (23, 'G3', 3), (27, 'E3', 4),
        (32, 'G3', 3.5), (35.5, 'A3', 1.5), (37, 'Bb3', 3), (40, 'A3', 5), (46, 'F3', 2), (48, 'D3', 5), (53, 'E3', 3), (56, 'E3', 4), (60, 'C#3', 3.6),
    ]
    for em, nota, dura in linha:
        x = cordas(g, hz(nota), dura * T + 0.9, 0.55, 0.9, 1.15, vozes=2, vibra=0.0055)
        m.por(x, em * T - 0.15, 0.5)
    arco = filtrar(ruido(g, len(m.x), 0.2), faixa(900, 3200, 1)) * np.sqrt(filtrar((m.x ** 2).mean(1), baixa(3)).clip(0))
    x = filtrar(m.x + estereo(arco) * 0.05, corpo((210, 160, 1.2), (440, 260, 0.9), (1100, 700, 0.45)), alta(60))
    return nivelar(ecoar(x, sala(g, 2.4, 3000, 0.02), 0.4, True), -26)


def pulso(g):
    """4. O mesmo sinal, agora no baixo: três toques e um que fica. Nunca chega a ser ritmo de ação."""
    m = Mesa(TOTAL, True)
    for i, (baixo, _) in enumerate(ACORDES):
        f = hz(baixo) * (2 if hz(baixo) < 60 else 1)
        for c in range(2):
            for k, (em, forca, dura) in enumerate(((0, 0.8, 0.5), (0.5, 0.5, 0.5), (1, 0.6, 0.5), (1.5, 1.0, 1.8), (3, 0.35, 0.5), (3.5, 0.3, 0.5))):
                t = tempo(dura * T + 0.6)
                y = sum(np.sin(TAU * f * n * t) * n ** -1.1 * morrer(t, 0.20 * (1.6 if k == 3 else 1) / (1 + 0.25 * n)) for n in range(1, 12))
                y *= np.clip(t / 0.005, 0, 1)
                m.por(y, (i * 8 + c * 4 + em) * T + g.normal(0, 0.005), forca * 0.3, (-0.25, 0.25)[k % 2])
        m.por(batida_de_couro(g, 58, 0.16), (i * 8 + 1.5) * T, 0.55)
        m.por(batida_de_couro(g, 50, 0.22), (i * 8 + 5.5) * T, 0.40)
    x = filtrar(m.x, baixa(900, 1), alta(38))
    return nivelar(ecoar(x, sala(g, 1.6, 1800, 0.01), 0.3, True), -24)


def tensao(g):
    """5. Arcos em tremolo com um semitom de atrito, e um golpe surdo a cada quatro compassos."""
    m = Mesa(TOTAL, True)
    n = len(m.x)
    t = np.arange(n) / R
    for i, notas in enumerate((('A4', 'Bb4', 'E5'), ('A4', 'Bb4', 'F5'), ('Bb4', 'D5', 'E5'), ('G#4', 'A4', 'E5'))):
        for nota in notas:
            x = cordas(g, hz(nota), 16 * T + 2.5, 9 * T, 5 * T, 1.35, vozes=4)
            k = tempo(len(x) / R)[:len(x)]
            treme = 0.55 + 0.45 * np.sin(TAU * 8.7 * k + 1.5 * np.sin(TAU * 0.7 * k))
            m.por(x * treme[:, None], i * 16 * T, 0.16)
        golpe = batida_de_couro(g, 41, 0.5, 4.0)
        m.por(golpe, i * 16 * T, 0.9)
        prato = filtrar(ruido(g, int(5 * T * R), 0.0), corpo((620, 60, 1), (1430, 90, 0.8), (2510, 160, 0.6), (3900, 300, 0.4)))
        m.por(prato * np.linspace(0, 1, len(prato)) ** 3 * 0.05, (i * 16 + 11) * T)
    del t
    x = filtrar(m.x, baixa(3400, 1), alta(32))
    return nivelar(ecoar(x, sala(g, 3.0, 3400, 0.02), 0.5, True), -25)


if __name__ == '__main__':
    so = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    em = os.path.join(SAIDA, 'lacos.json')
    periodos = json.load(open(em)) if os.path.exists(em) else {}
    for i, f in enumerate((cama, piano, violoncelo, pulso, tensao), 1):
        if so and f.__name__ not in so:
            continue
        x = f(np.random.default_rng(1406 + i))
        nome = f'trilha/{i}_{f.__name__}'
        gravar(os.path.join(SAIDA, nome + '.ogg'), x, 96, True)
        periodos[nome] = len(x) / R
        print(f'{nome:24} {len(x) / R:6.2f}s {os.path.getsize(os.path.join(SAIDA, nome + ".ogg")) / 1024:6.0f} KB  pico {np.abs(x).max():.2f}')
    json.dump(dict(sorted(periodos.items())), open(em, 'w'), indent=1)
