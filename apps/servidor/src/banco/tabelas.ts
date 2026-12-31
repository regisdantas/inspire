import type {
  Batida,
  EstadoMundo,
  NiveisEmocao,
  NiveisInstinto,
  Personalidade,
  Sensacao,
  TabelaDecisao,
  Temperamento,
} from '@inspire/contratos';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

const agora = (nome: string) => timestamp(nome, { withTimezone: true }).notNull().defaultNow();

export const sessoes = pgTable(
  'sessoes',
  {
    id: uuid('id').primaryKey(),
    mapa: text('mapa').notNull(),
    mapa_versao: text('mapa_versao').notNull(),
    mapa_hash: text('mapa_hash').notNull(),
    temperamento_nome: text('temperamento_nome').notNull(),
    temperamento: jsonb('temperamento').$type<Temperamento>().notNull(),
    semente: text('semente').notNull(),
    situacao: text('situacao').notNull().default('ativa'),
    cena: text('cena').notNull(),
    relogio: integer('relogio').notNull(),
    tick: integer('tick').notNull().default(0),
    /** Última batida que o condutor terminou de exibir. */
    exibida_ate: integer('exibida_ate').notNull().default(0),
    gasto_usd: doublePrecision('gasto_usd').notNull().default(0),
    /** Quanto o espectador já autorizou gastar. */
    gasto_autorizado_usd: doublePrecision('gasto_autorizado_usd').notNull(),
    origem: uuid('origem'),
    erro: text('erro'),
    criada_em: agora('criada_em'),
    atualizada_em: agora('atualizada_em'),
  },
  (t) => [
    check('sessoes_situacao', sql`${t.situacao} in ('ativa', 'pausada', 'erro', 'encerrada')`),
    index('sessoes_recentes').on(t.atualizada_em),
  ],
);

const daSessao = () =>
  uuid('sessao_id')
    .notNull()
    .references(() => sessoes.id, { onDelete: 'cascade' });

export const salvamentos = pgTable(
  'salvamentos',
  {
    id: uuid('id').primaryKey(),
    sessao_id: daSessao(),
    tick: integer('tick').notNull(),
    nome: text('nome').notNull(),
    cena: text('cena').notNull(),
    relogio: integer('relogio').notNull(),
    criado_em: agora('criado_em'),
  },
  (t) => [index('salvamentos_da_sessao').on(t.sessao_id)],
);

export const personagens = pgTable(
  'personagens',
  {
    sessao_id: daSessao(),
    id: text('id').notNull(),
    nome: text('nome').notNull(),
    protagonista: boolean('protagonista').notNull(),
    temperamento: jsonb('temperamento').$type<Temperamento>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.sessao_id, t.id] })],
);

export interface CorpoEstado {
  posicao: { lugar: string; ponto: string };
  postura: string;
  fazendo: string | null;
  ferimento: number;
  esforco: number;
  ticks_sem_causa: Record<string, number>;
}

export const estados = pgTable(
  'estados',
  {
    sessao_id: uuid('sessao_id').notNull(),
    personagem: text('personagem').notNull(),
    tick: integer('tick').notNull(),
    emocoes: jsonb('emocoes').$type<NiveisEmocao>().notNull(),
    instintos: jsonb('instintos').$type<NiveisInstinto>().notNull(),
    sensacoes: jsonb('sensacoes').$type<Sensacao[]>().notNull(),
    personalidade: jsonb('personalidade').$type<Personalidade>().notNull(),
    estranhamento: integer('estranhamento').notNull(),
    confianca: jsonb('confianca').$type<Record<string, number>>().notNull(),
    corpo: jsonb('corpo').$type<CorpoEstado>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sessao_id, t.personagem, t.tick] }),
    foreignKey({
      columns: [t.sessao_id, t.personagem],
      foreignColumns: [personagens.sessao_id, personagens.id],
    }).onDelete('cascade'),
  ],
);

/** Colunas comuns a memórias, crenças e conhecimentos. Nada é alterado no lugar. */
const colunasDeItem = () => ({
  sessao_id: uuid('sessao_id').notNull(),
  id: uuid('id').notNull(),
  personagem: text('personagem').notNull(),
  chave: text('chave'),
  origem: text('origem').notNull(),
  texto: text('texto').notNull(),
  importancia: integer('importancia').notNull(),
  versao: integer('versao').notNull(),
  criada_no_tick: integer('criada_no_tick').notNull(),
  lembrada_no_tick: integer('lembrada_no_tick').notNull(),
  encerrada_no_tick: integer('encerrada_no_tick'),
  substitui_id: uuid('substitui_id'),
  motivo: text('motivo'),
  /** Ordem de chegada. Uma nova versão herda a da antiga. */
  ordem: serial('ordem').notNull(),
  embedding: vector('embedding', { dimensions: 1536 }),
});

type ColunasItem = { sessao_id: never; id: never; personagem: never };
const extrasDeItem = (nome: string) => (t: Record<keyof ColunasItem, never>) => [
  primaryKey({ columns: [t.sessao_id, t.id] }),
  index(`${nome}_vigentes`).on(t.sessao_id, t.personagem),
  foreignKey({
    columns: [t.sessao_id, t.personagem],
    foreignColumns: [personagens.sessao_id, personagens.id],
  }).onDelete('cascade'),
];

export const memorias = pgTable(
  'memorias',
  {
    ...colunasDeItem(),
    /** curta ou longa. */
    prazo: text('prazo').notNull(),
    expira_no_tick: integer('expira_no_tick'),
    trauma: jsonb('trauma').$type<{ gatilhos: string[]; instinto: string }>(),
  },
  (t) => extrasDeItem('memorias')(t as never),
);
export const crencas = pgTable('crencas', colunasDeItem(), (t) =>
  extrasDeItem('crencas')(t as never),
);
export const conhecimentos = pgTable('conhecimentos', colunasDeItem(), (t) =>
  extrasDeItem('conhecimentos')(t as never),
);

export const ticks = pgTable(
  'ticks',
  {
    sessao_id: daSessao(),
    numero: integer('numero').notNull(),
    mundo: jsonb('mundo').$type<EstadoMundo>().notNull(),
    batida: jsonb('batida').$type<Batida>(),
    semente: text('semente').notNull(),
    calculo_ms: integer('calculo_ms').notNull(),
    exibicao_ms: integer('exibicao_ms'),
    criado_em: agora('criado_em'),
  },
  (t) => [primaryKey({ columns: [t.sessao_id, t.numero] })],
);

export const eventos = pgTable(
  'eventos',
  {
    sessao_id: daSessao(),
    id: uuid('id').notNull(),
    tick: integer('tick').notNull(),
    ordem: integer('ordem').notNull(),
    categoria: text('categoria').notNull(),
    personagem: text('personagem'),
    texto: text('texto').notNull(),
    decisao: jsonb('decisao').$type<TabelaDecisao>(),
  },
  (t) => [
    primaryKey({ columns: [t.sessao_id, t.id] }),
    index('eventos_em_ordem').on(t.sessao_id, t.tick, t.ordem),
  ],
);

export const inspiracoes = pgTable(
  'inspiracoes',
  {
    sessao_id: daSessao(),
    id: uuid('id').notNull(),
    emocao: text('emocao').notNull(),
    intensidade: integer('intensidade').notNull(),
    /** Nulo enquanto espera na fila. */
    tick: integer('tick'),
    enviada_em: agora('enviada_em'),
  },
  (t) => [primaryKey({ columns: [t.sessao_id, t.id] })],
);

export const chamadas_ia = pgTable(
  'chamadas_ia',
  {
    id: uuid('id').primaryKey(),
    sessao_id: daSessao(),
    tick: integer('tick').notNull(),
    agente: text('agente').notNull(),
    versao_prompt: text('versao_prompt').notNull(),
    modelo: text('modelo').notNull(),
    entrada: jsonb('entrada').notNull(),
    saida: jsonb('saida'),
    tokens_entrada: integer('tokens_entrada').notNull().default(0),
    tokens_cache: integer('tokens_cache').notNull().default(0),
    tokens_saida: integer('tokens_saida').notNull().default(0),
    custo_usd: doublePrecision('custo_usd').notNull().default(0),
    latencia_ms: integer('latencia_ms').notNull(),
    erro: text('erro'),
    criada_em: agora('criada_em'),
  },
  (t) => [index('chamadas_da_sessao').on(t.sessao_id, t.tick)],
);

/** Vetores já calculados, por texto. Evita pagar duas vezes pelo mesmo texto do mapa. */
export const embeddings = pgTable('embeddings', {
  hash: text('hash').primaryKey(),
  modelo: text('modelo').notNull(),
  vetor: vector('vetor', { dimensions: 1536 }).notNull(),
});
