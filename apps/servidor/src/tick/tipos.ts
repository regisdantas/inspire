import type {
  Atuacao,
  Batida,
  CategoriaRegistro,
  EtapaTick,
  ItemMente,
  NiveisEmocao,
  Registro,
  TabelaDecisao,
  TipoReacao,
} from '@inspire/contratos';
import type { Chamador } from '../ia/chamador.ts';
import type { AcaoPossivel, Reacao, ResultadoExecucao } from '../motor/acoes.ts';
import type { ParteBruta } from '../motor/batida.ts';
import type { Rascunho } from '../motor/efeitos.ts';
import type { PedidoInspiracao } from '../motor/emocoes.ts';
import type { EstadoSessao } from '../motor/estado.ts';
import type { MapaIndexado } from '../motor/mapa-indexado.ts';
import type { Recuperados } from '../motor/memoria.ts';
import type { Percepcao } from '../motor/percepcao.ts';
import type { Sorteio } from '../motor/sorteio.ts';

export interface ResultadoTick {
  antes: EstadoSessao;
  depois: EstadoSessao;
  batida: Batida;
  registros: Registro[];
  inspiracoes_usadas: string[];
  vetores: Map<string, number[]>;
  encerrada: boolean;
}

/** Tudo o que o tick precisa do mundo de fora. */
export interface DepsTick {
  indice: MapaIndexado;
  chamador: Chamador;
  vetores(textos: readonly string[]): Promise<Map<string, number[]>>;
  semelhancas(personagem: string, consulta: number[]): Promise<Map<string, number>>;
  inspiracoesNaFila(): Promise<PedidoInspiracao[]>;
  andamento(etapa: EtapaTick): void;
  gravar(resultado: ResultadoTick): Promise<void>;
}

/** Algo que aconteceu e quem percebeu. Vira memória curta de cada um. */
export interface Percebido {
  tipo: 'fala' | 'gesto' | 'fato' | 'resultado' | 'voz';
  autor: string | null;
  alvo: string | null;
  texto: string;
  ouvintes: string[];
  marcante: boolean;
}

export interface Aprofundamento {
  tipo: Exclude<TipoReacao, 'impulso'>;
  texto: string;
  novidade: boolean;
  alvo: string | null;
}

export interface TickEmCurso {
  numero: number;
  semente: string;
  sorteio: Sorteio;
  antes: EstadoSessao;
  r: Rascunho;
  heroi: string;
  // etapa 1
  salto_no_relogio: number;
  lugar_antes: string | null;
  elenco: Atuacao[];
  objetos_no_inicio: Record<string, string>;
  ambiente_no_inicio: EstadoSessao['mundo']['ambiente'];
  relogio_no_inicio: number;
  cena_no_inicio: string;
  lugar_no_inicio: string;
  presentes: string[];
  percepcao: Percepcao;
  acontecimentos: string[];
  marcantes: string[];
  sons: string[];
  // etapas 2 a 5
  recuperados: Record<string, Recuperados>;
  traumas: Record<string, ItemMente[]>;
  inspiracoes_usadas: string[];
  efetivas: NiveisEmocao;
  /** Um conflito entre emoções opostas começou neste tick. */
  hesita: boolean;
  pensamentos: string[];
  possiveis: AcaoPossivel[];
  tabela: TabelaDecisao | null;
  reacao: Reacao | null;
  /** Itens da mente citados como motivo da reação escolhida. */
  lembrados: string[];
  aprofundamento: Aprofundamento | null;
  // etapas 7 a 10
  execucao: ResultadoExecucao | null;
  responderam: string[];
  pensamentos_npc: Record<string, string>;
  percebidos: Percebido[];
  partes: ParteBruta[];
  registros: Registro[];
  vetores: Map<string, number[]>;
  fim_de_cena: string | null;
  final: string | null;
  batida: Batida | null;
}

export function registrar(
  t: TickEmCurso,
  categoria: CategoriaRegistro,
  personagem: string | null,
  texto: string,
  decisao: TabelaDecisao | null = null,
): void {
  t.registros.push({
    id: t.sorteio.uuid(),
    tick: t.numero,
    ordem: t.registros.length,
    categoria,
    personagem,
    texto,
    decisao,
  });
}
