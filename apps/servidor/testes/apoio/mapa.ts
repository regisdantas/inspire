import { readFile } from 'node:fs/promises';
import { lerMapa, PASTA_MAPAS } from '../../src/mapa/carregar.ts';

export const textoDoMapa = await readFile(`${PASTA_MAPAS}/mare-de-dentro/mapa.yaml`, 'utf8');
export const mare = lerMapa('mare-de-dentro', textoDoMapa);

export function temperamentoDe(versao: string) {
  const v = mare.mapa.versoes_da_protagonista.find((x) => x.id === versao);
  if (!v) throw new Error(`Versão desconhecida: ${versao}`);
  return v.temperamento;
}
