"""Gera arte/exportados/personagens/animacoes.glb: todas as animações por id lógico, no esqueleto game_engine.

Duas origens: a Universal Animation Library 1 e 2 (Quaternius, CC0), convertida para o nosso esqueleto, e os
gestos que faltam, escritos aqui por posição de mãos e pés com cinemática inversa.

blender -b --python arte/scripts/animacoes.py -- <ual1.glb> <ual2.glb> [--so id,id]

Espaço do glTF: Y para cima, a personagem olha para +Z e tem a mão esquerda em +X. Medidas para 1,68 m.
Cada animação leva em `extras`: `repete`, `contato` (0 a 1), `alto` (só da cintura para cima) e `velocidade` (m/s).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np

from gestos import CONVERTIDOS, GESTOS
from gltf import Glb, escrever, qeixo, qeuler, qinv, qmatriz, qmul, qnorm, qrot, slerp

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PASTA = os.path.join(RAIZ, 'arte', 'exportados', 'personagens')
FPS = 24
DEDOS = ('index', 'middle', 'ring', 'pinky')
LADOS = ('l', 'r')


def un(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-9)


def base_de(dir_, lateral):
    """Matriz com X na direção do osso e Y o mais perto possível de `lateral`."""
    x = un(dir_)
    y = un(np.asarray(lateral, float) - x * np.dot(lateral, x))
    return np.stack([x, y, np.cross(x, y)], 1)


def liga(dir0, lat0, dir1, lat1):
    """Rotação de mundo que leva um par (direção, lateral) ao outro."""
    return qmatriz(base_de(dir1, lat1) @ base_de(dir0, lat0).T)


# ---------------------------------------------------------------- esqueleto


class Esqueleto:
    def __init__(self, caminho):
        g = Glb(caminho)
        self.g = g
        self.ossos = [n for n in (g.nomes[i] for i in g.ordem) if n not in ('esqueleto', 'rosto', 'corpo')]
        self.i = {n: k for k, n in enumerate(self.ossos)}
        P, R = g.mundo()
        self.p0 = np.array([P[g.ind[n]] for n in self.ossos])
        self.r0 = np.array([R[g.ind[n]] for n in self.ossos])
        self.pai = [self.i.get(g.nomes[g.pai[g.ind[n]]], -1) if g.pai[g.ind[n]] >= 0 else -1 for n in self.ossos]
        self.local = np.array([qrot(qinv(self.r0[p]), self.p0[k] - self.p0[p]) if p >= 0 else self.p0[k] for k, p in enumerate(self.pai)])
        self.raiz_r = R[g.pai[g.ind[self.ossos[0]]]] if g.pai[g.ind[self.ossos[0]]] >= 0 else np.array([0, 0, 0, 1.0])
        self.raiz_p = P[g.pai[g.ind[self.ossos[0]]]] if g.pai[g.ind[self.ossos[0]]] >= 0 else np.zeros(3)
        self.maos = {}
        for s in LADOS:
            m, dedo = self.p('hand', s), self.p('middle_01', s)
            nos = self.p('index_01', s) - self.p('pinky_01', s)
            d = un(dedo - m)
            # Normal que sai da palma; na mão esquerda o polegar fica à frente.
            palma = un(np.cross(nos, d)) * (1 if s == 'r' else -1)
            self.maos[s] = (d, un(nos), palma)
        self.braco = {s: (self.p('lowerarm', s) - self.p('upperarm', s), self.p('hand', s) - self.p('lowerarm', s)) for s in LADOS}
        self.perna = {s: (self.p('calf', s) - self.p('thigh', s), self.p('foot', s) - self.p('calf', s)) for s in LADOS}
        self.pe = {s: un((self.p('ball', s) - self.p('foot', s)) * [1, 0, 1]) for s in LADOS}

    def p(self, osso, s=None):
        return self.p0[self.i[f'{osso}_{s}' if s else osso]]

    def fk(self, rot, quadril):
        """Posições de mundo a partir das rotações de mundo de cada osso."""
        P = np.zeros_like(self.p0)
        for k, n in enumerate(self.ossos):
            q = self.pai[k]
            P[k] = quadril if n == 'pelvis' else (P[q] + qrot(rot[q], self.local[k]) if q >= 0 else self.p0[k])
        return P

    def locais(self, rot):
        return np.array([qmul(qinv(rot[p] if p >= 0 else self.raiz_r), rot[k]) for k, p in enumerate(self.pai)])


# ---------------------------------------------------------------- biblioteca convertida


NOMES_UAL1 = {
    'pelvis': 'hips', 'spine_01': 'spine.001', 'spine_02': 'spine.002', 'spine_03': 'spine.003', 'neck_01': 'neck', 'head': 'head',
    **{f'{a}_{s}': f'{b}.{s.upper()}' for s in LADOS for a, b in (('clavicle', 'shoulder'), ('upperarm', 'upper_arm'), ('lowerarm', 'forearm'), ('hand', 'hand'),
                                                               ('thigh', 'thigh'), ('calf', 'shin'), ('foot', 'foot'), ('ball', 'toe'))},
    **{f'{d}_0{k}_{s}': f'{"f_" if d != "thumb" else ""}{d}.0{k}.{s.upper()}' for s in LADOS for d in (*DEDOS, 'thumb') for k in (1, 2, 3)},
}


class Biblioteca:
    """Uma das bibliotecas, com a correspondência de ossos e a correção entre as poses de repouso."""

    def __init__(self, caminho, alvo):
        self.g, self.alvo = Glb(caminho), alvo
        g = self.g
        self.no = {}
        for n in alvo.ossos:
            tentativas = [n, n.capitalize(), 'DEF-' + NOMES_UAL1.get(n, '?')]
            achado = next((t for t in tentativas if t in g.ind), None)
            if achado:
                self.no[n] = g.ind[achado]
        faltam = [n for n in alvo.ossos if n not in self.no and n != 'Root']
        assert not faltam, faltam
        P, R = g.mundo()
        self.P0, self.R0 = P, R
        q = lambda n: P[self.no[n]]
        self.razao = (alvo.p('pelvis')[1] - alvo.p('foot', 'l')[1]) / (q('pelvis')[1] - q('foot_l')[1])
        # Primeiro leva o nosso repouso (braços a 45°) ao repouso da biblioteca (braços abertos).
        self.ajuste = {}
        for s in LADOS:
            sinal = 1 if s == 'l' else -1
            nos = q(f'index_01_{s}') - q(f'pinky_01_{s}')
            mao = q(f'middle_01_{s}') - q(f'hand_{s}')
            d, k, _ = alvo.maos[s]
            b1, b2 = alvo.braco[s]
            dobra = np.cross(b1, b2)
            self.ajuste[f'upperarm_{s}'] = liga(b1, dobra, q(f'lowerarm_{s}') - q(f'upperarm_{s}'), [0, -sinal, 0])
            self.ajuste[f'lowerarm_{s}'] = liga(b2, k, q(f'hand_{s}') - q(f'lowerarm_{s}'), nos)
            self.ajuste[f'hand_{s}'] = liga(d, k, mao, nos)
            for dedo in (*DEDOS, 'thumb'):
                for j in (1, 2, 3):
                    self.ajuste[f'{dedo}_0{j}_{s}'] = self.ajuste[f'hand_{s}']
            c1, c2 = alvo.perna[s]
            self.ajuste[f'thigh_{s}'] = liga(c1, [1, 0, 0], q(f'calf_{s}') - q(f'thigh_{s}'), [1, 0, 0])
            self.ajuste[f'calf_{s}'] = liga(c2, [1, 0, 0], q(f'foot_{s}') - q(f'calf_{s}'), [1, 0, 0])
            pe = liga(alvo.pe[s], [0, 1, 0], (q(f'ball_{s}') - q(f'foot_{s}')) * [1, 0, 1], [0, 1, 0])
            self.ajuste[f'foot_{s}'] = self.ajuste[f'ball_{s}'] = pe

    def quadro(self, clipe, t):
        a = self.alvo
        P, R = self.g.mundo(*self.g.locais(clipe, t))
        rot = a.r0.copy()
        for k, n in enumerate(a.ossos):
            if n not in self.no:
                continue
            i = self.no[n]
            giro = qmul(R[i], qinv(self.R0[i]))
            rot[k] = qmul(giro, qmul(self.ajuste[n], a.r0[k]) if n in self.ajuste else a.r0[k])
        i = self.no['pelvis']
        quadril = a.p('pelvis') + (P[i] - self.P0[i]) * self.razao
        # Pés no mesmo nível da origem: as pernas têm outra proporção.
        nossos = a.fk(rot, quadril)
        sola = lambda pos, zero, n: min(pos[n(f'{o}_{s}')][1] - zero[n(f'{o}_{s}')][1] for o in ('foot', 'ball') for s in LADOS)
        quadril[1] -= sola(nossos, a.p0, lambda n: a.i[n]) - sola(P, self.P0, lambda n: self.no[n]) * self.razao
        return rot, quadril

    def velocidade(self, clipe):
        """Passada: velocidade do pé que está no chão, para a personagem não patinar."""
        T = self.g.duracao(clipe)
        ts = np.linspace(0, T, 60)
        pes = np.array([[self.g.mundo(*self.g.locais(clipe, t))[0][self.no[f'ball_{s}']] for s in LADOS] for t in ts])
        dz = -np.diff(pes[..., 2], axis=0) / (ts[1] - ts[0])
        chao = pes[1:, :, 1] < pes[..., 1].min() + 0.025
        return float(np.median(dz[chao & (dz > 0.1)]) * self.razao)


# ---------------------------------------------------------------- gestos próprios


def curva(chaves, t, repete=None):
    """Valor no tempo t entre chaves (tempo, valor), com partida e chegada suaves."""
    ts = [k[0] for k in chaves]
    vs = [np.asarray(k[1], float) for k in chaves]
    if t <= ts[0]:
        return vs[0]
    if t >= ts[-1]:
        return vs[-1]
    i = int(np.searchsorted(ts, t, 'right') - 1)
    n = len(vs)
    f = (t - ts[i]) / (ts[i + 1] - ts[i])
    passo = lambda a, b: (vs[b] - vs[a]) / max(ts[b] - ts[a], 1e-6)
    if repete:
        m0 = passo(i - 1, i + 1) if i > 0 else 0.5 * (passo(0, 1) + passo(n - 2, n - 1))
        m1 = passo(i, i + 2) if i + 2 < n else 0.5 * (passo(0, 1) + passo(n - 2, n - 1))
    else:
        m0 = passo(i - 1, i + 1) * 0.6 if i > 0 else 0 * vs[0]
        m1 = passo(i, i + 2) * 0.6 if i + 2 < n else 0 * vs[0]
    h = ts[i + 1] - ts[i]
    return (2 * f ** 3 - 3 * f ** 2 + 1) * vs[i] + (f ** 3 - 2 * f ** 2 + f) * h * m0 + (-2 * f ** 3 + 3 * f ** 2) * vs[i + 1] + (f ** 3 - f ** 2) * h * m1


class Mestre:
    def __init__(self, alvo, ual1, ual2):
        self.a, self.u1, self.u2 = alvo, ual1, ual2
        self.bases = {'em_pe': (ual1, 'Idle_Loop'), 'sentada': (ual1, 'Sitting_Idle_Loop'), 'ajoelhada': (ual1, 'Fixing_Kneeling')}

    def base(self, nome, t, parado=False):
        b, clipe = self.bases[nome]
        T = b.g.duracao(clipe)
        rot, quadril = b.quadro(clipe, 0.4 if parado else t % T)
        if nome == 'sentada':
            rot, quadril = self.assentar(rot, quadril, 0.545)
        if nome == 'em_pe':
            rot, quadril = self.a_vontade(rot, quadril)
        return rot, quadril

    def a_vontade(self, rot, quadril, k=1.0, maos=0.3):
        """Pés sob o quadril e mãos soltas: a biblioteca para em guarda, como quem vai lutar."""
        a = self.a
        P = a.fk(rot, quadril)
        q, rot = quadril.copy(), rot.copy()
        q[1] += (0.862 - q[1]) * k
        for s, sinal, z in (('l', 1, 0.045), ('r', -1, -0.03)):
            pe = P[a.i[f'foot_{s}']]
            alvo = pe + (np.array([0.105 * sinal, a.p('foot', s)[1], z]) - pe) * k
            antes = qmul(rot[a.i[f'foot_{s}']], qinv(a.r0[a.i[f'foot_{s}']]))
            giro = slerp(antes[None], qeixo(np.array([0.0, 1, 0]), np.radians(7.0 * sinal))[None], k)[0]
            self.perna(rot, q, s, alvo, [0.10 * sinal, 0, 1], giro)
            if maos is not None and k > 0.5:
                self.dedos(rot, s, qmul(rot[a.i[f'hand_{s}']], qinv(a.r0[a.i[f'hand_{s}']])), maos)
        return rot, q

    def assentar(self, rot, quadril, altura):
        """Quadril na altura do assento, com os pés de volta ao chão."""
        P = self.a.fk(rot, quadril)
        pes = {s: P[self.a.i[f'foot_{s}']].copy() for s in LADOS}
        q = quadril.copy()
        q[1] = altura
        rot = rot.copy()
        for s in LADOS:
            pes[s][1] = max(pes[s][1], self.a.p('foot', s)[1])
            self.perna(rot, q, s, pes[s], [0, 0.3, 1], None)
        return rot, q

    # -------------------------------------------------- membros

    def _dois_ossos(self, origem, alvo, a, b, polo):
        d = alvo - origem
        L = np.clip(np.linalg.norm(d), abs(a - b) + 1e-3, (a + b) * 0.999)
        d = un(d)
        c = np.clip((a * a + L * L - b * b) / (2 * a * L), -1, 1)
        lado = un(np.asarray(polo, float) - d * np.dot(polo, d))
        meio = origem + d * a * c + lado * a * np.sqrt(1 - c * c)
        return meio, origem + d * L

    def braco(self, rot, quadril, s, alvo, dedos, palma, punho, cotovelo):
        a = self.a
        i = a.i
        P = a.fk(rot, quadril)
        ombro = P[i[f'upperarm_{s}']]
        sinal = 1 if s == 'l' else -1
        polo = cotovelo if np.linalg.norm(cotovelo) > 0.1 else np.array([0.55 * sinal, -1.0, -0.35])
        b1, b2 = a.braco[s]
        meio, fim = self._dois_ossos(ombro, alvo, np.linalg.norm(b1), np.linalg.norm(b2), polo)
        dobra0, dobra = np.cross(b1, b2), np.cross(meio - ombro, fim - meio)
        if np.linalg.norm(dobra) < 1e-5:
            dobra = np.cross(meio - ombro, polo)
        d0, nos0, _ = a.maos[s]
        dedos = un(dedos)
        palma = un(palma - dedos * np.dot(palma, dedos))
        nos = np.cross(dedos, palma) * (1 if s == 'r' else -1)
        giro_mao = liga(d0, nos0, dedos, nos)
        rot[i[f'upperarm_{s}']] = qmul(liga(b1, dobra0, meio - ombro, dobra), a.r0[i[f'upperarm_{s}']])
        # O antebraço divide a torção entre o cotovelo e a mão, como no corpo de verdade.
        seco = liga(b2, dobra0, fim - meio, dobra)
        da_mao = liga(b2, nos0, fim - meio, nos)
        rot[i[f'lowerarm_{s}']] = qmul(slerp(seco, da_mao, 0.6), a.r0[i[f'lowerarm_{s}']])
        rot[i[f'hand_{s}']] = qmul(giro_mao, a.r0[i[f'hand_{s}']])
        self.dedos(rot, s, giro_mao, punho)

    def dedos(self, rot, s, giro_mao, punho):
        a = self.a
        d0, nos0, palma0 = a.maos[s]
        eixo = np.cross(d0, palma0)
        for k, dedo in enumerate(DEDOS):
            soma = 0
            for j, graus in ((1, 62), (2, 82), (3, 48)):
                soma += np.radians(graus) * punho * (1 + 0.06 * (k - 1.5)) + np.radians(5)
                n = a.i[f'{dedo}_0{j}_{s}']
                rot[n] = qmul(giro_mao, qmul(qeixo(eixo, soma), a.r0[n]))
        eixo_do_polegar = un(d0 * 0.75 + palma0 * 0.35) * (1 if s == 'r' else -1)
        soma = 0
        for j, graus in ((1, 26), (2, 30), (3, 34)):
            soma += np.radians(graus) * punho
            n = a.i[f'thumb_0{j}_{s}']
            rot[n] = qmul(giro_mao, qmul(qeixo(eixo_do_polegar, -soma), a.r0[n]))

    def perna(self, rot, quadril, s, alvo, polo, giro_pe):
        a = self.a
        i = a.i
        P = a.fk(rot, quadril)
        coxa = P[i[f'thigh_{s}']]
        c1, c2 = a.perna[s]
        meio, fim = self._dois_ossos(coxa, alvo, np.linalg.norm(c1), np.linalg.norm(c2), polo)
        lateral = np.cross([0, 1, 0], np.asarray(polo, float) * [1, 0, 1] + [0, 0, 1e-3])
        rot[i[f'thigh_{s}']] = qmul(liga(c1, [1, 0, 0], meio - coxa, lateral), a.r0[i[f'thigh_{s}']])
        rot[i[f'calf_{s}']] = qmul(liga(c2, [1, 0, 0], fim - meio, lateral), a.r0[i[f'calf_{s}']])
        if giro_pe is not None:
            for o in ('foot', 'ball'):
                rot[i[f'{o}_{s}']] = qmul(giro_pe, a.r0[i[f'{o}_{s}']])

    # -------------------------------------------------- um quadro

    def girar(self, rot, quadril, ossos, graus):
        """Reparte um giro entre ossos em cadeia, levando junto tudo o que pende deles."""
        a = self.a
        parte = qeuler(*(np.asarray(graus, float) / len(ossos)))
        for o in ossos:
            k = a.i[o]
            desce = {k}
            for j in range(len(a.ossos)):
                if a.pai[j] in desce:
                    desce.add(j)
            d = list(desce)
            rot[d] = qmul(parte, rot[d])
        return rot

    def quadro(self, g, t):
        a = self.a
        tr = lambda nome: curva(g.trilhas[nome], t, g.repete) if nome in g.trilhas else None
        rot, quadril = self.base(g.base, t, parado=g.repete)
        if g.fim:
            r2, q2 = self.base(g.fim, 0, True)
            k = float(curva([(0, 0), (g.dura * 0.85, 1), (g.dura, 1)], t))
            l1, l2 = a.locais(rot), a.locais(r2)
            l = slerp(l1, l2, k)
            for j, p in enumerate(a.pai):
                rot[j] = qmul(rot[p] if p >= 0 else a.raiz_r, l[j])
            quadril = quadril + (q2 - quadril) * k
        P0 = a.fk(rot, quadril)
        pes = {s: P0[a.i[f'foot_{s}']].copy() for s in LADOS}
        giros = {s: qmul(rot[a.i[f'foot_{s}']], qinv(a.r0[a.i[f'foot_{s}']])) for s in LADOS}
        mexe = False
        if (x := tr('quadril')) is not None:
            quadril = quadril + x
            mexe = True
        if (x := tr('giro')) is not None:
            rot = self.girar(rot, quadril, ['pelvis'], x)
            mexe = True
        if (x := tr('tronco')) is not None:
            rot = self.girar(rot, quadril, ['spine_01', 'spine_02', 'spine_03'], x)
        if (x := tr('cabeca')) is not None:
            rot = self.girar(rot, quadril, ['neck_01', 'head'], x)
        if (x := tr('ombros')) is not None:
            for s, k in (('l', 1), ('r', -1)):
                rot = self.girar(rot, quadril, [f'clavicle_{s}'], [0, 0, x[0] * k])
        for s, nome in (('l', 'pe_e'), ('r', 'pe_d')):
            x = tr(nome)
            if x is None and not mexe:
                continue
            alvo = pes[s] if x is None else pes[s] + x[:3]
            giro = giros[s] if x is None or len(x) < 4 else qmul(qeuler(x[3], 0, 0), giros[s])
            self.perna(rot, quadril, s, alvo, [0.12 * (1 if s == 'l' else -1), 0.15, 1], giro)
        for s, nome in (('l', 'mao_e'), ('r', 'mao_d')):
            x = tr(nome)
            if x is None:
                continue
            forca = tr('forca_' + nome[-1])
            forca = 1.0 if forca is None else float(np.clip(forca[0], 0, 1))
            antes = rot.copy()
            self.braco(rot, quadril, s, x[:3], x[3:6], x[6:9], float(np.clip(x[9], 0, 1)), x[10:13])
            if forca < 1:
                lados = [k for k, n in enumerate(a.ossos) if n.endswith('_' + s) and n.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'thumb', *DEDOS)]
                la, lb = a.locais(antes), a.locais(rot)
                for k in lados:
                    rot[k] = qmul(rot[a.pai[k]], slerp(la[k], lb[k], forca))
        return rot, quadril


ALTO = ('spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle', 'upperarm', 'lowerarm', 'hand', 'thumb', *DEDOS)


def main():
    from comum import argumentos

    a = argumentos()
    so = a[a.index('--so') + 1].split(',') if '--so' in a else None
    alvo = Esqueleto(os.path.join(PASTA, 'helena.glb'))
    u1, u2 = Biblioteca(a[0], alvo), Biblioteca(a[1], alvo)
    m = Mestre(alvo, u1, u2)
    saida = {}
    for id_, (bib, clipe, o) in CONVERTIDOS.items():
        if so and id_ not in so:
            continue
        b = (u1, u2)[bib - 1]
        ini, fim = o.get('trecho', (0, b.g.duracao(clipe)))
        dura = o.get('dura', fim - ini)
        n = max(2, round(dura * FPS) + 1)
        q = []
        for t in np.linspace(ini, fim, n):
            rot, quadril = b.quadro(clipe, t)
            if 'assento' in o:
                k = np.clip((t - ini) / (fim - ini), 0, 1)
                k = {'sempre': 1, 'desce': k, 'sobe': 1 - k}[o['assento']]
                rot, quadril = m.assentar(rot, quadril, quadril[1] + (0.545 - quadril[1]) * float(k * k * (3 - 2 * k)))
            if 'a_vontade' in o:
                k = np.clip((t - ini) / (fim - ini), 0, 1)
                k = float({'sempre': 1, 'sai': 1 - k, 'chega': k}[o['a_vontade']])
                rot, quadril = m.a_vontade(rot, quadril, k * k * (3 - 2 * k), o.get('maos', 0.3))
            q.append((rot, quadril))
        extras = {k: o[k] for k in ('repete', 'contato', 'alto') if k in o}
        if o.get('anda'):
            extras['velocidade'] = round(float(o['anda'] if o['anda'] is not True else b.velocidade(clipe)) * (fim - ini) / dura, 3)
        saida[id_] = (dura, q, extras)
    for id_, g in GESTOS.items():
        if so and id_ not in so:
            continue
        n = max(2, round(g.dura * FPS) + 1)
        q = [m.quadro(g, t) for t in np.linspace(0, g.dura, n)]
        if g.repete:
            q[-1] = q[0]
        extras = {k: v for k, v in (('repete', g.repete), ('contato', g.contato), ('alto', g.alto)) if v}
        saida[id_] = (g.dura, q, extras)
    exportar(alvo, saida, os.path.join(PASTA, 'animacoes.glb'))


def exportar(alvo, saida, caminho):
    nos = [{'name': n, 'translation': alvo.local[k].round(6).tolist(), 'rotation': alvo.locais(alvo.r0)[k].round(6).tolist()} for k, n in enumerate(alvo.ossos)]
    for k, p in enumerate(alvo.pai):
        if p >= 0:
            nos[p].setdefault('children', []).append(k)
    j = {'asset': {'version': '2.0', 'generator': 'arte/scripts/animacoes.py'}, 'scene': 0,
         'scenes': [{'nodes': [k for k, p in enumerate(alvo.pai) if p < 0]}], 'nodes': nos, 'animations': []}
    blocos = []

    def acessor(x, tipo, **mais):
        blocos.append((x, tipo, mais))
        return len(blocos) - 1

    for id_, (dura, quadros, extras) in saida.items():
        t = np.linspace(0, dura, len(quadros)).astype(np.float32)
        ent = acessor(t, 'SCALAR', min=[float(t[0])], max=[float(t[-1])])
        L = np.array([alvo.locais(r) for r, _ in quadros])
        for k in range(1, len(L)):  # mesma folha do quatérnio: interpolação sem volta
            L[k] *= np.where(np.sum(L[k] * L[k - 1], -1, keepdims=True) < 0, -1, 1)
        canais, amostras = [], []
        for k, n in enumerate(alvo.ossos):
            if n == 'Root' or (extras.get('alto') and not n.startswith(ALTO)):
                continue
            x = np.round(qnorm(L[:, k]) * 32767).astype(np.int16)
            amostras.append({'input': ent, 'output': acessor(x, 'VEC4', normalized=True), 'interpolation': 'LINEAR'})
            canais.append({'sampler': len(amostras) - 1, 'target': {'node': k, 'path': 'rotation'}})
        if not extras.get('alto'):
            k = alvo.i['pelvis']
            p = alvo.pai[k]
            q = np.array([qrot(qinv(alvo.r0[p]), h - alvo.p0[p]) for _, h in quadros]).astype(np.float32)
            amostras.append({'input': ent, 'output': acessor(q, 'VEC3'), 'interpolation': 'LINEAR'})
            canais.append({'sampler': len(amostras) - 1, 'target': {'node': k, 'path': 'translation'}})
        j['animations'].append({'name': id_, 'channels': canais, 'samplers': amostras, 'extras': extras})
    escrever(caminho, j, blocos)
    print(f'{len(saida)} animações, {os.path.getsize(caminho) / 1024:.0f} KB')
    for k, (d, q, e) in saida.items():
        print(f'  {k:18} {d:5.2f} s {e}')


if __name__ == '__main__':
    main()
