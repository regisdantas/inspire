import { describe, expect, it } from 'vitest';
import type { ItemMente } from '@inspire/contratos';
import { novoItem } from '../../src/motor/efeitos.ts';
import { clonar, criarEstadoInicial } from '../../src/motor/estado.ts';
import {
  aplicarReflexao,
  curtas,
  diferencaDeItens,
  guardarCurtas,
  pontuar,
  recuperar,
  reforcar,
  renovar,
  traumasAcionados,
} from '../../src/motor/memoria.ts';
import { criarSorteio } from '../../src/motor/sorteio.ts';
import { mare, temperamentoDe } from '../apoio/mapa.ts';

const s = criarSorteio('memoria');
const item = (p: Partial<ItemMente> = {}) =>
  novoItem(s, 1, { especie: 'longa', origem: 'fato', texto: 'algo', importancia: 1, ...p });

describe('memória curta', () => {
  it('guarda no máximo 20 itens e esquece depois de 12 ticks', () => {
    let itens: ItemMente[] = [];
    for (let t = 1; t <= 30; t++) {
      itens = guardarCurtas(itens, [{ origem: 'fala', texto: `fala ${t}` }], t, s);
    }
    expect(curtas(itens)).toHaveLength(12);
    itens = guardarCurtas(
      [],
      Array.from({ length: 25 }, (_, i) => ({ origem: 'fala', texto: `${i}` })),
      1,
      s,
    );
    expect(curtas(itens)).toHaveLength(20);
    expect(itens[0]!.texto).toBe('5');
  });

  it('lembrar renova o prazo sem mudar o item no lugar', () => {
    const [velho] = guardarCurtas([], [{ origem: 'fala', texto: 'a' }], 1, s);
    const [novo] = renovar([velho!], [velho!.id], 10, s);
    expect(velho!.expira_no_tick).toBe(13);
    expect(novo).toMatchObject({ expira_no_tick: 22, substitui_id: velho!.id, versao: 2 });
    expect(novo!.id).not.toBe(velho!.id);
  });
});

describe('recuperação', () => {
  it('pontua 0,6 semelhança + 0,2 importância + 0,2 recência', () => {
    expect(pontuar(item({ importancia: 3, lembrada_no_tick: 10 }), 1, 10)).toBeCloseTo(1);
    expect(pontuar(item({ importancia: 1, lembrada_no_tick: 10 }), 0.5, 10)).toBeCloseTo(0.5);
    expect(pontuar(item({ importancia: 2, lembrada_no_tick: 0 }), 0, 12)).toBeCloseTo(0.2);
  });

  it('traz até 6 memórias, 4 conhecimentos e 4 crenças, e o trauma acionado sempre entra', () => {
    const itens = (['longa', 'conhecimento', 'crenca'] as const).flatMap((especie) =>
      Array.from({ length: 9 }, () => item({ especie, importancia: 3 })),
    );
    const trauma = item({ trauma: { gatilhos: ['mala'], instinto: 'fugir' } });
    const semelhancas = new Map(itens.map((i) => [i.id, 0.9]));
    const r = recuperar([...itens, trauma], semelhancas, 1, [trauma.id]);
    expect([r.memorias.length, r.conhecimentos.length, r.crencas.length]).toEqual([6, 4, 4]);
    expect(r.memorias[0]!.id).toBe(trauma.id);
  });
});

describe('trauma', () => {
  const nada = { sons: [], textos: [], objetos: [], marcadores_novos: [], lugar: 'cozinha' };
  const helena = criarEstadoInicial(mare, temperamentoDe('cautelosa'), s).itens.helena!;

  it('o celular vibrando aciona o trauma de Helena, e ele descansa depois', () => {
    expect(traumasAcionados(helena, nada, 5)).toEqual([]);
    const [t] = traumasAcionados(helena, { ...nada, sons: ['celular_vibrando'] }, 5);
    expect(t!.chave).toBe('noite_da_ligacao');
    const lembrado = { ...t!, lembrada_no_tick: 5 };
    const de_novo = (tick: number) =>
      traumasAcionados([lembrado], { ...nada, sons: ['celular_vibrando'] }, tick).length;
    expect([de_novo(7), de_novo(11)]).toEqual([0, 1]);
  });

  it('aceita objeto com estado e palavra solta sem acento', () => {
    const i = [
      item({
        lembrada_no_tick: 0,
        trauma: { gatilhos: ['objeto:mala:no_chao'], instinto: 'fugir' },
      }),
      item({ lembrada_no_tick: 0, trauma: { gatilhos: ['Maré'], instinto: 'fugir' } }),
    ];
    expect(traumasAcionados(i, { ...nada, objetos: ['mala:no_chao'] }, 1)).toEqual([i[0]]);
    expect(traumasAcionados(i, { ...nada, objetos: ['mala:guardada'] }, 1)).toEqual([]);
    expect(traumasAcionados(i, { ...nada, textos: ['a mare subiu'] }, 1)).toEqual([i[1]]);
  });
});

describe('reflexão', () => {
  const crenca = item({ especie: 'crenca', chave: 'culpa', texto: 'antes' });
  const saber = item({ especie: 'conhecimento', chave: 'no', texto: 'o nó' });
  const op = { motivo: 'ouvi a mensagem', evidencias: ['x'] };

  it('reescreve fechando a versão antiga e criando outra', () => {
    const r = aplicarReflexao(
      [crenca],
      [{ ...op, tipo: 'reescrever', itens: [crenca.id], texto: 'depois' }],
      9,
      s,
    );
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({
      texto: 'depois',
      substitui_id: crenca.id,
      versao: 2,
      chave: null,
    });
  });

  it('não remove conhecimento com chave, e reescrever preserva a chave', () => {
    const r = aplicarReflexao(
      [saber],
      [{ ...op, tipo: 'remover', itens: [saber.id], texto: null }],
      9,
      s,
    );
    expect(r.recusadas[0]!.porque).toContain('chave');
    expect(r.itens).toEqual([saber]);
    const q = aplicarReflexao(
      [saber],
      [{ ...op, tipo: 'reescrever', itens: [saber.id], texto: 'o nó do pai' }],
      9,
      s,
    );
    expect(q.itens[0]!.chave).toBe('no');
  });

  it('aceita até 3 operações e exige motivo, evidência e item existente', () => {
    const itens = Array.from({ length: 5 }, () => item());
    const remover = (id: string, extra = {}) => ({
      ...op,
      tipo: 'remover' as const,
      itens: [id],
      texto: null,
      ...extra,
    });
    const r = aplicarReflexao(
      itens,
      itens.map((i) => remover(i.id)),
      9,
      s,
    );
    expect(r.aplicadas).toHaveLength(3);
    expect(r.itens).toHaveLength(2);
    const ruins = [
      remover('nada'),
      remover(itens[0]!.id, { motivo: ' ' }),
      remover(itens[0]!.id, { evidencias: [] }),
    ];
    expect(aplicarReflexao(itens, ruins, 9, s).aplicadas).toHaveLength(0);
  });
});

it('a diferença entre estados diz o que criar e o que encerrar', () => {
  const antes = criarEstadoInicial(mare, temperamentoDe('cautelosa'), s);
  const depois = clonar(antes);
  const alvo = antes.itens.helena![0]!;
  depois.itens.helena = reforcar(depois.itens.helena!, alvo.id, 3, s);
  const d = diferencaDeItens(antes, depois);
  expect(d.encerrados).toEqual([{ personagem: 'helena', id: alvo.id }]);
  expect(d.criados).toHaveLength(1);
  expect(d.criados[0]!.item.substitui_id).toBe(alvo.id);
});
