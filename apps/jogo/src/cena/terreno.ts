import type { BufferGeometry } from 'three';
import { BufferAttribute, Color, Mesh } from 'three';
import { cortes, grade, suave } from './geometria.ts';
import { tinta } from './materiais.ts';

const mistura = (a: number, b: number, t: number) => a + (b - a) * t;
const onda = (x: number, z: number) =>
  Math.sin(x * 0.21 + z * 0.13) * 0.5 +
  Math.sin(x * 0.47 - z * 0.31 + 2) * 0.28 +
  Math.sin(x * 1.1 + z * 0.9 + 5) * 0.12;

/** Altura do chão: planalto da casa, crista até o farol, rampa do cais e falésia. */
export function altura(x: number, z: number): number {
  const crista = 8 + 4 * suave(18, 50, x);
  const ponta = 9 * Math.exp(-(((x - 60) / 10) ** 2));
  const borda = 12.5 + ponta + onda(x, 0) * 2;
  const queda = suave(borda, borda + 7, z);
  const falesia = mistura(crista, -4, queda);
  const descida = mistura(8, 1.5, suave(9, 37, z));
  const praia = mistura(descida, -4, suave(46, 53, z));
  const aEsquerda = 1 - suave(-13, 3, x);
  let h = mistura(falesia, praia, aEsquerda);
  // Morros atrás da vila fecham o horizonte.
  h += 9 * suave(-34, -80, z) + 6 * suave(-40, -75, x);
  h += onda(x, z) * 0.45 * (1 - queda * 0.5);
  // Chão plano debaixo do que foi construído.
  const plano = (x0: number, x1: number, z0: number, z1: number, y: number, folga: number) => {
    const fora = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
    h = mistura(y, h, suave(0, folga, fora));
  };
  plano(-7, 7, -3, 7.6, 7.84, 5);
  plano(8, 26, -20, -10, 7.95, 5);
  plano(-31, -18, 39, 46.6, 1.4, 3);
  const r = Math.hypot(x - 60, z - 10);
  h = mistura(11.88, h, suave(5, 10, r));
  return h;
}

const GRAMA = new Color('#66734a');
const MATO = new Color('#4d5d42');
const TERRA = new Color('#7d6a4d');
const ROCHA = new Color('#5f6260');
const AREIA = new Color('#8f8368');

/** O que fica bem abaixo d'água ninguém vê. */
function descartarFundo(g: BufferGeometry, p: BufferAttribute): void {
  const i = g.index!;
  const fica: number[] = [];
  for (let t = 0; t < i.count; t += 3) {
    const [a, b, c] = [i.getX(t), i.getX(t + 1), i.getX(t + 2)];
    if (Math.max(p.getY(a), p.getY(b), p.getY(c)) > -2.6) fica.push(a, b, c);
  }
  g.setIndex(fica);
}

export function criarTerreno(): Mesh {
  const g = grade(cortes(-110, 150, -36, 74, 1.2, 5), cortes(-115, 75, -32, 50, 1.2, 5));
  const p = g.getAttribute('position') as BufferAttribute;
  const cores = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const y = altura(x, z);
    p.setY(i, y);
    const inclinacao = Math.hypot(altura(x + 0.6, z) - y, altura(x, z + 0.6) - y) / 0.6;
    c.copy(GRAMA).lerp(MATO, 0.5 + onda(x * 0.6, z * 0.6) * 0.6);
    c.lerp(TERRA, trilha(x, z));
    c.lerp(ROCHA, suave(0.7, 1.5, inclinacao));
    c.lerp(AREIA, suave(2.1, 0.9, y));
    c.toArray(cores, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(cores, 3));
  g.computeVertexNormals();
  descartarFundo(g, p);
  const m = new Mesh(
    g as BufferGeometry,
    tinta('#ffffff', { material: 'terra', corDeVertice: true }),
  );
  m.receiveShadow = true;
  m.name = 'terreno';
  return m;
}

/** Trilhas de terra batida: casa ao cais, casa ao farol, estrada atrás. */
export function trilha(x: number, z: number): number {
  const perto = (pontos: [number, number][], largura: number) => {
    let d = Infinity;
    for (let i = 0; i < pontos.length - 1; i++) {
      const [ax, az] = pontos[i]!;
      const [bx, bz] = pontos[i + 1]!;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2),
        ),
      );
      d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    }
    return 1 - suave(largura * 0.6, largura * 1.5, d);
  };
  return Math.max(
    perto(
      [
        [0, 7.5],
        [-6, 14],
        [-14, 24],
        [-19, 34],
        [-21.5, 41],
      ],
      1.1,
    ),
    perto(
      [
        [5, 8],
        [18, 8.5],
        [36, 5],
        [50, 8],
        [57, 10],
      ],
      0.9,
    ),
    perto(
      [
        [-60, -13],
        [-10, -15],
        [12, -14],
        [24, -18.5],
        [50, -30],
        [90, -36],
      ],
      2.4,
    ),
  );
}
