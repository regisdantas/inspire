import type { Vetor3 } from '@inspire/contratos';
import mareDeDentro from '../../../../arte/plantas/mare-de-dentro.json';

/** Caixa sólida em metros: segura a câmera e o caminho dos personagens. */
export interface Caixa {
  min: Vetor3;
  max: Vetor3;
}

interface Comum {
  id: string;
  cor: string;
  material: string;
}
export type Peca =
  /** `tapa`: ninguém esbarra, mas a câmera não vê através. */
  | (Comum & Caixa & { forma?: 'caixa'; colide: boolean; movel?: boolean; tapa?: boolean })
  | (Comum & {
      forma: 'anel';
      centro: [number, number];
      raio_interno: number;
      raio_externo: number;
      y: [number, number];
      vao?: { angulo: number; abertura: number; raio_interno: number };
    })
  | (Comum & {
      forma: 'torre';
      centro: [number, number];
      raio_base: number;
      raio_topo: number;
      raio_interno: number;
      y: [number, number];
      porta: { angulo: number; largura: number; altura: number };
      faixas: string[];
    })
  | (Comum & {
      forma: 'escada_caracol';
      centro: [number, number];
      raio_interno: number;
      raio_externo: number;
      y: [number, number];
      degraus: number;
      por_volta: number;
      angulo_inicial: number;
    })
  | (Comum & {
      forma: 'grade_circular';
      centro: [number, number];
      raio: number;
      y: [number, number];
      barras: number;
    })
  | (Comum & {
      forma: 'gaiola';
      centro: [number, number];
      raio: number;
      y: [number, number];
      montantes: number;
      base: number;
      porta: { angulo: number; largura: number };
      /** O montante fechado de chapa até o alto, em vez de vidro. */
      chapa: { angulo: number; altura: number };
    })
  | (Comum & { forma: 'cone'; centro: [number, number]; raio: number; y: [number, number] })
  /** Folha que abre sozinha quando alguém passa. */
  | (Comum & { forma: 'porta'; eixo: Vetor3; largura: number; altura: number; abre: number })
  /** Duas águas sobre um retângulo, com a cumeeira no eixo X. */
  | (Comum & Caixa & { forma: 'telhado' })
  | (Comum & { forma: 'roda'; centro: Vetor3; raio: number; largura: number });

export interface LuzFixa {
  id: string;
  conjunto: string;
  posicao: Vetor3;
  cor: string;
  intensidade: number;
  alcance: number;
  acesa_em: string[];
}

export interface Planta {
  mapa: string;
  conjuntos: Record<string, Peca[]>;
  luzes: LuzFixa[];
}

const PLANTAS: Record<string, Planta> = {
  'mare-de-dentro': mareDeDentro as unknown as Planta,
};

export function plantaDe(mapa: string): Planta {
  const planta = PLANTAS[mapa];
  if (!planta) throw new Error(`O mapa ${mapa} não tem planta em arte/plantas`);
  return planta;
}

/** Torre redonda vista como anel de caixas: basta para a câmera não atravessar a parede. */
function caixasDaTorre(p: Extract<Peca, { forma: 'torre' }>): Caixa[] {
  const n = 28;
  return Array.from({ length: n }, (_, i): Caixa | null => {
    const graus = (i / n) * 360;
    const diferenca = Math.abs(((graus - p.porta.angulo + 540) % 360) - 180);
    const naPorta = diferenca < 14;
    const r = (p.raio_interno + p.raio_base) / 2 + 0.05;
    const [x, z] = [
      p.centro[0] + Math.cos((graus * Math.PI) / 180) * r,
      p.centro[1] + Math.sin((graus * Math.PI) / 180) * r,
    ];
    const piso = naPorta ? p.y[0] + p.porta.altura : p.y[0];
    return { min: [x - 0.29, piso, z - 0.29], max: [x + 0.29, p.y[1], z + 0.29] };
  }).filter((c) => c !== null);
}

export function colisoesDe(planta: Planta, conjunto: string): Caixa[] {
  return (planta.conjuntos[conjunto] ?? []).flatMap((p) => {
    if (p.forma === 'torre') return caixasDaTorre(p);
    if (p.forma === undefined || p.forma === 'caixa') return p.colide ? [p] : [];
    return [];
  });
}

/** Cada degrau do caracol em três caixinhas, do miolo para a parede. */
function degrausDe(p: Extract<Peca, { forma: 'escada_caracol' }>): Caixa[] {
  const alto = (p.y[1] - p.y[0]) / p.degraus;
  const parte = (p.raio_externo - p.raio_interno) / 3;
  return Array.from({ length: p.degraus * 3 }, (_, n): Caixa => {
    const i = Math.floor(n / 3);
    const a = (p.angulo_inicial * Math.PI) / 180 + ((i + 0.5) * Math.PI * 2) / p.por_volta;
    const r = p.raio_interno + parte * ((n % 3) + 0.5);
    const [x, z] = [p.centro[0] + Math.cos(a) * r, p.centro[1] + Math.sin(a) * r];
    const y = p.y[0] + (i + 1) * alto;
    const m = parte / 2;
    return { min: [x - m, y - 0.05, z - m], max: [x + m, y, z + m] };
  });
}

/** O que só atrapalha a câmera: forro da varanda, chapa da lanterna, degraus do farol. */
export function tapamDe(planta: Planta, conjunto: string): Caixa[] {
  return (planta.conjuntos[conjunto] ?? []).flatMap((p) => {
    if (p.forma === 'escada_caracol') return degrausDe(p);
    if (p.forma === 'gaiola') {
      const fatia = 360 / p.montantes;
      const raio = p.raio * Math.cos((fatia / 2) * (Math.PI / 180));
      const meio = (p.chapa.angulo * Math.PI) / 180;
      const [dx, dz] = [Math.cos(meio), Math.sin(meio)];
      const largura = 2 * p.raio * Math.sin((fatia / 2) * (Math.PI / 180));
      return Array.from({ length: 9 }, (_, i): Caixa => {
        const lado = (i / 8 - 0.5) * largura;
        const [x, z] = [p.centro[0] + dx * raio - dz * lado, p.centro[1] + dz * raio + dx * lado];
        return {
          min: [x - 0.05, p.y[0], z - 0.05],
          max: [x + 0.05, p.y[0] + p.chapa.altura, z + 0.05],
        };
      });
    }
    return (p.forma === undefined || p.forma === 'caixa') && p.tapa ? [p] : [];
  });
}

/** Folha encostada no batente. Quem anda abre e passa; a câmera, não. */
export function folhaFechada(p: Extract<Peca, { forma: 'porta' }>): Caixa {
  const [x, y, z] = p.eixo;
  return { min: [x, y, z - 0.04], max: [x + p.largura, y + p.altura, z + 0.04] };
}
