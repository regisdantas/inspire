import { VELOCIDADE } from '@inspire/cliente';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Qualidade } from './cena/pos.ts';

export type Legendas = 'tudo' | 'vozes' | 'nada';

export interface Preferencias {
  velocidade: number;
  /** Volumes de 0 a 1. */
  volume_voz: number;
  volume_ambiente: number;
  volume_trilha: number;
  vozes: boolean;
  legendas: Legendas;
  qualidade: Qualidade;
  reduzido: boolean;
  mudar(p: Partial<Omit<Preferencias, 'mudar'>>): void;
}

export const usarPreferencias = create<Preferencias>()(
  persist(
    (set) => ({
      velocidade: VELOCIDADE.padrao,
      volume_voz: 1,
      volume_ambiente: 0.7,
      volume_trilha: 0.5,
      vozes: true,
      legendas: 'tudo',
      qualidade: 'alta',
      reduzido: matchMedia('(prefers-reduced-motion: reduce)').matches,
      mudar: (p) => set(p),
    }),
    { name: 'inspire-jogo' },
  ),
);
