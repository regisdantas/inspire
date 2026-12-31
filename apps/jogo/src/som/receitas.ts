import type { ClimaDoSom } from '../cena/sonoplastia.ts';

/**
 * O que soa em cada lugar e em cada tensão. Só contas: quem toca é `som-do-navegador.ts`.
 * Os nomes são os arquivos de `arte/exportados/sons/`, sem a extensão.
 */

const entre01 = (x: number) => Math.max(0, Math.min(1, x));

type Mistura = Record<string, number>;
type Camada = (c: ClimaDoSom) => Mistura;

const mar =
  (g: number): Camada =>
  (c) => ({
    'lacos/mar_perto': g * entre01(1.15 - c.mar * 0.17) * (0.55 + c.mar * 0.15),
    'lacos/mar_bravo': g * entre01((c.mar - 2) / 3),
  });
const marLonge =
  (g: number): Camada =>
  (c) => ({ 'lacos/mar_longe': g * (0.45 + c.mar * 0.13) });
const vento =
  (g: number): Camada =>
  (c) => ({
    'lacos/vento_brando': g * entre01(0.35 + c.vento * 0.3) * (c.vento > 3 ? 0.5 : 1),
    'lacos/vento_forte': g * entre01((c.vento - 2) / 3),
  });
const fresta =
  (g: number): Camada =>
  (c) => ({ 'lacos/vento_na_fresta': g * entre01((c.vento - 0.5) / 4) });
const chuva =
  (g: number): Camada =>
  (c) => ({ 'lacos/chuva_fora': g * (c.chuva / 5) ** 0.7 });
const telhado =
  (g: number): Camada =>
  (c) => ({ 'lacos/chuva_no_telhado': g * (c.chuva / 5) ** 0.7 });
const marola =
  (g: number): Camada =>
  (c) => ({ 'lacos/agua_no_pier': g * (0.6 + c.mar * 0.12) });

/** Som solto, de vez em quando. `cada`: segundos entre um e outro, sorteados nessa faixa. */
export interface Avulso {
  sons: string[];
  cada: [number, number];
  ganho: number;
  quando?: (c: ClimaDoSom) => boolean;
}
const RANGIDOS: Avulso = {
  sons: ['avulsos/rangido_1', 'avulsos/rangido_2', 'avulsos/rangido_3'],
  cada: [16, 48],
  ganho: 0.3,
  quando: (c) => c.vento >= 1,
};
const ESTALOS: Avulso = {
  sons: ['avulsos/estalo_1', 'avulsos/estalo_2'],
  cada: [12, 40],
  ganho: 0.25,
};
const GAIVOTAS: Avulso = {
  sons: ['avulsos/gaivota_1', 'avulsos/gaivota_2', 'avulsos/gaivota_3'],
  cada: [9, 30],
  ganho: 0.28,
  quando: (c) => c.chuva < 2 && c.vento < 4 && ['tarde', 'amanhecer', 'crepusculo'].includes(c.luz),
};

export type Chao = 'madeira' | 'ferro' | 'pedra' | 'terra';
interface Lugar {
  camadas: Camada[];
  avulsos: Avulso[];
  chao: Chao;
}

/** Por `som` do lugar, no mapa. */
export const LUGARES: Record<string, Lugar> = {
  varanda: {
    camadas: [mar(0.55), vento(0.7), telhado(0.8), chuva(0.55)],
    avulsos: [GAIVOTAS],
    chao: 'madeira',
  },
  cozinha: {
    camadas: [marLonge(0.6), fresta(0.6), telhado(1)],
    avulsos: [RANGIDOS, ESTALOS],
    chao: 'madeira',
  },
  quarto: {
    camadas: [marLonge(0.45), fresta(0.85), telhado(0.9)],
    avulsos: [RANGIDOS, ESTALOS],
    chao: 'madeira',
  },
  galpao: {
    camadas: [mar(0.5), marola(0.6), vento(0.45), telhado(0.9)],
    avulsos: [RANGIDOS, GAIVOTAS],
    chao: 'madeira',
  },
  pier: {
    camadas: [mar(0.9), marola(1), vento(1), chuva(1)],
    avulsos: [RANGIDOS, GAIVOTAS],
    chao: 'madeira',
  },
  farol_base: {
    camadas: [marLonge(0.6), fresta(0.9), chuva(0.25)],
    avulsos: [ESTALOS],
    chao: 'pedra',
  },
  farol_escada: {
    camadas: [marLonge(0.4), fresta(1.1)],
    avulsos: [ESTALOS],
    chao: 'ferro',
  },
  sala_lanterna: {
    camadas: [marLonge(0.5), vento(0.55), fresta(0.8), chuva(0.6)],
    avulsos: [ESTALOS],
    chao: 'ferro',
  },
  varandim: {
    camadas: [marLonge(1.1), vento(1.15), chuva(0.8)],
    avulsos: [GAIVOTAS],
    chao: 'ferro',
  },
  mar_aberto: { camadas: [mar(1.1), vento(1.1), chuva(1)], avulsos: [], chao: 'madeira' },
};

/** Volume de cada laço em um lugar, com o tempo que faz. Quem não aparece fica mudo. */
export function misturar(som: string, clima: ClimaDoSom): Mistura {
  const total: Mistura = {};
  for (const camada of LUGARES[som]?.camadas ?? [])
    for (const [laco, g] of Object.entries(camada(clima)))
      if (g > 0.01) total[laco] = Math.max(total[laco] ?? 0, g);
  return total;
}

// ------------------------------------------------------------------ trilha

export const CAMADAS_DA_TRILHA = [
  'trilha/1_cama',
  'trilha/2_piano',
  'trilha/3_violoncelo',
  'trilha/4_pulso',
  'trilha/5_tensao',
] as const;

/** Volume das cinco camadas em cada tensão, de 0 a 5. */
const POR_TENSAO: readonly (readonly number[])[] = [
  [0.4, 0, 0, 0, 0],
  [0.7, 0.95, 0, 0, 0],
  [0.85, 1, 0.4, 0, 0],
  [0.95, 0.85, 0.9, 0.25, 0],
  [0.9, 0.5, 1, 0.85, 0.4],
  [0.7, 0.3, 0.9, 1, 1],
];
/** Cena calma respira: a cada quatro voltas da peça, uma fica quase vazia e outra em silêncio. */
const VOLTAS_CALMAS: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [1, 0, 1, 1, 1],
  [1, 1, 0.5, 1, 1],
  [0, 0, 0, 0, 0],
];

export function camadasDaTrilha(tensao: number, volta: number): number[] {
  const nivel = Math.max(0, Math.min(5, Math.round(tensao)));
  const presenca = nivel <= 2 ? VOLTAS_CALMAS[volta % VOLTAS_CALMAS.length]! : VOLTAS_CALMAS[0]!;
  return POR_TENSAO[nivel]!.map((g, i) => g * presenca[i]!);
}

// ------------------------------------------------------------------ efeitos

/** Sons do mapa que não são só tocar o arquivo de mesmo nome: a linha chia enquanto a voz fala. */
export const SOB_A_VOZ: Record<string, string> = {
  mensagem_do_pai: 'lacos/chiado_de_telefone',
};
/** O que vem de longe na história soa mais baixo que o que está na mão. */
const DISTANCIA: Record<string, number> = {
  buzina: 0.35,
  canto_do_cais: 0.6,
  celular_vibrando: 0.65,
  motor_da_lente: 0.7,
};
export const volumeDoMapa = (som: string) => DISTANCIA[som] ?? 0.9;
export const arquivoDoMapa = (som: string) => SOB_A_VOZ[som] ?? `mapa/${som}`;

/** Objetos que fazem barulho ao mudar de forma ou acender, por modelo. */
const AO_MUDAR: Record<string, string> = {
  'objetos/xicaras_quebradas': 'objetos/louca_quebrando',
  'objetos/lampiao_quebrado': 'objetos/vidro_quebrando',
  'objetos/lata_aberta': 'objetos/lata',
  'objetos/porta_aberta': 'objetos/porta_abrindo',
  'objetos/diario_aberto': 'objetos/papel',
  'objetos/corda_esticada': 'mapa/corda_esticando',
};
const AO_ACENDER: Record<string, string> = {
  'objetos/vela': 'objetos/fosforo',
  'objetos/lampiao': 'objetos/fosforo',
  'objetos/holofote': 'objetos/interruptor',
  'objetos/lente': 'mapa/motor_da_lente',
};
export interface Mudanca {
  modelo: string | null;
  /** O modelo é outro: abriu, quebrou, esticou. */
  virou: boolean;
  acendeu: boolean;
}
export function somDaMudanca({ modelo, virou, acendeu }: Mudanca): string | null {
  if (!modelo) return null;
  return (
    (acendeu ? AO_ACENDER[modelo] : undefined) ?? (virou ? AO_MUDAR[modelo] : undefined) ?? null
  );
}

export const PASSOS: Record<Chao, string[]> = {
  madeira: [1, 2, 3, 4].map((i) => `passos/madeira_${i}`),
  ferro: [1, 2, 3, 4].map((i) => `passos/ferro_${i}`),
  pedra: [1, 2, 3].map((i) => `passos/pedra_${i}`),
  terra: [1, 2, 3].map((i) => `passos/terra_${i}`),
};
export const TROVOES = {
  perto: ['avulsos/trovao_1'],
  longe: ['avulsos/trovao_2', 'avulsos/trovao_3'],
};
export const CORACAO = 'corpo/coracao';
export const FOLEGO = 'corpo/folego';

/** Tudo o que alguma receita pode pedir: serve para baixar e para os testes conferirem. */
export function todosOsSons(): string[] {
  const forte = { chuva: 5, vento: 5, mar: 5, trovoada: true, luz: 'tarde' } as const;
  const calmo = { chuva: 0, vento: 1, mar: 1, trovoada: false, luz: 'tarde' } as const;
  return [
    ...new Set([
      ...Object.keys(LUGARES).flatMap((l) =>
        [forte, calmo].flatMap((c) => Object.keys(misturar(l, c))),
      ),
      ...Object.values(LUGARES).flatMap((l) => l.avulsos.flatMap((a) => a.sons)),
      ...CAMADAS_DA_TRILHA,
      ...Object.values(SOB_A_VOZ),
      ...Object.values(AO_MUDAR),
      ...Object.values(AO_ACENDER),
      ...Object.values(PASSOS).flat(),
      ...TROVOES.perto,
      ...TROVOES.longe,
      CORACAO,
      FOLEGO,
    ]),
  ];
}
