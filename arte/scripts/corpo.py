"""Corpo de base do MPFB lido como numpy: malha, pesos, expressões e marcos do rosto."""
import os

import numpy as np
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

from malha import alisar, bvh, degrau, normais, unidade

PELE = 13380  # vértices do corpo; o resto da malha de base são moldes e juntas

#: Forma de expressão do jogo → alvos do MPFB que a compõem.
EXPRESSOES = {
    'piscar': {'eye-left-closure': 1, 'eye-right-closure': 1},
    'olhos_abertos': {'eye-left-opened-up': 1, 'eye-right-opened-up': 1},
    'olhos_apertados': {'eye-left-slit': 1, 'eye-right-slit': 1},
    'sobrancelha_sobe': {'eyebrows-left-up': 1, 'eyebrows-right-up': 1},
    'sobrancelha_desce': {'eyebrows-left-down': 1, 'eyebrows-right-down': 1},
    'sobrancelha_triste': {'eyebrows-left-inner-up': 1, 'eyebrows-right-inner-up': 1},
    'boca_aberta': {'mouth-open': 1},
    'sorriso': {'mouth-corner-puller': 1},
    'boca_triste': {'mouth-depression': 1},
    'labios_apertados': {'mouth-compression': 1},
    'bico': {'mouth-pursing': 1},
    'nariz_franzido': {'nose-compression': 1},
}
OLHARES = {'olhar_esquerda': (0, 24), 'olhar_direita': (0, -24), 'olhar_cima': (-16, 0), 'olhar_baixo': (18, 0)}


class Corpo:
    def __init__(self, medidas, detalhes, altura, cabeca):
        o = HumanService.create_human(macro_detail_dict=medidas)
        for nome, peso in detalhes.items():
            TargetService.load_target(o, TargetService.target_full_path(nome), weight=peso, name=nome)
        TargetService.bake_targets(o)
        n = len(o.data.vertices)
        ler = lambda dados: self._coords(dados, n)
        self.v = ler(o.data.vertices)
        pasta = os.path.join(LocationService.get_mpfb_data('targets'), 'expression', 'units', 'caucasian')
        soltas = {}
        for alvo in sorted({a for e in EXPRESSOES.values() for a in e}):
            TargetService.load_target(o, os.path.join(pasta, alvo + '.target.gz'), weight=0, name=alvo)
        blocos = o.data.shape_keys.key_blocks
        base = ler(blocos[0].data)
        for b in blocos[1:]:
            soltas[b.name] = ler(b.data) - base
        o.shape_key_clear()
        self.formas = {k: sum(soltas[a] * p for a, p in e.items()) for k, e in EXPRESSOES.items()}
        self._proporcoes(altura, cabeca)
        o.data.vertices.foreach_set('co', self.v.astype('f').ravel())
        self.esqueleto = HumanService.add_builtin_rig(o, 'game_engine')
        self._ler_malha(o)
        self._marcos()
        o.modifiers.clear()
        import bpy

        bpy.data.objects.remove(o)

    @staticmethod
    def _coords(dados, n):
        a = np.zeros(n * 3, 'f')
        dados.foreach_get('co', a)
        return a.reshape(-1, 3).astype(float)

    def _proporcoes(self, altura, cabeca):
        """Cabeça um pouco maior que a real e a altura da ficha."""
        z_pescoco = self.v[self.v[:, 2] < self.v[:PELE, 2].max() * 0.9][:, 2].max()
        eixo = np.array([0, self.v[:PELE][abs(self.v[:PELE, 2] - z_pescoco) < 0.02][:, 1].mean(), z_pescoco])
        t = degrau(z_pescoco - 0.03, z_pescoco + 0.04, self.v[:, 2]) * (abs(self.v[:, 0]) < 0.14)
        k = 1 + (cabeca - 1) * t[:, None]
        self.v = eixo + (self.v - eixo) * k
        s = altura / self.v[:PELE, 2].max()
        self.v *= s
        self.formas = {n: d * k * s for n, d in self.formas.items()}

    def _ler_malha(self, o):
        m = o.data
        self.f = np.array([list(p.vertices) for p in m.polygons])
        uv = np.zeros(len(m.loops) * 2, 'f')
        m.uv_layers[0].data.foreach_get('uv', uv)
        self.uv = uv.reshape(-1, 4, 2).astype(float)
        self.ossos = [b.name for b in self.esqueleto.data.bones]
        self.osso = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in self.esqueleto.data.bones}
        ind = {n: i for i, n in enumerate(self.ossos)}
        nomes = {g.index: g.name for g in o.vertex_groups}
        self.w = np.zeros((len(self.v), len(self.ossos)))
        self.grupos = {}
        for v in m.vertices:
            for g in v.groups:
                n = nomes[g.group]
                if n in ind:
                    self.w[v.index, ind[n]] = g.weight
                elif not n.startswith('joint-'):
                    self.grupos.setdefault(n, []).append(v.index)
        self.grupos = {k: np.array(x) for k, x in self.grupos.items()}
        self.w /= np.maximum(self.w.sum(1, keepdims=True), 1e-9)
        self.dono = np.array([n.rsplit('_', 1)[0] if n[-2:] in ('_l', '_r') else n for n in self.ossos])[self.w.argmax(1)]
        self.pele = self.f[(self.f < PELE).all(1)]
        self.uv_pele = self.uv[(self.f < PELE).all(1)]
        self.n = normais(self.v[:PELE], self.pele)
        self.arvore = bvh(self.v[:PELE], self.pele)

    def _marcos(self):
        v = self.v
        olho = v[self.grupos['helper-l-eye']]
        self.olho = (olho.max(0) + olho.min(0)) / 2
        self.raio_do_olho = (olho[:, 0].max() - olho[:, 0].min()) / 2
        labios = v[self.grupos['lips']]
        self.boca = np.array([0, labios[:, 1].min(), (labios[:, 2].max() + labios[:, 2].min()) / 2])
        self.meia_boca = labios[:, 0].max()
        meio = (abs(v[:PELE, 0]) < 0.012) & (v[:PELE, 2] > self.boca[2] + 0.01) & (v[:PELE, 2] < self.olho[2])
        i = np.nonzero(meio)[0]
        self.nariz = v[i[v[i, 1].argmin()]]
        orelha = v[self.grupos['ears']]
        self.orelha = np.array([abs(orelha[:, 0]).max(), orelha[:, 1].mean(), orelha[:, 2].mean()])
        self.topo = v[:PELE, 2].max()
        frente = (abs(v[:PELE, 0]) < 0.01) & (v[:PELE, 1] < self.boca[1] + 0.05) & (v[:PELE, 2] < self.boca[2] - 0.015) & (v[:PELE, 2] > self.boca[2] - 0.075)
        self.queixo = v[:PELE][frente][:, 2].min()
        self.centro = np.array([0, self.orelha[1] + 0.005, self.orelha[2] + 0.03])

    # ------------------------------------------------------------ consultas

    def ind(self, *nomes):
        return [self.ossos.index(n) for n in nomes]

    def pesos(self, **k):
        """Uma linha de pesos: pesos(head=1) ou pesos(neck_01=.4, spine_03=.6)."""
        w = np.zeros(len(self.ossos))
        for n, p in k.items():
            w[self.ossos.index(n)] = p
        return w

    def herdar(self, p, formas=()):
        """Pesos e expressões do ponto da pele mais próximo de cada ponto."""
        w = np.zeros((len(p), len(self.ossos)))
        d = {k: np.zeros((len(p), 3)) for k in formas}
        for i, x in enumerate(p):
            alvo, _, face, _ = self.arvore.find_nearest(x.tolist())
            q = self.pele[face]
            k = 1 / np.maximum(np.linalg.norm(self.v[q] - np.array(alvo), axis=1), 1e-5)
            k /= k.sum()
            w[i] = k @ self.w[q]
            for n in formas:
                d[n][i] = k @ self.formas[n][q]
        return w, d

    def no_braco(self, p, lado):
        """Fração do antebraço (cotovelo 0, punho 1) de cada ponto."""
        a, b = self.osso[f'lowerarm_{lado}'][0], self.osso[f'hand_{lado}'][0]
        return (p - a) @ (b - a) / ((b - a) @ (b - a))


def raio_ate(arvores, z, teta, centro=(0, 0), longe=0.27, padrao=0.1):
    """Distância do eixo até a superfície mais externa na altura z e no ângulo teta (0 = frente, + = esquerda).

    `longe` fica aquém dos braços abertos, para o tronco não ser medido na manga.
    """
    d = np.array([np.sin(teta), -np.cos(teta), 0])
    c = np.array([centro[0], centro[1], z])
    melhor = None
    for a in arvores:
        r = a.ray_cast((c + d * longe).tolist(), (-d).tolist(), longe)
        if r[0] is not None:
            x = longe - r[3]
            melhor = x if melhor is None else max(melhor, x)
    return padrao if melhor is None else melhor


def vestir(c, manter, folga, voltas, dobra=None):
    """Tecido a partir da própria pele: afasta, alisa a anatomia e garante que o corpo não atravesse."""
    from malha import recorte

    f, usados, faces = recorte(c.pele, manter)
    v0, n0 = c.v[usados], c.n[usados]
    d = folga(v0) if callable(folga) else np.full(len(v0), folga)
    v = alisar(v0 + n0 * d[:, None], f, voltas)
    for _ in range(3):
        falta = d * 0.8 - np.einsum('ij,ij->i', v - v0, n0)
        v = alisar(v + n0 * np.maximum(0, falta)[:, None], f, 1, 0.35)
    if dobra is not None:
        v = v + normais(v, f) * dobra(v)[:, None]
    return v, f, usados, faces


__all__ = ['Corpo', 'raio_ate', 'vestir', 'EXPRESSOES', 'OLHARES', 'PELE', 'unidade']
