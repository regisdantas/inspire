import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Vetor3 } from '@inspire/contratos';
import { BoxGeometry, Matrix4, Mesh, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { AtorModelado, type ModeloDePersonagem } from '../src/arte/ator-modelado.ts';
import { amostrar, lerAnimacoes, misturar, novaPose, type Animacao } from '../src/arte/pose.ts';
import { CLIPES } from '../src/cena/gestos.ts';

const ARQUIVO = fileURLToPath(
  new URL('../../../arte/exportados/personagens/animacoes.glb', import.meta.url),
);
let modelo: ModeloDePersonagem;
let animacoes: ReadonlyMap<string, Animacao>;

beforeAll(async () => {
  const b = await readFile(ARQUIVO);
  const g = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
    '',
  );
  const ossos: string[] = [];
  g.scene.traverse((o) => {
    if (o !== g.scene) ossos.push(o.name);
  });
  animacoes = lerAnimacoes(g.animations, ossos, g.scene);
  g.scene.updateMatrixWorld(true);
  modelo = {
    cena: g.scene,
    ossos,
    animacoes,
    quadrilDeReferencia: new Matrix4().copy(g.scene.getObjectByName('pelvis')!.matrixWorld)
      .elements[13]!,
    jeito: { curvatura: 0, maos_no_colo: 0 },
  };
});

const passar = (a: AtorModelado, segundos: number) => {
  for (let t = 0; t < segundos; t += 1 / 60) a.atualizar(1 / 60, 0);
};
const osso = (a: AtorModelado, nome: string): Vetor3 => {
  a.raiz.updateMatrixWorld(true);
  const m = a.raiz.getObjectByName(nome)!.matrixWorld.elements;
  return [m[12]!, m[13]!, m[14]!];
};

describe('animações da arte final', () => {
  it('cada clipe do jogo existe na arte e dura o mesmo', () => {
    const errados = Object.entries(CLIPES).flatMap(([id, c]) => {
      if (id === 'sentada') return [];
      const a = animacoes.get(id);
      if (!a) return [`${id}: falta`];
      if (a.repete !== Boolean(c.repete)) return [`${id}: repetição diferente`];
      if (!c.repete && Math.abs(a.dura - c.dura) > 0.05) return [`${id}: ${a.dura} ≠ ${c.dura}`];
      return [];
    });
    expect(errados).toEqual([]);
  });
  it('nenhuma animação enterra os pés no chão', () => {
    const fundos: string[] = [];
    const a = new AtorModelado('x', modelo);
    for (const id of animacoes.keys()) {
      a.colocar([0, 0, 0], 0, 'em_pe');
      a.atuar(id);
      for (let i = 0; i < 12; i++) {
        passar(a, 0.2);
        const y = Math.min(osso(a, 'foot_l')[1], osso(a, 'foot_r')[1]);
        if (y < 0.03) fundos.push(`${id}: ${y.toFixed(2)}`);
      }
    }
    expect(fundos).toEqual([]);
  });
  it('misturar poses dá a primeira em 0 e a segunda em 1', () => {
    const [a, b, s] = [0, 1, 2].map(() => novaPose(modelo.ossos.length));
    amostrar(animacoes.get('base_em_pe')!, 0, a!);
    amostrar(animacoes.get('base_sentada')!, 0, b!);
    const pelve = modelo.ossos.indexOf('thigh_l') * 4;
    misturar(a!, b!, 0, s!);
    expect(s!.quadril[2]).toBeCloseTo(a!.quadril[2]);
    misturar(a!, b!, 1, s!);
    expect(Math.abs(s!.giros[pelve]!)).toBeCloseTo(Math.abs(b!.giros[pelve]!), 4);
  });
});

describe('ator modelado', () => {
  const novo = (postura = 'em_pe') => {
    const a = new AtorModelado('helena', modelo);
    a.colocar([0, 0, 0], 0, postura);
    passar(a, 0.1);
    return a;
  };

  it('sentar leva o quadril ao assento, sobre o ponto do mapa', () => {
    const a = novo();
    const emPe = osso(a, 'pelvis')[1];
    a.atuar('sentar');
    passar(a, 3);
    const [, y, z] = osso(a, 'pelvis');
    expect(emPe).toBeGreaterThan(0.8);
    expect(y).toBeGreaterThan(0.48);
    expect(y).toBeLessThan(0.6);
    expect(Math.abs(z)).toBeLessThan(0.05);
  });

  it('levanta quando a postura volta a em pé', () => {
    const a = novo('sentada');
    a.posar('em_pe');
    passar(a, 2.5);
    expect(osso(a, 'pelvis')[1]).toBeGreaterThan(0.8);
  });

  it('anda até o fim do caminho e avisa que chegou', async () => {
    const a = novo();
    const fim = a.ir(
      [
        [0, 0, 2],
        [1, 0, 2],
      ] as Vetor3[],
      0,
      false,
    );
    expect(a.andando).toBe(true);
    passar(a, 5);
    await fim;
    expect(a.andando).toBe(false);
    expect(a.corpo().pes[0]).toBeCloseTo(1, 1);
    expect(a.corpo().pes[2]).toBeCloseTo(2, 1);
  });

  it('o pé de apoio não escorrega ao andar', () => {
    const a = novo();
    void a.ir([[0, 0, 20]], 0, false);
    passar(a, 1.5);
    let [apoio, andou] = [0, 0];
    for (let i = 0; i < 120; i++) {
      const antes = [osso(a, 'ball_l'), osso(a, 'ball_r')];
      a.atualizar(1 / 60, 0);
      const depois = [osso(a, 'ball_l'), osso(a, 'ball_r')];
      const i0 = depois[0]![1] < depois[1]![1] ? 0 : 1;
      apoio += Math.abs(depois[i0]![2] - antes[i0]![2]);
      andou += 1.25 / 60;
    }
    expect(apoio / andou).toBeLessThan(0.3);
  });

  it('a cabeça vira para o alvo, sem o corpo sair do lugar', () => {
    const a = novo();
    const nariz = () => {
      const [o, c] = [a.corpo().olhos, osso(a, 'head')];
      return Math.atan2(o[0] - c[0], o[2] - c[2]);
    };
    const antes = nariz();
    a.olhar([3, 1.5, 3]);
    passar(a, 2);
    expect(nariz() - antes).toBeGreaterThan(0.4);
    expect(a.corpo().rotacao).toBe(0);
  });

  it('o que cabe no bolso só aparece no gesto que o usa', () => {
    const a = novo();
    const celular = a.mao('celular');
    celular.add(new Mesh(new BoxGeometry(0.07, 0.01, 0.14)));
    passar(a, 0.2);
    expect(celular.visible).toBe(false);
    a.atuar('ouvir_celular');
    passar(a, 0.2);
    expect(celular.visible).toBe(true);
    a.parar();
    passar(a, 3);
    expect(celular.visible).toBe(false);
  });

  it('quem carrega o lampião fica com o braço esquerdo à frente', () => {
    const a = novo();
    const solta = osso(a, 'hand_l');
    a.mao('lampiao').add(new Mesh(new BoxGeometry()));
    passar(a, 2);
    expect(osso(a, 'hand_l')[1]).toBeGreaterThan(solta[1] + 0.05);
    expect(a.mao('lampiao')).toBeInstanceOf(Object3D);
  });

  it('o lampião pende a prumo, parada ou andando', () => {
    const a = novo();
    const lampiao = a.mao('lampiao');
    lampiao.add(new Mesh(new BoxGeometry()));
    const inclina = () => {
      a.raiz.updateMatrixWorld(true);
      return Math.acos(lampiao.matrixWorld.elements[5]!) * (180 / Math.PI);
    };
    passar(a, 2);
    expect(inclina()).toBeLessThan(4);
    void a.ir([[0, 0, 9]], 0, false);
    passar(a, 2);
    expect(inclina()).toBeLessThan(12);
  });

  it('o que se pega sentada fica na mão, não no ar atrás dela', () => {
    const [de_pe, sentada] = [novo(), novo()];
    de_pe.colocar([0, 0, 0], 0, 'em_pe');
    sentada.colocar([0, 0, 0], 0, 'sentada');
    passar(sentada, 1);
    for (const o of ['celular', 'corda']) {
      expect(sentada.mao(o).position.distanceTo(de_pe.mao(o).position)).toBeLessThan(0.001);
    }
  });
});
