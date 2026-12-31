import type { Plano, Vetor3 } from '@inspire/contratos';
import { describe, expect, it } from 'vitest';
import { livreAte, voltaCurta } from '../src/cena/geometria.ts';
import { enquadrar, escolherLado, serve } from '../src/cena/planos.ts';
import { cenaEm, mapa } from './cenario.ts';

const plano = (angulo: Plano['angulo'], alvo: Plano['alvo'], alvo_id = 'helena'): Plano => ({
  parte: 'p1',
  angulo,
  alvo,
  alvo_id,
  movimento: 'parada',
});
const distancia = (a: Vetor3, b: Vetor3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Ângulo entre a frente do rosto e a câmera, em graus: 0 é de frente, 180 é pelas costas. */
const deLado = (posicao: Vetor3, olhos: Vetor3, rotacao: number) =>
  Math.abs(voltaCurta(rotacao, Math.atan2(posicao[0] - olhos[0], posicao[2] - olhos[2]))) *
  (180 / Math.PI);

const pontos = mapa.lugares.flatMap((l) => l.pontos.map((p) => [l.id, p.id] as const));

describe('todo ponto do mapa dá bons planos', () => {
  it.each(pontos)('%s · %s: o rosto aparece de frente ou de perfil', (lugar, ponto) => {
    const cena = cenaEm(lugar, [ponto]);
    const heroi = cena.corpos.get('helena')!;
    for (const angulo of ['detalhe', 'medio'] as const) {
      const q = enquadrar(
        plano(angulo, angulo === 'detalhe' ? 'rosto' : 'personagem'),
        cena,
        escolherLado(cena),
      );
      expect(deLado(q.posicao, heroi.olhos, heroi.rotacao)).toBeLessThanOrEqual(83);
    }
  });

  it.each(pontos)('%s · %s: nada entre a câmera e quem ela mostra', (lugar, ponto) => {
    const cena = cenaEm(lugar, [ponto]);
    const q = enquadrar(plano('detalhe', 'rosto'), cena, escolherLado(cena));
    expect(serve(q.posicao, q.alvo, cena)).toBe(true);
    expect(livreAte(q.posicao, q.alvo, cena.colisoes)).toBeGreaterThan(
      distancia(q.posicao, q.alvo) - 0.3,
    );
  });
});

describe('eixo da conversa', () => {
  it('campo e contracampo ficam do mesmo lado das duas', () => {
    const cena = cenaEm('cozinha', ['mesa', true], ['cabeceira', true]);
    const lado = escolherLado(cena);
    const espaco = enquadrar(plano('medio', 'personagem', 'helena'), cena, lado);
    const [a, b] = [cena.corpos.get('helena')!, cena.corpos.get('iara')!];
    const eixo: Vetor3 = [b.olhos[0] - a.olhos[0], 0, b.olhos[2] - a.olhos[2]];
    const de = (p: Vetor3) =>
      Math.sign(eixo[0] * (p[2] - a.olhos[2]) - eixo[2] * (p[0] - a.olhos[0]));
    const campo = enquadrar(plano('ombro', 'rosto', 'helena'), cena, lado);
    const contra = enquadrar(plano('ombro', 'rosto', 'iara'), cena, lado);
    expect(de(campo.posicao)).toBe(de(contra.posicao));
    expect(de(campo.posicao)).toBe(de(espaco.posicao));
    expect(campo.segue).toBe('helena');
    expect(contra.segue).toBe('iara');
  });

  it('sem ninguém para emprestar o ombro, vira plano médio', () => {
    const cena = cenaEm('sala_lanterna', ['lente']);
    const lado = escolherLado(cena);
    expect(enquadrar(plano('ombro', 'rosto'), cena, lado)).toEqual(
      enquadrar(plano('medio', 'rosto'), cena, lado),
    );
  });

  it('primeira pessoa olha para o outro, a partir dos olhos dela', () => {
    const cena = cenaEm('cozinha', ['mesa', true], ['cabeceira', true]);
    const q = enquadrar(plano('olhos', 'personagem', 'iara'), cena, 1);
    expect(q.alvo).toEqual(cena.corpos.get('iara')!.olhos);
    expect(distancia(q.posicao, cena.corpos.get('helena')!.olhos)).toBeLessThan(0.2);
  });

  it('alvo que não está em cena não deixa a câmera perdida', () => {
    const cena = cenaEm('cozinha', ['pia']);
    const q = enquadrar(plano('detalhe', 'rosto', 'tome'), cena, 1);
    expect(distancia(q.alvo, cena.corpos.get('helena')!.olhos)).toBeLessThan(0.3);
  });
});
