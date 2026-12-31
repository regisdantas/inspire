import type { Vetor3 } from '@inspire/contratos';
import { describe, expect, it } from 'vitest';
import { caminhar } from '../src/cena/caminho.ts';
import { colisoesDe, type Caixa } from '../src/cena/planta.ts';
import { lugar, planta } from './cenario.ts';

const area = (id: string): Caixa => ({
  min: lugar(id).limites.minimo,
  max: lugar(id).limites.maximo,
});
const ponto = (l: string, p: string) => lugar(l).pontos.find((x) => x.id === p)!.posicao;
const casa = {
  areas: ['cozinha', 'varanda', 'quarto_anselmo'].map(area),
  obstaculos: colisoesDe(planta, 'casa'),
};

/** Passa por dentro de alguma parede ou móvel mais alto que o joelho? */
function atravessa(de: Vetor3, pontos: Vetor3[], piso: typeof casa, folga = 0.05): boolean {
  let a = de;
  for (const b of pontos) {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let t = 0; t <= d; t += 0.05) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * t) / (d || 1), a[2] + ((b[2] - a[2]) * t) / (d || 1)];
      const dentro = piso.obstaculos.some(
        (o) =>
          o.max[1] > de[1] + 0.25 &&
          o.min[1] < de[1] + 1.7 &&
          x > o.min[0] - folga &&
          x < o.max[0] + folga &&
          z > o.min[2] - folga &&
          z < o.max[2] + folga,
      );
      if (dentro) return true;
    }
    a = b;
  }
  return false;
}

describe('caminhos a pé', () => {
  it.each([
    ['porta_da_rua', 'pia'],
    ['corredor', 'janela'],
    ['pia', 'lado_da_mesa'],
    ['janela', 'porta_da_rua'],
  ])('na cozinha, de %s até %s sem atravessar a mesa', (a, b) => {
    const [de, para] = [ponto('cozinha', a), ponto('cozinha', b)];
    const c = caminhar(de, para, casa);
    expect(c.at(-1)).toEqual(para);
    expect(atravessa(de, c, casa)).toBe(false);
  });

  it('passa pela porta, e não pela parede, para sair à varanda e para entrar no quarto', () => {
    for (const [a, b] of [
      [ponto('cozinha', 'pia'), ponto('varanda', 'grade')],
      [ponto('cozinha', 'corredor'), ponto('quarto_anselmo', 'escrivaninha')],
    ] as const) {
      const c = caminhar(a, b, casa);
      expect(c.length).toBeGreaterThan(1);
      expect(atravessa(a, c, casa)).toBe(false);
    }
  });

  it('já estar lá é um caminho de um ponto só', () => {
    const p = ponto('cozinha', 'mesa');
    expect(caminhar(p, p, casa)).toEqual([p]);
  });
});
