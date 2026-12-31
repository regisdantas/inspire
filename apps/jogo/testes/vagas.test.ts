import type { Vetor3 } from '@inspire/contratos';
import { describe, expect, it } from 'vitest';
import { colisoesDe } from '../src/cena/planta.ts';
import { vagaAoLado } from '../src/cena/vagas.ts';
import { mapa, planta } from './cenario.ts';

const pontos = mapa.lugares.flatMap((l) => l.pontos.map((p) => [l.id, p.id, l, p] as const));
const distancia = (a: Vetor3, b: Vetor3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('duas pessoas no mesmo ponto', () => {
  it('sem ninguém por perto, o ponto é o do mapa', () => {
    const [, , l, p] = pontos[0]!;
    const obstaculos = colisoesDe(planta, l.conjunto);
    expect(vagaAoLado(p.posicao, 0, [], obstaculos, l.limites)).toBe(p.posicao);
  });

  it.each(pontos)(
    '%s · %s: quem chega depois fica ao lado, sem atravessar nada',
    (_l, _p, l, p) => {
      const obstaculos = colisoesDe(planta, l.conjunto);
      const vaga = vagaAoLado(
        p.posicao,
        (p.rotacao * Math.PI) / 180,
        [p.posicao],
        obstaculos,
        l.limites,
      );
      expect(distancia(vaga, p.posicao)).toBeGreaterThan(0.6);
      expect(distancia(vaga, p.posicao)).toBeLessThan(1.3);
      const dentro = obstaculos.filter(
        (o) =>
          o.max[1] > vaga[1] + 0.15 &&
          o.min[1] < vaga[1] + 1.6 &&
          vaga[0] > o.min[0] &&
          vaga[0] < o.max[0] &&
          vaga[2] > o.min[2] &&
          vaga[2] < o.max[2],
      );
      expect(dentro.map((o) => (o as { id?: string }).id)).toEqual([]);
    },
  );

  it('três no mesmo ponto não se tocam', () => {
    const l = mapa.lugares.find((x) => x.id === 'varanda')!;
    const p = l.pontos[0]!;
    const obstaculos = colisoesDe(planta, l.conjunto);
    const gente: Vetor3[] = [];
    for (let i = 0; i < 3; i++) gente.push(vagaAoLado(p.posicao, 0, gente, obstaculos, l.limites));
    for (const [i, a] of gente.entries())
      for (const b of gente.slice(i + 1)) expect(distancia(a, b)).toBeGreaterThan(0.6);
  });
});
