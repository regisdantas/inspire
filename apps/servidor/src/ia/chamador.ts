import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import type { LinhaChamada } from '../banco/repositorio.ts';
import { IAIndisponivel, type PedidoIA, type ProvedorIA, type Uso } from './provedor.ts';

export interface OpcoesChamador {
  provedor: ProvedorIA;
  sessao_id: string;
  tick: number;
  gravar(linha: LinhaChamada): Promise<void>;
  /** A sessão foi excluída no meio do cálculo: para de gastar. */
  cancelado?: () => boolean;
  /** Tempos ajustáveis para os testes não esperarem de verdade. */
  tempos?: { limite_ms: number; esperas_ms: number[] };
}

export interface ChamadaFeita {
  agente: string;
  versao: string;
  latencia_ms: number;
  tokens_entrada: number;
  tokens_saida: number;
  custo_usd: number;
  erro: string | null;
}

export interface Chamador {
  /** Chamadas desde a última colheita, para o console. */
  colher(): ChamadaFeita[];
  gerar<T>(pedido: PedidoIA<T>): Promise<T>;
  embutir(textos: readonly string[]): Promise<number[][]>;
}

export const TEMPOS_PADRAO = { limite_ms: 20_000, esperas_ms: [1000, 3000] };

/** 20 s de limite e duas novas tentativas. Persistindo, a sessão pausa: nada é inventado. */
export function criarChamador(o: OpcoesChamador): Chamador {
  const { limite_ms, esperas_ms } = o.tempos ?? TEMPOS_PADRAO;
  let feitas: ChamadaFeita[] = [];
  const registrar = (
    agente: string,
    versao: string,
    entrada: string,
    inicio: number,
    r: { saida?: unknown; uso?: Uso; erro?: string; modelo?: string },
  ) => {
    const latencia_ms = Math.round(performance.now() - inicio);
    feitas.push({
      agente,
      versao,
      latencia_ms,
      tokens_entrada: r.uso?.tokens_entrada ?? 0,
      tokens_saida: r.uso?.tokens_saida ?? 0,
      custo_usd: r.uso?.custo_usd ?? 0,
      erro: r.erro ?? null,
    });
    return o.gravar({
      id: randomUUID(),
      sessao_id: o.sessao_id,
      tick: o.tick,
      agente,
      versao_prompt: versao,
      modelo: r.modelo ?? o.provedor.modelo,
      entrada: { texto: entrada },
      saida: r.saida ?? null,
      ...(r.uso ?? {}),
      latencia_ms,
      erro: r.erro ?? null,
    });
  };

  async function tentar<R>(agente: string, uma: () => Promise<R>): Promise<R> {
    for (let i = 0; ; i++) {
      if (o.cancelado?.()) throw new Error('Cálculo cancelado');
      try {
        return await uma();
      } catch (erro) {
        const espera = esperas_ms[i];
        if (espera === undefined) throw new IAIndisponivel(agente, erro);
        await esperar(espera);
      }
    }
  }

  return {
    colher: () => {
      const lista = feitas;
      feitas = [];
      return lista;
    },
    gerar: (pedido) =>
      tentar(pedido.agente, async () => {
        const inicio = performance.now();
        try {
          const r = await o.provedor.gerar(pedido, AbortSignal.timeout(limite_ms));
          await registrar(pedido.agente, pedido.versao, pedido.entrada, inicio, {
            saida: r.dados,
            uso: r.uso,
            modelo: r.modelo,
          });
          return r.dados;
        } catch (erro) {
          await registrar(pedido.agente, pedido.versao, pedido.entrada, inicio, {
            erro: erro instanceof Error ? erro.message : String(erro),
          });
          throw erro;
        }
      }),
    embutir: (textos) =>
      tentar('embeddings', async () => {
        const inicio = performance.now();
        const r = await o.provedor.embutir(textos);
        await registrar('embeddings', '-', `${textos.length} textos`, inicio, { uso: r.uso });
        return r.vetores;
      }),
  };
}
