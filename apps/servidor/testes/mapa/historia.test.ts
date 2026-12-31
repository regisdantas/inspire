import { describe, expect, it } from 'vitest';
import type { AcaoPossivel } from '../../src/motor/acoes.ts';
import type { EstadoSessao } from '../../src/motor/estado.ts';
import { mare, temperamentoDe } from '../apoio/mapa.ts';
import { politicaAleatoria, simular, type Escolha, type Politica } from '../apoio/simulacao.ts';

/** Segue uma lista de desejos: faz a primeira ação possível, senão espera. */
function roteiro(
  desejos: Record<string, Desejo[]>,
  resto: { confianca: number; revela: string[] },
): Politica {
  return {
    escolher({ estado, possiveis }: { estado: EstadoSessao; possiveis: AcaoPossivel[] }): Escolha {
      for (const d of desejos[estado.mundo.cena] ?? []) {
        const [acao, alvo] = Array.isArray(d) ? d : [d, undefined];
        const a = possiveis.find((p) => p.id === acao);
        if (a && (!alvo || a.alvos.some((x) => x.ref === alvo))) {
          return { acao, ...(alvo ? { alvo } : {}) };
        }
      }
      return { acao: 'esperar' };
    },
    confianca: () => resto.confianca,
    revelar: ({ segredo }) => resto.revela.includes(segredo),
  };
}

type Desejo = string | [string, string];

const caminhoDaLuz = {
  luz_que_nao_devia: ['ir_ate_a_porta_do_pai', ['mover', 'saida:cozinha']] as Desejo[],
  quarto_trancado: [
    'abrir_lata',
    'pegar_chave',
    'abrir_com_a_chave',
    'pegar_lampiao',
    'ler_diario',
  ],
  homem_do_cais: ['segurar_a_rede', 'estudar_a_carta'],
  ressaca: [
    'dar_o_sinal',
    'acender_com_o_lampiao',
    'girar_no_sentido_do_mar',
    'forcar_a_lente_de_novo',
    'forcar_a_lente',
    ['mover', 'saida:sala_lanterna'],
    ['mover', 'saida:farol_base'],
  ] as Desejo[],
};

describe('finais alcançáveis', () => {
  const t = temperamentoDe('contemplativa');

  it('A luz inteira: Tomé vivo e as três peças', () => {
    const r = simular(
      mare,
      t,
      roteiro(
        { ...caminhoDaLuz, tres_silencios: ['encarar_o_celular', 'dar_play'] },
        { confianca: 1, revela: ['a_pagina', 'o_relato'] },
      ),
      'luz',
    );
    expect(r.final).toBe('a_luz_inteira');
    expect(r.estado.mundo.pecas.sort()).toEqual(['mensagem', 'pagina', 'relato']);
  });

  it('Meia-luz: Tomé vivo, mas falta uma peça', () => {
    const r = simular(mare, t, roteiro(caminhoDaLuz, { confianca: 1, revela: [] }), 'meia');
    expect(r.final).toBe('meia_luz');
    expect(r.estado.mundo.apoios.sort()).toEqual(['ajuda_de_iara', 'farol_aceso', 'sinal_certo']);
  });

  it('arrombar a porta quebra o lampião e obriga a procurar fósforos na ressaca', () => {
    const r = simular(
      mare,
      temperamentoDe('impetuosa'),
      roteiro(
        {
          luz_que_nao_devia: ['ir_ate_a_porta_do_pai', ['mover', 'saida:cozinha']],
          quarto_trancado: ['chutar_a_porta', 'ler_diario'],
          ressaca: [
            'dar_o_sinal',
            'acender_com_o_lampiao',
            'acender_com_fosforo',
            ...caminhoDaLuz.ressaca.slice(2, 5),
            'procurar_fosforos',
            ...caminhoDaLuz.ressaca.slice(5),
          ],
        },
        { confianca: 1, revela: [] },
      ),
      'forca',
    );
    expect(r.estado.mundo.objetos.lampiao).toBe('quebrado');
    expect(r.estado.mundo.objetos.fosforos).toBe('com_helena');
    expect(r.final).toBe('meia_luz');
  });

  it('Maré alta: as três peças, mas o mar leva Tomé', () => {
    const r = simular(
      mare,
      t,
      roteiro(
        {
          quarto_trancado: ['abrir_lata', 'levantar_forro', 'ler_pagina'],
          tres_silencios: [
            'ler_pagina',
            'levantar_forro',
            'abrir_lata',
            'encarar_o_celular',
            'dar_play',
          ],
        },
        { confianca: 0, revela: ['o_relato'] },
      ),
      'mare',
    );
    expect(r.final).toBe('mare_alta');
  });

  it('Escuro: nada revelado e o mar leva Tomé', () => {
    const r = simular(mare, t, roteiro({}, { confianca: 0, revela: [] }), 'escuro');
    expect(r.final).toBe('escuro');
    // Com a crença intacta e sem confiança entre as irmãs, a casa é vendida.
    expect(r.estado.mundo.marcadores).toContain('vendeu_a_casa');
  });
});

describe('exploração ao acaso', () => {
  const versoes = mare.mapa.versoes_da_protagonista;
  const partidas = versoes.flatMap((v) =>
    Array.from({ length: 60 }, (_, i) =>
      simular(mare, v.temperamento, politicaAleatoria, `${v.id}-${i}`),
    ),
  );

  it('nunca trava e respeita o tamanho aprovado: 56 a 88 ticks', () => {
    for (const p of partidas) {
      expect(p.ticks).toBeGreaterThanOrEqual(56);
      expect(p.ticks).toBeLessThanOrEqual(88);
    }
  });

  it('cada cena fica entre o mínimo e o máximo', () => {
    for (const { cenas } of partidas) {
      for (const { id, ticks } of cenas) {
        const c = mare.cenas.get(id)!;
        expect(ticks, id).toBeLessThanOrEqual(c.maximo);
        // O celular às 22h41 pode encurtar a mesa dos três, nunca abaixo do mínimo.
        expect(ticks, id).toBeGreaterThanOrEqual(c.minimo);
      }
    }
  });

  it('passa por todas as cenas, por duas ou três do meio, e por todos os finais', () => {
    const vistas = new Set(partidas.flatMap((p) => p.cenas.map((c) => c.id)));
    expect([...vistas].sort()).toEqual(mare.mapa.cenas.map((c) => c.id).sort());
    const meio = ['quarto_trancado', 'homem_do_cais', 'cento_e_doze_degraus'];
    for (const p of partidas) {
      const n = p.cenas.filter((c) => meio.includes(c.id)).length;
      expect([2, 3]).toContain(n);
    }
    const finais = new Set(partidas.map((p) => p.final));
    expect([...finais].sort()).toEqual(['a_luz_inteira', 'escuro', 'mare_alta', 'meia_luz']);
  });

  it('a mesma semente conta a mesma história', () => {
    const t = temperamentoDe('impetuosa');
    const a = simular(mare, t, politicaAleatoria, 'igual');
    const b = simular(mare, t, politicaAleatoria, 'igual');
    expect(b.estado).toEqual(a.estado);
  });
});
