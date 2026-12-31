import { describe, expect, it } from 'vitest';
import { lerMapa, MapaInvalido } from '../../src/mapa/carregar.ts';
import { textoDoMapa } from '../apoio/mapa.ts';

function problemas(de: string, para: string): string[] {
  expect(textoDoMapa).toContain(de);
  try {
    lerMapa('mare-de-dentro', textoDoMapa.replace(de, para));
  } catch (e) {
    if (e instanceof MapaInvalido) return e.problemas;
    throw e;
  }
  return [];
}

describe('validação do mapa', () => {
  it('aceita Maré de Dentro', () => {
    expect(() => lerMapa('mare-de-dentro', textoDoMapa)).not.toThrow();
  });

  it.each([
    [
      'ponto inexistente',
      '{ mover: iara, para: cozinha, ponto: pia }',
      '{ mover: iara, para: cozinha, ponto: forno }',
      'forno',
    ],
    [
      'estado inexistente',
      '{ mudar_objeto: vela, para: acesa }',
      '{ mudar_objeto: vela, para: derretida }',
      'derretida',
    ],
    ['som inexistente', '{ tocar_som: celular_vibrando }', '{ tocar_som: sino }', 'sino'],
    ['efeito desconhecido', '{ somar_apoio: farol_aceso }', '{ fazer_chover: 5 }', 'Invalid input'],
    ['conhecimento com um só caminho', 'ao_observar: [{ ensinar: passagem_segura }]', '', ''],
  ])('aponta %s', (_nome, de, para, esperado) => {
    const lista = problemas(de, para);
    if (esperado) expect(lista.join('\n')).toContain(esperado);
    else expect(lista).toEqual([]); // ainda restam a carta estudada e Tomé
  });

  it('exige dois caminhos para conhecimento decisivo', () => {
    let texto = textoDoMapa;
    // Sem a nota fiscal, sem Tomé e sem exame das latas, só resta observar a base.
    texto = texto.replace(
      /ao_observar: \[\{ ensinar: querosene_novo \}\]\n    exposicao/,
      'exposicao',
    );
    texto = texto.replace(
      '[{ ensinar: querosene_novo }, { marcar: tome_admitiu_a_luz }]',
      '[{ marcar: tome_admitiu_a_luz }]',
    );
    texto = texto.replace('efeitos: [{ ensinar: querosene_novo }]\n', '\n');
    expect(() => lerMapa('mare-de-dentro', texto)).toThrow(/querosene_novo tem só 1 caminho/);
  });

  it('exige saída garantida em toda cena', () => {
    const lista = problemas(
      '      - fato: "O clarão do farol passa na parede do corredor, mais lento que antes."',
      '      - quando: { marcador: visitou_farol }\n        fato: "O clarão passa."',
    );
    expect(lista.join('\n')).toContain('o último avanço garantido tem condição');
  });
});
