import type { Cenario, Vetor3 } from '@inspire/contratos';
import {
  Box3,
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { fundirTudo } from './fundir.ts';
import { tinta, type OpcoesDeTinta } from './materiais.ts';
import type { Volume } from './planos.ts';
import type { Caixa } from './planta.ts';

type Construtor = (aceso: boolean) => Object3D;

function peca(g: BufferGeometry, cor: string, o: OpcoesDeTinta = {}): Mesh {
  const m = new Mesh(g, tinta(cor, { material: 'liso', local: true, ...o }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const grupo = (...partes: Object3D[]): Group => {
  const g = new Group();
  g.add(...partes);
  return g;
};
const caixa = (
  l: number,
  a: number,
  p: number,
  cor: string,
  x = 0,
  y = a / 2,
  z = 0,
  o?: OpcoesDeTinta,
) => peca(new BoxGeometry(l, a, p).translate(x, y, z), cor, o);
const cilindro = (
  r: number,
  a: number,
  cor: string,
  x = 0,
  y = a / 2,
  z = 0,
  o?: OpcoesDeTinta,
  r2 = r,
) => peca(new CylinderGeometry(r2, r, a, 16).translate(x, y, z), cor, o);
const torno = (perfil: [number, number][], cor: string, o?: OpcoesDeTinta) =>
  peca(
    new LatheGeometry(
      perfil.map(([x, y]) => new Vector2(x, y)),
      20,
    ),
    cor,
    o,
  );
const corda = (pontos: Vetor3[], raio: number, cor: string) =>
  peca(
    new TubeGeometry(new CatmullRomCurve3(pontos.map((p) => new Vector3(...p))), 48, raio, 6),
    cor,
    { material: 'tecido' },
  );
const espiral = (raio: number, voltas: number, passo: number, n = 60): Vetor3[] =>
  Array.from({ length: n }, (_, i): Vetor3 => {
    const a = (i / (n - 1)) * voltas * Math.PI * 2;
    return [Math.cos(a) * raio, (i / (n - 1)) * passo, Math.sin(a) * raio];
  });

const LATAO = '#b08a3e';
const FOLHA = '#e6dcc3';

const xicara = (x: number, z: number) =>
  grupo(
    torno(
      [
        [0.001, 0],
        [0.028, 0],
        [0.04, 0.03],
        [0.042, 0.07],
        [0.038, 0.07],
        [0.034, 0.02],
        [0.001, 0.015],
      ],
      '#d9d3c1',
    )
      .translateX(x)
      .translateZ(z),
    peca(new TorusGeometry(0.018, 0.005, 6, 12).translate(x + 0.05, 0.038, z), '#d9d3c1'),
    cilindro(0.065, 0.008, '#c9c1ab', x, 0.004, z),
  );

function folhaDaPorta(angulo: number, tombo = 0): Object3D {
  const folha = grupo(
    caixa(0.05, 2.08, 0.88, '#5d6f63', 0, 1.05, -0.44, { material: 'madeira' }),
    caixa(0.07, 0.8, 0.6, '#526358', 0, 1.5, -0.44),
    caixa(0.07, 0.6, 0.6, '#526358', 0, 0.55, -0.44),
    peca(new SphereGeometry(0.035, 10, 8).translate(0.06, 1, -0.8), LATAO),
  );
  folha.position.z = 0.45;
  folha.rotation.set(tombo, angulo, tombo * 0.5);
  return grupo(folha);
}

function barco(): Object3D {
  // Casco: seções que afinam para a proa, no eixo Z.
  const casco = new BoxGeometry(2.1, 0.95, 6.4, 6, 3, 12);
  const p = casco.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const t = Math.max(0, (z + 0.4) / 3.6);
    const afina = 1 - t ** 2.2 * 0.96;
    const fundo = 1 - Math.max(0, -y / 0.475) * 0.45;
    p.setXYZ(i, x * afina * fundo, y + t ** 2 * 0.45, z);
  }
  casco.computeVertexNormals();
  return grupo(
    peca(casco.translate(0, 0.3, 0), '#3f6f78', { material: 'madeira' }),
    caixa(2.0, 0.05, 4.2, '#8a6d4c', 0, 0.62, -0.9, { material: 'madeira' }),
    caixa(2.24, 0.1, 4.6, '#e3dcc6', 0, 0.82, -0.95),
    caixa(1.3, 1.25, 1.5, '#e8e1cd', 0, 1.4, 0.2, { material: 'madeira' }),
    caixa(1.32, 0.42, 1.1, '#31424a', 0, 1.65, 0.2),
    caixa(1.6, 0.09, 1.9, '#a8453a', 0, 2.06, 0.15),
    cilindro(0.045, 1.7, '#5a4634', 0, 2.9, -0.3),
    cilindro(0.09, 0.14, '#ffd9a0', 0, 3.7, -0.3, { brilho: '#ffb65c', forca: 1.4 }),
  );
}

/** Formas simples por id lógico. A arte final troca cada uma pelo GLB de mesmo nome. */
const MODELOS: Record<string, Construtor> = {
  'objetos/mala': () =>
    grupo(
      caixa(0.52, 0.36, 0.2, '#6b3f34', 0, 0.2, 0, { material: 'tecido' }),
      caixa(0.54, 0.03, 0.22, '#3d2620', 0, 0.2),
      peca(new TorusGeometry(0.07, 0.012, 6, 12, Math.PI).translate(0, 0.39, 0), '#2b1c18'),
    ),
  'objetos/xicaras': () => grupo(xicara(-0.18, 0.05), xicara(0.2, -0.08)),
  'objetos/xicaras_quebradas': () =>
    grupo(
      xicara(-0.18, 0.05),
      ...[0, 1, 2, 3, 4].map((i) => {
        const c = caixa(0.035, 0.006, 0.05, '#d9d3c1');
        c.position.set(0.95 + Math.cos(i * 2.4) * 0.14, -0.77, Math.sin(i * 2.4) * 0.16);
        c.rotation.set(i, i * 2, 0.2);
        return c;
      }),
    ),
  'objetos/louca': () =>
    grupo(
      ...[0, 1, 2].map((i) => {
        const prato = cilindro(0.11, 0.012, '#dfdac9');
        prato.rotation.z = 1.35;
        prato.position.set(0.32 + i * 0.05, 0.1, 0);
        return prato;
      }),
      torno(
        [
          [0.001, 0],
          [0.1, 0],
          [0.12, 0.09],
          [0.11, 0.09],
          [0.001, 0.015],
        ],
        '#7f9aa0',
      ),
      cilindro(0.035, 0.1, '#bcd0cc', -0.2),
    ),
  'objetos/lata': () =>
    grupo(cilindro(0.12, 0.13, '#a24a3d'), cilindro(0.125, 0.03, '#c9a15b', 0, 0.14)),
  'objetos/lata_aberta': () => {
    const tampa = cilindro(0.125, 0.03, '#c9a15b');
    tampa.position.set(-0.2, 0.09, 0.04);
    tampa.rotation.z = 1.2;
    return grupo(
      peca(new CylinderGeometry(0.12, 0.12, 0.13, 20, 1, true).translate(0, 0.065, 0), '#a24a3d', {
        lado: 2,
      }),
      cilindro(0.115, 0.02, '#e0d5bb'),
      tampa,
    );
  },
  'objetos/chave': () =>
    grupo(
      peca(new TorusGeometry(0.022, 0.006, 6, 14), '#5b5650'),
      caixa(0.01, 0.075, 0.01, '#5b5650', 0, -0.06),
      caixa(0.026, 0.02, 0.008, '#5b5650', 0.014, -0.09),
    ),
  'objetos/porta': () => folhaDaPorta(0),
  'objetos/porta_aberta': () => folhaDaPorta(1.45),
  'objetos/porta_arrombada': () => folhaDaPorta(0.9, 0.09),
  'objetos/contrato': () =>
    grupo(
      caixa(0.21, 0.006, 0.3, FOLHA),
      caixa(0.15, 0.002, 0.012, '#6f675a', 0, 0.008, -0.08),
      caixa(0.012, 0.012, 0.14, '#2a3a5a', 0.12, 0.012, 0.03),
    ),
  'objetos/cortina': () => grupo(...cortina(0.16)),
  'objetos/cortina_fechada': () => grupo(...cortina(0.62)),
  'objetos/vela': (aceso) =>
    grupo(
      cilindro(0.055, 0.015, '#8c8d85'),
      cilindro(0.018, 0.13, '#efe6cc', 0, 0.075),
      ...(aceso
        ? [
            peca(
              new SphereGeometry(0.016, 8, 8).scale(0.8, 2, 0.8).translate(0, 0.17, 0),
              '#ffdf9a',
              { brilho: '#ffb24a', forca: 3 },
            ),
          ]
        : []),
    ),
  'objetos/celular': (aceso) =>
    grupo(
      caixa(0.075, 0.15, 0.009, '#1b1d22', 0, 0),
      caixa(
        0.066,
        0.135,
        0.002,
        aceso ? '#dfeaf2' : '#2c343d',
        0,
        0,
        0.006,
        aceso ? { brilho: '#bcd6ea', forca: 1.2 } : {},
      ),
    ),
  'objetos/pagina': () => caixa(0.15, 0.21, 0.003, FOLHA, 0, 0),
  'objetos/lampiao': (aceso) =>
    grupo(
      cilindro(0.075, 0.07, LATAO, 0, -0.2, 0, {}, 0.06),
      cilindro(
        0.05,
        0.14,
        '#cfd8d2',
        0,
        -0.09,
        0,
        aceso ? { brilho: '#ffb24a', forca: 1.6 } : { transparente: 0.45 },
      ),
      cilindro(0.06, 0.05, LATAO, 0, 0.01, 0, {}, 0.03),
      peca(new TorusGeometry(0.07, 0.006, 6, 18, Math.PI).translate(0, 0.02, 0), LATAO),
    ),
  'objetos/lampiao_quebrado': () => {
    const corpo = cilindro(0.075, 0.07, LATAO);
    corpo.rotation.z = 1.4;
    corpo.position.y = 0.07;
    return grupo(
      corpo,
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const c = caixa(0.05, 0.003, 0.03, '#cfd8d2');
        c.position.set(Math.cos(i * 1.7) * 0.2, 0.01, Math.sin(i * 1.7) * 0.16);
        c.rotation.y = i;
        return c;
      }),
    );
  },
  'objetos/diario': () =>
    grupo(
      caixa(0.2, 0.035, 0.27, '#3f2f28', 0, 0.018, 0, { material: 'tecido' }),
      caixa(0.19, 0.026, 0.262, FOLHA, 0.008, 0.018),
    ),
  'objetos/diario_aberto': () => {
    const [a, b] = [
      caixa(0.2, 0.014, 0.27, FOLHA, 0.1, 0.007),
      caixa(0.2, 0.02, 0.27, FOLHA, -0.1, 0.01),
    ];
    a.rotation.z = 0.05;
    b.rotation.z = -0.06;
    return grupo(a, b, caixa(0.42, 0.008, 0.28, '#3f2f28', 0, 0));
  },
  'objetos/cama': () =>
    grupo(
      caixa(1.5, 0.3, 1.05, '#4f3b2c', 0, 0.2, 0, { material: 'madeira' }),
      caixa(1.44, 0.16, 1.0, '#cfc8b4', 0, 0.42, 0, { material: 'tecido' }),
      caixa(1.0, 0.05, 1.04, '#5f7a86', 0.2, 0.5, 0, { material: 'tecido' }),
      caixa(0.32, 0.1, 0.62, '#e3ddcb', -0.5, 0.54, 0, { material: 'tecido' }),
      caixa(0.06, 0.95, 1.08, '#4f3b2c', -0.75, 0.48, 0, { material: 'madeira' }),
    ),
  'objetos/rede': () => {
    const pano = new PlaneGeometry(1.5, 1.1, 14, 10);
    const p = pano.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [p.getX(i), p.getY(i)];
      p.setXYZ(i, x, 0.12 + Math.exp(-(x * x + y * y) * 2.4) * 0.34 + Math.sin(x * 9) * 0.025, y);
    }
    pano.computeVertexNormals();
    return grupo(
      peca(pano, '#8f8a68', { material: 'tecido', lado: 2 }),
      ...[-0.5, 0, 0.45].map((x) =>
        peca(new SphereGeometry(0.045, 8, 8).translate(x, 0.12, 0.5), '#c46f3c'),
      ),
    );
  },
  'objetos/corda': () =>
    grupo(
      corda(
        espiral(0.2, 4, 0.08).map(([a, b, c]): Vetor3 => [a, c * 1.35, b - 0.04]),
        0.02,
        '#a88c5c',
      ),
    ),
  'objetos/rolo_corda': () => grupo(corda(espiral(0.24, 5, 0.18), 0.022, '#c2a874')),
  /** A tiracolo de quem a carrega. */
  'objetos/corda_no_ombro': () => grupo(corda(espiral(0.24, 5, 0.18), 0.022, '#c2a874')),
  /** Esticada da ponta do píer para dentro d'água: é a mesma corda, em uso. */
  'objetos/corda_esticada': () =>
    grupo(
      corda(
        [
          [0.8, 0.42, -0.2],
          [0.6, 0.3, 1.2],
          [0.9, -0.5, 4],
          [1.6, -1.7, 8],
        ],
        0.022,
        '#a88c5c',
      ),
    ),
  'objetos/carta': () =>
    grupo(
      caixa(0.62, 0.004, 0.44, '#d9cfae'),
      caixa(0.3, 0.002, 0.2, '#9db3a4', 0.08, 0.005, 0.04),
      cilindro(0.02, 0.5, '#e6dcc3', -0.3, 0.02, 0).rotateX(0),
    ),
  'objetos/radio': (aceso) =>
    grupo(
      caixa(0.36, 0.17, 0.2, '#3c4246'),
      caixa(
        0.13,
        0.05,
        0.01,
        aceso ? '#ffcf7a' : '#4a4a3c',
        -0.07,
        0.11,
        0.1,
        aceso ? { brilho: '#ff9d3c', forca: 1.8 } : {},
      ),
      cilindro(0.02, 0.02, '#c9c1ab', 0.08, 0.1, 0.1).rotateX(0),
      cilindro(0.006, 0.4, '#8d9296', 0.15, 0.36),
      caixa(0.05, 0.09, 0.04, '#22262a', 0.26, 0.05, 0.05),
    ),
  'objetos/cabeco': () =>
    grupo(
      cilindro(0.13, 0.36, '#363c40', 0, 0.18, 0, { material: 'ferro' }),
      cilindro(0.2, 0.09, '#363c40', 0, 0.4, 0, { material: 'ferro' }),
    ),
  'objetos/holofote': (aceso) => {
    const cabeca = grupo(
      cilindro(0.16, 0.26, '#4d565a', 0, 0, 0, { material: 'ferro' }, 0.2),
      cilindro(
        0.18,
        0.02,
        aceso ? '#fff3d0' : '#7d8a8d',
        0,
        0.135,
        0,
        aceso ? { brilho: '#fff0c8', forca: 3 } : {},
      ),
    );
    cabeca.rotation.x = 1.35;
    cabeca.position.y = 1.25;
    return grupo(cilindro(0.04, 1.15, '#363c40'), cilindro(0.2, 0.05, '#363c40'), cabeca);
  },
  'objetos/barco': barco,
  'objetos/latas': () =>
    grupo(
      ...(
        [
          [0, 0, 0],
          [0.3, 0, 0.05],
          [0.14, 0.4, 0.02],
        ] as const
      ).map(([x, y, z]) =>
        caixa(0.26, 0.38, 0.26, '#6f7f5b', x, y + 0.19, z, { material: 'ferro' }),
      ),
    ),
  'objetos/bone': () =>
    grupo(
      peca(
        new SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1.1),
        '#35506b',
        { material: 'tecido' },
      ),
      caixa(0.15, 0.012, 0.09, '#2a4058', 0, 0.01, 0.14),
    ),
  'objetos/marcas': () =>
    grupo(
      ...Array.from({ length: 9 }, (_, i) =>
        caixa(0.01, 0.012, i % 3 === 0 ? 0.2 : 0.11, '#4a463f', 0, -0.35 + i * 0.09, 0),
      ),
    ),
  'objetos/lente': (aceso) => {
    const vidro: OpcoesDeTinta = aceso ? { brilho: '#ffe3a0', forca: 0.9 } : { transparente: 0.55 };
    return grupo(
      cilindro(0.55, 0.5, '#4b4f4c', 0, 0.25, 0, { material: 'ferro' }),
      cilindro(0.75, 0.06, LATAO, 0, 0.52),
      ...Array.from({ length: 7 }, (_, i) => {
        const h = (i - 3) * 0.2;
        return peca(
          new TorusGeometry(0.62 - Math.abs(i - 3) * 0.07, 0.07, 8, 28)
            .rotateX(Math.PI / 2)
            .translate(0, 1.3 + h, 0),
          '#b9d6cf',
          vidro,
        );
      }),
      cilindro(0.09, 0.5, '#fff0c8', 0, 1.3, 0, aceso ? { brilho: '#ffe9b0', forca: 5 } : {}),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return cilindro(0.018, 1.6, LATAO, Math.cos(a) * 0.7, 1.32, Math.sin(a) * 0.7);
      }),
      cilindro(0.5, 0.05, LATAO, 0, 2.14, 0, {}, 0.2),
    );
  },
  'objetos/fosforos': () =>
    grupo(cilindro(0.07, 0.012, '#d5dbd6'), caixa(0.05, 0.015, 0.035, '#a8453a', 0, 0.02)),
};

function cortina(largura: number): Object3D[] {
  const pano = (lado: 1 | -1) => {
    const g = new PlaneGeometry(largura, 1.35, 16, 1).rotateY(Math.PI / 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setX(i, Math.sin(i * 1.9) * 0.025);
    g.computeVertexNormals();
    return peca(g.translate(0, 0, lado * (0.64 - largura / 2)), '#b9a27c', {
      material: 'tecido',
      lado: 2,
    });
  };
  return [
    pano(1),
    pano(-1),
    peca(
      new CapsuleGeometry(0.014, 1.4, 4, 8).rotateX(Math.PI / 2).translate(0, 0.7, 0),
      '#4f3b2c',
    ),
  ];
}

export interface ObjetoEmCena {
  id: string;
  raiz: Object3D;
  /** Quem carrega, se alguém. */
  portador: string | null;
  posicao: Vetor3;
  volume: Volume;
  lugar: string;
  /** O que ele esconde da câmera. */
  tapa: Caixa[];
}

/**
 * Objetos altos o bastante para esconder um rosto: a câmera desvia deles, quem anda não.
 * Caixas no espaço do modelo.
 */
const TAPAM: Record<string, Caixa[]> = {
  // A ponta da rede que sobe até o gancho da viga.
  'objetos/rede': [
    { min: [0.7, 0, -0.6], max: [1.15, 1.1, 0.65] },
    { min: [0.65, 1.1, -0.32], max: [1.1, 2, 0.36] },
    { min: [0.6, 2, -0.14], max: [1, 2.9, 0.18] },
  ],
  'objetos/porta': [{ min: [-0.44, 0, -0.04], max: [0.44, 2.07, 0.04] }],
  'objetos/porta_aberta': [{ min: [-0.61, 0, -0.87], max: [-0.42, 2.07, 0.02] }],
  // Meio aberta, em diagonal: três pedaços, para a sobra dos cantos não tapar à toa.
  'objetos/porta_arrombada': [
    { min: [-0.46, 0, -0.27], max: [-0.28, 2.07, 0.03] },
    { min: [-0.32, 0, -0.53], max: [-0.14, 2.07, -0.24] },
    { min: [-0.18, 0, -0.8], max: [0, 2.07, -0.5] },
  ],
};
/** O que um objeto parado tapa, em metros do mundo. */
export function tapadoPor(modelo: string | null, posicao: Vetor3, rotacao: number): Caixa[] {
  const [s, c] = [Math.sin((rotacao * Math.PI) / 180), Math.cos((rotacao * Math.PI) / 180)];
  return (TAPAM[modelo ?? ''] ?? []).map(({ min, max }) => {
    const cantos = [min[0], max[0]].flatMap((x) =>
      [min[2], max[2]].map((z) => [x * c + z * s, z * c - x * s] as const),
    );
    const [xs, zs] = [cantos.map((p) => p[0]), cantos.map((p) => p[1])];
    const [x, y, z] = posicao;
    return {
      min: [x + Math.min(...xs), y + min[1], z + Math.min(...zs)],
      max: [x + Math.max(...xs), y + max[1], z + Math.max(...zs)],
    };
  });
}

/** Fábrica trocável: a arte final registra GLBs aqui, por id lógico. */
export type FabricaDeModelos = (modelo: string, aceso: boolean) => Object3D | null;

function volumeDe(raiz: Object3D, posicao: Vetor3): Volume {
  const caixa = new Box3().setFromObject(raiz);
  if (caixa.isEmpty()) return { centro: posicao, raio: 0 };
  const medidas = caixa.getSize(new Vector3()).toArray();
  return { centro: caixa.getCenter(new Vector3()).toArray(), raio: Math.max(...medidas) / 2 };
}

export class Objetos {
  readonly raiz = new Group();
  private readonly porId = new Map<string, ObjetoEmCena & { chave: string }>();
  private readonly cenario: Cenario;
  private readonly fabrica: FabricaDeModelos;

  constructor(cenario: Cenario, fabrica: FabricaDeModelos = () => null) {
    this.cenario = cenario;
    this.fabrica = fabrica;
    this.raiz.name = 'objetos';
  }

  /** Coloca um objeto no estado pedido: modelo, lugar e quem o carrega. */
  mudar(
    id: string,
    estado: string,
    naMao: (personagem: string, objeto: string) => Object3D | null,
  ): void {
    const o = this.cenario.objetos.find((x) => x.id === id);
    const v = o?.estados[estado];
    if (!o || !v) return;
    const chave = JSON.stringify(v);
    const antes = this.porId.get(id);
    if (antes?.chave === chave && (!v.portador || antes.raiz.parent)) return;
    antes?.raiz.removeFromParent();
    const nome = v.modelo ?? o.modelo;
    const raiz =
      !nome || v.oculto
        ? new Group()
        : (this.fabrica(nome, v.aceso) ?? fundirTudo(MODELOS[nome]?.(v.aceso) ?? new Group()));
    raiz.name = id;
    const posicao = v.posicao ?? o.posicao;
    if (v.portador) naMao(v.portador, id)?.add(raiz);
    else {
      raiz.position.set(...posicao);
      raiz.rotation.y = (o.rotacao * Math.PI) / 180;
      this.raiz.add(raiz);
    }
    this.porId.set(id, {
      id,
      raiz,
      portador: v.portador,
      posicao,
      volume: volumeDe(raiz, posicao),
      lugar: v.lugar ?? o.lugar,
      tapa: v.portador ? [] : tapadoPor(nome, posicao, o.rotacao),
      chave,
    });
  }

  de(id: string): ObjetoEmCena | undefined {
    return this.porId.get(id);
  }

  todos(): Iterable<ObjetoEmCena> {
    return this.porId.values();
  }
}

export const MODELOS_CONHECIDOS = Object.keys(MODELOS);
