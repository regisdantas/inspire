import { nivelIntensidade, nivelPeso, type Condicao } from '@inspire/contratos';
import type { EstadoSessao } from './estado.ts';
import type { MapaIndexado } from './mapa-indexado.ts';
import { minutosDe } from './relogio.ts';

export function conhece(estado: EstadoSessao, personagem: string, chave: string): boolean {
  return (estado.itens[personagem] ?? []).some(
    (i) => i.especie === 'conhecimento' && i.chave === chave,
  );
}

export function cre(estado: EstadoSessao, personagem: string, chave: string): boolean {
  return (estado.itens[personagem] ?? []).some((i) => i.especie === 'crenca' && i.chave === chave);
}

/** Avalia o vocabulário fechado de condições do mapa. */
export function avaliar(
  indice: MapaIndexado,
  estado: EstadoSessao,
  condicao: Condicao | undefined,
): boolean {
  if (!condicao) return true;
  const { mundo } = estado;
  const protagonista = indice.mapa.protagonista;
  if ('todas' in condicao) return condicao.todas.every((c) => avaliar(indice, estado, c));
  if ('qualquer' in condicao) return condicao.qualquer.some((c) => avaliar(indice, estado, c));
  if ('nao' in condicao) return !avaliar(indice, estado, condicao.nao);
  if ('cena' in condicao) return mundo.cena === condicao.cena;
  if ('ticks_na_cena' in condicao) return mundo.ticks_na_cena >= condicao.ticks_na_cena;
  if ('relogio_a_partir_de' in condicao) {
    return mundo.relogio >= minutosDe(condicao.relogio_a_partir_de, indice.mapa.ambiente.relogio);
  }
  if ('objeto' in condicao) {
    const atual = mundo.objetos[condicao.objeto];
    return Array.isArray(condicao.estado)
      ? condicao.estado.includes(atual ?? '')
      : atual === condicao.estado;
  }
  if ('presente' in condicao) {
    const lugar = condicao.lugar ?? estado.personagens[protagonista]?.posicao.lugar;
    return estado.personagens[condicao.presente]?.posicao.lugar === lugar;
  }
  if ('conhece' in condicao) {
    return conhece(estado, condicao.personagem ?? protagonista, condicao.conhece);
  }
  if ('cre' in condicao) return cre(estado, condicao.personagem ?? protagonista, condicao.cre);
  if ('confianca' in condicao) {
    const { de, em, minimo, maximo } = condicao.confianca;
    const nivel = estado.personagens[de]?.confianca[em] ?? 0;
    return (
      (!minimo || nivel >= nivelIntensidade(minimo)) &&
      (!maximo || nivel <= nivelIntensidade(maximo))
    );
  }
  if ('peca_revelada' in condicao) return mundo.pecas.includes(condicao.peca_revelada);
  if ('marcador' in condicao) return mundo.marcadores.includes(condicao.marcador);
  if ('temperamento' in condicao) {
    const { atributo, personagem, minimo, maximo } = condicao.temperamento;
    const nivel = estado.personagens[personagem ?? protagonista]?.temperamento[atributo] ?? 0;
    return (!minimo || nivel >= nivelPeso(minimo)) && (!maximo || nivel <= nivelPeso(maximo));
  }
  const { minimo, maximo, tem } = condicao.apoios;
  const total = mundo.apoios.length;
  return (
    (minimo === undefined || total >= minimo) &&
    (maximo === undefined || total <= maximo) &&
    (tem === undefined || mundo.apoios.includes(tem))
  );
}
