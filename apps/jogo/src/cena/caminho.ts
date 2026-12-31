import type { Vetor3 } from '@inspire/contratos';
import type { Caixa } from './planta.ts';

const PASSO = 0.2;
const CORPO = 0.24;

export interface Piso {
  /** Áreas onde se pode pisar, em planta. */
  areas: readonly Caixa[];
  obstaculos: readonly Caixa[];
}

/** Caminho a pé entre dois pontos do mesmo piso, desviando de móveis e paredes. */
export function caminhar(de: Vetor3, para: Vetor3, piso: Piso): Vetor3[] {
  const y = de[1];
  const barram = piso.obstaculos.filter((o) => o.max[1] > y + 0.25 && o.min[1] < y + 1.7);
  const area = piso.areas;
  if (!area.length) return [para];
  const x0 = Math.min(...area.map((a) => a.min[0])) - PASSO;
  const z0 = Math.min(...area.map((a) => a.min[2])) - PASSO;
  const colunas = Math.ceil((Math.max(...area.map((a) => a.max[0])) - x0) / PASSO) + 2;
  const linhas = Math.ceil((Math.max(...area.map((a) => a.max[2])) - z0) / PASSO) + 2;
  const pos = (i: number): [number, number] => [
    x0 + (i % colunas) * PASSO,
    z0 + Math.floor(i / colunas) * PASSO,
  ];
  const celula = (p: Vetor3) =>
    Math.round((p[0] - x0) / PASSO) + Math.round((p[2] - z0) / PASSO) * colunas;
  const livre = (x: number, z: number) =>
    // Folga nas áreas para a soleira das portas ligar os cômodos.
    area.some(
      (a) => x > a.min[0] - 0.2 && x < a.max[0] + 0.2 && z > a.min[2] - 0.2 && z < a.max[2] + 0.2,
    ) &&
    !barram.some(
      (o) =>
        x > o.min[0] - CORPO &&
        x < o.max[0] + CORPO &&
        z > o.min[2] - CORPO &&
        z < o.max[2] + CORPO,
    );
  const inicio = celula(de);
  const fim = celula(para);
  // As pontas valem mesmo encostadas em um móvel: é lá que se senta e se mexe nas coisas.
  const perto = (i: number, alvo: Vetor3) => {
    const [x, z] = pos(i);
    return Math.hypot(x - alvo[0], z - alvo[2]) < 0.55;
  };
  const passavel = (i: number) => {
    const [x, z] = pos(i);
    return livre(x, z) || perto(i, de) || perto(i, para);
  };
  const custo = new Map([[inicio, 0]]);
  const veio = new Map<number, number>();
  const abertos = new Set([inicio]);
  const [fx, fz] = pos(fim);
  const falta = (i: number) => {
    const [x, z] = pos(i);
    return Math.hypot(x - fx, z - fz);
  };
  while (abertos.size) {
    let atual = -1;
    let melhor = Infinity;
    for (const i of abertos) {
      const f = custo.get(i)! + falta(i);
      if (f < melhor) [atual, melhor] = [i, f];
    }
    if (atual === fim) break;
    abertos.delete(atual);
    const cx = atual % colunas;
    const cz = Math.floor(atual / colunas);
    for (const [dx, dz] of VIZINHOS) {
      if (cx + dx < 0 || cx + dx >= colunas || cz + dz < 0 || cz + dz >= linhas) continue;
      const v = atual + dx + dz * colunas;
      if (!passavel(v)) continue;
      const novo = custo.get(atual)! + Math.hypot(dx, dz) * PASSO;
      if (novo >= (custo.get(v) ?? Infinity)) continue;
      custo.set(v, novo);
      veio.set(v, atual);
      abertos.add(v);
    }
  }
  if (!veio.has(fim) && fim !== inicio) return [para];
  const celulas: number[] = [];
  for (let i: number | undefined = fim; i !== undefined && i !== inicio; i = veio.get(i)) {
    celulas.unshift(i);
  }
  const pontos = celulas.map((i): Vetor3 => {
    const [x, z] = pos(i);
    return [x, y, z];
  });
  if (pontos.length) pontos[pontos.length - 1] = para;
  else pontos.push(para);
  return alisar([de, ...pontos], livre).slice(1);
}

const VIZINHOS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Tira os degraus da grade: pula para o ponto mais distante em linha livre. */
function alisar(pontos: Vetor3[], livre: (x: number, z: number) => boolean): Vetor3[] {
  const reto = (a: Vetor3, b: Vetor3) => {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let t = PASSO; t < d; t += PASSO / 2) {
      if (!livre(a[0] + ((b[0] - a[0]) * t) / d, a[2] + ((b[2] - a[2]) * t) / d)) return false;
    }
    return true;
  };
  const saida = [pontos[0]!];
  let i = 0;
  while (i < pontos.length - 1) {
    let j = pontos.length - 1;
    while (j > i + 1 && !reto(pontos[i]!, pontos[j]!)) j--;
    saida.push(pontos[j]!);
    i = j;
  }
  return saida;
}
