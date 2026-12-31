import { z } from 'zod';
import { Batida } from './batida.ts';
import { Emocao, Temperamento } from './dominio.ts';
import { NivelIntensidade } from './escalas.ts';
import { EstadoMundo, EstadoPersonagem, ItemMente, Registro, SituacaoSessao } from './estado.ts';
import { CameraFixa, Ponto, Vetor3, VozSintetica } from './mapa.ts';

export const VERSAO_PROTOCOLO = 1;

const Uuid = z.uuid();
const vazio = z.object({});

// ------------------------------------------------------------ dados compartilhados

export const Papel = z.enum(['jogo', 'debug']);
export type Papel = z.infer<typeof Papel>;

export const ResumoSessao = z.object({
  id: Uuid,
  mapa: z.string(),
  titulo: z.string(),
  temperamento: z.string(),
  situacao: SituacaoSessao,
  cena: z.string(),
  hora: z.string(),
  tick: z.number().int(),
  criada_em: z.string(),
  atualizada_em: z.string(),
  origem: Uuid.nullable(),
  continuavel: z.boolean(),
  salvamentos: z.array(
    z.object({
      id: Uuid,
      nome: z.string(),
      tick: z.number().int(),
      cena: z.string(),
      hora: z.string(),
      criado_em: z.string(),
    }),
  ),
});
export type ResumoSessao = z.infer<typeof ResumoSessao>;

export const ResumoMapa = z.object({
  id: z.string(),
  versao: z.string(),
  titulo: z.string(),
  episodio: z.string(),
  premissa: z.string(),
  protagonista: z.string(),
  versoes: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      descricao: z.string(),
      temperamento: Temperamento,
    }),
  ),
});
export type ResumoMapa = z.infer<typeof ResumoMapa>;

/** O que o cliente precisa para encenar. Não traz segredos, crenças nem finais. */
export const Cenario = z.object({
  mapa: z.string(),
  titulo: z.string(),
  episodio: z.string(),
  protagonista: z.string(),
  lugares: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      conjunto: z.string(),
      limites: z.object({ minimo: Vetor3, maximo: Vetor3 }),
      pontos: z.array(Ponto),
      cameras: z.array(CameraFixa),
      som: z.string(),
      exposicao: z.number(),
    }),
  ),
  objetos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      lugar: z.string(),
      posicao: Vetor3,
      rotacao: z.number(),
      modelo: z.string().nullable(),
      estados: z.record(
        z.string(),
        z.object({
          portador: z.string().nullable(),
          lugar: z.string().nullable(),
          posicao: Vetor3.nullable(),
          oculto: z.boolean(),
          modelo: z.string().nullable(),
          aceso: z.boolean(),
        }),
      ),
    }),
  ),
  personagens: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      papel: z.string(),
      modelo: z.string().nullable(),
      voz: VozSintetica,
    }),
  ),
});
export type Cenario = z.infer<typeof Cenario>;

/** Retrato completo. Só o papel `debug` recebe. */
export const RetratoDebug = z.object({
  mundo: EstadoMundo,
  relogio: z.string(),
  personagens: z.array(EstadoPersonagem),
  itens: z.record(z.string(), z.array(ItemMente)),
  efetivas: z.record(z.string(), NivelIntensidade),
  rotulos: z.record(z.string(), z.string()),
});
export type RetratoDebug = z.infer<typeof RetratoDebug>;

export const Conducao = z.object({ condutor: Uuid.nullable(), voce: z.boolean() });
export type Conducao = z.infer<typeof Conducao>;

export const Gasto = z.object({
  usd: z.number(),
  aviso_usd: z.number(),
  limite_usd: z.number(),
  bloqueado: z.boolean(),
});
export type Gasto = z.infer<typeof Gasto>;

export const ETAPAS_TICK = [
  'cenario',
  'subconsciente',
  'inconsciente',
  'pensamentos',
  'decisao',
  'aprofundamento',
  'execucao',
  'npcs',
  'retroalimentacao',
  'direcao',
  'batida',
] as const;
export const EtapaTick = z.enum(ETAPAS_TICK);
export type EtapaTick = z.infer<typeof EtapaTick>;

// ------------------------------------------------------------ cliente → servidor

const EscolhaTemperamento = z.union([
  z.object({ versao: z.string() }),
  z.object({ customizada: Temperamento }),
]);
export type EscolhaTemperamento = z.infer<typeof EscolhaTemperamento>;

export const DadosCliente = {
  'mapas.listar': vazio,
  'sessoes.listar': vazio,
  'sessao.criar': z.object({ mapa: z.string(), temperamento: EscolhaTemperamento }),
  'sessao.entrar': z.object({ sessao_id: Uuid, papel: Papel }),
  'sessao.reiniciar': z.object({ sessao_id: Uuid }),
  'sessao.excluir': z.object({ sessao_id: Uuid }),
  'salvamento.criar': z.object({ nome: z.string().trim().min(1).max(80) }),
  'salvamento.carregar': z.object({ salvamento_id: Uuid }),
  'salvamento.excluir': z.object({ salvamento_id: Uuid }),
  'conducao.assumir': vazio,
  'conducao.soltar': vazio,
  'tick.pedir': z.object({
    numero_esperado: z.number().int().min(1),
    /** Continuar depois do limite de gasto exige confirmação explícita. */
    confirmar_gasto: z.boolean().default(false),
  }),
  'batida.concluida': z.object({
    numero: z.number().int().min(1),
    duracao_ms: z.number().int().min(0),
  }),
  'inspiracao.enviar': z.object({ emocao: Emocao, intensidade: z.number().int().min(1).max(5) }),
  'replay.pedir': z.object({
    a_partir_de: z.number().int().min(1).default(1),
    ate: z.number().int().min(1).optional(),
  }),
  'contexto.exportar': vazio,
} as const;
export type TipoCliente = keyof typeof DadosCliente;

// ------------------------------------------------------------ servidor → cliente

export const CODIGOS_ERRO = [
  'mensagem_invalida',
  'sessao_inexistente',
  'fora_de_sessao',
  'nao_e_condutor',
  'tick_fora_de_ordem',
  'tick_em_andamento',
  'adiantado_demais',
  'ia_indisponivel',
  'limite_de_gasto',
  'sessao_encerrada',
  'mapa_mudou',
  'so_debug',
  'interno',
] as const;
export const CodigoErro = z.enum(CODIGOS_ERRO);
export type CodigoErro = z.infer<typeof CodigoErro>;

export const DadosServidor = {
  'mapas.lista': z.object({ mapas: z.array(ResumoMapa) }),
  'sessoes.lista': z.object({ sessoes: z.array(ResumoSessao) }),
  'sessao.criada': z.object({ sessao_id: Uuid }),
  'sessao.excluida': z.object({ sessao_id: Uuid }),
  'salvamento.criado': z.object({ salvamento_id: Uuid, nome: z.string() }),
  'salvamento.excluido': z.object({ salvamento_id: Uuid }),
  'sessao.estado': z.object({
    sessao: ResumoSessao,
    cenario: Cenario,
    conducao: Conducao,
    gasto: Gasto,
    cooldown_ms: z.number().int(),
    ultima_batida: Batida.nullable(),
    /** Última batida que o condutor terminou de exibir. */
    exibida_ate: z.number().int(),
    erro: z.string().nullable(),
  }),
  'tick.andamento': z.object({ numero: z.number().int(), etapa: EtapaTick }),
  'batida.pronta': z.object({
    batida: Batida,
    calculo_ms: z.number().int(),
    replay: z.boolean(),
  }),
  'replay.fim': z.object({ total: z.number().int() }),
  'inspiracao.aceita': z.object({
    emocao: Emocao,
    intensidade: z.number().int(),
    cooldown_ms: z.number().int(),
  }),
  'inspiracao.recusada': z.object({ motivo: z.string(), cooldown_ms: z.number().int() }),
  'conducao.mudou': Conducao,
  'gasto.aviso': Gasto,
  erro: z.object({
    codigo: CodigoErro,
    mensagem: z.string(),
    tentar_de_novo: z.boolean(),
  }),
  'estado.atualizado': RetratoDebug,
  'registro.novo': z.object({ registros: z.array(Registro) }),
  'contexto.exportado': z.object({ documento: z.string() }),
} as const;
export type TipoServidor = keyof typeof DadosServidor;

/** Mensagens que só o papel `debug` pode receber. */
export const SO_DEBUG: readonly TipoServidor[] = [
  'estado.atualizado',
  'registro.novo',
  'contexto.exportado',
];

// ------------------------------------------------------------ envelope

function envelope<T extends string, D extends z.ZodType>(tipo: T, dados: D) {
  return z.object({
    v: z.literal(VERSAO_PROTOCOLO),
    tipo: z.literal(tipo),
    id: Uuid,
    sessao_id: Uuid.nullable(),
    em: z.iso.datetime(),
    resposta_a: Uuid.nullable(),
    dados,
  });
}

type Envelopes<M extends Record<string, z.ZodType>> = {
  [K in keyof M & string]: {
    v: typeof VERSAO_PROTOCOLO;
    tipo: K;
    id: string;
    sessao_id: string | null;
    em: string;
    resposta_a: string | null;
    dados: z.output<M[K]>;
  };
}[keyof M & string];

export type MensagemCliente = Envelopes<typeof DadosCliente>;
export type MensagemServidor = Envelopes<typeof DadosServidor>;
export type DadosDoCliente<T extends TipoCliente> = z.input<(typeof DadosCliente)[T]>;
export type DadosDoServidor<T extends TipoServidor> = z.output<(typeof DadosServidor)[T]>;

function uniao(mapa: Record<string, z.ZodType>) {
  const opcoes = Object.entries(mapa).map(([tipo, dados]) => envelope(tipo, dados));
  return z.discriminatedUnion('tipo', opcoes as [(typeof opcoes)[0], ...typeof opcoes]);
}

export const MensagemCliente = uniao(DadosCliente) as unknown as z.ZodType<MensagemCliente>;
export const MensagemServidor = uniao(DadosServidor) as unknown as z.ZodType<MensagemServidor>;

interface OpcoesEnvelope {
  sessao_id?: string | null;
  resposta_a?: string | null;
}

export function criarMensagemCliente<T extends TipoCliente>(
  tipo: T,
  dados: DadosDoCliente<T>,
  opcoes: OpcoesEnvelope = {},
) {
  return montar(tipo, dados, opcoes);
}

export function criarMensagemServidor<T extends TipoServidor>(
  tipo: T,
  dados: DadosDoServidor<T>,
  opcoes: OpcoesEnvelope = {},
) {
  return montar(tipo, dados, opcoes);
}

function montar<T extends string, D>(tipo: T, dados: D, opcoes: OpcoesEnvelope) {
  return {
    v: VERSAO_PROTOCOLO,
    tipo,
    id: crypto.randomUUID() as string,
    sessao_id: opcoes.sessao_id ?? null,
    em: new Date().toISOString(),
    resposta_a: opcoes.resposta_a ?? null,
    dados,
  } as const;
}
