import type { Uso } from './provedor.ts';

/** Dólares por milhão de tokens. Conferido em 30/12/2026 em rastreadores públicos de preço. */
const PRECOS: Record<string, { entrada: number; cache: number; saida: number }> = {
  'gpt-6-luna': { entrada: 0.1, cache: 0.01, saida: 0.5 },
  'text-embedding-3-small': { entrada: 0.02, cache: 0.02, saida: 0 },
};
/** Modelo sem preço conhecido é cobrado pelo teto, para o limite de gasto nunca ser otimista. */
const TETO = { entrada: 5, cache: 5, saida: 25 };

export function calcularUso(
  modelo: string,
  tokens: { entrada: number; cache: number; saida: number },
): Uso {
  const nome = Object.keys(PRECOS).find((m) => modelo === m || modelo.startsWith(`${m}-20`));
  const p = (nome && PRECOS[nome]) || TETO;
  const cheio = Math.max(0, tokens.entrada - tokens.cache);
  return {
    tokens_entrada: tokens.entrada,
    tokens_cache: tokens.cache,
    tokens_saida: tokens.saida,
    custo_usd: (cheio * p.entrada + tokens.cache * p.cache + tokens.saida * p.saida) / 1_000_000,
  };
}
