import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarMensagemServidor, type DadosDoServidor, type TipoServidor } from '@inspire/contratos';
import { Conexao, ErroDoServidor, type Soquete } from '../src/index.ts';

class SoqueteFalso implements Soquete {
  readyState = 0;
  enviadas: { id: string; tipo: string }[] = [];
  onopen: Soquete['onopen'] = null;
  onclose: Soquete['onclose'] = null;
  onerror: Soquete['onerror'] = null;
  onmessage: Soquete['onmessage'] = null;
  send(t: string) {
    this.enviadas.push(JSON.parse(t));
  }
  close() {
    this.readyState = 3;
    this.onclose?.(null as never);
  }
  abrir() {
    this.readyState = 1;
    this.onopen?.(null as never);
  }
  entregar<T extends TipoServidor>(tipo: T, dados: DadosDoServidor<T>, resposta_a?: string) {
    const m = criarMensagemServidor(tipo, dados, { resposta_a: resposta_a ?? null });
    this.onmessage?.({ data: JSON.stringify(m) });
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function montar() {
  const soquetes: SoqueteFalso[] = [];
  const c = new Conexao(() => {
    const s = new SoqueteFalso();
    soquetes.push(s);
    return s;
  });
  c.abrir();
  soquetes[0]!.abrir();
  return { c, soquetes, s: soquetes[0]! };
}

describe('conexão', () => {
  it('liga cada resposta ao pedido certo, mesmo fora de ordem', async () => {
    const { c, s } = montar();
    const mapas = c.pedir('mapas.listar', {}, 'mapas.lista');
    const sessoes = c.pedir('sessoes.listar', {}, 'sessoes.lista');
    s.entregar('sessoes.lista', { sessoes: [] }, s.enviadas[1]!.id);
    s.entregar('mapas.lista', { mapas: [] }, s.enviadas[0]!.id);
    expect(await sessoes).toEqual({ sessoes: [] });
    expect(await mapas).toEqual({ mapas: [] });
  });

  it('erro do servidor rejeita só o pedido dele', async () => {
    const { c, s } = montar();
    const p = c.pedir('mapas.listar', {}, 'mapas.lista');
    s.entregar(
      'erro',
      { codigo: 'interno', mensagem: 'x', tentar_de_novo: true },
      s.enviadas[0]!.id,
    );
    await expect(p).rejects.toBeInstanceOf(ErroDoServidor);
  });

  it('ignora mensagem fora do contrato', () => {
    const { c, s } = montar();
    const visto = vi.fn();
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    c.aoReceber = visto;
    s.onmessage?.({ data: '{"tipo":"batida.pronta"}' });
    s.onmessage?.({ data: 'lixo' });
    expect(visto).not.toHaveBeenCalled();
    expect(aviso).toHaveBeenCalledTimes(2);
  });

  it('reconecta com espera crescente e rejeita o que estava pendente', async () => {
    const { c, soquetes, s } = montar();
    const p = c.pedir('mapas.listar', {}, 'mapas.lista');
    const queda = expect(p).rejects.toThrow('caiu');
    s.close();
    await queda;
    await vi.advanceTimersByTimeAsync(500);
    expect(soquetes).toHaveLength(2);
    soquetes[1]!.close();
    await vi.advanceTimersByTimeAsync(500);
    expect(soquetes).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(500);
    expect(soquetes).toHaveLength(3);
    c.fechar();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(soquetes).toHaveLength(3);
  });
});
