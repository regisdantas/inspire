import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Batida } from '@inspire/contratos';
import { dormir, Maestro, type Passo } from '../src/index.ts';

const batida = (numero: number, desfecho: object | null = null) =>
  ({ numero, desfecho }) as unknown as Batida;

/** Cena de quatro partes de 3 s, a última junto com a terceira. */
function montar(partes = 4, duracao = 3000) {
  const ditas: string[] = [];
  const pedidos: { numero: number; em: number }[] = [];
  const concluidas: number[] = [];
  const m = new Maestro({
    agora: () => Date.now(),
    encenador: {
      comecar: (b) =>
        Array.from({ length: partes }, (_, i): Passo => ({
          junto: i === partes - 1,
          estimar: () => duracao,
          executar: async (sinal) => {
            ditas.push(`${b.numero}.${i}`);
            await dormir(duracao, sinal);
          },
        })),
    },
    pedir: (numero) => pedidos.push({ numero, em: Date.now() }),
    concluida: (b) => concluidas.push(b.numero),
    mudou: () => undefined,
  });
  return { m, ditas, pedidos, concluidas };
}

beforeEach(() => vi.useFakeTimers({ now: 0 }));
afterEach(() => vi.useRealTimers());
const passar = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('Step', () => {
  it('pede um tick, exibe e para, sem adiantar o próximo', async () => {
    const { m, ditas, pedidos, concluidas } = montar();
    m.tocar('passo');
    expect(pedidos.map((p) => p.numero)).toEqual([1]);
    expect(m.situacao.esperando).toBe(true);
    m.chegou(batida(1), 5000);
    await passar(30_000);
    expect(ditas).toEqual(['1.0', '1.1', '1.2', '1.3']);
    expect(concluidas).toEqual([1]);
    expect(pedidos).toHaveLength(1);
    expect(m.situacao).toMatchObject({ modo: 'parado', exibida: 1, em_cena: null });
  });
});

describe('Run', () => {
  it('pede o próximo quando o que falta da cena cabe na média mais 1 s', async () => {
    const { m, pedidos } = montar();
    for (let i = 0; i < 5; i++) m.ritmo.anotar(4000);
    m.tocar('corrida');
    await passar(0);
    m.chegou(batida(1), 4000);
    // Cena de 9 s: três grupos de 3 s. Falta caber em 5 s: pede aos 4 s, nunca antes.
    await passar(3900);
    expect(pedidos).toHaveLength(1);
    await passar(300);
    expect(pedidos.at(-1)).toMatchObject({ numero: 2 });
    expect(pedidos.at(-1)!.em).toBeGreaterThanOrEqual(4000);
  });

  it('nunca pede mais de uma à frente e emenda as cenas', async () => {
    const { m, pedidos, concluidas, ditas } = montar();
    m.tocar('corrida');
    for (let n = 1; n <= 5; n++) {
      await passar(100);
      expect(pedidos.at(-1)!.numero).toBe(n);
      expect(pedidos.at(-1)!.numero - m.situacao.exibida).toBeLessThanOrEqual(2);
      m.chegou(batida(n), 1000);
      await passar(8900);
    }
    expect(concluidas.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ditas).size).toBe(ditas.length);
    expect(new Set(pedidos.map((p) => p.numero)).size).toBe(pedidos.length);
  });

  it('se o cálculo atrasa, a cena respira em vez de congelar', async () => {
    const { m } = montar();
    m.tocar('corrida');
    m.chegou(batida(1), 1000);
    await passar(9500);
    expect(m.situacao).toMatchObject({ esperando: true, exibida: 1 });
    m.chegou(batida(2), 12_000);
    await passar(100);
    expect(m.situacao).toMatchObject({ esperando: false, em_cena: 2 });
  });

  it('se a próxima vai demorar, a espera se reparte entre as partes', async () => {
    const { m, ditas } = montar();
    for (let i = 0; i < 5; i++) m.ritmo.anotar(12_000);
    m.tocar('corrida');
    m.chegou(batida(1), 12_000);
    // 9 s de cena para 12 s de cálculo: 1 s de pausa depois da primeira parte, e não 3 s no fim.
    await passar(3900);
    expect(ditas).toEqual(['1.0']);
    await passar(200);
    expect(ditas).toEqual(['1.0', '1.1']);
    // Chegou durante a pausa: a cena segue na hora.
    await passar(3000);
    expect(ditas).toHaveLength(2);
    m.chegou(batida(2), 12_000);
    await passar(10);
    expect(ditas).toHaveLength(4);
  });

  it('para sozinho no fim do episódio', async () => {
    const { m, pedidos } = montar();
    m.tocar('corrida');
    m.chegou(batida(1, { final: 'x' }), 1000);
    await passar(20_000);
    expect(m.situacao.modo).toBe('parado');
    expect(pedidos).toHaveLength(1);
  });
});

describe('Pause', () => {
  it('termina a parte atual, guarda o tick calculado e retoma do mesmo lugar', async () => {
    const { m, ditas, pedidos } = montar();
    m.tocar('corrida');
    m.chegou(batida(1), 5000);
    await passar(3500);
    m.pausar();
    m.chegou(batida(2), 5000);
    await passar(20_000);
    expect(ditas).toEqual(['1.0', '1.1']);
    m.tocar('corrida');
    await passar(3100);
    expect(ditas).toEqual(['1.0', '1.1', '1.2', '1.3', '2.0']);
    expect(pedidos.filter((p) => p.numero === 2)).toHaveLength(1);
  });

  it('falha no cálculo: a cena em curso termina e depois para', async () => {
    const { m, ditas } = montar();
    m.tocar('corrida');
    m.chegou(batida(1), 9000);
    await passar(1000);
    m.falhou();
    await passar(20_000);
    expect(ditas).toHaveLength(4);
    expect(m.situacao).toMatchObject({ modo: 'parado', exibida: 1 });
  });

  it('trocar de sessão corta a cena e recomeça limpa', async () => {
    const { m, ditas } = montar();
    m.tocar('corrida');
    m.chegou(batida(1), 1000);
    await passar(1000);
    m.posicionar(7);
    m.tocar('passo');
    m.chegou(batida(8), 1000);
    await passar(20_000);
    expect(ditas.filter((d) => d.startsWith('1.'))).toEqual(['1.0']);
    expect(ditas.filter((d) => d.startsWith('8.'))).toHaveLength(4);
    expect(m.situacao.exibida).toBe(8);
  });
});
