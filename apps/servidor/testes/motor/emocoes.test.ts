import { describe, expect, it } from 'vitest';
import type { NiveisEmocao } from '@inspire/contratos';
import {
  atualizarEmocoes,
  atualizarEstranhamento,
  atualizarInspiracoes,
  conflitos,
  emocoesEfetivas,
  forcaDaInspiracao,
  rastros,
  type PropostaEmocao,
} from '../../src/motor/emocoes.ts';
import { emocoesZeradas } from '../../src/motor/estado.ts';

const niveis = (p: Partial<NiveisEmocao>): NiveisEmocao => ({ ...emocoesZeradas(), ...p });
const sobe = (emocao: PropostaEmocao['emocao'], n: number): PropostaEmocao => ({
  emocao,
  sentido: 'sobe',
  niveis: n,
  causa: 'teste',
});
const base = {
  normais: emocoesZeradas(),
  rebote: null,
  choque: false,
  ticks_sem_causa: {},
};

describe('limites de emoção', () => {
  it('muda no máximo 1 nível por tick, mesmo se a IA pedir 5', () => {
    const r = atualizarEmocoes({
      ...base,
      atuais: niveis({ medo: 1 }),
      propostas: [sobe('medo', 5)],
    });
    expect(r.emocoes.medo).toBe(2);
    expect(r.mudancas).toEqual([{ emocao: 'medo', de: 1, para: 2, causa: 'teste' }]);
  });

  it('em choque muda no máximo 2', () => {
    const r = atualizarEmocoes({
      ...base,
      choque: true,
      atuais: niveis({ medo: 1 }),
      propostas: [sobe('medo', 5)],
    });
    expect(r.emocoes.medo).toBe(3);
  });

  it('propostas repetidas e rebote não furam o limite', () => {
    const r = atualizarEmocoes({
      ...base,
      atuais: niveis({ culpa: 2 }),
      propostas: [sobe('culpa', 1), sobe('culpa', 1)],
      rebote: { emocao: 'culpa', sentido: 'sobe' },
    });
    expect(r.emocoes.culpa).toBe(3);
  });

  it('muito alta só em choque; insistir no teto não impede de assentar nem de descansar', () => {
    let estado = { emocoes: niveis({ culpa: 3 }), ticks_sem_causa: {} as Record<string, number> };
    const vistos: number[] = [];
    for (let n = 0; n < 9; n++) {
      const r = atualizarEmocoes({
        ...base,
        atuais: estado.emocoes,
        ticks_sem_causa: estado.ticks_sem_causa,
        propostas: [sobe('culpa', 1)],
      });
      estado = r;
      vistos.push(r.emocoes.culpa);
    }
    expect(vistos).toEqual([4, 4, 4, 4, 3, 3, 3, 3, 4]);
    const golpe = atualizarEmocoes({
      ...base,
      choque: true,
      atuais: niveis({ culpa: 4 }),
      propostas: [sobe('culpa', 1)],
    });
    expect(golpe.emocoes.culpa).toBe(5);
    const noDescanso = { ...base, atuais: niveis({ culpa: 3 }), ticks_sem_causa: { culpa: -4 } };
    const propostas = [sobe('culpa', 1)];
    expect(atualizarEmocoes({ ...noDescanso, propostas }).emocoes.culpa).toBe(3);
    expect(atualizarEmocoes({ ...noDescanso, propostas, choque: true }).emocoes.culpa).toBe(4);
  });

  it('no máximo três emoções sobem no mesmo tick, e as mais fortes têm a vez', () => {
    const r = atualizarEmocoes({
      ...base,
      choque: true,
      atuais: niveis({}),
      propostas: [sobe('medo', 1), sobe('culpa', 2), sobe('saudade', 1), sobe('raiva', 2)],
    });
    expect(r.mudancas.map((m) => [m.emocao, m.para]).sort()).toEqual([
      ['culpa', 2],
      ['medo', 1],
      ['raiva', 2],
    ]);
  });

  it('muito alta é um pico: assenta em 2 ticks', () => {
    let estado = { emocoes: niveis({ medo: 5 }), ticks_sem_causa: {} as Record<string, number> };
    const vistos: number[] = [];
    for (let n = 0; n < 6; n++) {
      estado = atualizarEmocoes({
        ...base,
        atuais: estado.emocoes,
        ticks_sem_causa: estado.ticks_sem_causa,
        propostas: [],
      });
      vistos.push(estado.emocoes.medo);
    }
    expect(vistos).toEqual([5, 4, 4, 4, 4, 3]);
  });

  it('nunca passa de muito alta nem desce de ausente', () => {
    const r = atualizarEmocoes({
      ...base,
      atuais: niveis({ medo: 5 }),
      propostas: [sobe('medo', 1), { emocao: 'alegria', sentido: 'desce', niveis: 1, causa: 'x' }],
    });
    expect(r.emocoes.medo).toBe(5);
    expect(r.emocoes.alegria).toBe(0);
  });

  it('sem causa por 4 ticks anda 1 nível em direção ao normal', () => {
    let atuais = niveis({ raiva: 4, medo: 0 });
    let espera: Record<string, number> = {};
    const normais = niveis({ medo: 1 });
    const historia: number[] = [];
    for (let i = 0; i < 8; i++) {
      const r = atualizarEmocoes({
        ...base,
        normais,
        atuais,
        propostas: [],
        ticks_sem_causa: espera,
      });
      atuais = r.emocoes;
      espera = r.ticks_sem_causa;
      historia.push(atuais.raiva);
    }
    expect(historia).toEqual([4, 4, 4, 3, 3, 3, 3, 2]);
    expect(atuais.medo).toBe(1);
  });
});

describe('inspiração', () => {
  const nova = (emocao: PropostaEmocao['emocao'], intensidade: number) => ({
    id: crypto.randomUUID() as string,
    emocao,
    intensidade,
  });

  it('perde um terço por tick e some no terceiro', () => {
    let ativas = atualizarInspiracoes([], [nova('coragem', 5)]);
    const forcas = [forcaDaInspiracao(ativas[0]!)];
    for (let i = 0; i < 3; i++) {
      ativas = atualizarInspiracoes(ativas, []);
      forcas.push(ativas[0] ? forcaDaInspiracao(ativas[0]) : 0);
    }
    expect(forcas).toEqual([5, 3, 2, 0]);
  });

  it('repetir soma 1 nível até muito alta; emoções diferentes convivem', () => {
    let a = atualizarInspiracoes([], [nova('medo', 3), nova('ternura', 2)]);
    a = atualizarInspiracoes(a, [nova('medo', 3)]);
    const medo = a.find((i) => i.emocao === 'medo')!;
    expect(forcaDaInspiracao(medo)).toBe(4);
    expect(a).toHaveLength(2);
    a = atualizarInspiracoes(a, [nova('medo', 5)]);
    expect(forcaDaInspiracao(a.find((i) => i.emocao === 'medo')!)).toBe(5);
  });

  it('a efetiva é a maior entre a própria e a inspirada', () => {
    const a = atualizarInspiracoes([], [nova('medo', 2), nova('raiva', 4)]);
    const e = emocoesEfetivas(niveis({ medo: 3, raiva: 1 }), a);
    expect([e.medo, e.raiva]).toEqual([3, 4]);
  });

  it('só deixa rastro em alta ou mais, e só ao entrar', () => {
    const a = atualizarInspiracoes([], [nova('medo', 3), nova('raiva', 4)]);
    expect(rastros(a)).toEqual(['raiva']);
    expect(rastros(atualizarInspiracoes(a, []))).toEqual([]);
  });
});

describe('estranhamento', () => {
  const inspirada = atualizarInspiracoes(
    [],
    [{ id: crypto.randomUUID() as string, emocao: 'medo', intensidade: 4 }],
  );
  const e = { atual: 1, tick: 5, proprias: niveis({}), inspiracoes: inspirada };

  it('sobe quando a emoção não tem causa na cena', () => {
    expect(atualizarEstranhamento({ ...e, com_causa: [] })).toBe(2);
  });
  it('não sobe se a cena explica a emoção, nem se ela já era sentida', () => {
    expect(atualizarEstranhamento({ ...e, com_causa: ['medo'] })).toBe(1);
    expect(atualizarEstranhamento({ ...e, proprias: niveis({ medo: 4 }), com_causa: [] })).toBe(1);
  });
  it('desce 1 a cada 4 ticks e nunca passa de 5', () => {
    expect(atualizarEstranhamento({ ...e, inspiracoes: [], tick: 8, com_causa: [] })).toBe(0);
    expect(atualizarEstranhamento({ ...e, atual: 5, com_causa: [] })).toBe(5);
  });
});

it('conflito só com os dois opostos em média ou mais', () => {
  expect(conflitos(niveis({ ternura: 3, raiva: 3, medo: 4, coragem: 2 }))).toEqual([
    ['ternura', 'raiva'],
  ]);
});
