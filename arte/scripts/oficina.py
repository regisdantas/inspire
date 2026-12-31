"""Oficina de cenários e objetos: peças em numpy, com cor pintada e sombra de contato por vértice.

Eixos do jogo: metros, Y para cima. Cada peça guarda o veio (UV em metros, U ao longo da fibra);
quem desenha a fibra, a ferrugem e a trama é o material, no motor.
"""
import os
from contextlib import contextmanager

import numpy as np

from gltf import escrever
from malha import degrau, nuvem, ruido, unidade

TAU = 2 * np.pi
# Tudo que é opaco vira uma malha só: a categoria viaja no alfa da cor e o material do jogo
# sabe desenhar cada uma. A ordem é contrato com apps/jogo/src/arte/tinta-da-arte.ts.
CATEGORIAS = ['madeira', 'pintura', 'reboco', 'telha', 'pedra', 'ferro', 'tecido', 'louca', 'esmalte', 'metal', 'latao',
              'papel', 'borracha', 'corda', 'barro', 'folha', 'terra', 'vidro_escuro']
# Estas precisam de material próprio: transparência, recorte, vento ou luz.
SEPARADOS = ['vidro', 'agua', 'rede', 'grelha', 'planta', 'cristal', 'lampada']


def rgb(c):
    if isinstance(c, str):
        h = c.lstrip('#')
        return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.asarray(c, float)


def linear(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def misto(a, b, t):
    t = np.asarray(t, float)
    return rgb(a) * (1 - t[..., None]) + rgb(b) * t[..., None] if t.ndim else rgb(a) * (1 - t) + rgb(b) * t


def giro(x=0, y=0, z=0):
    """Matriz de rotação em graus: Y, depois X, depois Z."""
    a, b, c = np.radians([x, y, z])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return Y @ X @ Z


def matriz(p=(0, 0, 0), r=None):
    M = np.eye(4)
    M[:3, 3] = p
    if r is not None:
        M[:3, :3] = r
    return M


class Obra:
    def __init__(self, semente=1):
        self.g = np.random.default_rng(semente)
        self.partes = []
        self.pilha = [np.eye(4)]
        self.no = 'fixo'
        self.projeta = True
        self.pivos = {}

    # ------------------------------------------------------------ onde se trabalha

    @contextmanager
    def em(self, p=(0, 0, 0), x=0, y=0, z=0, escala=1.0):
        M = matriz(p, giro(x, y, z) * escala)
        self.pilha.append(self.pilha[-1] @ M)
        yield self
        self.pilha.pop()

    @contextmanager
    def eixos(self, p, eu, ev):
        """Sistema local com X em `eu`, Y em `ev` e Z para fora."""
        eu, ev = unidade(np.array(eu, float)), unidade(np.array(ev, float))
        self.pilha.append(self.pilha[-1] @ matriz(p, np.stack([eu, ev, np.cross(eu, ev)], 1)))
        yield self
        self.pilha.pop()

    @contextmanager
    def solta(self, nome, pivo=(0, 0, 0)):
        """Peça que o jogo mexe ou acende: vira um nó com nome próprio."""
        antes, self.no = self.no, nome
        self.pivos[nome] = np.asarray(pivo, float)
        yield self
        self.no = antes

    @contextmanager
    def sem_sombra(self):
        """Revestimento fino: recebe sombra, mas não projeta. Poupa as passadas de sombra."""
        antes, self.projeta = self.projeta, False
        yield self
        self.projeta = antes

    def por(self, v, f, cor, mat, uv=None, n=None, var=0.05):
        v, f = np.asarray(v, float), np.asarray(f, int)
        M = self.pilha[-1]
        R = M[:3, :3]
        if n is None:
            n = normais(v, f)
        cor = np.broadcast_to(rgb(cor), (len(v), 3)).copy()
        w = v @ R.T + M[:3, 3]
        n = unidade(n @ R.T)
        if np.linalg.det(R) < 0:
            f = f[:, ::-1]
        if uv is None:
            uv = v[:, [0, 1]]
        self.partes.append(dict(v=w, f=f, cor=cor, mat=mat, uv=np.asarray(uv, float), n=n, var=var, no=self.no, projeta=self.projeta))

    # ------------------------------------------------------------ peças

    def bloco(self, a, b, cor, mat='madeira', bisel=0.006, seg=None, eixo=None, var=0.06, torto=0.0, tom=0.07, faces=None):
        """Caixa de cantos quebrados, de `a` a `b`. `tom` varia a cor de um bloco para outro."""
        a, b = np.minimum(a, b).astype(float), np.maximum(a, b).astype(float)
        c, h = (a + b) / 2, (b - a) / 2
        e = int(np.argmax(h)) if eixo is None else eixo
        q = np.minimum(bisel, h * 0.45)
        cortes = [np.linspace(-h[i] + q[i], h[i] - q[i], 1 + (1 if seg is None else max(1, int(np.ceil(2 * h[i] / seg))))) for i in range(3)]
        V, N, UV, F, idx, total = [], [], [], [], {}, 0
        desloca = self.g.uniform(0, 40, 2)
        for i in range(3):
            u, w = (i + 1) % 3, (i + 2) % 3
            for s in (-1, 1):
                A, B = np.meshgrid(cortes[u], cortes[w], indexing='ij')
                p = np.zeros((*A.shape, 3))
                p[..., i], p[..., u], p[..., w] = s * h[i], A, B
                m = np.zeros(3)
                m[i] = s
                k = np.arange(A.size).reshape(A.shape) + total
                idx[i, s] = k
                total += A.size
                V.append(p.reshape(-1, 3))
                N.append(np.tile(m, (A.size, 1)))
                outro = 3 - e - i if i != e else w
                ao_longo = p[..., e] if i != e else p[..., u] * 0.25
                UV.append(np.stack([ao_longo.ravel(), p[..., outro].ravel()], 1) + desloca)
                if faces is None or (i, s) in faces:
                    F.append(_quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:], s < 0))
        if faces is None:
            for i in range(3):  # arestas ao longo do eixo i
                u, w = (i + 1) % 3, (i + 2) % 3
                for su in (-1, 1):
                    for sw in (-1, 1):
                        fu, fw = idx[u, su], idx[w, sw]
                        # na face de normal u, os eixos são (w, i); na de normal w, (i, u)
                        la = fu[-1 if sw > 0 else 0, :]
                        lb = fw[:, -1 if su > 0 else 0]
                        F.append(_quads(la[:-1], la[1:], lb[1:], lb[:-1], su * sw < 0))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        x = idx[0, sx][-1 if sy > 0 else 0, -1 if sz > 0 else 0]
                        y = idx[1, sy][-1 if sz > 0 else 0, -1 if sx > 0 else 0]
                        z = idx[2, sz][-1 if sx > 0 else 0, -1 if sy > 0 else 0]
                        F.append(np.array([[x, y, z] if sx * sy * sz > 0 else [x, z, y]]))
        v = np.concatenate(V) + c
        if torto:
            v = v + (np.stack([ruido(v * 1.7 + 31.7 * k) for k in range(3)], 1) - 0.5) * 2 * torto
        base = rgb(cor) * (1 + self.g.uniform(-tom, tom)) * (1 + self.g.uniform(-tom, tom, 3) * 0.3)
        n = np.concatenate(N)
        self.por(v, _virada(v, np.concatenate(F), n), base, mat, np.concatenate(UV), n, var)

    def tabua(self, u0, u1, v0, v1, z, cor, mat='madeira', bisel=0.005, seg=0.7, fundo=0.018, tom=0.07, var=0.06, torto=0.0):
        """Tábua vista só pela frente: a face e as bordas, que descem para a fresta."""
        q = min(bisel, (v1 - v0) * 0.3)
        us = np.linspace(u0 + q, u1 - q, 1 + max(1, int(np.ceil((u1 - u0) / seg))))
        us = np.concatenate([[u0], us, [u1]])
        vs = np.array([v0, v0 + q, v1 - q, v1])
        A, B = np.meshgrid(us, vs, indexing='ij')
        borda = np.zeros(A.shape, bool)
        borda[[0, -1], :] = borda[:, [0, -1]] = True
        v = np.stack([A, B, z - fundo * borda], -1).reshape(-1, 3)
        if torto:
            v = v + (np.stack([ruido(v * 1.7 + 31.7 * k + z) for k in range(3)], 1) - 0.5) * 2 * torto
        n = np.zeros((*A.shape, 3))
        n[..., 2] = 1
        n[0, :, 0], n[-1, :, 0], n[:, 0, 1], n[:, -1, 1] = -0.7, 0.7, -0.7, 0.7
        k = np.arange(A.size).reshape(A.shape)
        base = rgb(cor) * (1 + self.g.uniform(-tom, tom)) * (1 + self.g.uniform(-tom, tom, 3) * 0.3)
        self.por(v, _quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:]), base, mat, v[:, :2] - [u0, v0] + self.g.uniform(0, 40, 2), unidade(n.reshape(-1, 3)), var)

    def caixa(self, c, t, cor, mat='madeira', **k):
        c, t = np.asarray(c, float), np.asarray(t, float)
        self.bloco(c - t / 2, c + t / 2, cor, mat, **k)

    def tabuado(self, p, eu, ev, L, H, cor, mat='madeira', esp=0.025, larg=(0.12, 0.18), folga=0.004, buracos=(), seg=0.7, emendas=None, tom=0.09, torto=0.0, desnivel=0.0, cores=None, bisel=0.004, inteira=False):
        """Tábuas ao longo de `eu`, empilhadas em `ev`. `buracos`: (u0, u1, v0, v1). `inteira`: com verso."""
        with self.eixos(p, eu, ev):
            y, i = 0.0, 0
            while y < H - 1e-6:
                d = min(self.g.uniform(*larg), H - y)
                if H - y - d < larg[0] * 0.5:
                    d = H - y
                trechos = [(0.0, L)]
                for u0, u1, v0, v1 in buracos:
                    if y + d > v0 + 0.012 and y < v1 - 0.012:
                        trechos = [t for a, b in trechos for t in ((a, min(b, u0)), (max(a, u1), b)) if t[1] - t[0] > 0.02]
                if emendas:
                    novos = []
                    for a, b in trechos:
                        x = a + self.g.uniform(0.3, 1.0) * emendas
                        while x < b - 0.4:
                            novos.append((a, x))
                            a, x = x, x + self.g.uniform(0.8, 1.2) * emendas
                        novos.append((a, b))
                    trechos = novos
                for a, b in trechos:
                    z = self.g.uniform(-desnivel, desnivel) if desnivel else 0
                    c = cores(i, (a + b) / 2, y + d / 2, self.g) if cores else cor
                    if inteira:
                        self.bloco((a + folga / 2, y + folga / 2, z - esp), (b - folga / 2, y + d - folga / 2, z), c, mat, bisel, seg, 0, tom=tom, torto=torto)
                    else:
                        self.tabua(a + folga / 2, b - folga / 2, y + folga / 2, y + d - folga / 2, z, c, mat, max(bisel, 0.005), seg, min(esp, 0.02), tom, torto=torto)
                y += d
                i += 1

    def plano(self, p, eu, ev, L, H, cor, mat='reboco', buracos=(), seg=0.28, var=0.05, onda=0.0):
        """Parede lisa em grade fina, para receber sombra pintada. A normal é eu × ev."""
        def linhas(T, cortes):
            g = np.linspace(0, T, max(2, int(np.ceil(T / seg)) + 1))
            c = np.array(sorted({float(np.clip(x, 0, T)) for x in cortes}))
            g = np.array([x for x in g if not len(c) or np.abs(c - x).min() > seg * 0.3 or x in (0, T)])
            return np.unique(np.concatenate([g, c]))
        us = linhas(L, [x for b in buracos for x in b[:2]])
        vs = linhas(H, [x for b in buracos for x in b[2:]])
        A, B = np.meshgrid(us, vs, indexing='ij')
        z = (nuvem(np.stack([A * 1.3, B * 1.3, A * 0 + self.g.uniform(0, 50)], -1), 2) - 0.5) * onda if onda else A * 0
        k = np.arange(A.size).reshape(A.shape)
        mu, mv = (us[:-1] + us[1:]) / 2, (vs[:-1] + vs[1:]) / 2
        cheio = np.ones((len(mu), len(mv)), bool)
        for u0, u1, v0, v1 in buracos:
            cheio &= ~((mu[:, None] > u0) & (mu[:, None] < u1) & (mv[None] > v0) & (mv[None] < v1))
        q = [x[cheio] for x in (k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])]
        with self.eixos(p, eu, ev):
            c = cor(A.ravel(), B.ravel()) if callable(cor) else cor
            v = np.stack([A, B, z], -1).reshape(-1, 3)
            self.por(v, _quads(*q), c, mat, v[:, :2] + self.g.uniform(0, 30, 2), np.tile([0, 0, 1.0], (len(v), 1)) if not onda else None, var)

    def torno(self, perfil, cor, mat='ferro', n=20, centro=(0, 0, 0), eixo='y', arco=(0, 1), var=0.04, quina=38, cores=None):
        """Perfil (raio, altura) girado em volta do eixo. Quinas vivas onde o perfil dobra."""
        P = np.asarray(perfil, float)
        d = unidade(np.diff(P, axis=0))
        nf = np.stack([d[:, 1], -d[:, 0]], 1)
        aneis, ns, trecho, total = [], [], [], []
        for i in range(len(P)):
            antes, depois = nf[max(i - 1, 0)], nf[min(i, len(nf) - 1)]
            if 0 < i < len(P) - 1 and np.degrees(np.arccos(np.clip(antes @ depois, -1, 1))) > quina:
                aneis += [P[i], P[i]]
                ns += [antes, depois]
                trecho += [i - 1, i]
            else:
                aneis.append(P[i])
                ns.append(unidade(antes + depois))
                trecho.append(min(i, len(nf) - 1))
        aneis, ns = np.array(aneis), np.array(ns)
        t = np.linspace(arco[0], arco[1], n + 1) * TAU
        comp = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(aneis, axis=0), axis=1))])
        c, s = np.cos(t), np.sin(t)
        v = np.stack([aneis[:, None, 0] * c, np.repeat(aneis[:, 1:2], n + 1, 1), aneis[:, None, 0] * s], -1)
        m = np.stack([ns[:, None, 0] * c, np.repeat(ns[:, 1:2], n + 1, 1), ns[:, None, 0] * s], -1)
        uv = np.stack([np.repeat(comp[:, None], n + 1, 1), t[None] * max(aneis[:, 0].max(), 1e-3) + 0 * comp[:, None]], -1)
        k = np.arange(v.shape[0] * v.shape[1]).reshape(v.shape[:2])
        F = []
        for i in range(len(aneis) - 1):
            if np.allclose(aneis[i], aneis[i + 1]):
                continue
            F.append(_quads(k[i, :-1], k[i + 1, :-1], k[i + 1, 1:], k[i, 1:]))
        f = np.concatenate(F)
        v, m = v.reshape(-1, 3), m.reshape(-1, 3)
        f = f[_area(v, f) > 1e-10]
        if eixo != 'y':
            troca = [1, 0, 2] if eixo == 'x' else [0, 2, 1]
            v, m, f = v[:, troca], m[:, troca], f[:, ::-1]
        tom = rgb(cor) if cores is None else np.repeat(np.array([rgb(cores[min(j, len(cores) - 1)]) for j in trecho]), n + 1, 0)
        self.por(v + centro, _virada(v, f, m), tom, mat, uv.reshape(-1, 2) + self.g.uniform(0, 20, 2), m, var)

    def tubo(self, pts, r, cor, mat='ferro', n=6, fechado=False, tampas=True, var=0.04):
        """Cano, corda ou cabo por uma linha de pontos."""
        P = np.asarray(pts, float)
        t = np.roll(P, -1, 0) - np.roll(P, 1, 0) if fechado else np.gradient(P, axis=0)
        t = unidade(t)
        u = unidade(np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < 0.9 else [1, 0, 0]))
        us = [u]
        for i in range(1, len(P)):
            u = unidade(us[-1] - t[i] * (us[-1] @ t[i]))
            us.append(u)
        us = np.array(us)
        ws = np.cross(t, us)
        R = np.broadcast_to(np.asarray(r, float), (len(P),))
        a = np.linspace(0, TAU, n + 1)
        m = us[:, None] * np.cos(a)[None, :, None] + ws[:, None] * np.sin(a)[None, :, None]
        v = P[:, None] + m * R[:, None, None]
        comp = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        volta = a / TAU if mat == 'corda' else a * R.mean()
        uv = np.stack(np.broadcast_arrays(comp[:, None], volta[None]), -1)
        k = np.arange(len(P) * (n + 1)).reshape(len(P), n + 1)
        if fechado:
            k = np.concatenate([k, k[:1]])
        f = _quads(k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1])
        v, m, uv = v.reshape(-1, 3), m.reshape(-1, 3), uv.reshape(-1, 2)
        if tampas and not fechado:
            for i, s in ((0, -1), (len(P) - 1, 1)):
                c = len(v)
                anel = k[i, :-1]
                v = np.concatenate([v, P[i:i + 1], v[anel]])
                m = np.concatenate([m, np.tile(t[i] * s, (n + 1, 1))])
                uv = np.concatenate([uv, np.tile(uv[anel[0]], (n + 1, 1))])
                b = np.arange(n) + c + 1
                f = np.concatenate([f, np.stack([np.full(n, c), b, np.roll(b, -1)], 1)])
        self.por(v, _virada(v, f, m), cor, mat, uv, m, var)

    def cilindro(self, a, b, r, cor, mat='ferro', n=12, r2=None, **k):
        """Cilindro ou cone de `a` a `b`."""
        self.tubo([a, b], [r, r if r2 is None else r2], cor, mat, n, **k)

    def setor(self, r0, r1, y0, y1, a0, a1, n, cor, mat, centro=(0, 0), r1topo=None, nv=1, faces='todas', ondas=None):
        """Pedaço de anel com altura; ângulos em radianos, a partir de +X para +Z."""
        r1t = r1 if r1topo is None else r1topo
        a = np.linspace(a0, a1, n + 1)
        c, s = np.cos(a), np.sin(a)
        cx, cz = centro

        def tira(ra, ya, rb, yb, normal, partes=1):
            r, y = np.linspace(ra, rb, partes + 1), np.linspace(ya, yb, partes + 1)
            v = np.stack([cx + r[:, None] * c, np.repeat(y[:, None], n + 1, 1), cz + r[:, None] * s], -1)
            m = np.stack([normal[0] * c, np.full(n + 1, normal[1]), normal[0] * s], -1)
            k = np.arange((partes + 1) * (n + 1)).reshape(partes + 1, n + 1)
            f = _quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])
            corre = (a - a0) * max(ra, rb)
            alt = np.hypot(r - r[0], y - y[0])
            uv = np.stack(np.broadcast_arrays(corre[None], alt[:, None]), -1)
            v, m = v.reshape(-1, 3), np.tile(m, (partes + 1, 1, 1)).reshape(-1, 3)
            self.por(v, _virada(v, f, m), cor, mat, uv.reshape(-1, 2) + self.g.uniform(0, 9, 2), m)
        quer = lambda x: faces == 'todas' or x in faces
        if quer('topo'):
            tira(r0, y1, r1t, y1, (0, 1), max(1, nv if r1 - r0 > 0.5 else 1))
        if quer('fundo'):
            tira(r0, y0, r1, y0, (0, -1))
        if quer('fora'):
            tira(r1, y0, r1t, y1, (1, 0), nv)
        if quer('dentro') and r0 > 0:
            tira(r0, y0, r0, y1, (-1, 0), nv)
        if a1 - a0 < TAU - 1e-3 and quer('pontas'):
            for ang, lado in ((a0, -1), (a1, 1)):
                d, m = np.array([np.cos(ang), 0, np.sin(ang)]), np.array([-np.sin(ang), 0, np.cos(ang)]) * lado
                o = np.array([cx, 0, cz])
                v = np.array([o + d * r0 + [0, y0, 0], o + d * r1 + [0, y0, 0], o + d * r1t + [0, y1, 0], o + d * r0 + [0, y1, 0]])
                self.por(v, _virada(v, np.array([[0, 1, 2], [0, 2, 3]]), np.tile(m, (4, 1))), cor, mat, np.array([[0, 0], [r1 - r0, 0], [r1 - r0, y1 - y0], [0, y1 - y0]]), np.tile(m, (4, 1)))

    def pano(self, P, cor, mat='tecido', dupla=True, uv=None, esp=0.004, var=0.05, olha=None):
        """Superfície por uma grade de pontos (linhas, colunas, 3). `olha`: lado visível, se for de uma face só."""
        P = np.asarray(P, float)
        a, b = P.shape[:2]
        k = np.arange(a * b).reshape(a, b)
        f = _quads(k[:-1, :-1], k[1:, :-1], k[1:, 1:], k[:-1, 1:])
        v = P.reshape(-1, 3)
        n = normais(v, f)
        if olha is not None:
            dupla = False
            if (n @ np.asarray(olha, float)).mean() < 0:
                f, n = f[:, ::-1], -n
        if uv is None:
            du = np.concatenate([np.zeros((a, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1), 1)], 1)
            dv = np.concatenate([np.zeros((1, b)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1), 0)], 0)
            uv = np.stack([dv, du], -1)
        uv = np.asarray(uv, float).reshape(-1, 2)
        c = np.broadcast_to(rgb(cor), (len(v), 3))
        self.por(v, f, c, mat, uv, n, var)
        if dupla:
            self.por(v - n * esp, f[:, ::-1], c, mat, uv, -n, var)

    def telhado(self, p, eu, ev, L, H, cor='#9a5038', passo=0.25, fiada=0.46, alto=0.06):
        """Telhas de barro em canal: fiadas que se sobrepõem, cada telha com o seu tom."""
        colunas, fiadas = int(round(L / passo)), int(np.ceil(H / fiada))
        n = 4
        with self.eixos(p, eu, ev):
            for i in range(fiadas):
                y0, y1 = i * fiada, min(H, (i + 1) * fiada + 0.05)
                t = np.linspace(0, 1, n + 1)
                for j in range(colunas):
                    x0 = j * L / colunas
                    la = L / colunas
                    onda = alto * (np.abs(np.sin(np.pi * t)) ** 0.75)
                    x = x0 + la * t + self.g.normal(0, 0.004)
                    solta = self.g.normal(0, 0.006)
                    v = np.concatenate([np.stack([x, np.full(n + 1, y0 + solta), onda + 0.030], 1), np.stack([x, np.full(n + 1, y1 + solta), onda * 0.92 + 0.004], 1),
                                        np.stack([x, np.full(n + 1, y0 + solta), onda + 0.012], 1)])
                    k = np.arange(3 * (n + 1)).reshape(3, n + 1)
                    f = np.concatenate([_quads(k[0, :-1], k[0, 1:], k[1, 1:], k[1, :-1]), _quads(k[2, :-1], k[2, 1:], k[0, 1:], k[0, :-1])])
                    m = np.zeros_like(v)
                    inc = np.gradient(onda, la * t)
                    m[:, 0], m[:, 2] = np.tile(-inc, 3), 1
                    m[2 * (n + 1):] = [0, -1, 0.2]
                    c = misto(cor, '#6f3a2c', self.g.uniform(0, 1) ** 1.5)
                    c = misto(c, '#5d5a4a', self.g.uniform(0, 1) ** 4)
                    self.por(v, f, c * self.g.uniform(0.86, 1.12), 'telha', v[:, [1, 0]], unidade(m), 0.08)

    def texto(self, frase, p, tamanho, cor, mat='papel', x=0, y=0, z=0, esp=0.002):
        """Letras de verdade, viradas para +Z, centradas em `p`."""
        import bpy
        c = bpy.data.curves.new('t', 'FONT')
        c.body, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u = frase, tamanho, 'CENTER', 'CENTER', esp, 1 if tamanho < 0.08 else 2
        o = bpy.data.objects.new('t', c)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        v = np.array([q.co[:] for q in me.vertices])
        f = np.array([t.vertices[:] for t in me.loop_triangles])
        bpy.data.objects.remove(o)
        g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        n = None
        if esp < 0.003:  # letra rente à folha: só a frente aparece
            f = f[g[:, 2] > 0]
            usados, f = np.unique(f, return_inverse=True)
            v, f = v[usados], f.reshape(-1, 3)
            n = np.tile([0, 0, 1.0], (len(v), 1))
        else:
            v, f = v[f.ravel()], np.arange(f.size).reshape(-1, 3)
        with self.em(p, x, y, z):
            self.por(v, f, cor, mat, v[:, :2], n)

    # ------------------------------------------------------------ entrega

    def terminar(self, caminho, raios=20, alcance=0.55, sujar=None, forca=0.62, sombra='#4a4350'):
        """Junta por nó e material, grava a sombra de contato na cor e escreve o GLB."""
        from malha import bvh

        P = self.partes
        ini = np.cumsum([0] + [len(p['v']) for p in P])
        v = np.concatenate([p['v'] for p in P])
        n = np.concatenate([p['n'] for p in P])
        f = np.concatenate([p['f'] + i for p, i in zip(P, ini)])
        cor = np.concatenate([p['cor'] for p in P])
        var = np.concatenate([np.full(len(p['v']), p['var']) for p in P])
        assert np.isfinite(v).all() and np.isfinite(n).all(), 'posição ou normal inválida'
        opaco = np.concatenate([np.full(len(p['f']), p['mat'] not in ('vidro', 'rede', 'agua', 'grelha', 'cristal')) for p in P])
        arvore = bvh(v, np.concatenate([f[opaco], np.full((opaco.sum(), 1), -1)], 1))
        quem = np.repeat(np.arange(len(P)), [len(p['f']) for p in P])
        f, quem = _descobertas(v, f, arvore, quem, np.array([p['mat'] != 'planta' for p in P])[quem])
        for i, p in enumerate(P):
            p['f'] = f[quem == i] - ini[i]
        usado = np.zeros(len(v), bool)
        usado[f.ravel()] = True
        ceu = _ceu(v, n, arvore, raios, alcance, usado)
        cor = cor * (1 + (nuvem(v * 2.1 + 5, 3) - 0.5)[:, None] * var[:, None] * 4)
        if sujar is not None:
            cor = sujar(cor, v, n, ceu)
        escuro = 1 - np.clip((1 - ceu) * forca * 1.5, 0, 0.85)
        cor = cor * (rgb(sombra) / rgb(sombra).max() * (1 - escuro[:, None]) + escuro[:, None]) * (0.35 + 0.65 * escuro[:, None])
        cor = np.round(linear(cor) * 65535).astype(np.uint16)
        categoria = np.concatenate([np.full(len(p['v']), CATEGORIAS.index(p['mat']) if p['mat'] in CATEGORIAS else 255) for p in P])
        cor = np.concatenate([cor, (categoria * 257).astype(np.uint16)[:, None]], 1)

        uvs = np.concatenate([p['uv'] for p in P])
        nos, j = {}, {'asset': {'version': '2.0', 'generator': 'arte/scripts/oficina.py'}, 'scene': 0, 'materials': [], 'meshes': [], 'nodes': []}
        for p, i in zip(P, ini):
            assert p['mat'] in CATEGORIAS or p['mat'] in SEPARADOS, p['mat']
            if len(p['f']):
                nos.setdefault(p['no'], {}).setdefault(p['mat'] if p['mat'] in SEPARADOS else 'arte' if p['projeta'] else 'revestimento', []).append((p, i))
        mats, blocos = {}, []

        def acessor(x, tipo, **mais):
            blocos.append((x, tipo, mais))
            return len(blocos) - 1

        for no, porMat in nos.items():
            pivo = self.pivos.get(no, np.zeros(3))
            prims = []
            for mat, lista in porMat.items():
                if mat not in mats:
                    mats[mat] = len(mats)
                    j['materials'].append({'name': mat, 'doubleSided': mat in ('vidro', 'rede', 'grelha', 'planta')})
                quais = np.concatenate([np.arange(i, i + len(p['v'])) for p, i in lista])
                base = np.cumsum([0] + [len(p['v']) for p, _ in lista])
                tri = np.concatenate([p['f'] + b for (p, _), b in zip(lista, base)]).astype(np.uint32).ravel()
                novo = np.cumsum(usado[quais]) - 1  # só os vértices que sobraram
                tri, quais = novo[tri], quais[usado[quais]]
                x = (v[quais] - pivo).astype(np.float32)
                uv = uvs[quais].astype(np.float32)
                prims.append({'attributes': {'POSITION': acessor(x, 'VEC3', min=x.min(0).tolist(), max=x.max(0).tolist()), 'NORMAL': acessor(n[quais].astype(np.float32), 'VEC3'),
                                             'TEXCOORD_0': acessor(uv, 'VEC2'), 'COLOR_0': acessor(cor[quais], 'VEC4', normalized=True)},
                              'indices': acessor(tri.astype(np.uint32) if len(x) > 65535 else tri.astype(np.uint16), 'SCALAR'), 'material': mats[mat]})
            j['meshes'].append({'name': no, 'primitives': prims})
            j['nodes'].append({'name': no, 'mesh': len(j['meshes']) - 1, **({'translation': pivo.tolist()} if pivo.any() else {})})
        j['scenes'] = [{'nodes': list(range(len(j['nodes'])))}]
        os.makedirs(os.path.dirname(caminho), exist_ok=True)
        escrever(caminho, j, blocos)
        print(f'{os.path.basename(caminho):26} {len(f):7} triângulos {len(v):7} vértices {len(mats):3} materiais {os.path.getsize(caminho) / 1024:7.0f} KB')


# ---------------------------------------------------------------- contas de malha


def _quads(a, b, c, d, vira=False):
    a, b, c, d = (np.asarray(x).ravel() for x in (a, b, c, d))
    f = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
    return f[:, ::-1] if vira else f


def _area(v, f):
    return np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)


def _virada(v, f, n):
    """Cada triângulo olha para o lado das normais dos seus cantos."""
    g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    troca = np.einsum('ij,ij->i', g, n[f].sum(1)) < 0
    return np.where(troca[:, None], f[:, ::-1], f)


def normais(v, f):
    g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, f[:, k], g)
    return unidade(n)


def _descobertas(v, f, arvore, quem, testar, perto=0.0035):
    """Tira as faces encostadas em outra peça: ninguém as vê e elas custam triângulo."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = unidade(np.cross(b - a, c - a))
    m = (a + b + c) / 3
    coberta = testar.copy()
    for q in (m, a * 0.9 + m * 0.1, b * 0.9 + m * 0.1, c * 0.9 + m * 0.1):
        i = np.flatnonzero(coberta)
        achou = [arvore.ray_cast(p, d, perto + 0.0006)[3] is not None for p, d in zip((q[i] + n[i] * 0.0006).tolist(), n[i].tolist())]
        coberta[i] = achou
    return f[~coberta], quem[~coberta]


def _ceu(v, n, arvore, raios, alcance, usado):
    """Quanto de céu cada vértice vê. Raios em hemisfério, com mais peso no que está perto."""
    g = np.random.default_rng(3)
    d = unidade(g.normal(size=(raios, 3)))
    base = (v + n * 0.006).tolist()
    ceu = np.zeros(len(v))
    lanca = arvore.ray_cast
    for i in np.flatnonzero(usado):
        b, m, s = base[i], n[i], 0.0
        for r in (d + m * 1.02).tolist():
            q = lanca(b, r, alcance)[3]
            s += 1.0 if q is None else (q / alcance) ** 0.6
        ceu[i] = s
    return ceu / raios


__all__ = ['Obra', 'TAU', 'degrau', 'giro', 'linear', 'matriz', 'misto', 'normais', 'nuvem', 'rgb', 'ruido', 'unidade']
