import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Mapa } from '@inspire/contratos';
import { parse } from 'yaml';
import { indexar, type MapaIndexado } from '../motor/mapa-indexado.ts';
import { validarMapa } from './validar.ts';

export const PASTA_MAPAS = fileURLToPath(new URL('../../../../mapas/', import.meta.url));

export interface MapaCarregado extends MapaIndexado {
  hash: string;
}

export class MapaInvalido extends Error {
  readonly problemas: string[];
  constructor(id: string, problemas: string[]) {
    super(`O mapa ${id} tem ${problemas.length} problema(s):\n- ${problemas.join('\n- ')}`);
    this.name = 'MapaInvalido';
    this.problemas = problemas;
  }
}

export function lerMapa(id: string, texto: string): MapaCarregado {
  const lido = Mapa.safeParse(parse(texto));
  if (!lido.success) {
    throw new MapaInvalido(
      id,
      lido.error.issues.map((i) => `${i.path.join('.') || 'raiz'}: ${i.message}`),
    );
  }
  const indice = indexar(lido.data);
  const problemas = validarMapa(indice);
  if (lido.data.id !== id) problemas.unshift(`o id "${lido.data.id}" difere da pasta "${id}"`);
  if (problemas.length) throw new MapaInvalido(id, problemas);
  return { ...indice, hash: createHash('sha256').update(texto).digest('hex') };
}

export async function carregarMapas(pasta = PASTA_MAPAS): Promise<Map<string, MapaCarregado>> {
  const mapas = new Map<string, MapaCarregado>();
  for (const item of await readdir(pasta, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;
    const texto = await readFile(`${pasta}/${item.name}/mapa.yaml`, 'utf8');
    mapas.set(item.name, lerMapa(item.name, texto));
  }
  return mapas;
}
