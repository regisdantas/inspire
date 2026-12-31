import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { comprimir } from '../arte-web.ts';
import { CATEGORIAS } from '../src/arte/tinta-da-arte.ts';
import { mapa, planta } from './cenario.ts';

const ARTE = fileURLToPath(new URL('../../../arte/', import.meta.url));
const arquivo = (nome: string) => join(ARTE, 'exportados', `${nome}.glb`);
const listar = (pasta: string) =>
  readdirSync(join(ARTE, 'exportados', pasta)).map((n) => `${pasta}/${n.replace('.glb', '')}`);
const CENARIO = [...listar('conjuntos'), ...listar('terreno'), ...listar('objetos')];

interface Glb {
  nodes: { name: string; mesh?: number; translation?: number[] }[];
  meshes: { primitives: { material: number; indices: number }[] }[];
  materials: { name: string }[];
  accessors: { count: number }[];
}
function ler(dados: Uint8Array): Glb {
  const b = Buffer.from(dados);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Glb;
}
const abrir = (nome: string) => ler(readFileSync(arquivo(nome)));
const pecas = (g: Glb) =>
  g.nodes.flatMap((no) =>
    (g.meshes[no.mesh ?? -1]?.primitives ?? []).map((p) => ({
      no: no.name,
      onde: no.translation ?? [0, 0, 0],
      material: g.materials[p.material]!.name,
      triangulos: g.accessors[p.indices]!.count / 3,
    })),
  );
const triangulos = (nome: string) => pecas(abrir(nome)).reduce((s, p) => s + p.triangulos, 0);

/** Lê uma lista de nomes escrita no script do Blender. */
function doScript(nome: string): string[] {
  const fonte = readFileSync(join(ARTE, 'scripts', 'oficina.py'), 'utf8');
  const lista = new RegExp(`^${nome} = \\[([^\\]]*)\\]`, 'm').exec(fonte)![1]!;
  return [...lista.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
}

describe('a arte final cobre o mapa', () => {
  it('todo modelo citado pelo mapa está exportado', () => {
    const texto = JSON.stringify(mapa);
    const citados = [...texto.matchAll(/"((?:objetos|personagens)\/\w+)"/g)].map((m) => m[1]!);
    expect(citados.length).toBeGreaterThan(20);
    expect([...new Set(citados)].filter((m) => !existsSync(arquivo(m)))).toEqual([]);
  });

  it('todo conjunto da planta tem cenário', () => {
    const faltam = Object.keys(planta.conjuntos).filter(
      (id) => !existsSync(arquivo(`conjuntos/${id}`)),
    );
    expect(faltam).toEqual([]);
  });

  it('toda luz fixa da planta sai de uma lâmpada modelada', () => {
    const longe = planta.luzes.filter((l) => {
      const bulbos = pecas(abrir(`conjuntos/${l.conjunto}`)).filter(
        (p) => p.material === 'lampada',
      );
      return !bulbos.some((b) => Math.hypot(...b.onde.map((x, i) => x - l.posicao[i]!)) < 0.4);
    });
    expect(longe.map((l) => l.id)).toEqual([]);
  });
});

describe('a tinta do jogo e a do Blender são a mesma', () => {
  it('as categorias têm os mesmos nomes, na mesma ordem', () => {
    expect(CATEGORIAS.map((k) => k.nome)).toEqual(doScript('CATEGORIAS'));
  });

  it('nenhum modelo usa material que o jogo não conhece', () => {
    const conhecidos = ['arte', 'revestimento', ...doScript('SEPARADOS')];
    for (const nome of CENARIO)
      expect(
        abrir(nome).materials.filter((m) => !conhecidos.includes(m.name)),
        nome,
      ).toEqual([]);
  });

  it('a versão para a web guarda cada peça com o seu material', async () => {
    const antes = pecas(abrir('conjuntos/farol'));
    const depois = pecas(ler(await comprimir(arquivo('conjuntos/farol'))));
    const resumo = (x: typeof antes) => x.map((p) => `${p.no}: ${p.material}`).sort();
    expect(resumo(depois)).toEqual(resumo(antes));
  });
});

describe('a arte cabe nas metas de desempenho', () => {
  it('nenhum lugar carrega triângulos demais', () => {
    expect(triangulos('conjuntos/casa')).toBeLessThan(125_000);
    for (const nome of CENARIO.filter((n) => n !== 'conjuntos/casa'))
      expect(triangulos(nome), nome).toBeLessThan(nome.startsWith('conjuntos/') ? 65_000 : 15_000);
  });

  it('tudo junto pesa menos que a carga inicial permitida, mesmo sem comprimir', () => {
    const pasta = join(ARTE, 'exportados');
    const bytes = readdirSync(pasta, { recursive: true, encoding: 'utf8' })
      .map((n) => statSync(join(pasta, n)))
      .reduce((s, x) => s + (x.isFile() ? x.size : 0), 0);
    expect(bytes).toBeLessThan(60e6);
  });
});
