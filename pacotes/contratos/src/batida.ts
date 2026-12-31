import { z } from 'zod';
import { Emocao, Expressao, NomeSensacao } from './dominio.ts';
import { NivelIntensidade } from './escalas.ts';
import { Ambiente } from './mapa.ts';

export const Posicao = z.object({ lugar: z.string(), ponto: z.string() });
export type Posicao = z.infer<typeof Posicao>;

export const AlvoOlhar = z.object({
  tipo: z.enum(['personagem', 'objeto', 'ponto', 'longe']),
  id: z.string().nullable(),
});
export type AlvoOlhar = z.infer<typeof AlvoOlhar>;

export const ParteBatida = z.object({
  id: z.string(),
  tipo: z.enum(['pensamento', 'fala', 'acao', 'evento', 'silencio']),
  personagem: z.string().nullable(),
  /** Pensamento e fala são ditos; ação e evento descrevem o que se vê. */
  texto: z.string(),
  olhar: AlvoOlhar.nullable(),
  animacao: z.string().nullable(),
  expressao: Expressao,
  destino: Posicao.nullable(),
  objeto: z.object({ id: z.string(), estado: z.string() }).nullable(),
  som: z.string().nullable(),
  /** Gravação que substitui a voz sintética, quando existir. */
  audio: z.string().nullable(),
  inicio: z.enum(['apos_anterior', 'junto']),
  duracao_minima_ms: z.number().int().min(0),
});
export type ParteBatida = z.infer<typeof ParteBatida>;

export const ANGULOS = ['olhos', 'ombro', 'medio', 'geral', 'detalhe'] as const;
export const Angulo = z.enum(ANGULOS);
export type Angulo = z.infer<typeof Angulo>;

export const ALVOS_PLANO = [
  'rosto',
  'olhos',
  'maos',
  'bracos',
  'pes',
  'objeto',
  'personagem',
  'olhar',
] as const;
export const MOVIMENTOS = [
  'parada',
  'seguir',
  'aproximar',
  'afastar',
  'orbitar',
  'acompanhar_olhar',
  'na_mao',
] as const;

export const Plano = z.object({
  parte: z.string(),
  angulo: Angulo,
  alvo: z.enum(ALVOS_PLANO),
  /** Personagem ou objeto do alvo. */
  alvo_id: z.string(),
  movimento: z.enum(MOVIMENTOS),
});
export type Plano = z.infer<typeof Plano>;

export const EfeitoCorpo = z.object({
  sensacao: NomeSensacao,
  intensidade: NivelIntensidade,
  efeito: z.string(),
});
export type EfeitoCorpo = z.infer<typeof EfeitoCorpo>;

export const Atuacao = z.object({
  personagem: z.string(),
  posicao: Posicao,
  postura: z.string(),
  expressao: Expressao,
});
export type Atuacao = z.infer<typeof Atuacao>;

export const Desfecho = z.object({
  final: z.string(),
  titulo: z.string(),
  escolhas: z.array(z.string()),
  aprendeu: z.array(z.string()),
  crencas: z.array(z.object({ antes: z.string(), depois: z.string().nullable() })),
});
export type Desfecho = z.infer<typeof Desfecho>;

export const Batida = z.object({
  numero: z.number().int().min(1),
  cena: z.object({ id: z.string(), titulo: z.string() }),
  relogio: z.string(),
  transicao: z.enum(['nenhuma', 'corte', 'passagem_de_tempo', 'escurecer']),
  ambiente: Ambiente.extend({
    /** Tensão da trilha, 0 a 5. */
    trilha: NivelIntensidade,
    som: z.string(),
    objetos: z.record(z.string(), z.string()),
  }),
  /** Onde cada personagem visível está quando a batida começa. */
  elenco: z.array(Atuacao),
  partes: z.array(ParteBatida).min(1),
  planos: z.array(Plano),
  corpo: z.array(EfeitoCorpo),
  pulso: z.array(z.object({ emocao: Emocao, cor: z.string(), forca: NivelIntensidade })),
  desfecho: Desfecho.nullable(),
});
export type Batida = z.infer<typeof Batida>;
