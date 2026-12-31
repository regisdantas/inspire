import type { Expressao } from '@inspire/contratos';

/** Formas de expressão gravadas em cada rosto. */
export const FORMAS = [
  'piscar',
  'olhos_abertos',
  'olhos_apertados',
  'sobrancelha_sobe',
  'sobrancelha_desce',
  'sobrancelha_triste',
  'boca_aberta',
  'sorriso',
  'boca_triste',
  'labios_apertados',
  'bico',
  'nariz_franzido',
  'olhar_esquerda',
  'olhar_direita',
  'olhar_cima',
  'olhar_baixo',
] as const;
export type Forma = (typeof FORMAS)[number];
export type Cara = Partial<Record<Forma, number>>;

/** Expressão da batida → rosto. Contida: a cena é lida de perto. */
export const CARAS: Record<Expressao, Cara> = {
  neutra: {},
  atenta: { sobrancelha_sobe: 0.22, olhos_abertos: 0.22 },
  tensa: { sobrancelha_desce: 0.45, labios_apertados: 0.5, olhos_apertados: 0.2 },
  triste: {
    sobrancelha_triste: 0.85,
    boca_triste: 0.55,
    olhos_apertados: 0.28,
    olhar_baixo: 0.18,
  },
  terna: { sorriso: 0.38, sobrancelha_triste: 0.28, olhos_apertados: 0.22 },
  assustada: {
    olhos_abertos: 0.95,
    sobrancelha_sobe: 0.6,
    sobrancelha_triste: 0.55,
    boca_aberta: 0.2,
  },
  dura: { sobrancelha_desce: 0.85, labios_apertados: 0.65, olhos_apertados: 0.38 },
  sorriso: { sorriso: 0.75, olhos_apertados: 0.32, sobrancelha_sobe: 0.12 },
  surpresa: { olhos_abertos: 0.85, sobrancelha_sobe: 0.9, boca_aberta: 0.3 },
  dor: {
    piscar: 0.5,
    sobrancelha_triste: 0.9,
    sobrancelha_desce: 0.35,
    nariz_franzido: 0.6,
    boca_triste: 0.5,
    boca_aberta: 0.14,
  },
  cansada: { piscar: 0.3, sobrancelha_triste: 0.35, boca_triste: 0.25 },
};

/** Boca que fala: sem o áudio à mão, um ritmo de sílabas com vogais que se alternam. */
export function silabas(t: number): { aberta: number; bico: number; sorriso: number } {
  const ritmo = Math.sin(t * 15.5) * 0.55 + Math.sin(t * 9.7 + 1.3) * 0.45;
  const pausa = Math.sin(t * 1.9) * 0.5 + Math.sin(t * 0.83 + 2) * 0.5 > -0.62 ? 1 : 0.12;
  const vogal = Math.sin(t * 4.1) * 0.5 + Math.sin(t * 6.3 + 0.7) * 0.5;
  return {
    aberta: Math.max(0, ritmo * 0.5 + 0.28) * 0.62 * pausa,
    bico: Math.max(0, vogal) * 0.5 * pausa,
    sorriso: Math.max(0, -vogal) * 0.22 * pausa,
  };
}

/** Piscada natural: curta, a cada três a seis segundos, às vezes dupla. */
export function piscada(t: number, semente: number): number {
  const ciclo = 4.6 + Math.sin(semente * 12.9) * 1.1;
  const volta = Math.floor(t / ciclo);
  const fase = t - volta * ciclo;
  const curva = (x: number) => (x > 0 && x < 0.19 ? Math.sin((x / 0.19) * Math.PI) ** 0.7 : 0);
  const dupla = Math.sin(volta * 7.31 + semente) > 0.62 ? curva(fase - 0.3) : 0;
  return Math.max(curva(fase), dupla);
}
