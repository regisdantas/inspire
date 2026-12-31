import type { Repositorio } from '../banco/repositorio.ts';
import type { MapaIndexado } from '../motor/mapa-indexado.ts';
import type { ProvedorIA, Uso } from './provedor.ts';

/** Vetores dos textos, pagando só pelos que ainda não existem. */
export async function obterVetores(
  repositorio: Repositorio,
  ia: Pick<ProvedorIA, 'embutir'>,
  modelo: string,
  textos: readonly string[],
): Promise<{ vetores: Map<string, number[]>; uso: Uso | null }> {
  const unicos = [...new Set(textos.filter((x) => x.trim()))];
  const vetores = await repositorio.lerVetores(modelo, unicos);
  const faltam = unicos.filter((x) => !vetores.has(x));
  if (!faltam.length) return { vetores, uso: null };
  const r = await ia.embutir(faltam);
  const novos = new Map(faltam.map((texto, i) => [texto, r.vetores[i]!]));
  await repositorio.guardarVetores(modelo, novos);
  for (const [texto, vetor] of novos) vetores.set(texto, vetor);
  return { vetores, uso: r.uso };
}

/** Todo texto do mapa que nasce como memória longa, crença ou conhecimento. */
export function textosDoMapa({ mapa }: MapaIndexado): string[] {
  return [
    ...mapa.personagens.flatMap((p) => [
      ...p.crencas.map((c) => c.texto),
      ...p.memorias.map((m) => m.texto),
    ]),
    ...mapa.conhecimentos.map((c) => c.texto),
    ...mapa.pecas.map((p) => p.texto),
  ];
}
