import type { Vetor3 } from '@inspire/contratos';
import { livreAte } from './geometria.ts';
import type { Caixa } from './planta.ts';

/** Mais perto que isto, os corpos se atravessam. */
const ENTRE_PESSOAS = 0.62;
/** Passos possíveis a partir do ponto: para o lado e para a frente, em metros. */
const PASSOS: [lado: number, frente: number][] = [
  [0.75, 0],
  [-0.75, 0],
  [0.65, 0.5],
  [-0.65, 0.5],
  [0.65, -0.5],
  [-0.65, -0.5],
  [0, 0.85],
  [0, -0.85],
  [1.2, 0],
  [-1.2, 0],
];

/** Onde alguém fica se o ponto já tem dono: um passo ao lado, longe de móvel, parede e gente. */
export function vagaAoLado(
  ponto: Vetor3,
  rotacao: number,
  gente: readonly Vetor3[],
  obstaculos: readonly Caixa[],
  limites: { minimo: Vetor3; maximo: Vetor3 },
): Vetor3 {
  const [x, y, z] = ponto;
  const [s, c] = [Math.sin(rotacao), Math.cos(rotacao)];
  const longe = (p: Vetor3) =>
    gente.every((g) => Math.hypot(g[0] - p[0], g[2] - p[2]) >= ENTRE_PESSOAS);
  if (longe(ponto)) return ponto;
  const cabe = (p: Vetor3) =>
    [0, 2].every((i) => p[i]! > limites.minimo[i]! + 0.2 && p[i]! < limites.maximo[i]! - 0.2) &&
    livreAte([x, y + 0.6, z], [p[0], y + 0.6, p[2]], obstaculos) > 0.3 &&
    obstaculos.every(
      (o) =>
        o.max[1] < y + 0.15 ||
        o.min[1] > y + 1.6 ||
        p[0] < o.min[0] - 0.2 ||
        p[0] > o.max[0] + 0.2 ||
        p[2] < o.min[2] - 0.2 ||
        p[2] > o.max[2] + 0.2,
    );
  const opcoes = PASSOS.map(([lado, frente]): Vetor3 => [
    x + c * lado + s * frente,
    y,
    z - s * lado + c * frente,
  ]).filter(longe);
  return opcoes.find(cabe) ?? opcoes[0] ?? ponto;
}
