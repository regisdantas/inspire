import type { Ambiente } from '@inspire/contratos';
import type { Mudanca } from '../som/receitas.ts';

export type ClimaDoSom = Pick<Ambiente, 'chuva' | 'vento' | 'mar' | 'trovoada' | 'luz'>;

/** O que o palco pede ao som. A trilha e os ruídos de verdade moram atrás desta interface. */
export interface Sonoplastia {
  ambiente(som: string, clima: ClimaDoSom): void;
  /** Tensão da trilha, de 0 a 5. */
  trilha(tensao: number): void;
  /** Um som do mapa, pelo id. */
  tocar(som: string): void;
  /** Um objeto mudou de estado em cena. */
  objeto(m: Mudanca): void;
  /** Alguém pôs o pé no chão. `naTerra`: fora do piso do lugar. */
  passo(naTerra: boolean, forca: number): void;
  trovao(): void;
  /** No pensamento o mundo fica abafado; em qualquer voz, mais baixo. */
  sobVoz(modo: 'fala' | 'pensamento' | null): void;
  /** Coração e fôlego da protagonista, de 0 a 1. */
  corpo(e: { coracao: number; folego: number; abafado: number }): void;
  /** Cena parada ou fechada: sobra só o lugar, bem baixo, ou nada. */
  recolher(quanto: 'nada' | 'pausa' | 'silencio'): void;
}

export const SEM_SOM: Sonoplastia = {
  ambiente: () => undefined,
  trilha: () => undefined,
  tocar: () => undefined,
  objeto: () => undefined,
  passo: () => undefined,
  trovao: () => undefined,
  sobVoz: () => undefined,
  corpo: () => undefined,
  recolher: () => undefined,
};
