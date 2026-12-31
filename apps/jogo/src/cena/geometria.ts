import type { Vetor3 } from '@inspire/contratos';
import { BufferAttribute, BufferGeometry } from 'three';
import type { Caixa } from './planta.ts';

/** Distância até a caixa ao longo do raio (direção normalizada), ou null se não toca. */
export function tocar(origem: Vetor3, direcao: Vetor3, c: Caixa): number | null {
  let perto = 0;
  let longe = Infinity;
  for (let i = 0; i < 3; i++) {
    const o = origem[i]!;
    const d = direcao[i]!;
    if (Math.abs(d) < 1e-9) {
      if (o < c.min[i]! || o > c.max[i]!) return null;
      continue;
    }
    const a = (c.min[i]! - o) / d;
    const b = (c.max[i]! - o) / d;
    perto = Math.max(perto, Math.min(a, b));
    longe = Math.min(longe, Math.max(a, b));
    if (perto > longe) return null;
  }
  return perto;
}

/** Quanto do caminho de A a B está livre, em metros. */
export function livreAte(a: Vetor3, b: Vetor3, caixas: readonly Caixa[]): number {
  const d: Vetor3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const total = Math.hypot(...d);
  if (total < 1e-6) return 0;
  const n: Vetor3 = [d[0] / total, d[1] / total, d[2] / total];
  let livre = total;
  for (const c of caixas) {
    const t = tocar(a, n, c);
    if (t !== null) livre = Math.min(livre, t);
  }
  return livre;
}

export const dentroDe = (p: Vetor3, c: Caixa, folga = 0): boolean =>
  p.every((v, i) => v >= c.min[i]! + folga && v <= c.max[i]! - folga);

/** Diferença entre dois ângulos em radianos, pelo caminho mais curto. */
export function voltaCurta(de: number, para: number): number {
  const d = (para - de) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

export const suave = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Cortes de `a` a `b`: passo fino entre `perto0` e `perto1`, largo no resto. */
export function cortes(
  a: number,
  b: number,
  perto0: number,
  perto1: number,
  fino: number,
  largo: number,
): number[] {
  const tramo = (de: number, ate: number, passo: number) => {
    const n = Math.max(1, Math.round((ate - de) / passo));
    return Array.from({ length: n }, (_, i) => de + ((ate - de) * i) / n);
  };
  return [
    ...tramo(a, perto0, largo),
    ...tramo(perto0, perto1, fino),
    ...tramo(perto1, b, largo),
    b,
  ];
}

/** Chão ou água em grade, no plano XZ, com a normal para cima. */
export function grade(xs: number[], zs: number[]): BufferGeometry {
  const p = new Float32Array(xs.length * zs.length * 3);
  const indices: number[] = [];
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      const k = j * xs.length + i;
      p.set([x, 0, z], k * 3);
      if (i && j) {
        const [a, b, c] = [k - xs.length - 1, k - xs.length, k - 1];
        indices.push(a, c, b, b, c, k);
      }
    }),
  );
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setIndex(indices);
  return g;
}
