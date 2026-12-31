import { z } from 'zod';
import {
  EspecieItem,
  Instinto,
  NiveisEmocao,
  NiveisInstinto,
  NomeSensacao,
  Personalidade,
  Temperamento,
} from './dominio.ts';
import { NivelIntensidade, NivelPeso } from './escalas.ts';
import { Ambiente } from './mapa.ts';
import { Posicao } from './batida.ts';

export const ItemMente = z.object({
  id: z.uuid(),
  especie: EspecieItem,
  /** Id lógico no mapa, quando o item nasceu lá. */
  chave: z.string().nullable(),
  /** percepcao, acao, fala, pensamento, fato, reflexao ou mapa. */
  origem: z.string(),
  texto: z.string(),
  importancia: NivelPeso,
  versao: z.number().int().min(1),
  trauma: z.object({ gatilhos: z.array(z.string()), instinto: Instinto }).nullable(),
  criada_no_tick: z.number().int(),
  /** Último tick em que foi lembrada, para a recência. */
  lembrada_no_tick: z.number().int(),
  expira_no_tick: z.number().int().nullable(),
  encerrada_no_tick: z.number().int().nullable(),
  substitui_id: z.uuid().nullable(),
  motivo: z.string().nullable(),
});
export type ItemMente = z.infer<typeof ItemMente>;

export const Sensacao = z.object({
  nome: NomeSensacao,
  intensidade: NivelIntensidade,
  causa: z.string().nullable(),
});
export type Sensacao = z.infer<typeof Sensacao>;

export const InspiracaoAtiva = z.object({
  id: z.uuid(),
  emocao: z.string(),
  forca_original: NivelIntensidade,
  /** Ticks já decorridos desde que entrou em efeito. */
  idade: z.number().int().min(0),
});
export type InspiracaoAtiva = z.infer<typeof InspiracaoAtiva>;

export const EstadoPersonagem = z.object({
  id: z.string(),
  nome: z.string(),
  temperamento: Temperamento,
  personalidade: Personalidade,
  emocoes: NiveisEmocao,
  instintos: NiveisInstinto,
  sensacoes: z.array(Sensacao),
  estranhamento: NivelIntensidade,
  /** Quanto este personagem confia nos outros. */
  confianca: z.record(z.string(), NivelIntensidade),
  posicao: Posicao,
  postura: z.string(),
  fazendo: z.string().nullable(),
  ferimento: NivelIntensidade,
  esforco: NivelIntensidade,
  /** Ticks seguidos sem causa nova, por emoção. */
  ticks_sem_causa: z.record(z.string(), z.number().int()),
});
export type EstadoPersonagem = z.infer<typeof EstadoPersonagem>;

export const AcaoRecente = z.object({
  tick: z.number().int(),
  tipo: z.string(),
  acao: z.string(),
  alvo: z.string().nullable(),
  novidade: z.boolean(),
});
export type AcaoRecente = z.infer<typeof AcaoRecente>;

export const EstadoMundo = z.object({
  tick: z.number().int().min(0),
  cena: z.string(),
  ticks_na_cena: z.number().int().min(0),
  /** Minutos que o relógio pulou ao entrar nesta cena. */
  salto_da_cena: z.number().int().min(0).default(0),
  /** Minutos desde a meia-noite do primeiro dia da história. */
  relogio: z.number().int(),
  ambiente: Ambiente,
  objetos: z.record(z.string(), z.string()),
  observados: z.array(z.string()),
  marcadores: z.array(z.string()),
  apoios: z.array(z.string()),
  pecas: z.array(z.string()),
  gatilhos: z.array(z.string()),
  segredos_revelados: z.array(z.string()),
  acoes_recentes: z.array(AcaoRecente),
  planos_recentes: z.array(z.object({ angulo: z.string(), alvo: z.string() })),
  inspiracoes: z.array(InspiracaoAtiva),
  final: z.string().nullable(),
  cena_nova: z.boolean(),
});
export type EstadoMundo = z.infer<typeof EstadoMundo>;

export const SITUACOES_SESSAO = ['ativa', 'pausada', 'erro', 'encerrada'] as const;
export const SituacaoSessao = z.enum(SITUACOES_SESSAO);
export type SituacaoSessao = z.infer<typeof SituacaoSessao>;

export const CATEGORIAS_REGISTRO = [
  'historia',
  'percepcao',
  'emocao',
  'sensacao',
  'pensamento',
  'decisao',
  'acao',
  'fala',
  'memoria',
  'npc',
  'gatilho',
  'direcao',
  'inspiracao',
  'ia',
  'sistema',
] as const;
export const CategoriaRegistro = z.enum(CATEGORIAS_REGISTRO);
export type CategoriaRegistro = z.infer<typeof CategoriaRegistro>;

export const OpcaoAvaliada = z.object({
  tipo: z.string(),
  acao: z.string(),
  alvo: z.string().nullable(),
  texto: z.string(),
  fala: z.string().nullable(),
  intencao: z.string().nullable(),
  coerencia: z.number(),
  motivos: z.array(z.object({ id: z.string(), texto: z.string() })),
  fatores: z.object({
    coerencia: z.number(),
    temperamento: z.number(),
    instinto: z.number(),
    repeticao: z.number(),
  }),
  peso: z.number(),
  chance: z.number(),
  descartada_por: z.string().nullable(),
});
export type OpcaoAvaliada = z.infer<typeof OpcaoAvaliada>;

export const TabelaDecisao = z.object({
  racionalidade: z.number(),
  opcoes: z.array(OpcaoAvaliada),
  sorteio: z.number(),
  escolhida: z.number().int(),
});
export type TabelaDecisao = z.infer<typeof TabelaDecisao>;

export const Registro = z.object({
  id: z.uuid(),
  tick: z.number().int(),
  ordem: z.number().int(),
  categoria: CategoriaRegistro,
  personagem: z.string().nullable(),
  texto: z.string(),
  decisao: TabelaDecisao.nullable(),
});
export type Registro = z.infer<typeof Registro>;
