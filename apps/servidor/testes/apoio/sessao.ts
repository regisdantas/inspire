import { randomUUID } from 'node:crypto';
import { criarRepositorio, type Repositorio } from '../../src/banco/repositorio.ts';
import { criarChamador } from '../../src/ia/chamador.ts';
import { obterVetores, textosDoMapa } from '../../src/ia/vetores.ts';
import type { PedidoInspiracao } from '../../src/motor/emocoes.ts';
import { criarEstadoInicial, type EstadoSessao } from '../../src/motor/estado.ts';
import { criarSorteio } from '../../src/motor/sorteio.ts';
import { rodarTick } from '../../src/tick/grafo.ts';
import type { ResultadoTick } from '../../src/tick/tipos.ts';
import { bancoDeTeste } from './banco.ts';
import { criarIASimulada, type OpcoesSimulada } from './ia-simulada.ts';
import { mare, temperamentoDe } from './mapa.ts';

export async function repositorioDeTeste() {
  const { banco, fechar } = await bancoDeTeste();
  return { repo: criarRepositorio(banco), fechar };
}

/** Sessão com banco de verdade e IA simulada, sem rede: um tick por chamada. */
export async function sessaoDeTeste(
  repo: Repositorio,
  o: OpcoesSimulada & { versao?: string; semente?: string } = {},
) {
  const id = randomUUID();
  const semente = o.semente ?? 'semente-fixa';
  const ia = criarIASimulada(o);
  const temperamento = temperamentoDe(o.versao ?? 'cautelosa');
  let estado = criarEstadoInicial(mare, temperamento, criarSorteio(`${semente}:inicio`));
  const { vetores } = await obterVetores(repo, ia, ia.modelo, textosDoMapa(mare));
  await repo.criarSessao({
    id,
    mapa: 'mare-de-dentro',
    mapa_versao: '1.0.0',
    mapa_hash: 'h',
    temperamento_nome: 'Cautelosa',
    temperamento,
    protagonista: 'helena',
    semente,
    limite_usd: 1,
    estado,
    vetores,
  });
  return {
    id,
    ia,
    estado: () => estado,
    trocar: (novo: EstadoSessao) => {
      estado = novo;
    },
    async inspirar(emocao: PedidoInspiracao['emocao'], intensidade: number) {
      await repo.enfileirarInspiracao({ sessao_id: id, id: randomUUID(), emocao, intensidade });
    },
    async tick(): Promise<ResultadoTick> {
      const r = await rodarTick({
        antes: estado,
        semente,
        deps: {
          indice: mare,
          chamador: criarChamador({
            provedor: ia,
            sessao_id: id,
            tick: estado.mundo.tick + 1,
            gravar: async (l) => void (await repo.gravarChamada(l)),
            tempos: { limite_ms: 5000, esperas_ms: [0, 0] },
          }),
          vetores: async (textos) => (await obterVetores(repo, ia, ia.modelo, textos)).vetores,
          semelhancas: (quem, consulta) => repo.semelhancas(id, quem, consulta),
          inspiracoesNaFila: async () =>
            (await repo.inspiracoesNaFila(id)) as unknown as PedidoInspiracao[],
          andamento: () => {},
          gravar: (x) => repo.gravarTick({ sessao_id: id, semente, calculo_ms: 1, ...x }),
        },
      });
      estado = r.depois;
      return r;
    },
  };
}
