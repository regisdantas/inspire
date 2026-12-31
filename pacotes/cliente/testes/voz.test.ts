import { describe, expect, it } from 'vitest';
import type { VozSintetica } from '@inspire/contratos';
import { dividirTexto, escolherVoz, estimarFala, ritmoDe, VozSilenciosa } from '../src/index.ts';

const helena: VozSintetica = {
  genero: 'feminina',
  preferidas: ['Francisca'],
  ritmo: 1,
  filtro: 'nenhum',
};
const tome: VozSintetica = {
  genero: 'masculina',
  preferidas: ['Antonio'],
  ritmo: 0.95,
  filtro: 'nenhum',
};
const edge = [
  { name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Thalita Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Raquel Online (Natural) - Portuguese (Portugal)', lang: 'pt-PT' },
  { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
];

describe('escolha da voz', () => {
  it('usa a preferida no Edge', () => {
    expect(escolherVoz(edge, helena)?.name).toContain('Francisca');
    expect(escolherVoz(edge, tome)?.name).toContain('Antonio');
  });
  it('sem a preferida, a melhor do mesmo gênero; sem nenhuma, qualquer brasileira', () => {
    const windows = [
      { name: 'Microsoft Maria - Portuguese (Brazil)', lang: 'pt-BR' },
      { name: 'Microsoft Daniel - Portuguese (Brazil)', lang: 'pt-BR' },
    ];
    expect(escolherVoz(windows, helena)?.name).toContain('Maria');
    expect(escolherVoz(windows, tome)?.name).toContain('Daniel');
    const chrome = [{ name: 'Google português do Brasil', lang: 'pt-BR' }];
    expect(escolherVoz(chrome, tome)?.name).toContain('Google');
    expect(escolherVoz([edge[4]!], tome)).toBeNull();
  });
});

describe('trechos e tempo', () => {
  it('nenhum trecho passa de 12 s, nada se perde e o corte prefere a pontuação', () => {
    const texto =
      'Vazou de novo atrás da pia. Eu pus um pano, mas o pano já estava encharcado, e a tábua de baixo inchou. ' +
      'Amanhã isso é problema de quem comprou a casa, não meu, e nem seu, se é que você ainda conta como alguém daqui.';
    for (const ritmo of [0.7, 1, 2]) {
      const trechos = dividirTexto(texto, ritmo);
      for (const t of trechos) expect(estimarFala(t, ritmo)).toBeLessThanOrEqual(12_000);
      expect(trechos.join(' ')).toBe(texto);
    }
    expect(dividirTexto(texto, 1)[0]).toMatch(/[.,]$/);
    expect(dividirTexto('a'.repeat(400), 1).join('')).toHaveLength(400);
  });
  it('o pensamento é mais lento que a fala', () => {
    expect(ritmoDe(helena, 'pensamento', 2)).toBeCloseTo(1.8);
    expect(ritmoDe(helena, 'fala', 2)).toBe(2);
  });
  it('a legenda recebe um trecho por vez, na ordem, e nenhum cobre a cena', async () => {
    const voz = new VozSilenciosa();
    voz.aceleracao = 1000;
    const longo =
      'Helena, é o pai. Não precisa ligar de volta, não. É que eu acendi a luz grande hoje. ' +
      'O Tomé tá lá fora, cabeça-dura. Dez anos que eu não acendia, você precisava ver. ' +
      'Lembrei de você pequena, contando o tempo entre um clarão e outro.';
    const trechos: string[] = [];
    const pedido = { voz: tome, modo: 'fala' as const, aoTrecho: (t: string) => trechos.push(t) };
    await voz.falar({ ...pedido, texto: longo });
    expect(trechos.length).toBeGreaterThan(1);
    expect(trechos.join(' ')).toBe(longo);
    for (const t of trechos) expect(t.length).toBeLessThanOrEqual(171);
    trechos.length = 0;
    await voz.falar({ ...pedido, texto: 'Tem café.' });
    expect(trechos).toEqual(['Tem café.']);
  });
});
