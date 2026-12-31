import type { Repositorio } from '../banco/repositorio.ts';
import type { MapaCarregado } from '../mapa/carregar.ts';

/** Documento único do "Copiar tudo". A chave da API nunca aparece, nem se vier em um erro. */
export async function exportarContexto(
  repo: Repositorio,
  sessao_id: string,
  mapa: MapaCarregado,
  chave: string | undefined,
): Promise<string> {
  const { sessao, eventos, ...resto } = await repo.exportar(sessao_id);
  const documento = JSON.stringify(
    {
      gerado_em: new Date().toISOString(),
      sessao,
      mapa: mapa.mapa,
      estados: resto.estados,
      memorias: resto.memorias,
      crencas: resto.crencas,
      conhecimentos: resto.conhecimentos,
      batidas: resto.ticks,
      decisoes: eventos.filter((e) => e.decisao),
      inspiracoes: resto.inspiracoes,
      registros: eventos.map(({ decisao: _, ...e }) => e),
      chamadas_ia: resto.chamadas,
    },
    null,
    1,
  );
  const limpo = chave ? documento.replaceAll(chave, '[chave removida]') : documento;
  return limpo.replace(/\bsk-[A-Za-z0-9_-]{12,}/g, '[chave removida]');
}
