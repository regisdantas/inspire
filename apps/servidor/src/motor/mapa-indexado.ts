import type {
  AcaoObjeto,
  Cena,
  Conhecimento,
  EstadoObjeto,
  Lugar,
  Mapa,
  Objeto,
  PersonagemMapa,
} from '@inspire/contratos';

/** Mapa com índices por id. O motor só conhece ids que vêm daqui. */
export interface MapaIndexado {
  mapa: Mapa;
  lugares: Map<string, Lugar>;
  objetos: Map<string, Objeto>;
  personagens: Map<string, PersonagemMapa>;
  conhecimentos: Map<string, Conhecimento>;
  cenas: Map<string, Cena>;
  acoes: Map<string, { objeto: Objeto; acao: AcaoObjeto }>;
}

export function indexar(mapa: Mapa): MapaIndexado {
  const porId = <T extends { id: string }>(lista: readonly T[]) =>
    new Map(lista.map((item) => [item.id, item]));
  return {
    mapa,
    lugares: porId(mapa.lugares),
    objetos: porId(mapa.objetos),
    personagens: porId(mapa.personagens),
    conhecimentos: porId(mapa.conhecimentos),
    cenas: porId(mapa.cenas),
    acoes: new Map(
      mapa.objetos.flatMap((objeto) => objeto.acoes.map((acao) => [acao.id, { objeto, acao }])),
    ),
  };
}

export function exigir<T>(indice: Map<string, T>, id: string, tipo: string): T {
  const item = indice.get(id);
  if (!item) throw new Error(`${tipo} desconhecido no mapa: ${id}`);
  return item;
}

/** Definição de um estado de objeto já com os textos herdados. */
export function verObjeto(objeto: Objeto, estado: string) {
  const e: EstadoObjeto = objeto.estados[estado] ?? {};
  return {
    descricao: e.descricao ?? objeto.descricao,
    detalhe: e.detalhe ?? objeto.detalhe,
    portador: e.portador ?? null,
    lugar: e.portador ? null : (e.lugar ?? objeto.lugar),
    posicao: e.posicao ?? objeto.posicao,
    oculto: e.oculto ?? false,
    aceso: e.aceso ?? false,
    modelo: e.modelo ?? objeto.modelo,
  };
}
