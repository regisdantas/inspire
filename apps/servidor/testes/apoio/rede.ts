import { WebSocket } from 'ws';
import {
  criarMensagemCliente,
  MensagemServidor,
  type DadosDoCliente,
  type DadosDoServidor,
  type TipoCliente,
  type TipoServidor,
} from '@inspire/contratos';
import type { Repositorio } from '../../src/banco/repositorio.ts';
import type { Config } from '../../src/rede/sala.ts';
import { criarServidor } from '../../src/rede/servidor.ts';
import { criarIASimulada, type OpcoesSimulada } from './ia-simulada.ts';
import { mare } from './mapa.ts';

export async function servidorDeTeste(
  repo: Repositorio,
  o: OpcoesSimulada = {},
  config: Partial<Config> = {},
) {
  const ia = criarIASimulada(o);
  const avisos: string[] = [];
  const app = await criarServidor({
    mapas: new Map([['mare-de-dentro', mare]]),
    chave: 'sk-chave-secreta-de-teste-123',
    recursos: {
      repo,
      ia,
      avisar: (m, e) => void avisos.push(`${m}: ${e instanceof Error ? e.message : e}`),
      config: {
        modelo_embeddings: 'simulada',
        cooldown_ms: 2000,
        gasto_aviso_usd: 0.5,
        gasto_limite_usd: 1,
        espera_do_condutor_ms: 10_000,
        tempos_ia: { limite_ms: 5000, esperas_ms: [0, 0] },
        ...config,
      },
    },
  });
  const endereco = await app.listen({ host: '127.0.0.1', port: 0 });
  return { app, ia, avisos, url: endereco.replace('http', 'ws') + '/ws', http: endereco };
}

/** Cliente mínimo: valida tudo o que chega e guarda em ordem. */
export async function conectarTeste(url: string, origem?: string) {
  const ws = new WebSocket(url, origem ? { origin: origem } : {});
  const recebidas: MensagemServidor[] = [];
  const esperas = new Set<() => void>();
  ws.on('message', (d: Buffer) => {
    recebidas.push(MensagemServidor.parse(JSON.parse(d.toString())));
    for (const e of [...esperas]) e();
  });
  await new Promise<void>((ok, falha) => {
    ws.once('open', () => ok());
    ws.once('error', falha);
  });
  let lidas = 0;
  /** Próxima mensagem do tipo, a partir da última lida. */
  const esperar = <T extends TipoServidor>(tipo: T, limite = 5000) =>
    new Promise<DadosDoServidor<T>>((ok, falha) => {
      const conferir = () => {
        const i = recebidas.findIndex((m, n) => n >= lidas && m.tipo === tipo);
        if (i < 0) return;
        lidas = i + 1;
        clearTimeout(relogio);
        esperas.delete(conferir);
        ok(recebidas[i]!.dados as DadosDoServidor<T>);
      };
      const relogio = setTimeout(() => {
        esperas.delete(conferir);
        const tipos = recebidas.slice(lidas).map((m) => m.tipo);
        falha(new Error(`${tipo} não chegou. Depois da última lida: ${tipos.join(', ')}`));
      }, limite);
      esperas.add(conferir);
      conferir();
    });
  const enviar = <T extends TipoCliente>(tipo: T, dados: DadosDoCliente<T>) => {
    const m = criarMensagemCliente(tipo, dados);
    ws.send(JSON.stringify(m));
    return m.id;
  };
  return {
    ws,
    recebidas,
    esperar,
    enviar,
    cru: (texto: string) => ws.send(texto),
    async pedir<T extends TipoCliente, R extends TipoServidor>(
      tipo: T,
      dados: DadosDoCliente<T>,
      resposta: R,
    ) {
      enviar(tipo, dados);
      return esperar(resposta);
    },
    fechar: () => ws.close(),
  };
}
export type ClienteTeste = Awaited<ReturnType<typeof conectarTeste>>;

export async function novaSessao(c: ClienteTeste, versao = 'cautelosa'): Promise<string> {
  const { sessao_id } = await c.pedir(
    'sessao.criar',
    { mapa: 'mare-de-dentro', temperamento: { versao } },
    'sessao.criada',
  );
  return sessao_id;
}
