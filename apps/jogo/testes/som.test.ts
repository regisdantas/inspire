import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  arquivoDoMapa,
  camadasDaTrilha,
  CAMADAS_DA_TRILHA,
  LUGARES,
  misturar,
  somDaMudanca,
  todosOsSons,
} from '../src/som/receitas.ts';
import { mapa } from './cenario.ts';

const SONS = fileURLToPath(new URL('../../../arte/exportados/sons/', import.meta.url));
const existe = (nome: string) => existsSync(join(SONS, `${nome}.ogg`));
const periodos = JSON.parse(readFileSync(join(SONS, 'lacos.json'), 'utf8')) as Record<
  string,
  number
>;
const clima = { chuva: 0, vento: 1, mar: 1, trovoada: false, luz: 'tarde' } as const;
const temporal = { chuva: 5, vento: 5, mar: 5, trovoada: true, luz: 'noite' } as const;

describe('o jogo tem som para tudo o que o mapa pede', () => {
  it('todo lugar tem ambiente', () => {
    const sem = mapa.lugares.filter((l) => !Object.keys(misturar(l.som, clima)).length);
    expect(sem.map((l) => l.id)).toEqual([]);
  });
  it('todo som do mapa tem arquivo', () => {
    expect(mapa.sons.map((s) => arquivoDoMapa(s.id)).filter((n) => !existe(n))).toEqual([]);
  });
  it('toda receita aponta para um arquivo que existe', () => {
    expect(todosOsSons().filter((n) => !existe(n))).toEqual([]);
  });
  it('todo laço tem o tamanho exato anotado', () => {
    const lacos = todosOsSons().filter((n) => /^(lacos|trilha)\//.test(n));
    expect(lacos.filter((n) => !(periodos[n]! > 5))).toEqual([]);
  });
});

describe('o lugar muda com o tempo', () => {
  it('a chuva só soa quando chove, e no telhado quando há teto', () => {
    expect(misturar('cozinha', clima)).not.toHaveProperty('lacos/chuva_no_telhado');
    expect(misturar('cozinha', temporal)['lacos/chuva_no_telhado']).toBeGreaterThan(0.9);
    expect(misturar('pier', temporal)['lacos/chuva_fora']).toBeGreaterThan(0.9);
  });
  it('dentro de casa o mar é longe; no píer, é perto', () => {
    expect(misturar('cozinha', temporal)).not.toHaveProperty('lacos/mar_bravo');
    expect(misturar('pier', temporal)['lacos/mar_bravo']!).toBeGreaterThan(
      misturar('pier', temporal)['lacos/mar_perto']!,
    );
  });
  it('nenhum lugar empilha laços a ponto de virar chiado', () => {
    for (const l of Object.keys(LUGARES)) {
      const soma = Object.values(misturar(l, temporal)).reduce((a, b) => a + b, 0);
      expect(soma, l).toBeLessThan(5);
    }
  });
});

describe('a trilha cresce com a tensão', () => {
  it('cada nível soa mais cheio que o anterior', () => {
    const cheios = [0, 1, 2, 3, 4, 5].map((t) => camadasDaTrilha(t, 0).reduce((a, b) => a + b, 0));
    expect(cheios).toEqual([...cheios].sort((a, b) => a - b));
    expect(new Set(cheios).size).toBe(6);
  });
  it('as camadas de pulso e tensão só entram nas cenas tensas', () => {
    expect(camadasDaTrilha(2, 0).slice(3)).toEqual([0, 0]);
    expect(camadasDaTrilha(5, 0)[4]).toBe(1);
  });
  it('em cena calma há silêncio; em cena tensa, nunca', () => {
    const muda = (t: number) =>
      [0, 1, 2, 3].some((v) => camadasDaTrilha(t, v).every((g) => g === 0));
    expect(muda(1)).toBe(true);
    expect(muda(4)).toBe(false);
  });
  it('são cinco camadas do mesmo tamanho', () => {
    expect(new Set(CAMADAS_DA_TRILHA.map((n) => periodos[n])).size).toBe(1);
  });
});

describe('objetos fazem barulho ao mudar', () => {
  it('quebrar soa uma vez; continuar quebrado, não', () => {
    const modelo = 'objetos/xicaras_quebradas';
    expect(somDaMudanca({ modelo, virou: true, acendeu: false })).toBe('objetos/louca_quebrando');
    expect(somDaMudanca({ modelo, virou: false, acendeu: false })).toBeNull();
  });
  it('acender o lampião risca um fósforo; apagar, não', () => {
    const modelo = 'objetos/lampiao';
    expect(somDaMudanca({ modelo, virou: false, acendeu: true })).toBe('objetos/fosforo');
    expect(somDaMudanca({ modelo, virou: false, acendeu: false })).toBeNull();
  });
});
