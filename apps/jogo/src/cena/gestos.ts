/**
 * Atuação como dados: poses por junta, em radianos, e clipes por id lógico de animação.
 * O corpo olha para +Z. X negativo leva braço e coxa para a frente; Z positivo abre o braço esquerdo.
 */
export const JUNTAS = [
  'quadril',
  'tronco',
  'peito',
  'pescoco',
  'cabeca',
  'ombro_e',
  'cotovelo_e',
  'mao_e',
  'ombro_d',
  'cotovelo_d',
  'mao_d',
  'coxa_e',
  'joelho_e',
  'pe_e',
  'coxa_d',
  'joelho_d',
  'pe_d',
] as const;
export type Junta = (typeof JUNTAS)[number];
export type Giro = readonly [number, number, number];
export type Pose = Partial<Record<Junta, Giro>> & {
  /** Quanto o quadril desce, em metros. */ desce?: number;
};

const bracos = (x: number, cotovelo: number, abre = 0.08): Pose => ({
  ombro_e: [x, 0, abre],
  cotovelo_e: [cotovelo, 0, 0],
  ombro_d: [x, 0, -abre],
  cotovelo_d: [cotovelo, 0, 0],
});

export const POSTURAS: Record<string, Pose> = {
  em_pe: { ...bracos(-0.04, -0.18), pe_e: [0, 0.1, 0], pe_d: [0, -0.1, 0] },
  sentada: {
    ...bracos(-0.55, -1.05, 0.1),
    desce: 0.43,
    tronco: [0.08, 0, 0],
    coxa_e: [-1.48, 0, 0.07],
    joelho_e: [1.46, 0, 0],
    coxa_d: [-1.48, 0, -0.07],
    joelho_d: [1.46, 0, 0],
  },
  agachada: {
    ...bracos(-0.75, -0.7, 0.16),
    desce: 0.46,
    tronco: [0.42, 0, 0],
    coxa_e: [-1.75, 0, 0.12],
    joelho_e: [2.05, 0, 0],
    pe_e: [-0.3, 0, 0],
    coxa_d: [-0.75, 0, -0.1],
    joelho_d: [2.0, 0, 0],
    pe_d: [0.6, 0, 0],
  },
  encostada: {
    ...bracos(-0.35, -1.5, 0.05),
    tronco: [-0.1, 0, 0.03],
    coxa_d: [-0.25, 0, 0],
    joelho_d: [0.4, 0, 0],
  },
  de_costas: { ...bracos(-0.1, -0.35), tronco: [0.06, 0, 0], cabeca: [0.12, 0, 0] },
};

/** Muda só o que o gesto usa; o resto do corpo segue na postura. */
export interface Clipe {
  /** Duração de uma volta, em segundos. */
  dura: number;
  /** Repete enquanto a parte durar. */
  repete?: boolean;
  quadros: readonly (readonly [tempo: number, pose: Pose])[];
  /** Instante em que o objeto muda de estado, de 0 a 1. */
  contato?: number;
  /** Postura que o clipe impõe. */
  postura?: string;
}

const clipe = (
  dura: number,
  quadros: Clipe['quadros'],
  o: Omit<Clipe, 'dura' | 'quadros'> = {},
): Clipe => ({ dura, quadros, ...o });
const direito = (x: number, y: number, z: number, cotovelo: number): Pose => ({
  ombro_d: [x, y, z],
  cotovelo_d: [cotovelo, 0, 0],
});
const esquerdo = (x: number, y: number, z: number, cotovelo: number): Pose => ({
  ombro_e: [x, y, z],
  cotovelo_e: [cotovelo, 0, 0],
});

export const CLIPES: Record<string, Clipe> = {
  parado: clipe(2.2, [[0, {}]]),
  pensar: clipe(3.2, [
    [0, {}],
    [0.8, { ...direito(-0.75, 0.35, 0.1, -2.05), cabeca: [0.12, 0.12, 0.04] }],
    [2.6, { ...direito(-0.78, 0.35, 0.1, -2.1), cabeca: [0.05, -0.1, 0.02] }],
    [3.2, {}],
  ]),
  hesitar: clipe(2.4, [
    [0, {}],
    [0.6, { ...direito(-0.7, 0, -0.1, -0.75), tronco: [0.06, 0, 0] }],
    [1.2, { ...direito(-0.45, 0, -0.1, -0.9), tronco: [-0.04, 0, 0], cabeca: [0.15, 0.15, 0] }],
    [2.4, {}],
  ]),
  falar: clipe(
    2.6,
    [
      [0, {}],
      [0.5, { ...direito(-0.5, 0.1, -0.2, -1.15), cabeca: [-0.04, 0, 0.03] }],
      [1.1, { ...direito(-0.62, -0.15, -0.3, -0.95), cabeca: [0.06, 0.06, 0] }],
      [1.7, { ...direito(-0.42, 0.1, -0.15, -1.2), cabeca: [-0.02, -0.04, -0.02] }],
      [2.6, {}],
    ],
    { repete: true },
  ),
  gesticular: clipe(2.2, [
    [0, {}],
    [0.45, { ...direito(-0.8, 0, -0.35, -0.95), ...esquerdo(-0.55, 0, 0.3, -1.0) }],
    [1.0, { ...direito(-0.95, 0, -0.55, -0.6), ...esquerdo(-0.7, 0, 0.45, -0.7) }],
    [2.2, {}],
  ]),
  olhar: clipe(1.8, [
    [0, {}],
    [0.5, { tronco: [0.05, 0, 0], pescoco: [0.05, 0, 0] }],
    [1.8, {}],
  ]),
  mao_no_peito: clipe(2.8, [
    [0, {}],
    [0.6, { ...direito(-0.62, 0.75, 0.1, -1.95), tronco: [0.1, 0, 0], cabeca: [0.16, 0, 0] }],
    [2.1, { ...direito(-0.62, 0.75, 0.1, -1.95), tronco: [0.13, 0, 0], cabeca: [0.18, 0, 0] }],
    [2.8, {}],
  ]),
  sentar: clipe(1.6, [[0, {}]], { postura: 'sentada', contato: 0.6 }),
  sentada: clipe(1.2, [[0, {}]], { postura: 'sentada', contato: 0.6 }),
  agachar: clipe(1.4, [[0, {}]], { postura: 'agachada', contato: 0.7 }),
  subir_escada: clipe(
    1.0,
    [
      [
        0,
        {
          coxa_e: [-0.85, 0, 0],
          joelho_e: [1.1, 0, 0],
          coxa_d: [0.1, 0, 0],
          joelho_d: [0.1, 0, 0],
          ...direito(-0.9, 0, -0.35, -0.4),
          tronco: [0.16, 0, 0],
        },
      ],
      [
        0.5,
        {
          coxa_d: [-0.85, 0, 0],
          joelho_d: [1.1, 0, 0],
          coxa_e: [0.1, 0, 0],
          joelho_e: [0.1, 0, 0],
          ...direito(-0.6, 0, -0.35, -0.7),
          tronco: [0.16, 0, 0],
        },
      ],
      [
        1.0,
        {
          coxa_e: [-0.85, 0, 0],
          joelho_e: [1.1, 0, 0],
          coxa_d: [0.1, 0, 0],
          joelho_d: [0.1, 0, 0],
          ...direito(-0.9, 0, -0.35, -0.4),
          tronco: [0.16, 0, 0],
        },
      ],
    ],
    { repete: true },
  ),
  lavar_louca: clipe(
    1.8,
    [
      [
        0,
        {
          ...direito(-0.75, 0.35, 0, -0.95),
          ...esquerdo(-0.75, -0.3, 0, -0.95),
          tronco: [0.16, 0, 0],
          cabeca: [0.28, 0, 0],
        },
      ],
      [
        0.45,
        {
          ...direito(-0.85, 0.15, 0, -0.75),
          ...esquerdo(-0.75, -0.3, 0, -1.0),
          tronco: [0.17, 0.03, 0],
          cabeca: [0.28, 0, 0],
        },
      ],
      [
        0.9,
        {
          ...direito(-0.72, 0.45, 0, -1.05),
          ...esquerdo(-0.78, -0.3, 0, -0.95),
          tronco: [0.16, -0.03, 0],
          cabeca: [0.3, 0, 0],
        },
      ],
      [
        1.35,
        {
          ...direito(-0.88, 0.2, 0, -0.8),
          ...esquerdo(-0.75, -0.3, 0, -1.0),
          tronco: [0.17, 0.02, 0],
          cabeca: [0.28, 0, 0],
        },
      ],
      [
        1.8,
        {
          ...direito(-0.75, 0.35, 0, -0.95),
          ...esquerdo(-0.75, -0.3, 0, -0.95),
          tronco: [0.16, 0, 0],
          cabeca: [0.28, 0, 0],
        },
      ],
    ],
    { repete: true },
  ),
  remendar_rede: clipe(
    2.4,
    [
      [
        0,
        {
          ...direito(-0.6, 0.3, 0, -1.2),
          ...esquerdo(-0.62, -0.25, 0, -1.15),
          tronco: [0.2, 0, 0],
          cabeca: [0.32, 0, 0],
        },
      ],
      [
        0.8,
        {
          ...direito(-0.85, 0.05, -0.25, -1.35),
          ...esquerdo(-0.62, -0.25, 0, -1.15),
          tronco: [0.2, 0, 0],
          cabeca: [0.28, -0.1, 0],
        },
      ],
      [
        1.5,
        {
          ...direito(-0.55, 0.42, 0, -1.1),
          ...esquerdo(-0.6, -0.3, 0, -1.2),
          tronco: [0.22, 0, 0],
          cabeca: [0.34, 0, 0],
        },
      ],
      [
        2.4,
        {
          ...direito(-0.6, 0.3, 0, -1.2),
          ...esquerdo(-0.62, -0.25, 0, -1.15),
          tronco: [0.2, 0, 0],
          cabeca: [0.32, 0, 0],
        },
      ],
    ],
    { repete: true },
  ),
  pegar_da_mesa: clipe(
    1.7,
    [
      [0, {}],
      [0.7, { ...direito(-1.0, 0.1, 0, -0.35), tronco: [0.28, 0, 0], cabeca: [0.2, 0, 0] }],
      [1.7, { ...direito(-0.55, 0.15, 0, -1.3) }],
    ],
    { contato: 0.45 },
  ),
  pegar_alto: clipe(
    1.9,
    [
      [0, {}],
      [0.8, { ...direito(-2.55, 0, -0.1, -0.25), tronco: [-0.06, 0, 0], cabeca: [-0.35, 0, 0] }],
      [1.9, { ...direito(-0.5, 0.1, 0, -1.2) }],
    ],
    { contato: 0.5 },
  ),
  carregar: clipe(
    2.2,
    [
      [0, {}],
      [
        0.7,
        {
          ...bracos(-0.55, -0.3),
          tronco: [0.75, 0, 0],
          desce: 0.12,
          coxa_e: [-0.4, 0, 0],
          joelho_e: [0.7, 0, 0],
          coxa_d: [-0.4, 0, 0],
          joelho_d: [0.7, 0, 0],
        },
      ],
      [2.2, { ...bracos(-0.55, -1.0) }],
    ],
    { contato: 0.35 },
  ),
  empurrar: clipe(
    1.8,
    [
      [0, {}],
      [0.4, { ...bracos(-0.8, -1.7), tronco: [-0.05, 0, 0] }],
      [
        0.8,
        {
          ...bracos(-1.45, -0.15),
          tronco: [0.35, 0, 0],
          coxa_e: [-0.5, 0, 0],
          joelho_e: [0.45, 0, 0],
          coxa_d: [0.35, 0, 0],
        },
      ],
      [1.8, {}],
    ],
    { contato: 0.45 },
  ),
  tocar_porta: clipe(
    2.0,
    [
      [0, {}],
      [0.6, { ...direito(-1.25, 0, 0, -0.45), cabeca: [0.12, 0, 0] }],
      [1.5, { ...direito(-1.2, 0, 0, -0.5), cabeca: [0.2, 0, 0] }],
      [2.0, {}],
    ],
    { contato: 0.4 },
  ),
  abrir_porta: clipe(
    1.7,
    [
      [0, {}],
      [0.6, { ...direito(-0.95, 0, 0, -0.5), tronco: [0.08, 0, 0] }],
      [1.1, { ...direito(-0.6, 0, -0.35, -0.9), tronco: [-0.02, -0.12, 0] }],
      [1.7, {}],
    ],
    { contato: 0.5 },
  ),
  chutar: clipe(
    1.5,
    [
      [0, {}],
      [
        0.4,
        {
          coxa_d: [-1.2, 0, 0],
          joelho_d: [1.7, 0, 0],
          tronco: [-0.12, 0, 0],
          ...bracos(-0.3, -1.3, 0.4),
        },
      ],
      [
        0.6,
        {
          coxa_d: [-1.45, 0, 0],
          joelho_d: [0.15, 0, 0],
          tronco: [-0.28, 0, 0],
          ...bracos(0.1, -1.1, 0.5),
        },
      ],
      [1.5, {}],
    ],
    { contato: 0.4 },
  ),
  ler: clipe(
    3.2,
    [
      [0, {}],
      [0.6, { ...bracos(-0.72, -1.25, -0.08), cabeca: [0.34, 0.08, 0] }],
      [1.8, { ...bracos(-0.74, -1.27, -0.08), cabeca: [0.34, -0.1, 0] }],
      [3.2, { ...bracos(-0.72, -1.25, -0.08), cabeca: [0.36, 0.04, 0] }],
    ],
    { contato: 0.15 },
  ),
  escrever: clipe(
    2.4,
    [
      [0, {}],
      [0.5, { ...direito(-0.72, 0.3, 0, -0.95), tronco: [0.32, 0, 0], cabeca: [0.3, 0, 0] }],
      [1.0, { ...direito(-0.75, 0.22, 0, -0.9), tronco: [0.32, 0, 0], cabeca: [0.3, 0, 0] }],
      [1.5, { ...direito(-0.72, 0.32, 0, -0.95), tronco: [0.32, 0, 0], cabeca: [0.3, 0, 0] }],
      [2.4, {}],
    ],
    { contato: 0.7 },
  ),
  rasgar: clipe(
    1.7,
    [
      [0, {}],
      [0.5, { ...bracos(-0.8, -1.4, -0.12), cabeca: [0.2, 0, 0] }],
      [
        0.9,
        { ...direito(-0.95, 0, -0.6, -1.0), ...esquerdo(-0.65, 0, 0.5, -1.1), cabeca: [0.2, 0, 0] },
      ],
      [1.7, {}],
    ],
    { contato: 0.5 },
  ),
  entregar: clipe(
    1.9,
    [
      [0, {}],
      [0.7, { ...direito(-1.15, 0, 0, -0.35), tronco: [0.1, 0, 0] }],
      [1.3, { ...direito(-1.12, 0, 0, -0.38), tronco: [0.1, 0, 0] }],
      [1.9, {}],
    ],
    { contato: 0.5 },
  ),
  puxar_cortina: clipe(
    1.8,
    [
      [0, {}],
      [0.5, { ...direito(-1.75, 0, -0.45, -0.3) }],
      [1.1, { ...direito(-1.6, 0.35, 0.1, -0.6), tronco: [0, 0.18, 0] }],
      [1.8, {}],
    ],
    { contato: 0.5 },
  ),
  segurar_celular: clipe(
    2.6,
    [
      [0, {}],
      [0.5, { ...direito(-0.62, 0.25, 0, -1.55), cabeca: [0.36, 0.05, 0] }],
      [2.6, { ...direito(-0.64, 0.25, 0, -1.55), cabeca: [0.38, 0.04, 0] }],
    ],
    { contato: 0.2 },
  ),
  ouvir_celular: clipe(
    3.4,
    [
      [0, {}],
      [0.6, { ...direito(-0.7, -0.35, -0.5, -2.45), cabeca: [0.1, 0, -0.12] }],
      [3.4, { ...direito(-0.7, -0.35, -0.5, -2.45), cabeca: [0.18, 0.06, -0.12] }],
    ],
    { contato: 0.15 },
  ),
  falar_no_radio: clipe(
    2.8,
    [
      [0, {}],
      [
        0.6,
        {
          ...direito(-0.9, 0.35, 0, -2.1),
          ...esquerdo(-0.75, -0.1, 0, -0.65),
          tronco: [0.16, 0, 0],
          cabeca: [0.12, 0, 0],
        },
      ],
      [
        2.2,
        {
          ...direito(-0.9, 0.35, 0, -2.1),
          ...esquerdo(-0.8, -0.1, 0, -0.6),
          tronco: [0.18, 0, 0],
          cabeca: [0.16, 0, 0],
        },
      ],
      [2.8, {}],
    ],
    { contato: 0.25 },
  ),
  dar_no: clipe(
    2.8,
    [
      [0, {}],
      [0.5, { ...bracos(-0.85, -0.85, -0.1), tronco: [0.35, 0, 0], cabeca: [0.25, 0, 0] }],
      [
        1.1,
        {
          ...direito(-0.7, 0.4, 0, -1.25),
          ...esquerdo(-0.95, -0.2, 0, -0.65),
          tronco: [0.38, 0, 0],
          cabeca: [0.25, 0, 0],
        },
      ],
      [
        1.7,
        {
          ...direito(-1.0, 0, 0, -0.6),
          ...esquerdo(-0.7, -0.35, 0, -1.2),
          tronco: [0.35, 0, 0],
          cabeca: [0.25, 0, 0],
        },
      ],
      [2.2, { ...bracos(-0.6, -1.4, 0.35), tronco: [0.12, 0, 0] }],
      [2.8, {}],
    ],
    { contato: 0.75 },
  ),
  girar_manivela: clipe(
    1.6,
    [
      [0, { ...bracos(-1.2, -0.6, -0.05), tronco: [0.15, 0, 0] }],
      [0.4, { ...bracos(-0.95, -0.55, -0.05), tronco: [0.32, 0, 0] }],
      [0.8, { ...bracos(-0.65, -0.95, -0.05), tronco: [0.28, 0, 0] }],
      [1.2, { ...bracos(-1.0, -1.15, -0.05), tronco: [0.1, 0, 0] }],
      [1.6, { ...bracos(-1.2, -0.6, -0.05), tronco: [0.15, 0, 0] }],
    ],
    { repete: true, contato: 0.6 },
  ),
  girar_lente: clipe(
    2.6,
    [
      [0, {}],
      [0.6, { ...bracos(-1.3, -0.35, 0.1), tronco: [0.3, 0, 0], coxa_d: [0.35, 0, 0] }],
      [
        1.8,
        {
          ...bracos(-1.4, -0.12, 0.1),
          tronco: [0.45, 0.12, 0],
          coxa_e: [-0.4, 0, 0],
          joelho_e: [0.4, 0, 0],
          coxa_d: [0.45, 0, 0],
        },
      ],
      [2.6, {}],
    ],
    { contato: 0.65 },
  ),
  acender: clipe(
    2.0,
    [
      [0, {}],
      [0.6, { ...bracos(-0.8, -1.2, -0.12), cabeca: [0.25, 0, 0] }],
      [
        1.2,
        { ...direito(-1.1, 0.1, 0, -0.5), ...esquerdo(-0.8, -0.1, 0, -1.2), cabeca: [0.2, 0, 0] },
      ],
      [2.0, {}],
    ],
    { contato: 0.6 },
  ),
  sinalizar: clipe(
    1.4,
    [
      [0, { ...direito(-2.6, 0, -0.35, -0.25), cabeca: [-0.1, 0, 0] }],
      [0.35, { ...direito(-2.6, 0, -0.85, -0.2), cabeca: [-0.1, 0, 0] }],
      [0.7, { ...direito(-2.6, 0, 0.05, -0.3), cabeca: [-0.1, 0, 0] }],
      [1.4, { ...direito(-2.6, 0, -0.35, -0.25), cabeca: [-0.1, 0, 0] }],
    ],
    { repete: true, contato: 0.5 },
  ),
  andar: clipe(1.0, [[0, {}]], { repete: true }),
  correr: clipe(0.8, [[0, {}]], { repete: true }),
};

export const clipeDe = (id: string | null): Clipe | null => (id ? (CLIPES[id] ?? null) : null);

const mistura = (a: Giro, b: Giro, t: number): Giro => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const ZERO: Giro = [0, 0, 0];

/** Pose de um clipe em um instante. As juntas que ele não cita ficam na postura. */
export function amostrar(c: Clipe, tempo: number, base: Pose): Pose {
  const t = c.repete ? tempo % c.dura : Math.min(tempo, c.dura);
  let i = 0;
  while (i < c.quadros.length - 2 && c.quadros[i + 1]![0] <= t) i++;
  const [t0, a] = c.quadros[i]!;
  const [t1, b] = c.quadros[Math.min(i + 1, c.quadros.length - 1)]!;
  const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
  const s = f * f * (3 - 2 * f);
  const saida: Pose = { ...base };
  for (const j of JUNTAS) {
    const [pa, pb] = [a[j], b[j]];
    if (!pa && !pb) continue;
    const parado = base[j] ?? ZERO;
    saida[j] = mistura(pa ?? parado, pb ?? parado, s);
  }
  if (a.desce !== undefined || b.desce !== undefined) {
    const d = base.desce ?? 0;
    saida.desce = (a.desce ?? d) + ((b.desce ?? d) - (a.desce ?? d)) * s;
  }
  return saida;
}

/** Passada, com a fase dada pela distância percorrida: o pé não escorrega. */
export function passada(fase: number, forca: number, correndo: boolean): Pose {
  const s = Math.sin(fase);
  const c = Math.cos(fase);
  const amplitude = (correndo ? 0.85 : 0.5) * forca;
  const dobra = (correndo ? 1.4 : 0.75) * forca;
  const cotovelo = correndo ? -1.35 : -0.3;
  return {
    desce: Math.abs(c) * 0.03 * forca,
    quadril: [0, s * 0.1 * forca, 0],
    tronco: [correndo ? 0.2 : 0.05, -s * 0.12 * forca, 0],
    coxa_e: [-s * amplitude, 0, 0.02],
    joelho_e: [Math.max(0, c) * dobra + 0.06, 0, 0],
    pe_e: [s * 0.18 * forca, 0, 0],
    coxa_d: [s * amplitude, 0, -0.02],
    joelho_d: [Math.max(0, -c) * dobra + 0.06, 0, 0],
    pe_d: [-s * 0.18 * forca, 0, 0],
    ombro_e: [s * amplitude * 0.8, 0, 0.1],
    cotovelo_e: [cotovelo, 0, 0],
    ombro_d: [-s * amplitude * 0.8, 0, -0.1],
    cotovelo_d: [cotovelo, 0, 0],
  };
}
