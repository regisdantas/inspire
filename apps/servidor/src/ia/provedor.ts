import type { z } from 'zod';

export const AGENTES = [
  'inconsciente',
  'pensamentos',
  'decisao',
  'reflexao',
  'npc',
  'diretora',
] as const;
export type NomeAgente = (typeof AGENTES)[number];

export interface PedidoIA<T> {
  agente: NomeAgente;
  versao: string;
  /** Parte fixa: vem primeiro para aproveitar o cache. */
  instrucoes: string;
  entrada: string;
  esquema: z.ZodType<T>;
  raciocinio: 'none' | 'low';
}

export interface Uso {
  tokens_entrada: number;
  tokens_cache: number;
  tokens_saida: number;
  custo_usd: number;
}

export interface RespostaIA<T> {
  dados: T;
  uso: Uso;
  modelo: string;
}

export interface ProvedorIA {
  readonly modelo: string;
  gerar<T>(pedido: PedidoIA<T>, sinal: AbortSignal): Promise<RespostaIA<T>>;
  embutir(textos: readonly string[]): Promise<{ vetores: number[][]; uso: Uso }>;
}

/** A IA não respondeu depois de todas as tentativas. A sessão pausa; nada é inventado. */
export class IAIndisponivel extends Error {
  readonly agente: string;
  constructor(agente: string, causa: unknown) {
    super(`A IA não respondeu (${agente}): ${causa instanceof Error ? causa.message : causa}`);
    this.name = 'IAIndisponivel';
    this.agente = agente;
  }
}
