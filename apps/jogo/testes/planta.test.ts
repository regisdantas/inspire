import { describe, expect, it } from 'vitest';
import { CLIPES, POSTURAS } from '../src/cena/gestos.ts';
import { MODELOS_CONHECIDOS } from '../src/cena/objetos.ts';
import { mapa, planta } from './cenario.ts';

const usados = (chave: string) => {
  const achados = new Set<string>();
  const andar = (x: unknown): void => {
    if (Array.isArray(x)) x.forEach(andar);
    else if (x && typeof x === 'object') {
      for (const [k, v] of Object.entries(x)) {
        if (k === chave && typeof v === 'string') achados.add(v);
        else andar(v);
      }
    }
  };
  andar(mapa);
  return [...achados];
};

describe('o jogo sabe encenar tudo o que o mapa pede', () => {
  it('todo modelo de objeto tem forma', () => {
    const faltam = usados('modelo').filter(
      (m) => m.startsWith('objetos/') && !MODELOS_CONHECIDOS.includes(m),
    );
    expect(faltam).toEqual([]);
  });
  it('toda animação tem clipe', () => {
    expect(usados('animacao').filter((a) => !CLIPES[a])).toEqual([]);
  });
  it('toda postura tem pose', () => {
    expect(
      ['em_pe', 'sentada', 'agachada', 'encostada', 'de_costas'].filter((p) => !POSTURAS[p]),
    ).toEqual([]);
  });
  it('todo conjunto do mapa está na planta', () => {
    expect(mapa.lugares.filter((l) => !(l.conjunto in planta.conjuntos)).map((l) => l.id)).toEqual(
      [],
    );
  });
});
