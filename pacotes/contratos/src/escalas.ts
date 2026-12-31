import { z } from 'zod';

/** Escala de Intensidade: emoções, instintos, sensações e confiança. */
export const INTENSIDADES = [
  'ausente',
  'muito baixa',
  'baixa',
  'média',
  'alta',
  'muito alta',
] as const;
export const Intensidade = z.enum(INTENSIDADES);
export type Intensidade = z.infer<typeof Intensidade>;

export const NivelIntensidade = z.number().int().min(0).max(5);
export type NivelIntensidade = number;

/** Escala de Peso: temperamento, personalidade, crenças, conhecimentos, importância. */
export const PESOS = ['baixo', 'médio', 'alto'] as const;
export const Peso = z.enum(PESOS);
export type Peso = z.infer<typeof Peso>;

export const NivelPeso = z.number().int().min(1).max(3);
export type NivelPeso = number;

export function nomeIntensidade(nivel: number): Intensidade {
  const limitado = Math.max(0, Math.min(5, Math.round(nivel)));
  return INTENSIDADES[limitado] as Intensidade;
}

export function nivelIntensidade(nome: Intensidade): NivelIntensidade {
  return INTENSIDADES.indexOf(nome);
}

export function nomePeso(nivel: number): Peso {
  const limitado = Math.max(1, Math.min(3, Math.round(nivel)));
  return PESOS[limitado - 1] as Peso;
}

export function nivelPeso(nome: Peso): NivelPeso {
  return PESOS.indexOf(nome) + 1;
}
