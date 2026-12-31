import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Cenario, Vetor3 } from '@inspire/contratos';
import { parse } from 'yaml';
import { colisoesDe, folhaFechada, plantaDe, tapamDe } from '../src/cena/planta.ts';
import { tapadoPor } from '../src/cena/objetos.ts';
import type { Corpo, Set as Cena } from '../src/cena/planos.ts';

type Lugar = Cenario['lugares'][number];

/** O mapa de verdade, lido como dado: os planos precisam caber nele, não em uma sala inventada. */
export const mapa = parse(
  readFileSync(
    fileURLToPath(new URL('../../../mapas/mare-de-dentro/mapa.yaml', import.meta.url)),
    'utf8',
  ),
) as {
  id: string;
  lugares: Lugar[];
  sons: { id: string }[];
  objetos: {
    id: string;
    lugar: string;
    posicao: Vetor3;
    rotacao?: number;
    modelo: string | null;
    estados: Record<string, { modelo?: string }>;
  }[];
};

export const planta = plantaDe(mapa.id);
export const lugar = (id: string) => mapa.lugares.find((l) => l.id === id)!;

export function corpoEm(id: string, l: Lugar, ponto: string, sentada = false): Corpo {
  const p = l.pontos.find((x) => x.id === ponto)!;
  const r = (p.rotacao * Math.PI) / 180;
  const [x, y, z] = p.posicao;
  const a = sentada ? -0.43 : 0;
  const em = (frente: number, alto: number): Vetor3 => [
    x + Math.sin(r) * frente,
    y + alto + a,
    z + Math.cos(r) * frente,
  ];
  return {
    id,
    olhos: em(0.07, 1.56),
    peito: em(0, 1.25),
    maos: em(0.2, 0.85),
    pes: p.posicao,
    rotacao: r,
  };
}

/** No quarto só se entra com a porta aberta ou arrombada. */
const ABERTA: Record<string, string> = { porta_quarto: 'objetos/porta_aberta' };

export function cenaEm(
  id: string,
  heroi: [ponto: string, sentada?: boolean],
  outro?: [string, boolean?],
  modelos = id === 'quarto_anselmo' ? ABERTA : {},
): Cena {
  const l = lugar(id);
  const corpos = new Map([['helena', corpoEm('helena', l, ...heroi)]]);
  if (outro) corpos.set('iara', corpoEm('iara', l, ...outro));
  return {
    lugar: l,
    corpos,
    objetos: new Map(),
    protagonista: 'helena',
    parceiro: outro ? 'iara' : null,
    colisoes: [
      ...colisoesDe(planta, l.conjunto),
      ...tapamDe(planta, l.conjunto),
      ...planta.conjuntos[l.conjunto]!.flatMap((p) =>
        p.forma === 'porta' ? [folhaFechada(p)] : [],
      ),
      ...mapa.objetos
        .filter((o) => lugar(o.lugar).conjunto === l.conjunto)
        .flatMap((o) => tapadoPor(modelos[o.id] ?? o.modelo, o.posicao, o.rotacao ?? 0)),
    ],
    olhar: null,
  };
}
