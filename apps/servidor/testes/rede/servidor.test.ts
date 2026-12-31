import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SO_DEBUG } from '@inspire/contratos';
import type { Repositorio } from '../../src/banco/repositorio.ts';
import { conectarTeste, novaSessao, servidorDeTeste, type ClienteTeste } from '../apoio/rede.ts';
import { repositorioDeTeste } from '../apoio/sessao.ts';

let repo: Repositorio;
let fecharBanco: () => Promise<void>;
const fechar: (() => unknown)[] = [];
beforeAll(async () => {
  ({ repo, fechar: fecharBanco } = await repositorioDeTeste());
});
afterEach(async () => {
  for (const f of fechar.splice(0).reverse()) await f();
});
afterAll(() => fecharBanco());

async function abrir(
  ...args: Parameters<typeof servidorDeTeste> extends [unknown, ...infer R] ? R : never
) {
  const s = await servidorDeTeste(repo, ...args);
  fechar.push(() => s.app.close());
  const conectar = async (): Promise<ClienteTeste> => {
    const c = await conectarTeste(s.url);
    fechar.push(() => c.fechar());
    return c;
  };
  return { ...s, conectar };
}

/** Uma tela com uma sessão nova, conduzindo. */
async function conduzindo(s: Awaited<ReturnType<typeof abrir>>, papel: 'jogo' | 'debug' = 'debug') {
  const c = await s.conectar();
  const id = await novaSessao(c);
  await c.pedir('sessao.entrar', { sessao_id: id, papel }, 'sessao.estado');
  await c.pedir('conducao.assumir', {}, 'conducao.mudou');
  const tick = async (numero: number, concluir = true) => {
    const r = await c.pedir('tick.pedir', { numero_esperado: numero }, 'batida.pronta');
    if (concluir) c.enviar('batida.concluida', { numero, duracao_ms: 1000 });
    return r;
  };
  return { c, id, tick };
}

describe('ciclo da sessão', () => {
  it('lista mapas, cria, entra e calcula uma batida com etapas em ordem', async () => {
    const s = await abrir();
    const c = await s.conectar();
    const { mapas } = await c.pedir('mapas.listar', {}, 'mapas.lista');
    expect(mapas[0]?.versoes).toHaveLength(4);
    const id = await novaSessao(c, 'impetuosa');
    const estado = await c.pedir(
      'sessao.entrar',
      { sessao_id: id, papel: 'jogo' },
      'sessao.estado',
    );
    expect(estado.sessao).toMatchObject({ temperamento: 'Impetuosa', tick: 0, continuavel: true });
    expect(estado.conducao).toEqual({ condutor: null, voce: false });
    await c.pedir('conducao.assumir', {}, 'conducao.mudou');
    const { batida } = await c.pedir('tick.pedir', { numero_esperado: 1 }, 'batida.pronta');
    expect(batida.numero).toBe(1);
    const etapas = c.recebidas.filter((m) => m.tipo === 'tick.andamento').map((m) => m.dados.etapa);
    expect(etapas[0]).toBe('cenario');
    expect(etapas.at(-1)).toBe('batida');
    const { sessoes } = await c.pedir('sessoes.listar', {}, 'sessoes.lista');
    expect(sessoes.find((x) => x.id === id)?.tick).toBe(1);
  });

  it('mensagem inválida e tela de fora recebem recusa clara', async () => {
    const s = await abrir();
    const c = await s.conectar();
    c.cru('isto não é json');
    expect((await c.esperar('erro')).codigo).toBe('mensagem_invalida');
    c.enviar('tick.pedir', { numero_esperado: 1 });
    expect((await c.esperar('erro')).codigo).toBe('fora_de_sessao');
    await expect(conectarTeste(s.url, 'https://site-qualquer.com')).rejects.toThrow(/403/);
    const local = await conectarTeste(s.url, 'http://localhost:5180');
    local.fechar();
  });

  it('salvar, carregar em sessão nova, reiniciar e excluir', async () => {
    const s = await abrir();
    const { c, id, tick } = await conduzindo(s);
    await tick(1);
    await tick(2);
    const { salvamento_id } = await c.pedir(
      'salvamento.criar',
      { nome: 'antes da chuva' },
      'salvamento.criado',
    );
    await tick(3);
    const { sessao_id: copia } = await c.pedir(
      'salvamento.carregar',
      { salvamento_id },
      'sessao.criada',
    );
    expect(copia).not.toBe(id);
    expect(await repo.buscarSessao(copia)).toMatchObject({ tick: 2, origem: id });
    expect(await repo.buscarSessao(id)).toMatchObject({ tick: 3 });
    // A cópia continua a história de onde o ponto foi salvo.
    await c.pedir('sessao.entrar', { sessao_id: copia, papel: 'debug' }, 'sessao.estado');
    await c.pedir('conducao.assumir', {}, 'conducao.mudou');
    expect((await tick(3)).batida.numero).toBe(3);

    const { sessao_id: outra } = await c.pedir(
      'sessao.reiniciar',
      { sessao_id: id },
      'sessao.criada',
    );
    const [velha, nova] = [await repo.buscarSessao(id), await repo.buscarSessao(outra)];
    expect(nova?.temperamento).toEqual(velha?.temperamento);
    expect(nova?.semente).not.toBe(velha?.semente);
    await c.pedir('sessao.excluir', { sessao_id: id }, 'sessao.excluida');
    expect(await repo.buscarSessao(id)).toBeNull();
    expect(await repo.buscarSessao(copia)).not.toBeNull();
  });

  it('sessão de um mapa que mudou só pode ser revista', async () => {
    const s = await abrir();
    const { c, id, tick } = await conduzindo(s);
    await tick(1);
    await repo.atualizarSessao(id, { mapa_hash: 'outro' });
    c.enviar('tick.pedir', { numero_esperado: 2 });
    expect((await c.esperar('erro')).codigo).toBe('mapa_mudou');
    c.enviar('replay.pedir', {});
    expect((await c.esperar('batida.pronta')).replay).toBe(true);
    expect((await c.esperar('replay.fim')).total).toBe(1);
  });
});

describe('ritmo do tick', () => {
  it('repetir o número devolve a mesma batida, sem gastar IA', async () => {
    const s = await abrir();
    const { tick } = await conduzindo(s);
    const primeira = await tick(1);
    const chamadas = s.ia.vistos.length;
    expect((await tick(1)).batida).toEqual(primeira.batida);
    expect(s.ia.vistos.length).toBe(chamadas);
  });

  it('nunca passa de um tick à frente da cena exibida', async () => {
    const s = await abrir();
    const { c, tick } = await conduzindo(s);
    await tick(1, false);
    await tick(2, false);
    c.enviar('tick.pedir', { numero_esperado: 3 });
    expect((await c.esperar('erro')).codigo).toBe('adiantado_demais');
    c.enviar('batida.concluida', { numero: 1, duracao_ms: 12_000 });
    expect((await tick(3)).batida.numero).toBe(3);
  });

  it('dois pedidos juntos da mesma batida calculam uma vez só', async () => {
    const s = await abrir({ atraso_ms: 10 });
    const { c } = await conduzindo(s);
    c.enviar('tick.pedir', { numero_esperado: 1 });
    c.enviar('tick.pedir', { numero_esperado: 1 });
    c.enviar('tick.pedir', { numero_esperado: 2 });
    expect((await c.esperar('erro')).codigo).toBe('tick_em_andamento');
    await c.esperar('batida.pronta');
    expect(s.ia.vistos.filter((v) => v.agente === 'inconsciente')).toHaveLength(1);
  });

  it('só o condutor pede ticks; se ele cair, a condução é liberada', async () => {
    const s = await abrir({}, { espera_do_condutor_ms: 60 });
    const { c, id, tick } = await conduzindo(s);
    const outra = await s.conectar();
    const visto = await outra.pedir(
      'sessao.entrar',
      { sessao_id: id, papel: 'jogo' },
      'sessao.estado',
    );
    expect(visto.conducao.voce).toBe(false);
    outra.enviar('tick.pedir', { numero_esperado: 1 });
    expect((await outra.esperar('erro')).codigo).toBe('nao_e_condutor');
    await tick(1);
    expect((await outra.esperar('batida.pronta')).batida.numero).toBe(1);
    c.fechar();
    expect(await outra.esperar('conducao.mudou')).toEqual({ condutor: null, voce: false });
    expect(await outra.pedir('conducao.assumir', {}, 'conducao.mudou')).toMatchObject({
      voce: true,
    });
    expect(
      (await outra.pedir('tick.pedir', { numero_esperado: 2 }, 'batida.pronta')).batida.numero,
    ).toBe(2);
  });

  it('IA fora do ar: avisa, guarda o lugar e continua do mesmo tick', async () => {
    let fora = true;
    const s = await abrir({
      responder: (p) => {
        if (fora && p.agente === 'decisao') throw new Error('503');
      },
    });
    const { c, id, tick } = await conduzindo(s);
    c.enviar('tick.pedir', { numero_esperado: 1 });
    expect(await c.esperar('erro')).toMatchObject({
      codigo: 'ia_indisponivel',
      tentar_de_novo: true,
    });
    expect(await repo.buscarSessao(id)).toMatchObject({ situacao: 'erro', tick: 0 });
    fora = false;
    expect((await tick(1)).batida.numero).toBe(1);
    expect(await repo.buscarSessao(id)).toMatchObject({ situacao: 'ativa', erro: null });
  });
});

describe('espectador', () => {
  it('inspira com cooldown do servidor, e a batida seguinte pulsa na cor', async () => {
    const s = await abrir({}, { cooldown_ms: 150 });
    const { c, tick } = await conduzindo(s, 'jogo');
    const aceita = await c.pedir(
      'inspiracao.enviar',
      { emocao: 'esperanca', intensidade: 4 },
      'inspiracao.aceita',
    );
    expect(aceita.cooldown_ms).toBe(150);
    const recusada = await c.pedir(
      'inspiracao.enviar',
      { emocao: 'medo', intensidade: 4 },
      'inspiracao.recusada',
    );
    expect(recusada.cooldown_ms).toBeGreaterThan(0);
    expect((await tick(1)).batida.pulso).toEqual([
      { emocao: 'esperanca', cor: '#8FD19E', forca: 4 },
    ]);
    await new Promise((r) => setTimeout(r, 160));
    await c.pedir('inspiracao.enviar', { emocao: 'medo', intensidade: 2 }, 'inspiracao.aceita');
  });

  it('o jogo nunca recebe emoções, segredos nem pensamentos de NPC', async () => {
    const s = await abrir();
    const { c, id, tick } = await conduzindo(s, 'jogo');
    const debug = await s.conectar();
    await debug.pedir('sessao.entrar', { sessao_id: id, papel: 'debug' }, 'sessao.estado');
    for (let n = 1; n <= 4; n++) await tick(n);
    await debug.esperar('estado.atualizado');
    expect(c.recebidas.some((m) => SO_DEBUG.includes(m.tipo))).toBe(false);
    const tudo = JSON.stringify(c.recebidas);
    for (const proibido of ['"emocoes"', '"segredos', '"instintos"', '"confianca"', '(pensa)']) {
      expect(tudo).not.toContain(proibido);
    }
    const doOutro = c.recebidas.flatMap((m) =>
      m.tipo === 'batida.pronta'
        ? m.dados.batida.partes.filter((p) => p.tipo === 'pensamento' && p.personagem !== 'helena')
        : [],
    );
    expect(doOutro).toEqual([]);
    c.enviar('contexto.exportar', {});
    expect((await c.esperar('erro')).codigo).toBe('so_debug');
  });

  it('copiar tudo junta a sessão inteira, sem a chave', async () => {
    const s = await abrir({
      responder: (p) => {
        if (p.agente === 'diretora')
          throw new Error('Incorrect API key: sk-chave-secreta-de-teste-123');
      },
    });
    const { c, tick } = await conduzindo(s);
    await tick(1);
    const { documento } = await c.pedir('contexto.exportar', {}, 'contexto.exportado');
    expect(documento).not.toContain('sk-chave');
    expect(documento).toContain('[chave removida]');
    expect(Object.keys(JSON.parse(documento))).toEqual(
      expect.arrayContaining([
        'mapa',
        'estados',
        'memorias',
        'batidas',
        'decisoes',
        'inspiracoes',
        'registros',
        'chamadas_ia',
      ]),
    );
  });
});

describe('gasto', () => {
  it('avisa, bloqueia no limite e só continua com confirmação', async () => {
    const s = await abrir({ custo_usd: 0.1 }, { gasto_aviso_usd: 0.2, gasto_limite_usd: 0.4 });
    const { c, id, tick } = await conduzindo(s, 'jogo');
    await tick(1);
    expect(c.recebidas.filter((m) => m.tipo === 'gasto.aviso')).toHaveLength(1);
    c.enviar('tick.pedir', { numero_esperado: 2 });
    expect((await c.esperar('gasto.aviso')).bloqueado).toBe(true);
    expect((await c.esperar('erro')).codigo).toBe('limite_de_gasto');
    expect(await repo.buscarSessao(id)).toMatchObject({ situacao: 'pausada', tick: 1 });
    c.enviar('tick.pedir', { numero_esperado: 2, confirmar_gasto: true });
    expect((await c.esperar('batida.pronta')).batida.numero).toBe(2);
  });
});
