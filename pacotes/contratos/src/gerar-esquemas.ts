import { z } from 'zod';
import { Batida } from './batida.ts';
import { Mapa } from './mapa.ts';
import { DadosCliente, DadosServidor, MensagemCliente, MensagemServidor } from './mensagens.ts';

/** Nome do arquivo → JSON Schema. É a base do cliente em Godot. */
export function gerarEsquemas(): Record<string, string> {
  const saida: Record<string, string> = {};
  const juntar = (nome: string, esquema: z.ZodType, io: 'input' | 'output') => {
    const json = z.toJSONSchema(esquema, { io, reused: 'ref' });
    saida[`${nome}.json`] = `${JSON.stringify(json, null, 2)}\n`;
  };
  for (const [tipo, dados] of Object.entries(DadosCliente))
    juntar(`cliente.${tipo}`, dados, 'input');
  for (const [tipo, dados] of Object.entries(DadosServidor)) {
    juntar(`servidor.${tipo}`, dados, 'output');
  }
  juntar('mensagem-cliente', MensagemCliente, 'input');
  juntar('mensagem-servidor', MensagemServidor, 'output');
  juntar('batida', Batida, 'output');
  juntar('mapa', Mapa, 'input');
  return saida;
}
