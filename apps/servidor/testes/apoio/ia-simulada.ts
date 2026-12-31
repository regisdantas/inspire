import { createHash } from 'node:crypto';
import type { NomeAgente, PedidoIA, ProvedorIA, RespostaIA } from '../../src/ia/provedor.ts';
import { criarSorteio, type Sorteio } from '../../src/motor/sorteio.ts';

export interface PedidoVisto {
  agente: NomeAgente;
  instrucoes: string;
  entrada: string;
  resposta: unknown;
}

export interface OpcoesSimulada {
  /** Troca a resposta de um agente. Devolver undefined mantém a padrão. */
  responder?: (pedido: PedidoIA<unknown>, padrao: unknown) => unknown;
  /** Custo de cada chamada, para testar o limite de gasto. */
  custo_usd?: number;
  atraso_ms?: number;
}

export interface IASimulada extends ProvedorIA {
  vistos: PedidoVisto[];
  opcoes: OpcoesSimulada;
}

/** IA de mentira: determinística, lê o contexto e responde pelos mesmos esquemas. Só em testes. */
export function criarIASimulada(opcoes: OpcoesSimulada = {}): IASimulada {
  const vistos: PedidoVisto[] = [];
  const uso = () => ({
    tokens_entrada: 1000,
    tokens_cache: 0,
    tokens_saida: 100,
    custo_usd: ia.opcoes.custo_usd ?? 0,
  });
  const ia: IASimulada = {
    modelo: 'simulada',
    vistos,
    opcoes,
    async gerar<T>(pedido: PedidoIA<T>): Promise<RespostaIA<T>> {
      if (ia.opcoes.atraso_ms) await new Promise((r) => setTimeout(r, ia.opcoes.atraso_ms));
      const s = criarSorteio(`${pedido.agente}:${pedido.entrada}`);
      const padrao = RESPOSTAS[pedido.agente](lerContexto(pedido.entrada), s, pedido);
      const resposta = ia.opcoes.responder?.(pedido, padrao) ?? padrao;
      vistos.push({
        agente: pedido.agente,
        instrucoes: pedido.instrucoes,
        entrada: pedido.entrada,
        resposta,
      });
      return { dados: pedido.esquema.parse(resposta), uso: uso(), modelo: 'simulada' };
    },
    async embutir(textos) {
      return { vetores: textos.map(vetorDe), uso: { ...uso(), custo_usd: 0 } };
    },
  };
  return ia;
}

/** Saco de palavras espalhado em 1536 posições: textos parecidos ficam perto. */
function vetorDe(texto: string): number[] {
  const v = new Array<number>(1536).fill(0);
  for (const palavra of texto.toLowerCase().match(/\p{L}{3,}/gu) ?? ['vazio']) {
    const h = createHash('md5').update(palavra).digest();
    v[h.readUInt16BE(0) % 1536]! += 1;
  }
  const norma = Math.hypot(...v);
  return v.map((x) => x / norma);
}

interface Contexto {
  secoes: Map<string, string>;
  refs: string[];
  acoes: { id: string; alvos: string[] }[];
}

function lerContexto(texto: string): Contexto {
  const secoes = new Map(
    texto.split(/^## /m).flatMap((s): [string, string][] => {
      const fim = s.indexOf('\n');
      return fim < 0 ? [] : [[s.slice(0, fim).trim(), s.slice(fim + 1).trim()]];
    }),
  );
  const refs = [...texto.matchAll(/^\[([^\]]+)\]/gm)].map((m) => m[1]!);
  const acoes = (secoes.get('Ações possíveis') ?? '')
    .split('\n')
    .filter((l) => l.startsWith('- '))
    .map((l) => ({
      id: l.slice(2, l.indexOf(':', 2)),
      alvos: [...(l.split('→ alvos: ')[1] ?? '').matchAll(/([a-z]+:[a-z_]+) \(/g)].map(
        (m) => m[1]!,
      ),
    }));
  return { secoes, refs, acoes };
}

const FALAS = [
  'Segura esse balde para mim um instante.',
  'Quem mexeu nessa telha não sabia o que fazia.',
  'A conta não fecha, e ninguém me explica.',
  'Deixa a porta encostada, que o trinco está ruim.',
  'Eu pego isso. Você cuida do resto.',
  'Já comeu alguma coisa hoje?',
  'Não precisa responder agora.',
];
const PENSAMENTOS = [
  'Três goteiras e só dois baldes.',
  'Ele deixaria a chave no mesmo prego.',
  'Essa mesa sempre balançou deste lado.',
  'Falta uma xícara no escorredor.',
  'Ninguém limpou o vidro por acaso.',
];
const escolher = <T>(s: Sorteio, lista: readonly T[]): T =>
  lista[Math.floor(s.proximo() * lista.length)]!;

const RESPOSTAS: Record<NomeAgente, (c: Contexto, s: Sorteio, p: PedidoIA<unknown>) => unknown> = {
  inconsciente: (c, s) => ({
    instintos: [
      { instinto: escolher(s, ['fugir', 'proteger', 'explorar', 'desabafar']), nivel: 2 },
    ],
    emocoes: [
      {
        emocao: escolher(s, ['medo', 'saudade', 'curiosidade', 'raiva', 'ternura', 'culpa']),
        sentido: s.proximo() < 0.7 ? 'sobe' : 'desce',
        niveis: 1,
        causa_ref: c.refs[Math.floor(s.proximo() * c.refs.length)] ?? 'nada',
        porque: 'algo no lugar mudou',
      },
    ],
    rebote: null,
    sensacoes: [{ nome: 'coracao_acelerado', intensidade: 2, causa_ref: null }],
  }),
  pensamentos: (_, s) => ({ pensamentos: [escolher(s, PENSAMENTOS)] }),
  decisao: (c, s, p) => {
    const motivos = c.refs.slice(0, 2);
    const reagir = (acao: Contexto['acoes'][number], coerencia: number) => ({
      tipo: 'impulso',
      acao: acao.id,
      alvo: acao.alvos.length ? escolher(s, acao.alvos) : null,
      gesto: 'Encosta a mão na madeira e espera.',
      fala: acao.id === 'falar' ? escolher(s, FALAS) : null,
      intencao: null,
      coerencia,
      marcas: [],
      motivos,
    });
    const mexer = c.acoes.filter((a) => a.id !== 'falar' && a.id !== 'raciocinar');
    const falar = c.acoes.find((a) => a.id === 'falar');
    const opcoes = [
      reagir(falar ?? escolher(s, mexer), 4),
      reagir(escolher(s, mexer), 3),
      reagir(escolher(s, mexer), 5),
    ];
    const jaParou = p.instrucoes.includes('TODAS são do tipo impulso');
    if (!jaParou) {
      opcoes.push({
        ...opcoes[0]!,
        tipo: escolher(s, ['observar_fora', 'observar_dentro', 'refletir']),
        acao: 'observar',
        alvo: null,
        fala: null,
        coerencia: 3,
      });
    }
    return { reacoes: opcoes };
  },
  reflexao: () => ({ operacoes: [], conclusao: 'A conta era outra.', tracos: [] }),
  npc: (c, s) => {
    const falar = c.acoes.find((a) => a.id === 'falar');
    return {
      emocoes: [{ emocao: 'curiosidade', sentido: 'sobe', porque: 'ouviu algo novo' }],
      pensamento: escolher(s, PENSAMENTOS),
      acao: falar ? 'falar' : 'esperar',
      alvo: falar?.alvos.find((a) => a === 'pessoa:helena') ?? falar?.alvos[0] ?? null,
      gesto: 'Vira o rosto para a janela.',
      fala: falar ? escolher(s, FALAS) : null,
      marcas: [],
      confianca:
        s.proximo() < 0.25 ? [{ em: 'helena', sentido: 'sobe', motivo: 'ela ajudou' }] : [],
      revela: s.proximo() < 0.4 ? segredoAberto(c) : null,
    };
  },
  diretora: (c) => {
    const primeira = /^- (\S+) \|/m.exec(c.secoes.get('Partes, em ordem') ?? '')?.[1] ?? '1';
    return {
      planos: [
        {
          parte: primeira,
          angulo: 'geral',
          alvo: 'personagem',
          alvo_id: 'helena',
          movimento: 'parada',
        },
      ],
    };
  },
};

function segredoAberto(c: Contexto): string | null {
  const linhas = (c.secoes.get('O que esconde ou pode ensinar') ?? '').split('\n');
  const aberta = linhas.find((l) => l.includes('pode contar agora: sim'));
  return aberta?.slice(2, aberta.indexOf(' |')) ?? null;
}
