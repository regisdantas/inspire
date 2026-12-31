import { CATEGORIAS_REGISTRO, type CategoriaRegistro } from '@inspire/contratos';
import { VELOCIDADE } from '@inspire/cliente';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Cursor {
  tick: number;
  ordem: number;
}

interface Preferencias {
  visiveis: CategoriaRegistro[];
  velocidade: number;
  voz: boolean;
  faixas: [number, number, number];
  aba: string;
  /** Até onde o console já revelou. Não é preferência: não vai para o disco. */
  cursor: Cursor;
  lendo: string | null;
  alternar(c: CategoriaRegistro): void;
  mudar(
    p: Partial<Pick<Preferencias, 'velocidade' | 'voz' | 'faixas' | 'aba' | 'cursor' | 'lendo'>>,
  ): void;
}

const OCULTAS: CategoriaRegistro[] = ['ia', 'sistema'];

export const usarPreferencias = create<Preferencias>()(
  persist(
    (set) => ({
      visiveis: CATEGORIAS_REGISTRO.filter((c) => !OCULTAS.includes(c)),
      velocidade: VELOCIDADE.padrao,
      voz: true,
      faixas: [27, 33, 40],
      aba: 'temperamento',
      cursor: { tick: 0, ordem: 0 },
      lendo: null,
      alternar: (c) =>
        set((s) => ({
          visiveis: s.visiveis.includes(c) ? s.visiveis.filter((x) => x !== c) : [...s.visiveis, c],
        })),
      mudar: (p) => set(p),
    }),
    {
      name: 'inspire-debug',
      partialize: ({ visiveis, velocidade, voz, faixas, aba }) => ({
        visiveis,
        velocidade,
        voz,
        faixas,
        aba,
      }),
    },
  ),
);
