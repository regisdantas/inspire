"""Malhas em numpy: partes com cor pintada, pesos e formas de expressão, antes de virar objeto do Blender."""
from dataclasses import dataclass, field

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

LADO = 2048


# ---------------------------------------------------------------- ruído


def _hash(i):
    n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647).astype(np.int64) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def ruido(p):
    """Ruído de valor em 3D, de 0 a 1."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    s = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                s = s + w * _hash(i + np.array([dx, dy, dz]))
    return s


def nuvem(p, oitavas=4):
    p = np.asarray(p, float)
    s, a, t = 0.0, 0.5, 0.0
    for k in range(oitavas):
        s, t, a, p = s + a * ruido(p + 17.3 * k), t + a, a * 0.5, p * 2.03
    return s / t


def degrau(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unidade(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- partes


@dataclass
class Parte:
    """Faces de 3 (último índice -1) ou 4 cantos, com UV por canto no atlas."""

    v: np.ndarray
    f: np.ndarray
    uv: np.ndarray
    w: np.ndarray
    pinta: object
    formas: dict = field(default_factory=dict)
    dados: dict = field(default_factory=dict)
    rubor: np.ndarray | None = None
    frente_ganha: object = None  # função de profundidade quando o UV se sobrepõe

    def normais(self):
        return normais(self.v, self.f)


def triangulos(f):
    t = np.concatenate([f[:, [0, 1, 2]], f[f[:, 3] >= 0][:, [0, 2, 3]]])
    c = np.concatenate([np.tile([0, 1, 2], (len(f), 1)), np.tile([0, 2, 3], (int((f[:, 3] >= 0).sum()), 1))])
    o = np.concatenate([np.arange(len(f)), np.nonzero(f[:, 3] >= 0)[0]])
    return t, c, o


def normais(v, f):
    t, _, _ = triangulos(f)
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    s = np.zeros_like(v)
    for k in range(3):
        np.add.at(s, t[:, k], n)
    return unidade(s)


def vizinhos(n, f):
    """Arestas sem repetição, como pares."""
    e = []
    for k in range(4):
        a, b = f[:, k], f[:, (k + 1) % 4]
        tri = f[:, 3] < 0
        b = np.where(tri & (k == 2), f[:, 0], b)
        ok = (a >= 0) & (b >= 0)
        e.append(np.stack([a[ok], b[ok]], 1))
    e = np.concatenate(e)
    return np.unique(np.sort(e, 1), axis=0)


def alisar(v, f, voltas, forca=0.5, fixos=None):
    e = vizinhos(len(v), f)
    grau = np.bincount(e.ravel(), minlength=len(v)).astype(float)
    p = v.copy()
    for _ in range(voltas):
        s = np.zeros_like(p)
        np.add.at(s, e[:, 0], p[e[:, 1]])
        np.add.at(s, e[:, 1], p[e[:, 0]])
        m = s / np.maximum(grau, 1)[:, None]
        q = p + (m - p) * forca
        if fixos is not None:
            q[fixos] = p[fixos]
        p = q
    return p


def curvatura(v, f):
    """Positiva em quina que salta, negativa em dobra. Em unidades do tamanho da aresta."""
    e = vizinhos(len(v), f)
    grau = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1).astype(float)
    s = np.zeros_like(v)
    np.add.at(s, e[:, 0], v[e[:, 1]])
    np.add.at(s, e[:, 1], v[e[:, 0]])
    d = np.zeros(len(v))
    t = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    np.add.at(d, e[:, 0], t)
    np.add.at(d, e[:, 1], t)
    c = -np.einsum('ij,ij->i', s / grau[:, None] - v, normais(v, f)) / np.maximum(d / grau, 1e-6)
    m = np.zeros(len(v))
    np.add.at(m, e[:, 0], c[e[:, 1]])
    np.add.at(m, e[:, 1], c[e[:, 0]])
    return 0.5 * c + 0.5 * m / grau


def bordas(f):
    """Laços abertos da malha, no sentido das faces."""
    dirigidas = {}
    for q in f:
        q = [x for x in q if x >= 0]
        for a, b in zip(q, q[1:] + q[:1]):
            dirigidas[(a, b)] = True
    prox = {b: a for a, b in dirigidas if (b, a) not in dirigidas}
    lacos = []
    while prox:
        a0, b = next(iter(prox.items()))
        laco = [a0]
        prox.pop(a0)
        while b != a0 and b in prox:
            laco.append(b)
            b = prox.pop(b)
        if len(laco) > 5:
            lacos.append(np.array(laco))
    return lacos


def recorte(f, manter):
    """Faces com todos os cantos em `manter` e o mapa para os novos índices."""
    ok = np.where(f >= 0, manter[np.maximum(f, 0)], True).all(1)
    usados = np.unique(f[ok])
    usados = usados[usados >= 0]
    novo = np.full(len(manter) + 1, -1)
    novo[usados] = np.arange(len(usados))
    return novo[f[ok]], usados, np.nonzero(ok)[0]


def grade(linhas, colunas, fechada=False):
    """Faces de uma grade linhas × colunas; `fechada` une a última coluna à primeira."""
    f = []
    for i in range(linhas - 1):
        for j in range(colunas - (0 if fechada else 1)):
            k = (j + 1) % colunas
            f.append((i * colunas + j, i * colunas + k, (i + 1) * colunas + k, (i + 1) * colunas + j))
    return np.array(f)


def uv_grade(linhas, colunas, caixa, fechada=False):
    x0, y0, x1, y1 = caixa
    total = colunas if fechada else colunas - 1
    uv = []
    for i in range(linhas - 1):
        for j in range(total):
            a, b = j / total, (j + 1) / total
            c, d = i / (linhas - 1), (i + 1) / (linhas - 1)
            uv.append([(a, c), (b, c), (b, d), (a, d)])
    uv = np.array(uv, float)
    return uv * [x1 - x0, y1 - y0] + [x0, y0]


def virar(f):
    g = f[:, [0, 3, 2, 1]].copy()
    tri = f[:, 3] < 0
    g[tri] = f[tri][:, [0, 2, 1, 3]]
    return g


def bvh(v, f):
    return BVHTree.FromPolygons(v.tolist(), [[int(x) for x in q if x >= 0] for q in f])


def oclusao(v, n, arvore, raios=28, alcance=0.22, semente=3):
    """Quanto de céu cada vértice vê, de 0 a 1."""
    g = np.random.default_rng(semente)
    d = unidade(g.normal(size=(raios, 3)))
    ceu = np.zeros(len(v))
    for i in range(len(v)):
        base = v[i] + n[i] * 0.004
        lado = d + n[i] * 1.02
        for r in lado:
            achou = arvore.ray_cast(base.tolist(), r.tolist(), alcance)
            ceu[i] += 1 if achou[0] is None else min(1, achou[3] / alcance) ** 0.7
    return ceu / raios


# ---------------------------------------------------------------- pintura


class Atlas:
    def __init__(self, lado=LADO):
        self.lado = lado
        self.rgb = np.zeros((lado, lado, 3), np.float32)
        self.cheio = np.zeros((lado, lado), bool)

    def _rasterizar(self, parte):
        s = self.lado
        t, c, o = triangulos(parte.f)
        uv = parte.uv[o[:, None], c] * s
        prof = parte.frente_ganha(parte.v)[t].mean(1) if parte.frente_ganha else None
        ordem = np.argsort(prof) if prof is not None else np.arange(len(t))
        dono = np.full((s, s), -1, np.int32)
        bari = np.zeros((s, s, 3), np.float32)
        for k in ordem:
            a, b, d = uv[k]
            det = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])
            if abs(det) < 1e-9:
                continue
            x0, x1 = int(max(0, np.floor(min(a[0], b[0], d[0]) - 0.5))), int(min(s - 1, np.ceil(max(a[0], b[0], d[0]))))
            y0, y1 = int(max(0, np.floor(min(a[1], b[1], d[1]) - 0.5))), int(min(s - 1, np.ceil(max(a[1], b[1], d[1]))))
            if x1 < x0 or y1 < y0:
                continue
            xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            l1 = ((xs - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (ys - a[1])) / det
            l2 = ((b[0] - a[0]) * (ys - a[1]) - (xs - a[0]) * (b[1] - a[1])) / det
            l0 = 1 - l1 - l2
            dentro = (l0 > -0.02) & (l1 > -0.02) & (l2 > -0.02)
            if not dentro.any():
                continue
            yy, xx = np.nonzero(dentro)
            dono[yy + y0, xx + x0] = k
            bari[yy + y0, xx + x0] = np.stack([l0, l1, l2], -1)[dentro]
        return t, dono, bari

    def pintar(self, parte):
        t, dono, bari = self._rasterizar(parte)
        yy, xx = np.nonzero(dono >= 0)
        if not len(yy):
            return
        q, b = t[dono[yy, xx]], bari[yy, xx]
        interp = lambda a: np.einsum('ij,ij...->i...', b, a[q])
        n = parte.normais()
        dados = {k: interp(np.asarray(a, float)) for k, a in parte.dados.items()}
        cor = parte.pinta(interp(parte.v), unidade(interp(n)), dados, np.stack([xx + 0.5, yy + 0.5], 1) / self.lado)
        self.rgb[yy, xx] = np.clip(cor, 0, 1)
        self.cheio[yy, xx] = True

    def sangrar(self, voltas=10):
        """Estende a tinta para fora das ilhas: sem costura quando a textura diminui."""
        for _ in range(voltas):
            soma, conta = np.zeros_like(self.rgb), np.zeros(self.cheio.shape, np.float32)
            for eixo, passo in ((0, 1), (0, -1), (1, 1), (1, -1)):
                m = np.roll(self.cheio, passo, eixo)
                soma += np.roll(self.rgb, passo, eixo) * m[..., None]
                conta += m
            novo = ~self.cheio & (conta > 0)
            self.rgb[novo] = soma[novo] / conta[novo][:, None]
            self.cheio |= novo

    def imagem(self, nome):
        """Guarda em sRGB: as cores das funções de pintura já são as da tela."""
        im = bpy.data.images.new(nome, self.lado, self.lado)
        px = np.ones((self.lado, self.lado, 4), np.float32)
        px[..., :3] = self.rgb
        im.pixels.foreach_set(px.ravel())
        im.pack()
        return im


# ---------------------------------------------------------------- objeto


def montar(nome, partes, ossos, material, esqueleto):
    """Junta as partes em um objeto só, com pele, formas de expressão e máscara de rubor."""
    v = np.concatenate([p.v for p in partes])
    w = np.concatenate([p.w for p in partes])
    desvio = np.cumsum([0] + [len(p.v) for p in partes])
    f = np.concatenate([np.where(p.f >= 0, p.f + d, -1) for p, d in zip(partes, desvio)])
    uv = np.concatenate([p.uv for p in partes])
    m = bpy.data.meshes.new(nome)
    m.from_pydata(v.tolist(), [], [[int(x) for x in q if x >= 0] for q in f])
    camada = m.uv_layers.new(name='UVMap')
    camada.data.foreach_set('uv', np.concatenate([u[: 3 if q[3] < 0 else 4] for u, q in zip(uv, f)]).astype('f').ravel())
    rubor = np.concatenate([p.rubor if p.rubor is not None else np.zeros(len(p.v)) for p in partes])
    cores = m.color_attributes.new('rubor', 'FLOAT_COLOR', 'POINT')
    cores.data.foreach_set('color', np.stack([rubor, rubor * 0, rubor * 0, rubor * 0 + 1], 1).astype('f').ravel())
    m.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    m.materials.append(material)
    o = bpy.data.objects.new(nome, m)
    bpy.context.scene.collection.objects.link(o)
    # No máximo quatro ossos por vértice, somando 1: o limite dos motores de jogo.
    corte = np.sort(w, 1)[:, -4][:, None]
    w = np.where(w >= corte, w, 0)
    orfaos = [f'parte {i}: {int((p.w.sum(1) < 0.5).sum())}' for i, p in enumerate(partes) if (p.w.sum(1) < 0.5).any()]
    orfaos += [f'parte {i}: posição inválida' for i, p in enumerate(partes) if not (np.isfinite(p.v).all() and np.isfinite(p.w).all())]
    assert not orfaos, f'{nome}: vértices sem osso em {orfaos}'
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    for k, osso in enumerate(ossos):
        g = o.vertex_groups.new(name=osso)
        for i in np.nonzero(w[:, k] > 0.004)[0]:
            g.add([int(i)], float(w[i, k]), 'REPLACE')
    nomes = sorted({k for p in partes for k in p.formas})
    if nomes:
        o.shape_key_add(name='base')
        for k in nomes:
            s = o.shape_key_add(name=k)
            s.value = 0
            d = np.concatenate([p.formas.get(k, np.zeros_like(p.v)) for p in partes])
            s.data.foreach_set('co', (v + d).astype('f').ravel())
    if esqueleto:
        o.parent = esqueleto
        mod = o.modifiers.new('esqueleto', 'ARMATURE')
        mod.object = esqueleto
    return o


def material_pintado(nome, imagem):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    n = m.node_tree
    p = n.nodes['Principled BSDF']
    p.inputs['Roughness'].default_value = 0.85
    if imagem:
        t = n.nodes.new('ShaderNodeTexImage')
        t.image = imagem
        n.links.new(t.outputs['Color'], p.inputs['Base Color'])
    return m
