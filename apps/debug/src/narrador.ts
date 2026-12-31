import {
  VozDoNavegador,
  type Encenador,
  type ModoDeVoz,
  type Passo,
  type PedidoDeVoz,
  type ServicoDeVoz,
} from '@inspire/cliente';
import type { Batida, Cenario, Registro, VozSintetica } from '@inspire/contratos';
import { usarPreferencias } from './preferencias.ts';

const NARRADOR: VozSintetica = {
  genero: 'masculina',
  preferidas: ['Antonio'],
  ritmo: 1.05,
  filtro: 'nenhum',
};

/** Sinais que a voz leria pelo nome. */
const paraOuvir = (texto: string) =>
  texto
    .replace(/→/g, 'para')
    .replace(/×/g, 'contra')
    .replace(/[()"“”[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** No painel, a cena é o próprio console: cada linha visível é revelada e lida em voz alta. */
export class Narrador implements Encenador {
  readonly voz: ServicoDeVoz;
  private readonly ler: () => { registros: Registro[]; cenario: Cenario | null };

  constructor(ler: Narrador['ler'], voz: ServicoDeVoz = new VozDoNavegador()) {
    this.ler = ler;
    this.voz = voz;
  }

  comecar(batida: Batida): Passo[] {
    const { registros, cenario } = this.ler();
    return registros
      .filter((r) => r.tick === batida.numero)
      .sort((a, b) => a.ordem - b.ordem)
      .map((r) => this.passo(r, cenario));
  }

  private passo(r: Registro, cenario: Cenario | null): Passo {
    const pedido = this.pedido(r, cenario);
    const visivel = () => usarPreferencias.getState().visiveis.includes(r.categoria);
    return {
      junto: false,
      estimar: () => (visivel() ? this.voz.estimar(pedido) : 0),
      executar: async (sinal) => {
        const { mudar } = usarPreferencias.getState();
        mudar({ cursor: { tick: r.tick, ordem: r.ordem }, lendo: visivel() ? r.id : null });
        if (visivel()) await this.voz.falar(pedido, sinal);
        mudar({ lendo: null });
      },
    };
  }

  private pedido(r: Registro, cenario: Cenario | null): PedidoDeVoz {
    const dele = cenario?.personagens.find((p) => p.id === r.personagem)?.voz;
    const modo: ModoDeVoz =
      r.categoria === 'fala' ? 'fala' : r.categoria === 'pensamento' ? 'pensamento' : 'narracao';
    return {
      texto: paraOuvir(r.texto),
      voz: modo === 'narracao' ? NARRADOR : (dele ?? NARRADOR),
      modo,
    };
  }
}
