/** Sorteio repetível: a mesma semente devolve sempre a mesma sequência. */
export interface Sorteio {
  /** Número em [0, 1). */
  proximo(): number;
  uuid(): string;
}

function resumo(texto: string): number {
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function criarSorteio(semente: string): Sorteio {
  let a = resumo(semente);
  const proximo = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const uuid = () => {
    let hex = '';
    for (let i = 0; i < 32; i++) {
      if (i === 12) hex += '4';
      else if (i === 16) hex += (8 + Math.floor(proximo() * 4)).toString(16);
      else hex += Math.floor(proximo() * 16).toString(16);
    }
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
  return { proximo, uuid };
}

/** Escolhe um índice com chance proporcional ao peso. */
export function sortearPorPeso(pesos: readonly number[], valor: number): number {
  const total = pesos.reduce((s, p) => s + p, 0);
  if (total <= 0) return 0;
  let alvo = valor * total;
  for (let i = 0; i < pesos.length; i++) {
    alvo -= pesos[i] ?? 0;
    if (alvo < 0) return i;
  }
  return pesos.length - 1;
}
