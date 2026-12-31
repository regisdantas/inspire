import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import type { Plugin } from 'vite';

/** Muda quando a receita muda: refaz tudo na próxima construção. */
const RECEITA = 'v3';
const LADO_DA_TEXTURA = 1536;
const INDICE = 'indice.json';

async function listar(pasta: string): Promise<string[]> {
  if (!existsSync(pasta)) return [];
  const itens = await readdir(pasta, { withFileTypes: true, recursive: true });
  return itens.filter((i) => i.isFile()).map((i) => join(i.parentPath, i.name));
}

/** GLB da arte → GLB leve: malha quantizada e comprimida (meshopt), textura em WebP. */
export async function comprimir(origem: string): Promise<Uint8Array> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  const doc = await io.read(origem);
  await doc.transform(
    // Materiais ficam de fora: o jogo os distingue pelo nome, e o dedup não olha o nome.
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
    resample(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      quality: 88,
      resize: [LADO_DA_TEXTURA, LADO_DA_TEXTURA],
    }),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeColor: 12 }),
  );
  return io.writeBinary(doc);
}

/**
 * Prepara a versão web de `arte/exportados/` em `public/arte/`. Só refaz o que mudou.
 * Sons e outros arquivos já leves são copiados como estão.
 */
export async function prepararArte(raiz: string, destino: string): Promise<number> {
  const fontes = await listar(raiz);
  const feitos = new Set<string>();
  let refeitos = 0;
  await Promise.all(
    fontes.map(async (origem) => {
      const nome = relative(raiz, origem);
      const saida = join(destino, nome);
      feitos.add(saida).add(`${saida}.sha`);
      const dados = await readFile(origem);
      const marca = createHash('sha256').update(RECEITA).update(dados).digest('hex');
      const antes = existsSync(`${saida}.sha`) ? await readFile(`${saida}.sha`, 'utf8') : '';
      if (antes === marca && existsSync(saida)) return;
      await mkdir(dirname(saida), { recursive: true });
      await writeFile(saida, nome.endsWith('.glb') ? await comprimir(origem) : dados);
      await writeFile(`${saida}.sha`, marca);
      refeitos++;
    }),
  );
  // O jogo descobre por este índice o que existe e quanto falta carregar.
  const indice: Record<string, number> = {};
  for (const f of fontes.map((o) => relative(raiz, o)).sort())
    indice[f.replaceAll('\\', '/')] = (await stat(join(destino, f))).size;
  await mkdir(destino, { recursive: true });
  await writeFile(join(destino, INDICE), JSON.stringify(indice, null, 1));
  feitos.add(join(destino, INDICE));
  for (const velho of await listar(destino)) if (!feitos.has(velho)) await rm(velho);
  return refeitos;
}

export async function pesoDe(pasta: string): Promise<number> {
  const tamanhos = await Promise.all(
    (await listar(pasta)).filter((f) => !f.endsWith('.sha')).map(async (f) => (await stat(f)).size),
  );
  return tamanhos.reduce((a, b) => a + b, 0);
}

/** Roda antes de servir ou construir o jogo: o Vite lista a pasta pública logo ao começar. */
export function arteWeb(raiz: string, destino: string): Plugin {
  return {
    name: 'inspire-arte-web',
    async config() {
      const n = await prepararArte(raiz, destino);
      if (n)
        console.log(
          `arte: ${n} refeitos, ${((await pesoDe(destino)) / 1e6).toFixed(1)} MB ao todo`,
        );
    },
  };
}
