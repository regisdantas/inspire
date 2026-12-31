import type { Angulo } from '@inspire/contratos';
import { createStore } from 'zustand/vanilla';

export interface Legenda {
  tipo: 'fala' | 'pensamento' | 'narracao';
  nome: string | null;
  texto: string;
}

/** O que a cena manda mostrar por cima dela. Nenhum número de emoção passa por aqui. */
export interface EstadoDaTela {
  legenda: Legenda | null;
  /** Abertura de cena: título e hora da história. */
  cartao: { titulo: string; hora: string } | null;
  /** Ângulo travado pelo espectador; nulo é o Automático da Diretora. */
  angulo: Angulo | null;
}

export const tela = createStore<EstadoDaTela>(() => ({
  legenda: null,
  cartao: null,
  angulo: null,
}));
