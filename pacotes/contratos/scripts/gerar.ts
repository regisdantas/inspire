import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gerarEsquemas } from '../src/gerar-esquemas.ts';

const pasta = fileURLToPath(new URL('../esquemas/', import.meta.url));
await mkdir(pasta, { recursive: true });
const esquemas = gerarEsquemas();
for (const arquivo of await readdir(pasta)) {
  if (arquivo.endsWith('.json') && !(arquivo in esquemas)) await rm(pasta + arquivo);
}
for (const [arquivo, texto] of Object.entries(esquemas)) await writeFile(pasta + arquivo, texto);
console.log(`${Object.keys(esquemas).length} esquemas gerados em pacotes/contratos/esquemas`);
