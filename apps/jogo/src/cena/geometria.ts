import type { Vetor3 } from '@inspire/contratos';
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
