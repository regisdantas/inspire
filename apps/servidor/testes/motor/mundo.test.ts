import { describe, expect, it } from 'vitest';
import type { NiveisEmocao } from '@inspire/contratos';
import { acoesPossiveis, executar, motivoInvalida, type Reacao } from '../../src/motor/acoes.ts';
import { avancarCenario } from '../../src/motor/cenario.ts';
import { aplicarEfeitos, iniciarRascunho } from '../../src/motor/efeitos.ts';
import { criarEstadoInicial, emocoesZeradas } from '../../src/motor/estado.ts';
import { montarPercepcao, observarFora } from '../../src/motor/percepcao.ts';
import { ajustarConfianca, evoluirPersonalidade, vazamento } from '../../src/motor/relacoes.ts';
import { expressaoDe, sensacoesDoAmbiente, sensacoesDoCorpo } from '../../src/motor/sensacoes.ts';
import { criarSorteio } from '../../src/motor/sorteio.ts';
import { mare, temperamentoDe } from '../apoio/mapa.ts';

const s = criarSorteio('mundo');
const novo = (v = 'cautelosa') => criarEstadoInicial(mare, temperamentoDe(v), s);
const reacao = (p: Partial<Reacao>): Reacao => ({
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
});

describe('personagem', () => {
  it('ajusta a personalidade de Helena pelo temperamento, entre baixo e alto', () => {
    expect(novo('impetuosa').personagens.helena!.personalidade).toMatchObject({
      autocontrole: 1,
      seguranca_de_si: 3,
    });
    expect(novo('cautelosa').personagens.helena!.personalidade).toMatchObject({
      seguranca_de_si: 1,
      flexibilidade: 2,
    });
    expect(novo('acolhedora').personagens.helena!.personalidade).toMatchObject({
      confianca_nos_outros: 2,
      generosidade: 3,
    });
  });

  it('evolui no máximo um nível por traço e três traços por cena', () => {
    const p = novo().personagens.helena!.personalidade;
    const muda = (
      traco: Parameters<typeof evoluirPersonalidade>[1][0]['traco'],
      sentido: 'sobe' | 'desce' = 'sobe',
    ) => ({
      traco,
      sentido,
      motivo: 'm',
      evidencias: ['e'],
    });
    const r = evoluirPersonalidade(p, [
      muda('otimismo'),
      muda('otimismo'),
      muda('honestidade'),
      { ...muda('generosidade'), evidencias: [] },
      muda('responsabilidade', 'desce'),
      muda('autocontrole', 'desce'),
    ]);
    expect(r.aplicadas.map((a) => a.traco)).toEqual([
      'otimismo',
      'honestidade',
      'responsabilidade',
    ]);
    expect(r.personalidade.otimismo).toBe(p.otimismo + 1);
  });

  it('confiança anda um nível por vez', () => {
    expect([
      ajustarConfianca(2, 'sobe'),
      ajustarConfianca(0, 'desce'),
      ajustarConfianca(5, 'sobe'),
    ]).toEqual([3, 0, 5]);
  });
});

describe('cenário', () => {
  it('abre a primeira cena com a fala aprovada e anda o relógio depois', () => {
    const t1 = avancarCenario(mare, novo(), s);
    expect(t1.abertura.map((p) => p.texto)).toContain('Veio assinar ou veio visitar?');
    expect(t1.rascunho.estado.mundo.relogio).toBe(17 * 60 + 40);
    const t2 = avancarCenario(mare, t1.rascunho.estado, s);
    expect(t2.abertura).toEqual([]);
    expect(t2.rascunho.estado.mundo.relogio).toBe(17 * 60 + 44);
  });

  it('não altera o estado recebido', () => {
    const e = novo();
    const copia = structuredClone(e);
    avancarCenario(mare, e, s);
    expect(e).toEqual(copia);
  });
});

describe('ações', () => {
  it('só mostra o nó de arrais a quem o conhece', () => {
    const r = iniciarRascunho(novo());
    r.estado.mundo.cena = 'ressaca';
    aplicarEfeitos(
      mare,
      r,
      [
        { mover: 'helena', para: 'pier', ponto: 'ponta' },
        { mudar_objeto: 'cordas_do_pier', para: 'com_helena' },
      ],
      s,
    );
    const ids = () => acoesPossiveis(mare, r.estado, 'helena').map((a) => a.id);
    expect(ids()).toContain('amarrar_como_der');
    expect(ids()).not.toContain('amarrar_com_no_de_arrais');
    aplicarEfeitos(mare, r, [{ ensinar: 'no_de_arrais' }], s);
    expect(ids()).toContain('amarrar_com_no_de_arrais');
    expect(ids()).not.toContain('amarrar_como_der');
  });

  it('não oferece sair da cena antes do mínimo de ticks', () => {
    const e = novo();
    e.mundo.cena = 'luz_que_nao_devia';
    e.mundo.cena_nova = false;
    e.personagens.helena!.posicao = { lugar: 'varanda', ponto: 'grade' };
    const saidas = () =>
      acoesPossiveis(mare, e, 'helena')
        .find((a) => a.id === 'mover')!
        .alvos.map((a) => a.ref);
    e.mundo.ticks_na_cena = 2;
    expect(saidas()).not.toContain('saida:galpao');
    e.mundo.ticks_na_cena = 4;
    expect(saidas()).toEqual(expect.arrayContaining(['saida:galpao', 'saida:farol_base']));
  });

  it('explica por que uma reação é impossível', () => {
    const possiveis = acoesPossiveis(mare, novo(), 'helena');
    expect(motivoInvalida(possiveis, reacao({ acao: 'voar' }), 30)).toContain('voar');
    expect(
      motivoInvalida(possiveis, reacao({ acao: 'falar', alvo: 'pessoa:tome', fala: 'oi' }), 30),
    ).toContain('pessoa:tome');
    expect(motivoInvalida(possiveis, reacao({ acao: 'falar', alvo: 'pessoa:iara' }), 30)).toContain(
      'sem dizer nada',
    );
    expect(
      motivoInvalida(possiveis, reacao({ acao: 'falar', alvo: 'pessoa:iara', fala: 'oi' }), 30),
    ).toBeNull();
  });

  it('executa a ação do mapa com seus efeitos', () => {
    const r = iniciarRascunho(novo());
    const x = executar(mare, r, 'helena', reacao({ acao: 'abrir_lata' }), s);
    expect(r.estado.mundo.objetos.lata_biscoitos).toBe('aberta');
    expect(x.novidade).toBe(true);
    expect(r.eventos.map((e) => e.texto).join()).toContain('chave de ferro');
  });
});

describe('percepção', () => {
  it('esconde o que está oculto e revela o detalhe a quem repara', () => {
    const ver = (v: string) => {
      const r = iniciarRascunho(novo(v));
      r.estado.personagens.helena!.posicao = { lugar: 'farol_base', ponto: 'porta' };
      return { p: montarPercepcao(mare, r, 'helena', [], s), r };
    };
    const curiosa = ver('contemplativa');
    const latas = curiosa.p.objetos.find((o) => o.ref === 'objeto:latas_querosene')!;
    expect(latas.detalhe).toContain('deste ano');
    expect(curiosa.r.aprendeu).toContainEqual({ personagem: 'helena', chave: 'querosene_novo' });
    const impetuosa = ver('impetuosa');
    expect(impetuosa.p.objetos.find((o) => o.ref === 'objeto:latas_querosene')!.detalhe).toBeNull();
    const cozinha = montarPercepcao(mare, iniciarRascunho(novo()), 'helena', [], s);
    expect(cozinha.objetos.map((o) => o.ref)).not.toContain('objeto:chave');
  });

  it('observar conta algo novo e ensina', () => {
    const r = iniciarRascunho(novo('impetuosa'));
    r.estado.personagens.helena!.posicao = { lugar: 'galpao', ponto: 'porta' };
    const um = observarFora(mare, r, 'helena', { tipo: 'objeto', id: 'carta_nautica' }, s);
    expect(um.novidade).toBe(true);
    expect(r.aprendeu).toContainEqual({ personagem: 'helena', chave: 'passagem_segura' });
    expect(
      observarFora(mare, r, 'helena', { tipo: 'objeto', id: 'carta_nautica' }, s).novidade,
    ).toBe(false);
  });
});

describe('sensações', () => {
  const niveis = (p: Partial<NiveisEmocao>) => ({ ...emocoesZeradas(), ...p });

  it('só aceita as ligadas a uma emoção presente, nunca mais fortes que ela', () => {
    const r = sensacoesDoCorpo(niveis({ medo: 2 }), [
      { nome: 'respiracao_curta', intensidade: 5, causa: null },
      { nome: 'corpo_leve', intensidade: 3, causa: null },
    ]);
    expect(r).toEqual([{ nome: 'respiracao_curta', intensidade: 2, causa: null }]);
  });

  it('emoção forte aparece no corpo mesmo se a IA esquecer', () => {
    expect(sensacoesDoCorpo(niveis({ medo: 4 }), [])).toEqual([
      { nome: 'respiracao_curta', intensidade: 4, causa: null },
    ]);
  });

  it('o píer na ressaca molha, venta e ensurdece; a cozinha não', () => {
    const tempestade = {
      chuva: 5,
      vento: 5,
      mar: 5,
      trovoada: true,
      temperatura: 'fria',
      luz: 'tempestade',
    } as const;
    const em = (id: string) =>
      sensacoesDoAmbiente({
        ambiente: tempestade,
        lugar: mare.lugares.get(id)!,
        esforco: 0,
        ferimento: 0,
        luz_forte: false,
      }).map((x) => x.nome);
    expect(em('pier')).toEqual(expect.arrayContaining(['pele_molhada', 'vento_no_corpo']));
    expect(em('cozinha')).toEqual([]);
  });

  it('a expressão vem do corpo', () => {
    expect(expressaoDe([{ nome: 'olhos_marejados', intensidade: 4, causa: null }])).toBe('triste');
    expect(expressaoDe([])).toBe('neutra');
  });
});

it('reconhece um segredo que escapou no texto', () => {
  const iara = mare.personagens.get('iara')!.segredos;
  expect(vazamento('Fui eu que ARRANQUEI aquela folha.', iara)?.id).toBe('a_pagina');
  expect(vazamento('O trinco está quebrado.', iara)).toBeNull();
});
