import { describe, expect, it } from 'vitest';
import { acertarGrafia, copiaGesto, palavrasGastas, semRepetir } from '../../src/agentes/texto.ts';

describe('texto da IA', () => {
  it('conserta cedilha antes de E e I, em qualquer campo, sem tocar no resto', () => {
    expect(
      acertarGrafia({ gesto: 'Torçe o pano', nivel: 3, falas: ['Força, coração', null] }),
    ).toEqual({ gesto: 'Torce o pano', nivel: 3, falas: ['Força, coração', null] });
  });

  it('reconhece o gesto copiado de outra pessoa', () => {
    const feitos = ['Mantém os olhos no botão preso com fita.'];
    expect(copiaGesto('Mantém os olhos no botão preso com fita.', feitos)).toBe(true);
    expect(
      copiaGesto('Aperta a corda contra o ombro e finca os pés na madeira.', [
        'Aperta a corda contra o ombro e firma os pés no píer.',
      ]),
    ).toBe(true);
    expect(copiaGesto('Aponta para o rádio e dá um sorriso torto.', feitos)).toBe(false);
    expect(copiaGesto('Assente.', ['Assente.'])).toBe(false);
  });

  it('tira só as frases já ditas', () => {
    expect(semRepetir('A luz apagou. Quem acendeu?', ['A luz apagou!'])).toBe('Quem acendeu?');
  });

  it('aponta a palavra forte que volta, mesmo flexionada, e ignora as que não dizem nada', () => {
    expect(
      palavrasGastas([
        'O peito apertou. Ela não me deu um nome.',
        'Meu peito ainda aperta, e agora isso.',
        'Agora a lata está pela metade.',
      ]),
    ).toEqual(['peito', 'aperta']);
    expect(palavrasGastas(['Tem café.'])).toEqual([]);
  });
});
