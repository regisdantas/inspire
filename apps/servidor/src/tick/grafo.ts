import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { Batida, type EtapaTick } from '@inspire/contratos';
import type { EstadoSessao } from '../motor/estado.ts';
import { aprofundamento, decisao, execucao, npcs } from './acao.ts';
import { direcao, retroalimentacao } from './fecho.ts';
import { inconsciente, iniciarTick, pensamentos, subconsciente } from './mente.ts';
import { registrar, type DepsTick, type ResultadoTick, type TickEmCurso } from './tipos.ts';

interface Pedido {
  antes: EstadoSessao;
  semente: string;
  deps: DepsTick;
}

const Estado = Annotation.Root({
  pedido: Annotation<Pedido>,
  t: Annotation<TickEmCurso>,
});

type Etapa = (t: TickEmCurso, d: DepsTick) => Promise<void> | void;
const no = (nome: EtapaTick, etapa: Etapa) => async (s: typeof Estado.State) => {
  s.pedido.deps.andamento(nome);
  await etapa(s.t, s.pedido.deps);
  for (const c of s.pedido.deps.chamador.colher()) {
    const medida = `${(c.latencia_ms / 1000).toFixed(1)} s, ${c.tokens_entrada} + ${c.tokens_saida} tokens, US$ ${c.custo_usd.toFixed(5)}`;
    registrar(
      s.t,
      'ia',
      null,
      `${c.agente} v${c.versao}: ${c.erro ? `falhou (${c.erro})` : medida}`,
    );
  }
  return { t: s.t };
};

/** Etapa 11: valida a batida e grava tudo de uma vez. */
async function batida(t: TickEmCurso, d: DepsTick): Promise<void> {
  const pronta = Batida.parse(t.batida);
  await d.gravar(resultadoDe(t, pronta));
}

function resultadoDe(t: TickEmCurso, pronta: Batida): ResultadoTick {
  return {
    antes: t.antes,
    depois: t.r.estado,
    batida: pronta,
    registros: t.registros,
    inspiracoes_usadas: t.inspiracoes_usadas,
    vetores: t.vetores,
    encerrada: t.final !== null,
  };
}

/** Um grafo por tick, sem checkpointer: o estado oficial é o do banco. */
const grafo = new StateGraph(Estado)
  .addNode('cenario', async ({ pedido }) => {
    pedido.deps.andamento('cenario');
    return { t: iniciarTick(pedido.deps.indice, pedido.antes, pedido.semente) };
  })
  .addNode('subconsciente', no('subconsciente', subconsciente))
  .addNode('inconsciente', no('inconsciente', inconsciente))
  .addNode('pensamentos', no('pensamentos', pensamentos))
  .addNode('decisao', no('decisao', decisao))
  .addNode('aprofundamento', no('aprofundamento', aprofundamento))
  .addNode('execucao', no('execucao', execucao))
  .addNode('npcs', no('npcs', npcs))
  .addNode('retroalimentacao', no('retroalimentacao', retroalimentacao))
  .addNode('direcao', no('direcao', direcao))
  .addNode('batida', no('batida', batida))
  .addEdge(START, 'cenario')
  .addEdge('cenario', 'subconsciente')
  .addEdge('subconsciente', 'inconsciente')
  .addEdge('inconsciente', 'pensamentos')
  .addEdge('pensamentos', 'decisao')
  .addConditionalEdges(
    'decisao',
    ({ t }) =>
      t.reacao && t.reacao.tipo !== 'impulso' && !t.aprofundamento ? 'aprofundamento' : 'execucao',
    ['aprofundamento', 'execucao'],
  )
  .addEdge('aprofundamento', 'decisao')
  .addEdge('execucao', 'npcs')
  .addEdge('npcs', 'retroalimentacao')
  .addEdge('retroalimentacao', 'direcao')
  .addEdge('direcao', 'batida')
  .addEdge('batida', END)
  .compile();

export async function rodarTick(pedido: Pedido): Promise<ResultadoTick> {
  const { t } = await grafo.invoke({ pedido });
  if (!t.batida) throw new Error('O tick terminou sem batida');
  return resultadoDe(t, t.batida);
}
