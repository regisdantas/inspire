import { describe, expect, it } from 'vitest';
import type { Reacao } from '../../src/motor/acoes.ts';
import { decidir, racionalidade, type OpcaoCandidata } from '../../src/motor/decisao.ts';
import { criarEstadoInicial, emocoesZeradas } from '../../src/motor/estado.ts';
import { criarSorteio } from '../../src/motor/sorteio.ts';
import { mare, temperamentoDe } from '../apoio/mapa.ts';

const helena = (versao: string) =>
  criarEstadoInicial(mare, temperamentoDe(versao), criarSorteio('x')).personagens.helena!;
const opcao = (p: Partial<Reacao>, descartada: string | null = null): OpcaoCandidata => ({
  reacao: {
    tipo: 'impulso',
    acao: 'esperar',
    alvo: null,
    gesto: '',
    fala: null,
    intencao: null,
    coerencia: 3,
    marcas: [],
    motivos: [],
    ...p,
  },
  motivos: [],
  descartada_por: descartada,
});
const calma = emocoesZeradas();

describe('racionalidade', () => {
  it('soma reflexão e autocontrole', () => {
    expect(racionalidade(helena('cautelosa'), calma)).toBe(1.75); // 1 + 0,5 + 0,25
    expect(racionalidade(helena('impetuosa'), calma)).toBe(0.5); // 1 − 0,25 − 0,25
  });
  it('cai com emoção forte e respeita os limites', () => {
    expect(racionalidade(helena('cautelosa'), { ...calma, raiva: 4 })).toBe(1.25);
    expect(racionalidade(helena('cautelosa'), { ...calma, raiva: 5 })).toBe(1);
    expect(racionalidade(helena('impetuosa'), { ...calma, raiva: 5 })).toBe(0.5);
  });
});

describe('peso das opções', () => {
  const avaliar = (versao: string, opcoes: OpcaoCandidata[], extra = {}) =>
    decidir({
      personagem: helena(versao),
      efetivas: calma,
      opcoes,
      recentes: [],
      tick: 10,
      sorteio: 0,
      ...extra,
    })!;

  it('segue a fórmula da seção 6.4', () => {
    const p = helena('impetuosa');
    p.instintos.enfrentar = 4;
    const t = decidir({
      personagem: p,
      efetivas: calma,
      opcoes: [opcao({ coerencia: 4, marcas: ['agressiva'], intencao: 'enfrentar' })],
      recentes: [],
      tick: 10,
      sorteio: 0,
    })!;
    // 4^0,5 × (1,5 × 1,5) × (1 + 0,25×4) × 1
    expect(t.opcoes[0]!.peso).toBeCloseTo(2 * 2.25 * 2);
  });

  it('o mesmo chute pesa mais para a Impetuosa que para a Cautelosa', () => {
    const chute = opcao({ marcas: ['agressiva', 'arriscada'] });
    const olhar = opcao({ tipo: 'observar_fora' });
    const chance = (v: string) => avaliar(v, [chute, olhar]).opcoes[0]!.chance;
    expect(chance('impetuosa')).toBeGreaterThan(2 * chance('cautelosa'));
  });

  it('repetir sem resultado novo perde força, e a terceira vez quase some', () => {
    const recente = (tick: number, novidade = false, acao = 'olhar') => ({
      tick,
      tipo: 'impulso' as const,
      acao,
      alvo: 'pessoa:iara',
      novidade,
    });
    const fator = (recentes: ReturnType<typeof recente>[]) =>
      avaliar('cautelosa', [opcao({ alvo: 'pessoa:iara' })], { recentes }).opcoes[0]!.fatores
        .repeticao;
    expect(fator([])).toBe(1);
    expect(fator([recente(9)])).toBe(0.4);
    expect(fator([recente(8), recente(9)])).toBe(0.15);
    expect(fator([recente(9, true)])).toBe(1);
    expect(fator([recente(1)])).toBe(1);
    // Abrir e guardar o mesmo objeto muda o estado dele, mas não é novidade.
    expect(fator([recente(8, true, 'esperar')])).toBe(0.4);
  });

  it('continuar uma conversa em que o outro responde não conta como repetição', () => {
    const fala = {
      tick: 9,
      tipo: 'impulso' as const,
      acao: 'falar',
      alvo: 'pessoa:iara',
      novidade: true,
    };
    const { opcoes } = avaliar(
      'cautelosa',
      [opcao({ acao: 'falar', alvo: 'pessoa:iara', fala: 'E agora?' })],
      { recentes: [fala] },
    );
    expect(opcoes[0]!.fatores.repeticao).toBe(1);
  });

  it('opção descartada nunca é sorteada', () => {
    const opcoes = [opcao({ coerencia: 5 }, 'impossível'), opcao({ coerencia: 1 })];
    for (const sorteio of [0, 0.5, 0.999]) {
      expect(avaliar('cautelosa', opcoes, { sorteio }).escolhida).toBe(1);
    }
    expect(
      decidir({
        personagem: helena('cautelosa'),
        efetivas: calma,
        opcoes: [opcao({}, 'x')],
        recentes: [],
        tick: 1,
        sorteio: 0,
      }),
    ).toBeNull();
  });
});

describe('sorteio', () => {
  it('é repetível e distribui conforme o peso', () => {
    const a = criarSorteio('s');
    const b = criarSorteio('s');
    expect([a.proximo(), a.proximo(), a.uuid()]).toEqual([b.proximo(), b.proximo(), b.uuid()]);
    const s = criarSorteio('dist');
    let primeiro = 0;
    for (let i = 0; i < 4000; i++) {
      const t = avaliarDuas(s.proximo());
      if (t === 0) primeiro += 1;
    }
    expect(primeiro / 4000).toBeGreaterThan(0.72);
    expect(primeiro / 4000).toBeLessThan(0.78);
  });
});

function avaliarDuas(valor: number) {
  // Racionalidade 1 na Acolhedora: autocontrole alto soma 0,25 e a emoção alta tira 0,5.
  const p = helena('acolhedora');
  p.personalidade.autocontrole = 2;
  return decidir({
    personagem: p,
    efetivas: calma,
    opcoes: [opcao({ coerencia: 3 }), opcao({ coerencia: 1 })],
    recentes: [],
    tick: 1,
    sorteio: valor,
  })!.escolhida;
}
