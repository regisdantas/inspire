"""Oficina de som: ruído, filtros, notas, eco e gravação em OGG. Tudo em 44,1 kHz.

Um laço é um círculo: o que passa do fim volta pelo começo, e os filtros e o eco também dão a volta.
Por isso não existe emenda para esconder.
"""
import os

import aud
import numpy as np

R = 44100
TAU = 2 * np.pi
SOBRA = 0.25  # segundos do começo repetidos no fim de cada laço; o jogo toca um trecho do tamanho exato


def tempo(s):
    return np.arange(int(round(s * R))) / R


def db(x):
    return 10 ** (x / 20)


def estereo(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)


def lado(x, p):
    """Posição entre os ouvidos: −1 esquerda, 1 direita."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2


# ------------------------------------------------------------------ filtros


def baixa(fc, n=2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * n))


def alta(fc, n=2):
    return lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-3)) ** (2 * n))


def faixa(a, b, n=2):
    return lambda f: alta(a, n)(f) * baixa(b, n)(f)


def corpo(*picos):
    """Ressonâncias somadas: (frequência, largura, força)."""
    return lambda f: sum(g / np.sqrt(1 + ((f - c) / (w / 2)) ** 2) for c, w, g in picos)


def filtrar(x, *curvas, cauda=0.0):
    """Filtra em círculo. Com `cauda`, abre espaço no fim para o som morrer."""
    if cauda:
        x = np.concatenate([x, np.zeros((int(cauda * R), *x.shape[1:]))])
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / R)
    c = np.prod([k(f) for k in curvas], 0)
    return np.fft.irfft(X * (c if x.ndim == 1 else c[:, None]), len(x), axis=0)


def ruido(g, n, queda=0.0):
    """Ruído periódico; `queda` 0 é branco, 0,5 rosa, 1 marrom."""
    F = np.fft.rfft(g.standard_normal(n))
    f = np.maximum(np.fft.rfftfreq(n, 1 / R), 20)
    x = np.fft.irfft(F * (f / 1000) ** -queda, n)
    return x / x.std()


def onda_lenta(g, n, ciclos, forca=1.0):
    """Curva suave que dá a volta sem degrau, entre 0 e 1. `ciclos`: quantas ondas cabem no laço."""
    t = np.arange(n) / n * TAU
    x = sum(g.uniform(0.4, 1) * np.sin(k * t + g.uniform(0, TAU)) for k in ciclos)
    x = (x - x.min()) / (x.max() - x.min())
    return 1 - forca + forca * x


def assobio(g, n, media, passeio, largura, ciclos=(1, 2, 3, 5)):
    """Faixa estreita de ruído cuja altura passeia: o vento em uma fresta."""
    t = np.arange(n) / R
    f = media * 2 ** ((onda_lenta(g, n, ciclos) - 0.5) * 2 * passeio)
    fase = np.cumsum(f) / R
    fase += (np.round(fase[-1]) - fase[-1]) * np.arange(n) / n  # volta inteira no fim do laço
    a = filtrar(ruido(g, n), baixa(largura))
    b = filtrar(ruido(g, n), baixa(largura))
    x = a * np.cos(TAU * fase) + b * np.sin(TAU * fase)
    del t
    return x / x.std(), f


# --------------------------------------------------------------------- eco


def sala(g, segundos, brilho=3000, espera=0.012, largura=1.0):
    """Resposta de um lugar: reflexos que se apagam, os agudos antes."""
    n = int(segundos * 1.3 * R)
    t = np.arange(n) / R
    saida = []
    for _ in range(2):
        graves = filtrar(g.standard_normal(n), faixa(80, brilho * 0.5)) * 10 ** (-3 * t / segundos)
        agudos = filtrar(g.standard_normal(n), faixa(brilho * 0.5, brilho)) * 10 ** (-3 * t / (segundos * 0.55))
        saida.append(graves + agudos)
    h = np.stack(saida, 1)
    if largura < 1:
        h = h * largura + h.mean(1, keepdims=True) * (1 - largura)
    h *= np.minimum(1, t / 0.004)[:, None]
    h = np.concatenate([np.zeros((int(espera * R), 2)), h])
    return h / np.sqrt((h ** 2).sum(0)).mean()


def ecoar(x, h, molhado, laco=False):
    x = estereo(x)
    n = len(x) if laco else len(x) + len(h)
    if laco and len(h) > n:
        h = h[:n]
    eco = np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(h, n, axis=0), n, axis=0)
    seco = np.zeros((n, 2))
    seco[:len(x)] = x
    return seco * (1 - molhado * 0.5) + eco * molhado


# ------------------------------------------------------------------- mesa


class Mesa:
    """Onde os sons são postos no tempo. Em laço, a cauda volta pelo começo."""

    def __init__(self, segundos, laco=False):
        self.x = np.zeros((int(round(segundos * R)), 2))
        self.laco = laco

    def por(self, x, em=0.0, ganho=1.0, onde=0.0):
        x = lado(x, onde) if x.ndim == 1 else x
        i = int(round(em * R))
        n = len(self.x)
        if self.laco:
            np.add.at(self.x, (np.arange(i, i + len(x)) % n), x * ganho)
        else:
            fim = min(n, i + len(x))
            if fim > i:
                self.x[i:fim] += x[:fim - i] * ganho
        return self


def envelope(n, sobe, desce, curva=2.0):
    """Sobe e desce em segundos, com a queda arredondada."""
    t = np.arange(n) / R
    fim = n / R
    return np.clip(t / max(sobe, 1e-4), 0, 1) * np.clip((fim - t) / max(desce, 1e-4), 0, 1) ** curva


def morrer(t, meia):
    return 0.5 ** (t / meia)


# ---------------------------------------------------------------- arquivos


class Gravacoes:
    """As gravações CC0 baixadas, por nome de arquivo."""

    def __init__(self, pasta):
        self.onde = {}
        for raiz, _, nomes in os.walk(pasta):
            for n in nomes:
                self.onde.setdefault(n.rsplit('.', 1)[0].lower(), os.path.join(raiz, n))

    def __call__(self, nome, tom=1.0, corta=None):
        """`tom` abaixo de 1 deixa mais grave e mais longo. `corta` = (começo, fim) em segundos."""
        s = aud.Sound(self.onde[nome.lower()])
        r, canais = s.specs
        d = np.array(s.data(), float).reshape(-1, int(canais))
        passo = r * tom / R
        n = int(len(d) / passo)
        i = np.arange(n) * passo
        x = np.stack([np.interp(i, np.arange(len(d)), d[:, c]) for c in range(d.shape[1])], 1)
        if corta:
            x = x[int(corta[0] * R):int(corta[1] * R)]
            m = min(400, len(x) // 4)
            x[:m] *= np.linspace(0, 1, m)[:, None]
            x[-m:] *= np.linspace(1, 0, m)[:, None]
        return estereo(x[:, 0] if x.shape[1] == 1 else x)


def em_circulo(x, segundos, cruza=1.5):
    """Uma gravação contínua vira laço: o fim se dissolve no começo."""
    n, m = int(segundos * R), int(cruza * R)
    assert len(x) >= n + m, f'gravação curta demais: {len(x) / R:.1f}s'
    y = x[:n].copy()
    a = np.linspace(0, np.pi / 2, m)[:, None]
    y[:m] = y[:m] * np.sin(a) + x[n:n + m] * np.cos(a)
    return y


def nivelar(x, rms_db, teto=0.89):
    """Mesmo volume percebido para sons parecidos, sem estourar."""
    f = np.sqrt((filtrar(x, alta(90, 1)) ** 2).mean() + 1e-12)
    x = x * db(rms_db) / f
    pico = np.abs(x).max()
    return x * teto / pico if pico > teto else x


def pico(x, alto=0.8):
    return x * alto / max(1e-9, np.abs(x).max())


def gravar(caminho, x, kbps=96, laco=False):
    x = estereo(x)
    if laco:
        x = np.concatenate([x, x[:int(SOBRA * R)]])
    else:
        n = min(len(x) // 3, int(0.03 * R))
        x = x.copy()
        x[-n:] *= np.linspace(1, 0, n)[:, None]
    assert np.isfinite(x).all() and np.abs(x).max() <= 1, (caminho, np.abs(x).max())
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    aud.Sound.buffer(x.astype(np.float32), R).write(
        caminho, R, 2, aud.FORMAT_S16, aud.CONTAINER_OGG, aud.CODEC_VORBIS, kbps * 1000, 4096)
    return len(x) / R
