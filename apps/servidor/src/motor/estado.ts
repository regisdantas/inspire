import {
  EMOCOES,
  INSTINTOS,
  nivelIntensidade,
  nivelPeso,
  type Emocao,
  type EstadoMundo,
  type EstadoPersonagem,
  type ItemMente,
  type NiveisEmocao,
  type NiveisInstinto,
  type Personalidade,
  type PersonagemMapa,
  type Temperamento,
} from '@inspire/contratos';
import type { MapaIndexado } from './mapa-indexado.ts';
import { minutosDe } from './relogio.ts';
import type { Sorteio } from './sorteio.ts';

export interface EstadoSessao {
  mundo: EstadoMundo;
  personagens: Record<string, EstadoPersonagem>;
  /** Só itens vigentes. O que saiu daqui é encerrado no banco, nunca apagado. */
  itens: Record<string, ItemMente[]>;
}

/** Cópia barata: itens de memória são imutáveis, então bastam listas novas. */
export function clonar(e: EstadoSessao): EstadoSessao {
  const m = e.mundo;
  return {
    mundo: {
      ...m,
      ambiente: { ...m.ambiente },
      objetos: { ...m.objetos },
      observados: [...m.observados],
      marcadores: [...m.marcadores],
      apoios: [...m.apoios],
      pecas: [...m.pecas],
      gatilhos: [...m.gatilhos],
      segredos_revelados: [...m.segredos_revelados],
      acoes_recentes: [...m.acoes_recentes],
      planos_recentes: [...m.planos_recentes],
      inspiracoes: m.inspiracoes.map((i) => ({ ...i })),
    },
    personagens: Object.fromEntries(
      Object.entries(e.personagens).map(([id, p]) => [
        id,
        {
          ...p,
          personalidade: { ...p.personalidade },
          emocoes: { ...p.emocoes },
          instintos: { ...p.instintos },
          sensacoes: [...p.sensacoes],
          confianca: { ...p.confianca },
          posicao: { ...p.posicao },
          ticks_sem_causa: { ...p.ticks_sem_causa },
        },
      ]),
    ),
    itens: Object.fromEntries(Object.entries(e.itens).map(([id, lista]) => [id, [...lista]])),
  };
}

export function emocoesZeradas(): NiveisEmocao {
  return Object.fromEntries(EMOCOES.map((e) => [e, 0])) as NiveisEmocao;
}

export function instintosZerados(): NiveisInstinto {
  return Object.fromEntries(INSTINTOS.map((i) => [i, 0])) as NiveisInstinto;
}

/** Normal do temperamento: para onde cada emoção volta quando nada a alimenta. */
export function emocoesNormais(t: Temperamento): NiveisEmocao {
  const normais = emocoesZeradas();
  const alto = (a: keyof Temperamento, emocao: Emocao) => {
    if (t[a] === 3) normais[emocao] = 1;
  };
  alto('sensibilidade', 'tristeza');
  alto('agressividade', 'raiva');
  alto('coragem', 'coragem');
  alto('curiosidade', 'curiosidade');
  alto('sociabilidade', 'alegria');
  alto('empatia', 'ternura');
  alto('reflexao', 'serenidade');
  alto('persistencia', 'esperanca');
  if (t.coragem === 1) normais.medo = 1;
  return normais;
}

/** Ajusta a personalidade inicial pelo temperamento, sempre entre baixo e alto. */
export function personalidadeInicial(
  indice: MapaIndexado,
  base: Personalidade,
  temperamento: Temperamento,
): Personalidade {
  const final = { ...base };
  for (const a of indice.mapa.ajustes_de_personalidade) {
    if (temperamento[a.atributo] !== nivelPeso(a.valor)) continue;
    final[a.traco] = Math.max(1, Math.min(3, final[a.traco] + a.soma));
  }
  return final;
}

function criarPersonagem(
  indice: MapaIndexado,
  p: PersonagemMapa,
  temperamento: Temperamento,
): EstadoPersonagem {
  if (!p.personalidade || !p.inicio) throw new Error(`Personagem incompleto no mapa: ${p.id}`);
  const emocoes = emocoesNormais(temperamento);
  for (const [emocao, nome] of Object.entries(p.emocoes_iniciais)) {
    if (nome) emocoes[emocao as Emocao] = nivelIntensidade(nome);
  }
  const protagonista = p.papel === 'protagonista';
  return {
    id: p.id,
    nome: p.nome,
    temperamento,
    personalidade: protagonista
      ? personalidadeInicial(indice, p.personalidade, temperamento)
      : { ...p.personalidade },
    emocoes,
    instintos: instintosZerados(),
    sensacoes: [],
    estranhamento: 0,
    confianca: Object.fromEntries(
      Object.entries(p.confianca).map(([id, nome]) => [id, nivelIntensidade(nome)]),
    ),
    posicao: { ...p.inicio },
    postura: 'em_pe',
    fazendo: null,
    ferimento: 0,
    esforco: 0,
    ticks_sem_causa: {},
  };
}

function itensIniciais(indice: MapaIndexado, p: PersonagemMapa, sorteio: Sorteio): ItemMente[] {
  const novo = (
    especie: ItemMente['especie'],
    chave: string,
    texto: string,
    importancia: number,
    trauma: ItemMente['trauma'] = null,
  ): ItemMente => ({
    id: sorteio.uuid(),
    especie,
    chave,
    origem: 'mapa',
    texto,
    importancia,
    versao: 1,
    trauma,
    criada_no_tick: 0,
    lembrada_no_tick: 0,
    expira_no_tick: null,
    encerrada_no_tick: null,
    substitui_id: null,
    motivo: null,
  });
  return [
    ...p.crencas.map((c) => novo('crenca', c.id, c.texto, nivelPeso(c.peso))),
    ...p.memorias.map((m) =>
      novo('longa', m.id, m.texto, nivelPeso(m.importancia), m.trauma ?? null),
    ),
    ...p.sabe.map((id) => {
      const c = indice.conhecimentos.get(id);
      if (!c) throw new Error(`Conhecimento desconhecido: ${id}`);
      return novo('conhecimento', c.id, c.texto, nivelPeso(c.peso));
    }),
  ];
}

export function criarEstadoInicial(
  indice: MapaIndexado,
  temperamento: Temperamento,
  sorteio: Sorteio,
): EstadoSessao {
  const { mapa } = indice;
  const personagens: EstadoSessao['personagens'] = {};
  const itens: EstadoSessao['itens'] = {};
  for (const p of mapa.personagens) {
    if (p.papel === 'ausente') continue;
    const t = p.papel === 'protagonista' ? temperamento : p.temperamento;
    if (!t) throw new Error(`NPC sem temperamento: ${p.id}`);
    personagens[p.id] = criarPersonagem(indice, p, t);
    itens[p.id] = itensIniciais(indice, p, sorteio);
  }
  return {
    mundo: {
      tick: 0,
      cena: mapa.cena_inicial,
      ticks_na_cena: 0,
      salto_da_cena: 0,
      relogio: minutosDe(mapa.ambiente.relogio, mapa.ambiente.relogio),
      ambiente: { ...mapa.ambiente.inicial },
      objetos: Object.fromEntries(mapa.objetos.map((o) => [o.id, o.estado_inicial])),
      observados: [],
      marcadores: [],
      apoios: [],
      pecas: [],
      gatilhos: [],
      segredos_revelados: [],
      acoes_recentes: [],
      planos_recentes: [],
      inspiracoes: [],
      final: null,
      cena_nova: true,
    },
    personagens,
    itens,
  };
}

export function personagem(e: EstadoSessao, id: string): EstadoPersonagem {
  const p = e.personagens[id];
  if (!p) throw new Error(`Personagem fora da sessão: ${id}`);
  return p;
}
