"""Leitura e escrita de GLB em numpy: o bastante para esqueletos e animações."""
import json
import struct

import numpy as np

TIPOS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
LARGURA = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


# ---------------------------------------------------------------- quatérnios (x, y, z, w)


def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(np.asarray(a, float), -1, 0)
    bx, by, bz, bw = np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw,
                     aw * bw - ax * bx - ay * by - az * bz], -1)


def qinv(q):
    return np.asarray(q) * [-1, -1, -1, 1]


def qrot(q, v):
    q, v = np.asarray(q, float), np.asarray(v, float)
    t = 2 * np.cross(q[..., :3], v)
    return v + q[..., 3:] * t + np.cross(q[..., :3], t)


def qnorm(q):
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def qeixo(eixo, angulo):
    eixo = np.asarray(eixo, float) / np.linalg.norm(eixo)
    return np.append(eixo * np.sin(angulo / 2), np.cos(angulo / 2))


def qeuler(x, y, z):
    """Graus, na ordem Y, X, Z: primeiro vira, depois inclina."""
    x, y, z = np.radians([x, y, z])
    return qmul(qmul(qeixo([0, 1, 0], y), qeixo([1, 0, 0], x)), qeixo([0, 0, 1], z))


def slerp(a, b, t):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = np.sum(a * b, -1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.clip(np.abs(d), 0, 1)
    o = np.arccos(d)
    s = np.sin(o)
    perto = s < 1e-5
    s = np.where(perto, 1, s)
    return qnorm(np.where(perto, a + (b - a) * t, a * np.sin((1 - t) * o) / s + b * np.sin(t * o) / s))


def qmatriz(m):
    """Matriz de rotação (colunas = eixos) para quatérnio."""
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
        q = [0, 0, 0, 0]
        q[i], q[j], q[k], q[3] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s, (m[k, j] - m[j, k]) / s
    return qnorm(np.array(q))


# ---------------------------------------------------------------- arquivo


class Glb:
    def __init__(self, caminho):
        b = open(caminho, 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        self.j = json.loads(b[20:20 + n])
        self.bin = b[20 + n + 8:]
        nos = self.j['nodes']
        self.nomes = [x.get('name', str(i)) for i, x in enumerate(nos)]
        self.ind = {n: i for i, n in enumerate(self.nomes)}
        self.pai = [-1] * len(nos)
        for i, x in enumerate(nos):
            for f in x.get('children', []):
                self.pai[f] = i
        self.t0 = np.array([x.get('translation', [0, 0, 0]) for x in nos], float)
        self.r0 = np.array([x.get('rotation', [0, 0, 0, 1]) for x in nos], float)
        self.ordem = []
        ver = [i for i in range(len(nos)) if self.pai[i] < 0]
        while ver:
            i = ver.pop(0)
            self.ordem.append(i)
            ver += nos[i].get('children', [])
        self.clipes = {a['name']: a for a in self.j.get('animations', [])}
        self._cache = {}

    def acessor(self, i):
        if i not in self._cache:
            a = self.j['accessors'][i]
            v = self.j['bufferViews'][a['bufferView']]
            d = TIPOS[a['componentType']]
            k = LARGURA[a['type']]
            ini = v.get('byteOffset', 0) + a.get('byteOffset', 0)
            x = np.frombuffer(self.bin, d, a['count'] * k, ini).reshape(-1, k).astype(float)
            if a.get('normalized'):
                x = np.maximum(x / np.iinfo(d).max, -1)
            self._cache[i] = x
        return self._cache[i]

    def duracao(self, clipe):
        a = self.clipes[clipe]
        return max(self.acessor(s['input']).max() for s in a['samplers'])

    def locais(self, clipe, t):
        """Translações e rotações locais de todos os nós no instante t."""
        T, R = self.t0.copy(), self.r0.copy()
        a = self.clipes[clipe]
        for c in a['channels']:
            alvo, s = c['target'], a['samplers'][c['sampler']]
            if alvo['path'] == 'scale':
                continue
            tempos, x = self.acessor(s['input'])[:, 0], self.acessor(s['output'])
            if s.get('interpolation') == 'CUBICSPLINE':
                x = x.reshape(len(tempos), 3, -1)[:, 1]
            i = int(np.clip(np.searchsorted(tempos, t, 'right') - 1, 0, len(tempos) - 1))
            k = min(i + 1, len(tempos) - 1)
            f = 0 if k == i or s.get('interpolation') == 'STEP' else np.clip((t - tempos[i]) / (tempos[k] - tempos[i]), 0, 1)
            if alvo['path'] == 'rotation':
                R[alvo['node']] = slerp(x[i], x[k], f)
            else:
                T[alvo['node']] = x[i] + (x[k] - x[i]) * f
        return T, R

    def mundo(self, T=None, R=None):
        T, R = self.t0 if T is None else T, self.r0 if R is None else R
        P, Q = np.zeros_like(T), np.zeros_like(R)
        for i in self.ordem:
            p = self.pai[i]
            if p < 0:
                P[i], Q[i] = T[i], R[i]
            else:
                P[i], Q[i] = P[p] + qrot(Q[p], T[i]), qmul(Q[p], R[i])
        return P, Q


def escrever(caminho, j, blocos):
    """`blocos`: lista de (array, tipo, extras do acessor). O JSON já cita os acessores pela ordem."""
    b = b''
    j['accessors'], j['bufferViews'] = [], []
    for x, tipo, mais in blocos:
        b += b'\0' * (-len(b) % 4)
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(b), 'byteLength': x.nbytes})
        comp = next(k for k, d in TIPOS.items() if d == x.dtype.type)
        j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': comp, 'count': len(x), 'type': tipo, **mais})
        b += x.tobytes()
    b += b'\0' * (-len(b) % 4)
    j['buffers'] = [{'byteLength': len(b)}]
    t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(caminho, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(t) + 8 + len(b)))
        f.write(struct.pack('<I4s', len(t), b'JSON') + t)
        f.write(struct.pack('<I4s', len(b), b'BIN\0') + b)
