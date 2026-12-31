import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Batida, ESPECIES_ITEM } from '@inspire/contratos';
import type { Repositorio } from '../../src/banco/repositorio.ts';
import { IAIndisponivel } from '../../src/ia/provedor.ts';
import { contarPalavras } from '../../src/motor/acoes.ts';
import { clonar } from '../../src/motor/estado.ts';
import { repositorioDeTeste, sessaoDeTeste } from '../apoio/sessao.ts';

let repo: Repositorio;
let fechar: () => Promise<void>;
beforeAll(async () => {
  ({ repo, fechar } = await repositorioDeTeste());
});
afterAll(() => fechar());

describe('tick completo', () => {
  it('produz uma batida válida, gravada e com história dentro', async () => {
    const s = await sessaoDeTeste(repo);
    const { batida, registros } = await s.tick();
    expect(Batida.safeParse(batida).success).toBe(true);
    expect(batida.numero).toBe(1);
    expect(batida.partes.some((p) => p.tipo === 'pensamento')).toBe(true);
    expect(batida.planos[0]?.parte).toBe(batida.partes[0]?.id);
    expect(registros.some((r) => r.decisao)).toBe(true);
    const [gravada] = await repo.lerBatidas(s.id, 1, 1);
    expect(gravada?.batida).toEqual(batida);
  });

  it('o estado lido do banco é igual ao calculado, e o tick seguinte continua dele', async () => {
    const s = await sessaoDeTeste(repo, { semente: 'continua' });
    for (let n = 1; n <= 5; n++) {
      const { depois } = await s.tick();
      const lido = await repo.lerEstado(s.id, n);
      // A ordem dentro de cada espécie é a de chegada; nunca pode embaralhar.
      const porEspecie = (e: typeof lido) => ({
        ...e,
        itens: Object.fromEntries(
          Object.entries(e.itens).map(([k, l]) => [
            k,
            ESPECIES_ITEM.map((x) => l.filter((i) => i.especie === x)),
          ]),
        ),
      });
      expect(porEspecie(lido)).toEqual(porEspecie(JSON.parse(JSON.stringify(depois))));
      s.trocar(lido);
    }
  });

  it('mesma semente e mesma entrada: mesma batida', async () => {
    const a = await sessaoDeTeste(repo, { semente: 'gemeas' });
    const b = await sessaoDeTeste(repo, { semente: 'gemeas' });
    for (let n = 0; n < 4; n++) {
      const [x, y] = [await a.tick(), await b.tick()];
      expect(y.batida).toEqual(x.batida);
    }
  });

  it('observar e refletir voltam uma única vez à decisão', async () => {
    const s = await sessaoDeTeste(repo, {
      responder: (p, padrao) => {
        if (p.agente !== 'decisao' || p.instrucoes.includes('TODAS são do tipo impulso')) return;
        const { reacoes } = padrao as { reacoes: { tipo: string }[] };
        return { reacoes: reacoes.map((r) => ({ ...r, tipo: 'refletir', acao: 'refletir' })) };
      },
    });
    const { batida } = await s.tick();
    expect(s.ia.vistos.filter((v) => v.agente === 'decisao')).toHaveLength(2);
    expect(s.ia.vistos.filter((v) => v.agente === 'reflexao')).toHaveLength(1);
    expect(batida.partes.some((p) => p.texto === 'A conta era outra.')).toBe(true);
    // O raciocínio é pensamento: não pode aparecer de novo narrado como gesto.
    const conclusao = batida.partes.findIndex((p) => p.texto === 'A conta era outra.');
    expect(batida.partes[conclusao]?.tipo).toBe('pensamento');
    expect(batida.partes[conclusao + 1]?.animacao).not.toBe('pensar');
  });

  it('hesita no tick em que o conflito começa, não em todos os seguintes', async () => {
    const s = await sessaoDeTeste(repo, {
      semente: 'dividida',
      responder: (p, padrao) => {
        if (p.agente !== 'inconsciente') return;
        const ref = /\[(lugar:[^\]]+)\]/.exec(p.entrada)?.[1] ?? null;
        const sobe = (emocao: string) => ({
          emocao,
          sentido: 'sobe',
          niveis: 1,
          causa_ref: ref,
          porque: 'teste',
        });
        return { ...(padrao as object), emocoes: [sobe('medo'), sobe('coragem')], rebote: null };
      },
    });
    const hesitou: boolean[] = [];
    for (let n = 0; n < 7; n++) {
      const { batida } = await s.tick();
      hesitou.push(batida.partes.some((p) => p.texto === 'Hesita, dividida.'));
    }
    expect(hesitou.filter(Boolean)).toHaveLength(1);
  });

  it('proposta impossível: uma correção, depois hesita e registra', async () => {
    const s = await sessaoDeTeste(repo, {
      responder: (p, padrao) => {
        if (p.agente !== 'decisao') return;
        const { reacoes } = padrao as { reacoes: object[] };
        return { reacoes: reacoes.map((r) => ({ ...r, tipo: 'impulso', acao: 'voar' })) };
      },
    });
    const { batida, registros } = await s.tick();
    const decisoes = s.ia.vistos.filter((v) => v.agente === 'decisao');
    expect(decisoes).toHaveLength(2);
    expect(decisoes[1]?.entrada).toContain('Corrija a resposta anterior');
    expect(registros.some((r) => r.texto.startsWith('Hesita'))).toBe(true);
    expect(batida.partes.some((p) => p.animacao === 'hesitar')).toBe(true);
  });
});

describe('falha da IA', () => {
  it('tenta três vezes, não grava nada e devolve as inspirações à fila', async () => {
    let quebrar = true;
    let tentativas = 0;
    const s = await sessaoDeTeste(repo, {
      responder: (p) => {
        if (p.agente !== 'pensamentos' || !quebrar) return;
        tentativas += 1;
        throw new Error('fora do ar');
      },
    });
    await s.inspirar('coragem', 5);
    const antes = clonar(s.estado());
    await expect(s.tick()).rejects.toBeInstanceOf(IAIndisponivel);
    expect(tentativas).toBe(3);
    expect((await repo.buscarSessao(s.id))?.tick).toBe(0);
    expect(await repo.inspiracoesNaFila(s.id)).toHaveLength(1);
    expect(s.estado()).toEqual(antes);
    quebrar = false;
    const { batida } = await s.tick();
    expect(batida.numero).toBe(1);
    expect(batida.pulso).toEqual([{ emocao: 'coragem', cor: '#E8743B', forca: 5 }]);
    expect(await repo.inspiracoesNaFila(s.id)).toHaveLength(0);
  });

  it('se só a Diretora falhar, vale a câmera reserva', async () => {
    const s = await sessaoDeTeste(repo, {
      responder: (p) => {
        if (p.agente === 'diretora') throw new Error('sem diretora');
      },
    });
    const { batida, registros } = await s.tick();
    expect(batida.planos.length).toBeGreaterThan(0);
    expect(registros.some((r) => r.texto.startsWith('Câmera pela regra reserva'))).toBe(true);
  });
});

describe('episódio inteiro com a IA simulada', () => {
  it('vai do começo ao fim, dentro dos tamanhos, e termina com desfecho', async () => {
    const s = await sessaoDeTeste(repo, { semente: 'episodio' });
    let ultima: Batida | null = null;
    const longas: number[] = [];
    for (let n = 1; n <= 100; n++) {
      const r = await s.tick();
      ultima = r.batida;
      const falas = r.batida.partes.filter((p) => p.tipo === 'fala' || p.tipo === 'pensamento');
      longas.push(falas.reduce((t, p) => t + contarPalavras(p.texto), 0));
      if (r.encerrada) break;
    }
    expect(ultima?.desfecho?.titulo).toBeTruthy();
    expect(ultima!.numero).toBeGreaterThanOrEqual(50);
    expect(ultima!.numero).toBeLessThanOrEqual(90);
    expect((await repo.buscarSessao(s.id))?.situacao).toBe('encerrada');

    // A noite passou entre a ressaca e o amanhecer: o que era urgente vira passado.
    const decisoes = s.ia.vistos.filter((v) => v.agente === 'decisao').map((v) => v.entrada);
    const antes = /## Antes, há cerca de \d+ horas .*\n\[r1\]/;
    expect(decisoes[0]).not.toMatch(/## Antes, há/);
    expect(decisoes.some((d) => antes.test(d))).toBe(true);
  }, 60_000);
});
