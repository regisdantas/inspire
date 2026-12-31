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
  | (Comum & Caixa & { forma?: 'caixa'; colide: boolean; movel?: boolean })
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

/** Folha encostada no batente. Quem anda abre e passa; a câmera, não. */
export function folhaFechada(p: Extract<Peca, { forma: 'porta' }>): Caixa {
  const [x, y, z] = p.eixo;
  return { min: [x, y, z - 0.04], max: [x + p.largura, y + p.altura, z + 0.04] };
}
