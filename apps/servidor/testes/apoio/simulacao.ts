import type { Temperamento } from '@inspire/contratos';
import { acoesPossiveis, executar, type AcaoPossivel, type Reacao } from '../../src/motor/acoes.ts';
import { avancarCenario } from '../../src/motor/cenario.ts';
import {
  aplicarEfeitos,
  conferirAvanco,
  dispararGatilhos,
  escolherFinal,
} from '../../src/motor/efeitos.ts';
import { criarEstadoInicial, type EstadoSessao } from '../../src/motor/estado.ts';
import { exigir, type MapaIndexado } from '../../src/motor/mapa-indexado.ts';
import { observarFora } from '../../src/motor/percepcao.ts';
import { disposicaoDe } from '../../src/motor/relacoes.ts';
import { criarSorteio, type Sorteio } from '../../src/motor/sorteio.ts';

export interface Escolha {
  acao: string;
  alvo?: string;
  /** Observar em vez de agir. */
  observar?: 'lugar' | string;
}

export interface Politica {
  escolher(ctx: { estado: EstadoSessao; possiveis: AcaoPossivel[]; sorteio: Sorteio }): Escolha;
  /** Mudança de confiança de cada NPC presente na protagonista. */
  confianca(ctx: { estado: EstadoSessao; npc: string; sorteio: Sorteio }): number;
  /** Se um segredo permitido é revelado neste tick. */
  revelar(ctx: { estado: EstadoSessao; segredo: string; sorteio: Sorteio }): boolean;
}

export interface Resultado {
  final: string;
  ticks: number;
  cenas: { id: string; ticks: number }[];
  estado: EstadoSessao;
}

/** Joga a história inteira só com o motor: sem IA, sem banco, sem relógio real. */
export function simular(
  indice: MapaIndexado,
  temperamento: Temperamento,
  politica: Politica,
  semente: string,
): Resultado {
  const heroi = indice.mapa.protagonista;
  let estado = criarEstadoInicial(indice, temperamento, criarSorteio(`${semente}:inicio`));
  const cenas: Resultado['cenas'] = [];
  for (let n = 1; n <= 200; n++) {
    const sorteio = criarSorteio(`${semente}:${n}`);
    const { rascunho: r } = avancarCenario(indice, estado, sorteio);
    const cena = r.estado.mundo.cena;
    if (cenas.at(-1)?.id !== cena) cenas.push({ id: cena, ticks: 0 });
    cenas.at(-1)!.ticks += 1;

    const possiveis = acoesPossiveis(indice, r.estado, heroi);
    const escolha = politica.escolher({ estado: r.estado, possiveis, sorteio });
    if (escolha.observar) {
      const alvo =
        escolha.observar === 'lugar' ? null : ({ tipo: 'objeto', id: escolha.observar } as const);
      observarFora(indice, r, heroi, alvo, sorteio);
      dispararGatilhos(indice, r, sorteio);
    } else {
      const reacao: Reacao = {
        tipo: 'impulso',
        acao: escolha.acao,
        alvo: escolha.alvo ?? null,
        gesto: '',
        fala: null,
        intencao: null,
        coerencia: 3,
        marcas: [],
        motivos: [],
      };
      executar(indice, r, heroi, reacao, sorteio);
    }
    const onde = r.estado.personagens[heroi]!.posicao.lugar;
    for (const p of Object.values(r.estado.personagens)) {
      if (p.id === heroi || p.posicao.lugar !== onde) continue;
      const delta = politica.confianca({ estado: r.estado, npc: p.id, sorteio });
      p.confianca[heroi] = Math.max(0, Math.min(5, (p.confianca[heroi] ?? 0) + delta));
      for (const s of exigir(indice.personagens, p.id, 'Personagem').segredos) {
        if (r.estado.mundo.segredos_revelados.includes(s.id)) continue;
        if (disposicaoDe(indice, r.estado, s) === 'não') continue;
        if (!politica.revelar({ estado: r.estado, segredo: s.id, sorteio })) continue;
        r.estado.mundo.segredos_revelados.push(s.id);
        aplicarEfeitos(indice, r, s.efeitos, sorteio);
      }
    }
    dispararGatilhos(indice, r, sorteio);
    conferirAvanco(indice, r, sorteio);
    estado = r.estado;
    if (r.encerrar) return { final: escolherFinal(indice, estado), ticks: n, cenas, estado };
  }
  throw new Error(`A história travou na cena ${estado.mundo.cena}`);
}

/** Escolhe ao acaso, com a semente. Explora caminhos que ninguém planejou. */
export const politicaAleatoria: Politica = {
  escolher({ possiveis, sorteio }) {
    if (sorteio.proximo() < 0.25) return { acao: 'olhar', observar: 'lugar' };
    const uteis = possiveis.filter((a) => a.objeto || a.id === 'mover');
    const lista = uteis.length && sorteio.proximo() < 0.75 ? uteis : possiveis;
    const acao = lista[Math.floor(sorteio.proximo() * lista.length)]!;
    const alvo = acao.alvos[Math.floor(sorteio.proximo() * acao.alvos.length)];
    return { acao: acao.id, ...(alvo ? { alvo: alvo.ref } : {}) };
  },
  confianca: ({ sorteio }) => {
    const v = sorteio.proximo();
    return v < 0.2 ? 1 : v < 0.35 ? -1 : 0;
  },
  revelar: ({ sorteio }) => sorteio.proximo() < 0.2,
};
