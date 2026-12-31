import { z } from 'zod';
import {
  AtributoTemperamento,
  Emocao,
  Instinto,
  MarcaAcao,
  ATRIBUTOS_TEMPERAMENTO,
  TRACOS_PERSONALIDADE,
  TracoPersonalidade,
} from './dominio.ts';
import { Intensidade, nivelPeso, Peso } from './escalas.ts';

export const VERSAO_ESQUEMA_MAPA = 1;

const Id = z
  .string()
  .regex(/^[a-z0-9_]+$/, 'ids usam só letras minúsculas sem acento, números e _');
const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora no formato HH:MM');
/** Metros, Y para cima, mão direita. */
export const Vetor3 = z.tuple([z.number(), z.number(), z.number()]);
export type Vetor3 = z.infer<typeof Vetor3>;

// ---------------------------------------------------------------- condições

export type Condicao =
  | { todas: Condicao[] }
  | { qualquer: Condicao[] }
  | { nao: Condicao }
  | { cena: string }
  | { ticks_na_cena: number }
  | { relogio_a_partir_de: string }
  | { objeto: string; estado: string | string[] }
  | { presente: string; lugar?: string | undefined }
  | { conhece: string; personagem?: string | undefined }
  | { cre: string; personagem?: string | undefined }
  | {
      confianca: {
        de: string;
        em: string;
        minimo?: Intensidade | undefined;
        maximo?: Intensidade | undefined;
      };
    }
  | { peca_revelada: string }
  | { marcador: string }
  | {
      temperamento: {
        atributo: AtributoTemperamento;
        personagem?: string | undefined;
        minimo?: Peso | undefined;
        maximo?: Peso | undefined;
      };
    }
  | {
      apoios: {
        minimo?: number | undefined;
        maximo?: number | undefined;
        tem?: string | undefined;
      };
    };

export const Condicao: z.ZodType<Condicao> = z.lazy(() =>
  z.union([
    z.strictObject({ todas: z.array(Condicao).min(1) }),
    z.strictObject({ qualquer: z.array(Condicao).min(1) }),
    z.strictObject({ nao: Condicao }),
    z.strictObject({ cena: Id }),
    z.strictObject({ ticks_na_cena: z.number().int().min(0) }),
    z.strictObject({ relogio_a_partir_de: Hora }),
    z.strictObject({ objeto: Id, estado: z.union([Id, z.array(Id).min(1)]) }),
    z.strictObject({ presente: Id, lugar: Id.optional() }),
    z.strictObject({ conhece: Id, personagem: Id.optional() }),
    z.strictObject({ cre: Id, personagem: Id.optional() }),
    z.strictObject({
      confianca: z.strictObject({
        de: Id,
        em: Id,
        minimo: Intensidade.optional(),
        maximo: Intensidade.optional(),
      }),
    }),
    z.strictObject({ peca_revelada: Id }),
    z.strictObject({ marcador: Id }),
    z.strictObject({
      temperamento: z.strictObject({
        atributo: AtributoTemperamento,
        personagem: Id.optional(),
        minimo: Peso.optional(),
        maximo: Peso.optional(),
      }),
    }),
    z.strictObject({
      apoios: z.strictObject({
        minimo: z.number().int().optional(),
        maximo: z.number().int().optional(),
        tem: Id.optional(),
      }),
    }),
  ]),
);

// ---------------------------------------------------------------- efeitos

export const LUZES = ['tarde', 'crepusculo', 'noite', 'vela', 'tempestade', 'amanhecer'] as const;

export const Ambiente = z.strictObject({
  chuva: z.number().int().min(0).max(5),
  vento: z.number().int().min(0).max(5),
  mar: z.number().int().min(0).max(5),
  trovoada: z.boolean(),
  temperatura: z.enum(['fria', 'amena', 'quente']),
  luz: z.enum(LUZES),
});
export type Ambiente = z.infer<typeof Ambiente>;

export const Efeito = z.union([
  z.strictObject({ mudar_objeto: Id, para: Id }),
  z.strictObject({ ensinar: Id, a: z.union([Id, z.literal('presentes')]).optional() }),
  z.strictObject({ mover: Id, para: Id, ponto: Id.optional() }),
  z.strictObject({ mudar_clima: Ambiente.partial() }),
  z.strictObject({ tocar_som: Id }),
  z.strictObject({ fato_marcante: z.string().min(1) }),
  z.strictObject({ marcar: Id }),
  z.strictObject({ somar_apoio: Id }),
  z.strictObject({ ferir: Id, nivel: Intensidade }),
  z.strictObject({ revelar_peca: Id }),
  z.strictObject({ ir_para_cena: Id }),
  z.strictObject({ encerrar: z.literal(true) }),
]);
export type Efeito = z.infer<typeof Efeito>;

// ---------------------------------------------------------------- lugares e objetos

export const Ponto = z.strictObject({
  id: Id,
  nome: z.string(),
  posicao: Vetor3,
  /** Para onde o corpo fica virado, em graus ao redor do eixo Y. */
  rotacao: z.number(),
});
export type Ponto = z.infer<typeof Ponto>;

export const Saida = z.strictObject({
  para: Id,
  ponto: Id,
  rotulo: z.string(),
  quando: Condicao.optional(),
  /** Quanto o relógio anda a mais nessa passagem. */
  minutos: z.number().int().min(0).default(0),
  esforco: z.number().int().min(0).max(5).default(0),
});
export type Saida = z.infer<typeof Saida>;

export const CameraFixa = z.strictObject({
  id: Id,
  posicao: Vetor3,
  alvo: Vetor3,
  abertura: z.number().min(15).max(100).default(45),
});

export const Lugar = z.strictObject({
  id: Id,
  nome: z.string(),
  /** Agrupa lugares do mesmo cenário 3D. */
  conjunto: Id,
  /** Caixa navegável em planta, para o mapa 2D e para manter a câmera dentro das paredes. */
  limites: z.strictObject({ minimo: Vetor3, maximo: Vetor3 }),
  descricao: z.string(),
  detalhe: z.string(),
  ao_observar: z.array(Efeito).default([]),
  pontos: z.array(Ponto).min(1),
  saidas: z.array(Saida),
  /** 0 é abrigado, 5 é totalmente exposto ao tempo. */
  exposicao: z.number().int().min(0).max(5),
  /** Altura da queda ao redor, 0 a 5. */
  altura: z.number().int().min(0).max(5),
  ruido: z.number().int().min(0).max(5),
  cameras: z.array(CameraFixa).min(1),
  som: Id,
  /** Lugares de onde dá para ouvir e falar com quem está aqui. */
  escuta: z.array(z.strictObject({ lugar: Id, quando: Condicao })).default([]),
});
export type Lugar = z.infer<typeof Lugar>;

export const AcaoObjeto = z.strictObject({
  id: Id,
  rotulo: z.string(),
  quando: Condicao.optional(),
  marcas: z.array(MarcaAcao).default([]),
  animacao: Id,
  efeitos: z.array(Efeito).default([]),
  /** O que se percebe depois: neutro, nunca o que sentir. */
  resultado: z.string(),
  /** Quem pode fazer. Sem lista, só a protagonista. */
  quem: z.array(Id).optional(),
});
export type AcaoObjeto = z.infer<typeof AcaoObjeto>;

export const EstadoObjeto = z.strictObject({
  descricao: z.string().optional(),
  detalhe: z.string().optional(),
  /** Quem carrega o objeto neste estado. */
  portador: Id.optional(),
  /** Onde o objeto fica neste estado, se não for o lugar de origem. */
  lugar: Id.optional(),
  posicao: Vetor3.optional(),
  oculto: z.boolean().optional(),
  modelo: z.string().optional(),
  aceso: z.boolean().optional(),
});
export type EstadoObjeto = z.infer<typeof EstadoObjeto>;

export const Objeto = z.strictObject({
  id: Id,
  nome: z.string(),
  lugar: Id,
  posicao: Vetor3,
  rotacao: z.number().default(0),
  estado_inicial: Id,
  estados: z.record(Id, EstadoObjeto),
  descricao: z.string(),
  detalhe: z.string(),
  ao_observar: z.array(Efeito).default([]),
  /** Temperamentos que percebem o detalhe de primeira. */
  notado_por: z.partialRecord(AtributoTemperamento, Peso).optional(),
  /** Outros lugares de onde dá para ver o objeto. */
  visivel_de: z.array(Id).default([]),
  modelo: z.string().nullable(),
  acoes: z.array(AcaoObjeto).default([]),
});
export type Objeto = z.infer<typeof Objeto>;

// ---------------------------------------------------------------- personagens

const PesoNomeado = Peso.transform(nivelPeso);
/** No mapa os pesos vêm por extenso; no motor viram 1, 2 e 3. */
const TemperamentoNomeado = z.strictObject(
  Object.fromEntries(ATRIBUTOS_TEMPERAMENTO.map((a) => [a, PesoNomeado])) as Record<
    AtributoTemperamento,
    typeof PesoNomeado
  >,
);
const PersonalidadeNomeada = z.strictObject(
  Object.fromEntries(TRACOS_PERSONALIDADE.map((t) => [t, PesoNomeado])) as Record<
    TracoPersonalidade,
    typeof PesoNomeado
  >,
);

export const Crenca = z.strictObject({
  id: Id,
  texto: z.string(),
  peso: Peso,
  /** Fatos que a contradizem. Só a Reflexão a reescreve. */
  abalada_por: z.array(z.strictObject({ quando: Condicao, contradicao: z.string() })).default([]),
});

export const MemoriaInicial = z.strictObject({
  id: Id,
  texto: z.string(),
  importancia: Peso,
  trauma: z.strictObject({ gatilhos: z.array(z.string()).min(1), instinto: Instinto }).optional(),
});

export const Segredo = z.strictObject({
  id: Id,
  tipo: z.enum(['segredo', 'ensinamento']),
  texto: z.string(),
  /** Sem nenhuma condição atendida, a disposição é "não". */
  disposicao: z.strictObject({ se_acolhido: Condicao.optional(), sim: Condicao.optional() }),
  /** Trechos que, ditos sem permissão, entregam o segredo. */
  vazamentos: z.array(z.string()).default([]),
  efeitos: z.array(Efeito).default([]),
});
export type Segredo = z.infer<typeof Segredo>;

export const Objetivo = z.strictObject({ texto: z.string(), quando: Condicao.optional() });

export const Rotina = z.strictObject({
  a_partir_de: Hora,
  lugar: Id,
  ponto: Id,
  fazendo: z.string(),
  animacao: Id,
});

export const VozSintetica = z.strictObject({
  genero: z.enum(['feminina', 'masculina']),
  preferidas: z.array(z.string()),
  ritmo: z.number().min(0.5).max(1.5).default(1),
  filtro: z.enum(['nenhum', 'telefone']).default('nenhum'),
});
export type VozSintetica = z.infer<typeof VozSintetica>;

export const PersonagemMapa = z.strictObject({
  id: Id,
  nome: z.string(),
  papel: z.enum(['protagonista', 'npc', 'ausente']),
  idade: z.number().int(),
  /** Como outra pessoa descreveria à primeira vista. */
  aparencia: z.string(),
  ficha: z.string(),
  voz: z.string(),
  falas_de_exemplo: z.array(z.string()),
  temperamento: TemperamentoNomeado.optional(),
  personalidade: PersonalidadeNomeada.optional(),
  emocoes_iniciais: z.partialRecord(Emocao, Intensidade).default({}),
  crencas: z.array(Crenca).default([]),
  memorias: z.array(MemoriaInicial).default([]),
  sabe: z.array(Id).default([]),
  objetivos: z.array(Objetivo).default([]),
  segredos: z.array(Segredo).default([]),
  confianca: z.record(Id, Intensidade).default({}),
  rotina: z.array(Rotina).default([]),
  inicio: z.strictObject({ lugar: Id, ponto: Id }).optional(),
  modelo: z.string().nullable(),
  voz_sintetica: VozSintetica,
});
export type PersonagemMapa = z.infer<typeof PersonagemMapa>;

export const VersaoProtagonista = z.strictObject({
  id: Id,
  nome: z.string(),
  descricao: z.string(),
  temperamento: TemperamentoNomeado,
});

export const AjustePersonalidade = z.strictObject({
  atributo: AtributoTemperamento,
  valor: Peso,
  traco: TracoPersonalidade,
  soma: z.number().int().min(-2).max(2),
});

// ---------------------------------------------------------------- história

export const Conhecimento = z.strictObject({
  id: Id,
  texto: z.string(),
  peso: Peso.default('alto'),
  decisivo: z.boolean().default(true),
  onde_se_aprende: z.array(z.string()).min(1),
  /** Ações de objeto que dependem dele. */
  libera: z.array(Id).default([]),
  /** Volta como lembrança quando a protagonista reflete nesta situação. */
  por_reflexao: z.strictObject({ quando: Condicao, lembranca: z.string() }).optional(),
});
export type Conhecimento = z.infer<typeof Conhecimento>;

export const Peca = z.strictObject({
  id: Id,
  nome: z.string(),
  texto: z.string(),
  dono: Id,
});

export const ParteFixa = z.strictObject({
  tipo: z.enum(['fala', 'acao', 'evento']),
  personagem: Id.optional(),
  texto: z.string(),
  animacao: Id.optional(),
  som: Id.optional(),
  /** Onde a imagem acontece, quando não é onde os personagens estão. */
  camera: z.strictObject({ lugar: Id, camera: Id }).optional(),
  mudar_objeto: z.strictObject({ id: Id, para: Id }).optional(),
});
export type ParteFixa = z.infer<typeof ParteFixa>;

export const Avanco = z.strictObject({
  quando: Condicao.optional(),
  fato: z.string().optional(),
  efeitos: z.array(Efeito).default([]),
  /** Próxima cena. Só falta quando os efeitos encerram o episódio. */
  para: Id.optional(),
});
export type Avanco = z.infer<typeof Avanco>;

/** Partes prontas, encenadas em ordem quando a condição vale. */
const BlocoFixo = z.strictObject({
  quando: Condicao.optional(),
  partes: z.array(ParteFixa).min(1),
});

export const Cena = z.strictObject({
  id: Id,
  titulo: z.string(),
  ato: z.number().int().min(1).max(3),
  lugares: z.array(Id).min(1),
  hora: Hora.optional(),
  minutos_por_tick: z.number().int().min(1),
  minimo: z.number().int().min(1),
  maximo: z.number().int().min(1),
  /** Tensão da trilha, 0 a 5. */
  tensao: z.number().int().min(0).max(5),
  /** Nota de autoria: o que está em jogo. Não chega a nenhum agente, porque revela o que outros calam. */
  em_jogo: z.string(),
  entrada: z
    .array(z.strictObject({ quando: Condicao.optional(), efeitos: z.array(Efeito) }))
    .default([]),
  abertura: z.array(BlocoFixo).default([]),
  /** Primeira condição atendida depois do mínimo de ticks. */
  avancos: z.array(Avanco).default([]),
  /** No máximo de ticks, a primeira atendida vale; a última não tem condição. */
  garantido: z.array(Avanco).default([]),
});
export type Cena = z.infer<typeof Cena>;

export const Gatilho = z.strictObject({
  id: Id,
  quando: Condicao,
  efeitos: z.array(Efeito).min(1),
  prioridade: z.number().int().default(0),
  uma_vez: z.boolean().default(true),
});
export type Gatilho = z.infer<typeof Gatilho>;

export const Final = z.strictObject({
  id: Id,
  titulo: z.string(),
  quando: Condicao.optional(),
  imagem: z.array(BlocoFixo).min(1),
  gancho: z.array(BlocoFixo).min(1),
});
export type Final = z.infer<typeof Final>;

export const Som = z.strictObject({
  id: Id,
  descricao: z.string(),
  /** Quando o som é uma voz gravada ou sintetizada. */
  fala: z
    .strictObject({ personagem: Id, texto: z.string(), audio: z.string().optional() })
    .optional(),
  /** Palavras que acionam traumas ligados a este som. */
  evoca: z.array(z.string()).default([]),
});

export const Mapa = z.strictObject({
  esquema: z.literal(VERSAO_ESQUEMA_MAPA),
  id: z.string().regex(/^[a-z0-9-]+$/),
  versao: z.string().regex(/^\d+\.\d+\.\d+$/),
  titulo: z.string(),
  episodio: z.strictObject({ numero: z.number().int(), titulo: z.string() }),
  premissa: z.string(),
  tema: z.string(),
  limites_de_conteudo: z.string(),
  ambiente: z.strictObject({ relogio: Hora, inicial: Ambiente }),
  cena_inicial: Id,
  protagonista: Id,
  versoes_da_protagonista: z.array(VersaoProtagonista).min(1),
  ajustes_de_personalidade: z.array(AjustePersonalidade).default([]),
  lugares: z.array(Lugar).min(1),
  objetos: z.array(Objeto),
  personagens: z.array(PersonagemMapa).min(1),
  conhecimentos: z.array(Conhecimento),
  pecas: z.array(Peca).default([]),
  apoios: z.array(z.strictObject({ id: Id, nome: z.string() })).default([]),
  marcadores: z
    .array(
      z.strictObject({
        id: Id,
        descricao: z.string(),
        /** Se for escolha decisiva, como aparece no fim do episódio. */
        decisivo: z.string().optional(),
      }),
    )
    .default([]),
  cenas: z.array(Cena).min(1),
  gatilhos: z.array(Gatilho).default([]),
  finais: z.array(Final).min(1),
  sons: z.array(Som).default([]),
  interacoes_do_espectador: z.array(z.enum(['inspiracao'])),
});
export type Mapa = z.infer<typeof Mapa>;
