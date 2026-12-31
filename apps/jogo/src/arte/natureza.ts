import type {
  Object3D} from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
  type MeshToonMaterial,
} from 'three';
import type { Ambiente } from '@inspire/contratos';
import { altura, trilha } from '../cena/terreno.ts';

/** O que cerca os conjuntos: vila, cercas, plantas e pedras. */
export interface Arredores {
  raiz: Object3D;
  acender(luz: Ambiente['luz']): void;
}

interface Lugar {
  x: number;
  z: number;
  /** Graus em volta de Y. */
  giro?: number;
  escala?: number;
  /** Quanto entra no chão, em metros. */
  fundo?: number;
  inclina?: number;
}

/** Sorteio fixo: a mesma moita nasce sempre no mesmo canto. */
function sorteio(semente: number): () => number {
  let a = semente;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VILA: [modelo: string, x: number, z: number, giro: number][] = [
  ['casa_a', -21, -23, 6],
  ['casa_b', -30, -22, -5],
  ['casa_c', -40, -23, 3],
  ['capela', -51, -27, 0],
  ['casa_a', -61, -22, 8],
  ['casa_b', -25, -5, 182],
  ['casa_c', -36, -4, 176],
  ['casa_a', -47, -5, 185],
  ['casa_b', -58, -4, 178],
  ['casa_c', -32, -35, 10],
  ['casa_a', -43, -38, -6],
  ['casa_b', -56, -40, 4],
  ['casa_a', -68, -31, 20],
  ['casa_b', 33, -36, -14],
];
const COQUEIROS: [number, number, number][] = [
  [-11, 15, 40],
  [-15.5, 19.5, 170],
  [-28, 35.5, 300],
  [-32.5, 38, 80],
  [-37, 31, 200],
  [-10.5, -5.5, 120],
  [-13.5, 30, 20],
  [27, -6.5, 250],
  [-44, 33, 10],
  [14.5, -24, 330],
  [-19, -9, 60],
];
/** Onde nasce capim: retângulo e plantas por metro quadrado. */
const CANTEIROS: [x0: number, x1: number, z0: number, z1: number, densidade: number][] = [
  [-17, 3, -9, 15, 1.3],
  [3, 22, -9, 15, 1.3],
  [22, 45, -4, 13, 1],
  [45, 69, -2, 17, 1.2],
  [-31, -6, 15, 39, 0.9],
  [2, 36, -30, -9, 0.9],
];
/** Pegada do que foi construído: nada nasce por baixo. */
const CONSTRUIDO: [x0: number, x1: number, z0: number, z1: number][] = [
  [-6.6, 6.6, -2, 8.2],
  [-31, -18, 39.5, 47.5],
  [11.6, 16.4, -15.2, -12.8],
];
const livre = (x: number, z: number, folga = 0) =>
  !CONSTRUIDO.some(
    ([a, b, c, d]) => x > a - folga && x < b + folga && z > c - folga && z < d + folga,
  ) && Math.hypot(x - 60, z - 10) > 3.6 + folga;
const inclinacao = (x: number, z: number) => {
  const y = altura(x, z);
  return Math.hypot(altura(x + 0.6, z) - y, altura(x, z + 0.6) - y) / 0.6;
};

/** Malha do GLB em metros, sem a escala da compressão: o vento precisa da altura de verdade. */
function emMetros(m: Mesh): BufferGeometry {
  m.updateWorldMatrix(true, false);
  const g = new BufferGeometry();
  const p = new Vector3();
  for (const nome of ['position', 'normal', 'uv', 'color']) {
    const a = m.geometry.getAttribute(nome);
    if (!a) continue;
    const dados = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) {
      for (let k = 0; k < a.itemSize; k++) dados[i * a.itemSize + k] = a.getComponent(i, k);
      if (nome !== 'position' && nome !== 'normal') continue;
      p.fromArray(dados, i * 3);
      if (nome === 'position') p.applyMatrix4(m.matrixWorld);
      else p.transformDirection(m.matrixWorld);
      p.toArray(dados, i * 3);
    }
    g.setAttribute(nome, new BufferAttribute(dados, a.itemSize));
  }
  g.setIndex(m.geometry.index);
  return g;
}

export function criarNatureza(modelos: ReadonlyMap<string, Object3D>): Arredores {
  const raiz = new Group();
  raiz.name = 'arredores';
  const partes = new Map<string, { geometria: BufferGeometry; material: Material }[]>();
  const partesDe = (nome: string) => {
    let p = partes.get(nome);
    if (!p) {
      p = [];
      modelos.get(nome)?.traverse((o) => {
        if (o instanceof Mesh)
          p!.push({ geometria: emMetros(o), material: o.material as Material });
      });
      partes.set(nome, p);
    }
    return p;
  };
  const luzes = new Set<MeshToonMaterial>();
  const [cima, q, tomba, e] = [new Vector3(0, 1, 0), new Quaternion(), new Quaternion(), new Vector3()];
  const lado = new Vector3(0, 0, 1);

  const plantar = (nome: string, onde: Lugar[], sombra: boolean): void => {
    if (!onde.length) return;
    for (const { geometria, material } of partesDe(nome)) {
      const malha = new InstancedMesh(geometria, material, onde.length);
      onde.forEach((l, i) => {
        q.setFromAxisAngle(cima, ((l.giro ?? 0) * Math.PI) / 180);
        if (l.inclina) q.multiply(tomba.setFromAxisAngle(lado, l.inclina));
        e.setScalar(l.escala ?? 1);
        const y = altura(l.x, l.z) - (l.fundo ?? 0);
        malha.setMatrixAt(i, new Matrix4().compose(new Vector3(l.x, y, l.z), q, e));
      });
      const acende = material.name === 'lampada';
      if (acende) luzes.add(material as MeshToonMaterial);
      malha.castShadow = sombra && !acende;
      malha.receiveShadow = !acende;
      malha.computeBoundingSphere();
      malha.name = nome;
      raiz.add(malha);
    }
  };

  for (const nome of new Set(VILA.map(([m]) => m)))
    plantar(
      nome,
      VILA.filter(([m]) => m === nome).map(([, x, z, giro]) => ({ x, z, giro, fundo: -0.15 })),
      false,
    );
  plantar(
    'poste',
    [-56, -42, -28, -14, 3, 36].map((x) => ({ x, z: x < 12 ? -11.6 : -12.4, giro: 90 })),
    false,
  );
  // Cerca do lado de fora da estrada, acompanhando a curva.
  const cerca: Lugar[] = [];
  let [x, z] = [-9, -19.6];
  for (let i = 0; i < 26; i++) {
    const giro = x < 12 ? -2 : x < 26 ? 19 : 25;
    const a = (giro * Math.PI) / 180;
    const [nx, nz] = [x + Math.cos(a) * 2.6, z - Math.sin(a) * 2.6];
    cerca.push({ x, z, giro, inclina: Math.atan2(altura(nx, nz) - altura(x, z), 2.6) });
    [x, z] = [nx, nz];
  }
  plantar('cerca', cerca, true);
  plantar(
    'coqueiro',
    COQUEIROS.map(([cx, cz, giro], i) => ({ x: cx, z: cz, giro, escala: 0.85 + (i % 4) * 0.1 })),
    true,
  );

  const s = sorteio(7);
  const manchas = (px: number, pz: number) =>
    0.5 + 0.5 * Math.sin(px * 0.53 + Math.sin(pz * 0.41) * 2) * Math.sin(pz * 0.61 + px * 0.17);
  CANTEIROS.forEach(([x0, x1, z0, z1, densidade]) => {
    const tufos: Record<string, Lugar[]> = { capim_a: [], capim_b: [], capim_c: [] };
    const n = Math.round((x1 - x0) * (z1 - z0) * densidade);
    for (let i = 0; i < n; i++) {
      const [px, pz] = [x0 + s() * (x1 - x0), z0 + s() * (z1 - z0)];
      const [r1, r2, r3] = [s(), s(), s()];
      const pisado = trilha(px, pz);
      if (!livre(px, pz, 0.25) || pisado > 0.35 || altura(px, pz) < 2 || inclinacao(px, pz) > 0.9)
        continue;
      const m = manchas(px, pz);
      // Capim cresce em moitas; na beira da trilha, só o rasteiro.
      if (r1 > 0.25 + m * 0.9) continue;
      const qual = pisado > 0.04 || m < 0.4 ? 'capim_b' : r2 > 0.86 ? 'capim_c' : 'capim_a';
      tufos[qual]!.push({ x: px, z: pz, giro: r2 * 360, escala: 0.75 + r3 * 0.7, fundo: 0.03 });
    }
    for (const [nome, onde] of Object.entries(tufos)) plantar(nome, onde, false);
  });

  const moitas: Lugar[] = [];
  const pedras: Lugar[] = [];
  const lajedos: Lugar[] = [];
  for (let i = 0; i < 2600; i++) {
    const [px, pz] = [-60 + s() * 145, -34 + s() * 84];
    const [r1, r2] = [s(), s()];
    const y = altura(px, pz);
    const i0 = inclinacao(px, pz);
    if (!livre(px, pz, 1.2) || trilha(px, pz) > 0.02) continue;
    const l = { x: px, z: pz, giro: r1 * 360 };
    if (y > -1.4 && y < 0.9 && px > -8) lajedos.push({ ...l, escala: 1.2 + r2 * 2.6, fundo: 0.2 });
    else if (y > 2 && i0 > 0.75 && r2 > 0.55) pedras.push({ ...l, escala: 0.8 + r1 * 1.8, fundo: 0.15 });
    else if (y > 3 && i0 < 0.5 && r2 > 0.93) moitas.push({ ...l, escala: 0.8 + r1 * 0.8, fundo: 0.1 });
    else if (y > 3 && i0 < 0.5 && r2 < 0.03) pedras.push({ ...l, escala: 0.4 + r1 * 0.7, fundo: 0.08 });
  }
  // Por região: o que está fora da vista não custa nada.
  for (const [a, b] of [
    [-Infinity, -8],
    [-8, 34],
    [34, Infinity],
  ] as const) {
    const daqui = (l: Lugar) => l.x >= a && l.x < b;
    plantar('arbusto', moitas.slice(0, 80).filter(daqui), true);
    plantar('pedra_a', pedras.slice(0, 110).filter(daqui), true);
    plantar('pedra_b', lajedos.slice(0, 90).filter(daqui), true);
  }

  const FORCA: Record<Ambiente['luz'], number> = {
    tarde: 0,
    crepusculo: 1.1,
    noite: 1.5,
    vela: 0.25,
    tempestade: 0.5,
    amanhecer: 0.1,
  };
  return {
    raiz,
    acender: (luz) => {
      for (const m of luzes) m.emissiveIntensity = FORCA[luz];
    },
  };
}
