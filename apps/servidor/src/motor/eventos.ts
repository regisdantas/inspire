/** O que aconteceu no mundo durante um tick, antes de virar cena. */
export interface Evento {
  tipo: 'fato' | 'som' | 'resultado' | 'fala' | 'gesto' | 'movimento' | 'voz';
  texto: string;
  /** Só fatos marcantes permitem choque e viram memória longa na hora. */
  marcante: boolean;
  /** Quem fez ou disse. */
  personagem: string | null;
  /** Onde se percebe. Sem lugar, todos percebem. */
  lugar: string | null;
  som: string | null;
  audio: string | null;
  objeto: { id: string; estado: string } | null;
  camera: { lugar: string; camera: string } | null;
  animacao: string | null;
}

export function evento(parcial: Partial<Evento> & Pick<Evento, 'tipo' | 'texto'>): Evento {
  return {
    marcante: false,
    personagem: null,
    lugar: null,
    som: null,
    audio: null,
    objeto: null,
    camera: null,
    animacao: null,
    ...parcial,
  };
}
