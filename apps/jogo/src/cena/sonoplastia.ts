/** O que o palco pede ao som. A trilha e os ruídos de verdade moram atrás desta interface. */
export interface Sonoplastia {
  ambiente(
    som: string,
    clima: { chuva: number; vento: number; mar: number; trovoada: boolean },
  ): void;
  /** Tensão da trilha, de 0 a 5. */
  trilha(tensao: number): void;
  tocar(som: string): void;
  trovao(): void;
  /** No pensamento o mundo fica abafado; em qualquer voz, mais baixo. */
  sobVoz(modo: 'fala' | 'pensamento' | null): void;
  /** Coração e fôlego da protagonista, de 0 a 1. */
  corpo(e: { coracao: number; folego: number; abafado: number }): void;
  pausar(sim: boolean): void;
}

export const SEM_SOM: Sonoplastia = {
  ambiente: () => undefined,
  trilha: () => undefined,
  tocar: () => undefined,
  trovao: () => undefined,
  sobVoz: () => undefined,
  corpo: () => undefined,
  pausar: () => undefined,
};
