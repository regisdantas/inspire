import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import estaticos from '@fastify/static';
import websocket from '@fastify/websocket';
import {
  criarMensagemServidor,
  MensagemCliente,
  MensagemServidor,
  SO_DEBUG,
} from '@inspire/contratos';
import Fastify, { type FastifyInstance } from 'fastify';
import type { MapaCarregado } from '../mapa/carregar.ts';
import { Central, type Conexao } from './central.ts';
import { Recusa, type Cliente, type Recursos } from './sala.ts';

const RAIZ = fileURLToPath(new URL('../../../../', import.meta.url));
const TELAS = { '/debug/': 'apps/debug/dist', '/jogo/': 'apps/jogo/dist' };

export interface OpcoesServidor {
  mapas: ReadonlyMap<string, MapaCarregado>;
  recursos: Recursos;
  chave?: string | undefined;
  registro?: boolean;
}

/** Só telas desta máquina abrem o canal. Uma página qualquer da internet não pode gastar a chave. */
export function origemPermitida(origem: string | undefined): boolean {
  if (!origem) return true;
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origem).hostname);
  } catch {
    return false;
  }
}

export async function criarServidor(o: OpcoesServidor): Promise<FastifyInstance> {
  const app = Fastify({ logger: o.registro ? { level: 'warn' } : false });
  const central = new Central(o.mapas, o.recursos, o.chave);

  await app.register(websocket, { options: { maxPayload: 64 * 1024 } });
  app.addHook('onClose', () => central.fechar());
  app.get('/saude', () => ({ ok: true, mapas: [...o.mapas.keys()] }));
  for (const [prefixo, pasta] of Object.entries(TELAS)) {
    if (existsSync(RAIZ + pasta)) {
      await app.register(estaticos, {
        root: RAIZ + pasta,
        prefix: prefixo,
        decorateReply: false,
      });
    }
  }

  app.get(
    '/ws',
    {
      websocket: true,
      preValidation: async (pedido, resposta) => {
        if (!origemPermitida(pedido.headers.origin)) await resposta.code(403).send();
      },
    },
    (soquete) => {
      const conexao: Conexao = { sala: null, cliente: null as never };
      const cliente: Cliente = {
        id: randomUUID(),
        papel: 'jogo',
        enviar(tipo, dados, resposta_a = null) {
          if (soquete.readyState !== soquete.OPEN) return;
          if (cliente.papel !== 'debug' && SO_DEBUG.includes(tipo)) return;
          const m = criarMensagemServidor(tipo, dados, {
            sessao_id: conexao.sala?.id ?? null,
            resposta_a,
          });
          // A fronteira vale nos dois sentidos: nada sai fora do contrato.
          const saida = MensagemServidor.safeParse(m);
          if (!saida.success) {
            o.recursos.avisar(`Mensagem ${tipo} fora do contrato`, saida.error);
            return;
          }
          soquete.send(JSON.stringify(saida.data));
        },
      };
      conexao.cliente = cliente;

      const tratar = async (texto: string) => {
        let id: string | null = null;
        try {
          const bruto = ler(texto);
          const lida = MensagemCliente.safeParse(bruto);
          if (!lida.success) {
            const { path, message } = lida.error.issues[0]!;
            throw new Recusa('mensagem_invalida', `${path.join('.') || 'mensagem'}: ${message}`);
          }
          id = lida.data.id;
          await central.receber(conexao, lida.data);
        } catch (erro) {
          const conhecida = erro instanceof Recusa;
          if (!conhecida) o.recursos.avisar('Falha ao tratar mensagem', erro);
          cliente.enviar(
            'erro',
            {
              codigo: conhecida ? erro.codigo : 'interno',
              mensagem: conhecida ? erro.message : 'Algo falhou no servidor.',
              tentar_de_novo: conhecida ? erro.tentar_de_novo : true,
            },
            id,
          );
        }
      };

      // Em ordem, uma de cada vez. O tick é a exceção: ele demora e não pode segurar a inspiração.
      let fila = Promise.resolve();
      soquete.on('message', (dado: Buffer) => {
        const texto = dado.toString();
        const demorada = /"tipo"\s*:\s*"tick\.pedir"/.test(texto);
        const depois = fila.then(() => {
          const tarefa = tratar(texto);
          return demorada ? undefined : tarefa;
        });
        fila = depois;
      });
      soquete.on('close', () => central.sair(conexao));
      soquete.on('error', (erro) => o.recursos.avisar('Conexão com erro', erro));
    },
  );
  return app;
}

function ler(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    throw new Recusa('mensagem_invalida', 'A mensagem não é um JSON válido.');
  }
}
