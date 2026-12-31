import type { ParteFixa } from '@inspire/contratos';
import { avaliar } from './condicoes.ts';
import {
  aplicarEfeitos,
  aplicarEntrada,
  atenderTrocaDeCena,
  dispararGatilhos,
  iniciarRascunho,
  type Rascunho,
} from './efeitos.ts';
import type { EstadoSessao } from './estado.ts';
import { exigir, type MapaIndexado } from './mapa-indexado.ts';
import { minutosDe } from './relogio.ts';
import type { Sorteio } from './sorteio.ts';

export interface ResultadoCenario {
  rascunho: Rascunho;
  abertura: ParteFixa[];
  salto_no_relogio: number;
}

/** Etapa 1: avança o relógio, aplica gatilhos e rotina, e abre a cena se ela é nova. */
export function avancarCenario(
  indice: MapaIndexado,
  anterior: EstadoSessao,
  sorteio: Sorteio,
): ResultadoCenario {
  const r = iniciarRascunho(anterior);
  const { mundo } = r.estado;
  const antes = mundo.relogio;
  mundo.tick += 1;
  if (mundo.tick === 1) {
    aplicarEntrada(indice, r, exigir(indice.cenas, mundo.cena, 'Cena'), sorteio);
  }
  if (!mundo.cena_nova) {
    mundo.relogio += exigir(indice.cenas, mundo.cena, 'Cena').minutos_por_tick;
  }
  mundo.ticks_na_cena += 1;
  dispararGatilhos(indice, r, sorteio);
  if (atenderTrocaDeCena(indice, r, sorteio)) mundo.ticks_na_cena = 1;

  const abertura: ParteFixa[] = [];
  if (mundo.cena_nova) {
    const cena = exigir(indice.cenas, mundo.cena, 'Cena');
    for (const bloco of cena.abertura) {
      if (avaliar(indice, r.estado, bloco.quando)) abertura.push(...bloco.partes);
    }
    for (const parte of abertura) {
      if (parte.mudar_objeto) {
        const { id, para } = parte.mudar_objeto;
        aplicarEfeitos(indice, r, [{ mudar_objeto: id, para }], sorteio);
      }
    }
    mundo.cena_nova = false;
  }
  seguirRotina(indice, r.estado);
  return { rascunho: r, abertura, salto_no_relogio: mundo.relogio - antes };
}

/** NPCs longe da protagonista seguem a rotina do mapa, sem IA. */
function seguirRotina(indice: MapaIndexado, estado: EstadoSessao): void {
  const protagonista = estado.personagens[indice.mapa.protagonista];
  const cena = exigir(indice.cenas, estado.mundo.cena, 'Cena');
  for (const p of Object.values(estado.personagens)) {
    if (p.id === protagonista?.id) continue;
    // Quem está em um lugar da cena foi posto ali pela história, não pela rotina.
    if (cena.lugares.includes(p.posicao.lugar) || p.posicao.lugar === protagonista?.posicao.lugar) {
      continue;
    }
    const rotina = indice.personagens.get(p.id)?.rotina ?? [];
    const atual = rotina.findLast(
      (item) => minutosDe(item.a_partir_de, indice.mapa.ambiente.relogio) <= estado.mundo.relogio,
    );
    const lugar = indice.lugares.get(p.posicao.lugar);
    // Sem saída não há rotina: é o caso de quem está no mar.
    if (!atual || cena.lugares.includes(atual.lugar) || lugar?.saidas.length === 0) continue;
    p.posicao = { lugar: atual.lugar, ponto: atual.ponto };
    p.fazendo = atual.fazendo;
  }
}
