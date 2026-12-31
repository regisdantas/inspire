import { partesDosEventos } from '../motor/batida.ts';
import { quemPercebe } from '../motor/efeitos.ts';
import type { MapaIndexado } from '../motor/mapa-indexado.ts';
import { registrar, type Percebido, type TickEmCurso } from './tipos.ts';

/** Frase da memória curta, do ponto de vista de quem lembra. */
export function lembranca(indice: MapaIndexado, quem: string, p: Percebido): string {
  const nome = (id: string) => indice.personagens.get(id)?.nome ?? id;
  if (p.tipo === 'voz') return `A voz de ${nome(p.autor ?? '')}: "${p.texto}"`;
  if (p.tipo === 'fala') {
    const autor = p.autor === quem ? 'Eu disse' : `${nome(p.autor ?? '')} disse`;
    const para = p.alvo && p.alvo !== quem ? ` a ${nome(p.alvo)}` : p.alvo === quem ? ' a mim' : '';
    return `${autor}${para}: "${p.texto}"`;
  }
  return p.texto;
}

/** Recolhe os eventos do rascunho: viram partes da batida e percepção de quem estava lá. */
export function colherEventos(t: TickEmCurso, indice: MapaIndexado, extras: string[] = []): void {
  const { eventos, notas, estado } = t.r;
  t.partes.push(...partesDosEventos(eventos));
  for (const e of eventos) {
    if (e.tipo === 'fala' || e.tipo === 'gesto' || e.tipo === 'movimento') continue;
    if (e.som) t.sons.push(e.som);
    if (e.marcante) t.marcantes.push(e.texto);
    const ouvintes =
      e.tipo === 'resultado' && e.personagem
        ? [e.personagem]
        : quemPercebe(indice, estado, e.lugar);
    t.percebidos.push({
      tipo: e.tipo === 'voz' ? 'voz' : e.tipo === 'resultado' ? 'resultado' : 'fato',
      autor: e.personagem,
      alvo: null,
      texto: e.texto,
      ouvintes: [...new Set([...ouvintes, ...extras])],
      marcante: e.marcante,
    });
    registrar(t, 'historia', e.personagem, e.texto);
  }
  for (const n of notas) registrar(t, n.categoria, n.personagem, n.texto);
  t.r.eventos = [];
  t.r.notas = [];
}
