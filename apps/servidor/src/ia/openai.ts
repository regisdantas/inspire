import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { acertarGrafia } from '../agentes/texto.ts';
import { calcularUso } from './precos.ts';
import type { PedidoIA, ProvedorIA, RespostaIA } from './provedor.ts';

export function criarOpenAI(config: {
  chave: string;
  modelo: string;
  modelo_embeddings: string;
}): ProvedorIA {
  const cliente = new OpenAI({ apiKey: config.chave, maxRetries: 0 });
  return {
    modelo: config.modelo,
    async gerar<T>(pedido: PedidoIA<T>, sinal: AbortSignal): Promise<RespostaIA<T>> {
      const r = await cliente.responses.parse(
        {
          model: config.modelo,
          instructions: pedido.instrucoes,
          input: pedido.entrada,
          reasoning: { effort: pedido.raciocinio },
          text: { format: zodTextFormat(pedido.esquema, pedido.agente) },
          store: false,
          prompt_cache_key: `inspire-${pedido.agente}-${pedido.versao}`,
        },
        { signal: sinal },
      );
      if (r.output_parsed === null) {
        throw new Error(`resposta sem conteúdo (${r.incomplete_details?.reason ?? r.status})`);
      }
      return {
        dados: acertarGrafia(pedido.esquema.parse(r.output_parsed)),
        modelo: r.model,
        uso: calcularUso(config.modelo, {
          entrada: r.usage?.input_tokens ?? 0,
          cache: r.usage?.input_tokens_details.cached_tokens ?? 0,
          saida: r.usage?.output_tokens ?? 0,
        }),
      };
    },
    async embutir(textos) {
      const r = await cliente.embeddings.create(
        { model: config.modelo_embeddings, input: [...textos], dimensions: 1536 },
        { timeout: 20_000, maxRetries: 2 },
      );
      return {
        vetores: r.data.map((d) => d.embedding),
        uso: calcularUso(config.modelo_embeddings, {
          entrada: r.usage.total_tokens,
          cache: 0,
          saida: 0,
        }),
      };
    },
  };
}
