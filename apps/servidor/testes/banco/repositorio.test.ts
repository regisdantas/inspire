import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Batida, Registro } from '@inspire/contratos';
import { criarRepositorio, type Repositorio } from '../../src/banco/repositorio.ts';
import { avancarCenario } from '../../src/motor/cenario.ts';
import { ensinar } from '../../src/motor/efeitos.ts';
import { criarEstadoInicial, type EstadoSessao } from '../../src/motor/estado.ts';
import { guardarCurtas, reforcar } from '../../src/motor/memoria.ts';
import { criarSorteio } from '../../src/motor/sorteio.ts';
import { bancoDeTeste } from '../apoio/banco.ts';
import { mare, temperamentoDe } from '../apoio/mapa.ts';

let repo: Repositorio;
let fechar: () => Promise<void>;
beforeAll(async () => {
  const b = await bancoDeTeste();
  repo = criarRepositorio(b.banco);
  fechar = b.fechar;
});
afterAll(() => fechar());

const vetor = (n: number) => Array.from({ length: 1536 }, (_, i) => (i === n ? 1 : 0));
const ordenar = (e: EstadoSessao): EstadoSessao => ({
  ...e,
  itens: Object.fromEntries(
    Object.entries(e.itens).map(([k, l]) => [k, [...l].sort((a, b) => a.id.localeCompare(b.id))]),
  ),
});

async function novaSessao() {
  const id = randomUUID();
  const estado = criarEstadoInicial(mare, temperamentoDe('cautelosa'), criarSorteio(id));
  const primeira = estado.itens.helena![0]!;
  await repo.criarSessao({
    id,
    mapa: 'mare-de-dentro',
    mapa_versao: '1.0.0',
    mapa_hash: 'h',
    temperamento_nome: 'Cautelosa',
    temperamento: temperamentoDe('cautelosa'),
    protagonista: 'helena',
    semente: id,
    limite_usd: 1,
    estado,
    vetores: new Map([[primeira.texto, vetor(0)]]),
  });
  return { id, estado, primeira };
}

const batida = (numero: number) => ({ numero }) as unknown as Batida;
const registro = (tick: number): Registro => ({
  id: randomUUID(),
  tick,
  ordem: 0,
  categoria: 'historia',
  personagem: null,
  texto: `tick ${tick}`,
  decisao: null,
});

async function andar(id: string, antes: EstadoSessao, usadas: string[] = []) {
  const s = criarSorteio(`${id}:${antes.mundo.tick + 1}`);
  const { rascunho: r } = avancarCenario(mare, antes, s);
  const tick = r.estado.mundo.tick;
  r.estado.itens.helena = guardarCurtas(
    r.estado.itens.helena!,
    [{ origem: 'fala', texto: `fala ${tick}` }],
    tick,
    s,
  );
  if (tick === 1) ensinar(mare, r, 'helena', 'no_de_arrais', s);
  if (tick === 2) {
    r.estado.itens.helena = reforcar(r.estado.itens.helena, antes.itens.helena![0]!.id, tick, s);
  }
  await repo.gravarTick({
    sessao_id: id,
    antes,
    depois: r.estado,
    batida: batida(tick),
    registros: [registro(tick)],
    inspiracoes_usadas: usadas,
    vetores: new Map(),
    semente: 's',
    calculo_ms: 5,
    encerrada: false,
  });
  return r.estado;
}

describe('repositório', () => {
  it('devolve exatamente o estado gravado, em qualquer tick', async () => {
    const { id, estado } = await novaSessao();
    const um = await andar(id, estado);
    const dois = await andar(id, um);
    expect(ordenar(await repo.lerEstado(id, 0))).toEqual(ordenar(estado));
    expect(ordenar(await repo.lerEstado(id, 1))).toEqual(ordenar(um));
    expect(ordenar(await repo.lerEstado(id, 2))).toEqual(ordenar(dois));
    expect((await repo.buscarSessao(id))!.tick).toBe(2);
  });

  it('se o tick falha, nada fica gravado e a inspiração volta para a fila', async () => {
    const { id, estado } = await novaSessao();
    const insp = randomUUID();
    await repo.enfileirarInspiracao({ sessao_id: id, id: insp, emocao: 'medo', intensidade: 3 });
    const { rascunho } = avancarCenario(mare, estado, criarSorteio('x'));
    const repetido = registro(1);
    await expect(
      repo.gravarTick({
        sessao_id: id,
        antes: estado,
        depois: rascunho.estado,
        batida: batida(1),
        registros: [repetido, repetido], // chave repetida derruba a transação no meio
        inspiracoes_usadas: [insp],
        vetores: new Map(),
        semente: 's',
        calculo_ms: 1,
        encerrada: false,
      }),
    ).rejects.toThrow();
    expect((await repo.buscarSessao(id))!.tick).toBe(0);
    expect(await repo.lerBatidas(id, 1, 9)).toEqual([]);
    expect((await repo.inspiracoesNaFila(id)).map((i) => i.id)).toEqual([insp]);
    await andar(id, estado, [insp]);
    expect(await repo.inspiracoesNaFila(id)).toEqual([]);
  });

  it('a semelhança vem do pgvector e segue o item reforçado', async () => {
    const { id, estado, primeira } = await novaSessao();
    expect((await repo.semelhancas(id, 'helena', vetor(0))).get(primeira.id)).toBeCloseTo(1);
    const dois = await andar(id, await andar(id, estado));
    const novo = dois.itens.helena!.find((i) => i.substitui_id === primeira.id)!;
    const s = await repo.semelhancas(id, 'helena', vetor(0));
    expect(s.get(novo.id)).toBeCloseTo(1);
    expect(s.has(primeira.id)).toBe(false);
  });

  it('carregar um ponto salvo cria outra sessão e preserva a original', async () => {
    const { id, estado } = await novaSessao();
    const um = await andar(id, estado);
    await andar(id, um);
    const copia = randomUUID();
    await repo.copiarSessao(id, 1, copia, 1);
    expect(ordenar(await repo.lerEstado(copia, 1))).toEqual(ordenar(um));
    expect(await repo.buscarSessao(copia)).toMatchObject({ origem: id, tick: 1, gasto_usd: 0 });
    expect(await repo.lerRegistros(copia)).toHaveLength(1);
    await andar(copia, um); // a cópia segue seu caminho
    expect((await repo.buscarSessao(id))!.tick).toBe(2);
    await repo.excluirSessao(id);
    expect((await repo.lerEstado(copia, 2)).mundo.tick).toBe(2);
    expect(await repo.buscarSessao(id)).toBeNull();
  });

  it('soma o gasto das chamadas de IA', async () => {
    const { id } = await novaSessao();
    const chamada = () => ({
      id: randomUUID(),
      sessao_id: id,
      tick: 1,
      agente: 'npc',
      versao_prompt: '1',
      modelo: 'm',
      entrada: {},
      latencia_ms: 1,
      custo_usd: 0.25,
    });
    await repo.gravarChamada(chamada());
    expect(await repo.gravarChamada(chamada())).toBeCloseTo(0.5);
    expect((await repo.exportar(id)).chamadas).toHaveLength(2);
  });
});
