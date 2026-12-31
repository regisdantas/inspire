import type { Plano, Vetor3 } from '@inspire/contratos';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { livreAte, voltaCurta } from '../src/cena/geometria.ts';
import { cameraFixa, enquadrar, escolherLado, serve } from '../src/cena/planos.ts';
import { Cinegrafista } from '../src/cena/camera.ts';
import { tapamDe } from '../src/cena/planta.ts';
import type { Corpo } from '../src/cena/planos.ts';
import { cenaEm, corpoEm, lugar, mapa, planta } from './cenario.ts';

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

describe('porta fechada', () => {
  it('quem está do lado de fora é filmado do lado de fora', () => {
    const cena = cenaEm('varanda', ['porta']);
    const { olhos } = cena.corpos.get('helena')!;
    const porta = planta.conjuntos.casa!.find((p) => p.forma === 'porta')!;
    const z = (porta as { eixo: Vetor3 }).eixo[2];
    for (const angulo of ['medio', 'detalhe', 'ombro'] as const) {
      const q = enquadrar(plano(angulo, 'personagem'), cena, escolherLado(cena));
      expect(Math.sign(q.posicao[2] - z), angulo).toBe(Math.sign(olhos[2] - z));
    }
  });
});

describe('objeto em detalhe', () => {
  it('mira o meio dele e recua se ele for grande', () => {
    const cena = cenaEm('sala_lanterna', ['chegada']);
    const objetos = cena.objetos as Map<string, { centro: Vetor3; raio: number }>;
    objetos.set('pequeno', { centro: [60.6, 34.2, 11.2], raio: 0.1 });
    objetos.set('grande', { centro: [60.6, 34.2, 11.2], raio: 0.6 });
    const ver = (id: string) => enquadrar(plano('detalhe', 'objeto', id), cena, escolherLado(cena));
    expect(ver('pequeno').alvo).toEqual([60.6, 34.2, 11.2]);
    const longe = (id: string) => distancia(ver(id).posicao, ver(id).alvo);
    expect(longe('grande')).toBeGreaterThan(longe('pequeno') * 1.3);
  });
});

describe('nada opaco no meio', () => {
  it('diante da chapa da lanterna, a câmera não fica atrás dela', () => {
    const cena = cenaEm('sala_lanterna', ['marcas']);
    const q = enquadrar(plano('detalhe', 'olhos'), cena, escolherLado(cena));
    const { olhos } = cena.corpos.get('helena')!;
    const livre = livreAte(q.posicao, olhos, tapamDe(planta, cena.lugar.conjunto));
    expect(livre).toBeCloseTo(distancia(q.posicao, olhos), 5);
  });

  it('da varanda, os olhos não procuram o farol através do forro', () => {
    const cena = { ...cenaEm('varanda', ['porta']), olhar: [60, 34.6, 10] as Vetor3 };
    const q = enquadrar(plano('olhos', 'olhar'), cena, escolherLado(cena));
    expect(q.primeira_pessoa).toBeUndefined();
  });

  it('barco em detalhe é visto de fora, não da cabine', () => {
    const cena = cenaEm('pier', ['meio']);
    const barco = { centro: [-15, 1.2, 51] as Vetor3, raio: 3 };
    (cena.objetos as Map<string, typeof barco>).set('barco', barco);
    const q = enquadrar(plano('detalhe', 'objeto', 'barco'), cena, escolherLado(cena));
    expect(distancia(q.posicao, barco.centro)).toBeGreaterThan(3.5);
  });
});

describe('plano geral', () => {
  it.each(pontos)('%s · %s: a câmera do lugar enxerga quem está ali', (lugar, ponto) => {
    const cena = cenaEm(lugar, [ponto]);
    const { peito } = cena.corpos.get('helena')!;
    const q = cameraFixa(cena, peito);
    const livre = livreAte(q.posicao, peito, cena.colisoes);
    expect(livre).toBeGreaterThan(distancia(q.posicao, peito) - 0.35);
  });

  const naTela = (cena: ReturnType<typeof cenaEm>) => {
    const cine = new Cinegrafista(() => cena);
    cine.movimentoReduzido = true;
    cine.novaBatida();
    cine.cortar(plano('geral', 'personagem'), 6000);
    cine.camera.updateMatrixWorld();
    const { olhos, peito } = cena.corpos.get('helena')!;
    return [olhos, peito].map((p) => new Vector3(...p).project(cine.camera));
  };

  it.each(pontos)('%s · %s: e quem está ali aparece inteira na tela', (lugar, ponto) => {
    for (const p of naTela(cenaEm(lugar, [ponto]))) {
      expect(p.z).toBeLessThan(1);
      expect(Math.abs(p.x)).toBeLessThan(0.8);
      expect(Math.abs(p.y)).toBeLessThan(0.8);
    }
  });

  it('no quarto, a folha aberta não fica na frente dela', () => {
    const cena = cenaEm('quarto_anselmo', ['porta']);
    const q = cameraFixa(cena, cena.corpos.get('helena')!.peito);
    // A folha vai de x = -1,5 a -2,4, em z perto de 2; ela está em z = 1,5.
    expect(q.posicao[2]).toBeLessThan(2);
  });

  it('no alto do caracol, a câmera não a procura através dos degraus', () => {
    const cena = cenaEm('farol_escada', ['alto']);
    const { peito } = cena.corpos.get('helena')!;
    const q = cameraFixa(cena, peito);
    // A volta de baixo passa a cinco metros dos pés dela.
    expect(q.posicao[1]).toBeGreaterThan(peito[1] - 2);
  });
});

describe('olhos dela', () => {
  it.each(pontos)('%s · %s: nunca um nariz na parede', (lugar, ponto) => {
    const cena = cenaEm(lugar, [ponto]);
    const q = enquadrar(plano('olhos', 'olhar'), cena, escolherLado(cena));
    if (!q.primeira_pessoa) return;
    expect(livreAte(q.posicao, q.alvo, cena.colisoes)).toBeGreaterThan(2);
  });
});

describe('quem anda não some', () => {
  const pares = mapa.lugares.flatMap((l) =>
    l.pontos.flatMap((a) =>
      l.pontos.filter((b) => b !== a).map((b) => [l.id, a.id, b.id] as const),
    ),
  );
  it.each(pares)('%s, de %s a %s: a câmera termina enxergando-a', (lugar, de, para) => {
    for (const angulo of ['medio', 'detalhe', 'olhos', 'geral'] as const) {
      const cena = cenaEm(lugar, [de]);
      const cine = new Cinegrafista(() => cena);
      cine.movimentoReduzido = true;
      cine.novaBatida();
      cine.cortar(plano(angulo, 'personagem'), 6000);
      (cena.corpos as Map<string, Corpo>).set('helena', corpoEm('helena', cena.lugar, para));
      for (let t = 0; t < 4; t += 1 / 30) cine.atualizar(1 / 30);
      const { olhos } = cena.corpos.get('helena')!;
      const camera = cine.camera.position.toArray();
      const livre = livreAte(camera, olhos, cena.colisoes);
      expect(livre, angulo).toBeGreaterThan(distancia(camera, olhos) - 0.31);
    }
  });
});

describe('a câmera acompanha o corpo', () => {
  it('quem senta continua no quadro de um plano médio', () => {
    const cena = cenaEm('varanda', ['grade']);
    const cine = new Cinegrafista(() => cena);
    cine.movimentoReduzido = true;
    cine.novaBatida();
    cine.cortar(plano('medio', 'personagem'), 6000);
    const sentada = corpoEm('helena', cena.lugar, 'grade', true);
    (cena.corpos as Map<string, Corpo>).set('helena', sentada);
    for (let t = 0; t < 3; t += 1 / 30) cine.atualizar(1 / 30);
    cine.camera.updateMatrixWorld();
    const naTela = new Vector3(...sentada.olhos).project(cine.camera).y;
    expect(naTela).toBeGreaterThan(0.1);
    expect(naTela).toBeLessThan(0.95);
  });

  it('se ela se vira, o plano de rosto é refeito do lado do rosto', () => {
    const cena = cenaEm('sala_lanterna', ['chegada']);
    const cine = new Cinegrafista(() => cena);
    cine.movimentoReduzido = true;
    cine.novaBatida();
    cine.cortar(plano('detalhe', 'olhos'), 9000);
    const antes = cena.corpos.get('helena')!;
    const virada = { ...antes, rotacao: antes.rotacao + Math.PI };
    (cena.corpos as Map<string, Corpo>).set('helena', virada);
    for (let t = 0; t < 3; t += 1 / 30) cine.atualizar(1 / 30);
    const camera = cine.camera.position.toArray();
    expect(deLado(camera, virada.olhos, virada.rotacao)).toBeLessThan(100);
  });

  it('imagem fixa do mapa fica no ar mesmo sem ninguém à vista', () => {
    const cena = cenaEm('cozinha', ['pia']);
    const cine = new Cinegrafista(() => cena);
    cine.cortar(plano('medio', 'personagem'), 3000);
    const fora = lugar('varanda').cameras[0]!;
    cine.fixar({ ...fora, segue: null }, 6000);
    expect(cine.semPlano).toBe(true);
    for (let t = 0; t < 4; t += 1 / 30) cine.atualizar(1 / 30);
    const p = cine.camera.position.toArray();
    expect(distancia(p, fora.posicao)).toBeLessThan(2);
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
