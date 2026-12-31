import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinta } from './materiais.ts';
import type { Peca, Planta } from './planta.ts';

const TAU = Math.PI * 2;
const graus = (g: number) => (g * Math.PI) / 180;

/** Conjuntos de lugares que ficam no mesmo mundo e se enxergam de longe. */
export type Conjunto = Group;

/** Ladrilha um setor de anel com altura: piso redondo, degrau, parede curva. */
export function setor(
  r0: number,
  r1: number,
  y0: number,
  y1: number,
  a0: number,
  a1: number,
  partes: number,
  r1Topo = r1,
): BufferGeometry {
  const pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) =>
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const p = (r: number, y: number, a: number) => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < partes; i++) {
    const a = a0 + ((a1 - a0) * i) / partes;
    const b = a0 + ((a1 - a0) * (i + 1)) / partes;
    quad(p(r0, y1, a), p(r0, y1, b), p(r1Topo, y1, b), p(r1Topo, y1, a));
    quad(p(r0, y0, b), p(r0, y0, a), p(r1, y0, a), p(r1, y0, b));
    quad(p(r1, y0, a), p(r1Topo, y1, a), p(r1Topo, y1, b), p(r1, y0, b));
    if (r0 > 0) quad(p(r0, y0, b), p(r0, y1, b), p(r0, y1, a), p(r0, y0, a));
  }
  if (a1 - a0 < TAU - 1e-3) {
    quad(p(r0, y0, a0), p(r0, y1, a0), p(r1Topo, y1, a0), p(r1, y0, a0));
    quad(p(r1, y0, a1), p(r1Topo, y1, a1), p(r0, y1, a1), p(r0, y0, a1));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

function colorida(g: BufferGeometry, cor: string): BufferGeometry {
  const s = g.index ? g.toNonIndexed() : g;
  s.deleteAttribute('uv');
  const c = new Color(cor);
  const n = s.getAttribute('position').count;
  const cores = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(cores, i * 3);
  s.setAttribute('color', new BufferAttribute(cores, 3));
  return s;
}

const caixa = (x: number, y: number, z: number, l: number, a: number, p: number) =>
  new BoxGeometry(l, a, p).translate(x, y, z);

/** Uma peça da planta vira geometria no lugar certo do mundo. */
function geometriaDe(p: Peca): BufferGeometry[] {
  switch (p.forma) {
    case undefined:
    case 'caixa': {
      const [l, a, f] = [p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]];
      return [
        colorida(caixa(p.min[0] + l / 2, p.min[1] + a / 2, p.min[2] + f / 2, l, a, f), p.cor),
      ];
    }
    case 'anel': {
      const [cx, cz] = p.centro;
      const partes: BufferGeometry[] = [];
      if (p.vao) {
        // Piso com a abertura da escada: miolo inteiro, borda com um pedaço faltando.
        const meio = graus(p.vao.abertura) / 2;
        const a = graus(p.vao.angulo);
        partes.push(setor(0, p.vao.raio_interno, p.y[0], p.y[1], 0, TAU, 24));
        partes.push(
          setor(p.vao.raio_interno, p.raio_externo, p.y[0], p.y[1], a + meio, a - meio + TAU, 36),
        );
      } else partes.push(setor(p.raio_interno, p.raio_externo, p.y[0], p.y[1], 0, TAU, 40));
      return partes.map((g) => colorida(g.translate(cx, 0, cz), p.cor));
    }
    case 'torre': {
      const [cx, cz] = p.centro;
      const [y0, y1] = p.y;
      const meia = Math.asin(p.porta.largura / 2 / p.raio_base);
      const a = graus(p.porta.angulo);
      const raio = (y: number) =>
        p.raio_base + ((p.raio_topo - p.raio_base) * (y - y0)) / (y1 - y0);
      const topoDaPorta = y0 + p.porta.altura;
      const partes = [
        colorida(
          setor(
            p.raio_interno,
            raio(y0),
            y0 - 3,
            topoDaPorta,
            a + meia,
            a - meia + TAU,
            40,
            raio(topoDaPorta),
          ),
          p.faixas[0]!,
        ),
      ];
      const n = 5;
      for (let i = 0; i < n; i++) {
        const b0 = topoDaPorta + ((y1 - topoDaPorta) * i) / n;
        const b1 = topoDaPorta + ((y1 - topoDaPorta) * (i + 1)) / n;
        partes.push(
          colorida(
            setor(p.raio_interno, raio(b0), b0, b1, 0, TAU, 40, raio(b1)),
            p.faixas[(i + 1) % p.faixas.length]!,
          ),
        );
      }
      return partes.map((g) => g.translate(cx, 0, cz));
    }
    case 'escada_caracol': {
      const [cx, cz] = p.centro;
      const passo = TAU / p.por_volta;
      const altura = (p.y[1] - p.y[0]) / p.degraus;
      const partes: BufferGeometry[] = [
        new CylinderGeometry(0.09, 0.09, p.y[1] - p.y[0] - 0.2, 8).translate(
          0,
          (p.y[0] + p.y[1]) / 2 - 0.1,
          0,
        ),
      ];
      for (let i = 0; i < p.degraus; i++) {
        const a = graus(p.angulo_inicial) + i * passo;
        const y = p.y[0] + (i + 1) * altura;
        partes.push(setor(p.raio_interno, p.raio_externo, y - 0.05, y, a, a + passo * 1.12, 2));
        // Balaústre do lado de dentro, um a cada dois degraus.
        if (i % 2 === 0) {
          partes.push(
            new BoxGeometry(0.03, 0.9, 0.03).translate(
              Math.cos(a) * (p.raio_interno + 0.04),
              y + 0.45,
              Math.sin(a) * (p.raio_interno + 0.04),
            ),
          );
        }
      }
      return partes.map((g) => colorida(g.translate(cx, 0, cz), p.cor));
    }
    case 'grade_circular': {
      const [cx, cz] = p.centro;
      const partes: BufferGeometry[] = [p.y[1], p.y[1] - 0.45].map((y) =>
        new TorusGeometry(p.raio, 0.035, 6, 48).rotateX(Math.PI / 2).translate(0, y, 0),
      );
      for (let i = 0; i < p.barras; i++) {
        const a = (i / p.barras) * TAU;
        partes.push(
          new BoxGeometry(0.035, p.y[1] - p.y[0], 0.035).translate(
            Math.cos(a) * p.raio,
            (p.y[0] + p.y[1]) / 2,
            Math.sin(a) * p.raio,
          ),
        );
      }
      return partes.map((g) => colorida(g.translate(cx, 0, cz), p.cor));
    }
    case 'gaiola': {
      const [cx, cz] = p.centro;
      const a = graus(p.porta.angulo);
      const meia = Math.asin(p.porta.largura / 2 / p.raio);
      const partes = [
        setor(p.raio - 0.08, p.raio, p.y[0], p.y[0] + p.base, a + meia, a - meia + TAU, 40),
        setor(p.raio - 0.08, p.raio + 0.02, p.y[1] - 0.12, p.y[1], 0, TAU, 40),
      ];
      for (let i = 0; i < p.montantes; i++) {
        const b = a + meia + ((TAU - meia * 2) * i) / (p.montantes - 1);
        partes.push(
          new BoxGeometry(0.06, p.y[1] - p.y[0], 0.06).translate(
            Math.cos(b) * (p.raio - 0.04),
            (p.y[0] + p.y[1]) / 2,
            Math.sin(b) * (p.raio - 0.04),
          ),
        );
      }
      return partes.map((g) => colorida(g.translate(cx, 0, cz), p.cor));
    }
    case 'cone': {
      const altura = p.y[1] - p.y[0];
      return [
        colorida(
          new ConeGeometry(p.raio, altura, 32).translate(
            p.centro[0],
            p.y[0] + altura / 2,
            p.centro[1],
          ),
          p.cor,
        ),
        colorida(
          new CylinderGeometry(0.05, 0.05, 1.2, 6).translate(
            p.centro[0],
            p.y[1] + 0.4,
            p.centro[1],
          ),
          '#2a2d30',
        ),
      ];
    }
    case 'porta':
      return [];
    case 'telhado': {
      const [l, a, f] = [p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]];
      const agua = Math.hypot(f / 2, a);
      const giro = Math.atan2(a, f / 2);
      const centro = [
        (p.min[0] + p.max[0]) / 2,
        p.min[1] + a / 2,
        (p.min[2] + p.max[2]) / 2,
      ] as const;
      return [1, -1].map((s) =>
        colorida(
          new BoxGeometry(l, 0.12, agua + 0.1)
            .rotateX(s * giro)
            .translate(centro[0], centro[1], centro[2] + (s * f) / 4),
          p.cor,
        ),
      );
    }
    case 'roda':
      return [
        colorida(
          new CylinderGeometry(p.raio, p.raio, p.largura, 18)
            .rotateX(Math.PI / 2)
            .translate(...p.centro),
          p.cor,
        ),
      ];
  }
}

/** Junta tudo do mesmo material em uma malha só: um conjunto inteiro custa poucas chamadas. */
export function construirConjunto(planta: Planta, id: string): Conjunto {
  const grupo = new Group();
  grupo.name = id;
  const porMaterial = new Map<string, BufferGeometry[]>();
  for (const p of planta.conjuntos[id] ?? []) {
    if (p.forma === 'porta') continue; // mexe-se: é do mundo, não do cenário parado
    const lista = porMaterial.get(p.material) ?? [];
    lista.push(...geometriaDe(p));
    porMaterial.set(p.material, lista);
  }
  for (const [material, geometrias] of porMaterial) {
    const m = new Mesh(
      mergeGeometries(geometrias),
      tinta('#ffffff', { material, corDeVertice: true, lado: DoubleSide }),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    m.name = `${id}:${material}`;
    grupo.add(m);
  }
  return grupo;
}
