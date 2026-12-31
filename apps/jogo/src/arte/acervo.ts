import { Matrix4, type AnimationClip, type BufferGeometry, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FORMAS_SIMPLES, type Fabrica } from '../cena/mundo.ts';
import { AtorModelado, type Jeito, type ModeloDePersonagem } from './ator-modelado.ts';
import { lerAnimacoes } from './pose.ts';
import { criarNatureza } from './natureza.ts';
import { acender, criarTintas, vestirModelo } from './tinta-da-arte.ts';

const RAIZ = `${import.meta.env.BASE_URL}arte/`;
const ANIMACOES = 'personagens/animacoes.glb';
/** Idade, cansaço e volume de cada corpo, por id de modelo. */
const JEITOS: Record<string, Jeito> = {
  'personagens/iara': { curvatura: 0.03, maos_no_colo: 0.05 },
  'personagens/tome': { curvatura: 0.12, maos_no_colo: 0.24 },
};
const SEM_JEITO: Jeito = { curvatura: 0, maos_no_colo: 0 };

interface Lido {
  cena: Object3D;
  clipes: AnimationClip[];
}

/** Baixa toda a arte listada no índice, avisando o quanto já chegou. */
async function baixar(progresso: (fracao: number) => void): Promise<Map<string, Lido>> {
  const indice = (await (await fetch(`${RAIZ}indice.json`)).json()) as Record<string, number>;
  const nomes = Object.keys(indice).filter((n) => n.endsWith('.glb'));
  const total = nomes.reduce((s, n) => s + indice[n]!, 0) || 1;
  const leitor = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let pronto = 0;
  const lidos = await Promise.all(
    nomes.map(async (nome): Promise<[string, Lido]> => {
      const g = await leitor.loadAsync(RAIZ + nome);
      pronto += indice[nome]!;
      progresso(pronto / total);
      return [nome, { cena: g.scene, clipes: g.animations }];
    }),
  );
  return new Map(lidos);
}

/** Ossos na ordem em que aparecem: pai sempre antes do filho. */
function ossosDe(cena: Object3D): string[] {
  const nomes: string[] = [];
  cena.traverse((o) => {
    if ((o as { isBone?: boolean }).isBone) nomes.push(o.name);
  });
  return nomes;
}

function alturaDoQuadril(cena: Object3D): number {
  cena.updateMatrixWorld(true);
  return new Matrix4().copy(cena.getObjectByName('pelvis')!.matrixWorld).elements[13]!;
}

/** A máscara de rubor viaja no GLB como cor de vértice, mas não é uma cor. */
function separarRubor(cena: Object3D): void {
  cena.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    const cor = g?.getAttribute('color');
    if (!g || !cor) return;
    g.setAttribute('rubor', cor);
    g.deleteAttribute('color');
  });
}

/** Carrega a arte final e devolve a fábrica que veste o palco com ela. */
export async function carregarAcervo(
  progresso: (fracao: number) => void = () => undefined,
): Promise<Fabrica> {
  const lidos = await baixar(progresso);
  const animado = lidos.get(ANIMACOES);
  const pessoas = new Map<string, ModeloDePersonagem>();
  if (animado) {
    for (const [nome, { cena }] of lidos) {
      if (!nome.startsWith('personagens/') || nome === ANIMACOES) continue;
      const id = nome.replace('.glb', '');
      separarRubor(cena);
      const ossos = ossosDe(cena);
      pessoas.set(id, {
        cena,
        ossos,
        animacoes: lerAnimacoes(animado.clipes, ossos, animado.cena),
        quadrilDeReferencia: alturaDoQuadril(animado.cena),
        jeito: JEITOS[id] ?? SEM_JEITO,
      });
    }
  }
  const tintas = criarTintas();
  /** Modelos de uma pasta da arte, já com a tinta do jogo. */
  const daPasta = (pasta: string) =>
    new Map(
      [...lidos]
        .filter(([nome]) => nome.startsWith(`${pasta}/`))
        .map(([nome, { cena }]) => [
          nome.slice(pasta.length + 1, -4),
          vestirModelo(cena, tintas),
        ]),
    );
  const conjuntos = daPasta('conjuntos');
  const terreno = daPasta('terreno');
  const objetos = daPasta('objetos');
  return {
    modelo: (id, aceso) => {
      const m = objetos.get(id.replace('objetos/', ''))?.clone();
      if (m) acender(m, aceso);
      return m ?? null;
    },
    arredores: () => criarNatureza(terreno),
    porta: (id) => conjuntos.get(id)?.clone() ?? null,
    conjunto: (planta, id) => conjuntos.get(id)?.clone() ?? FORMAS_SIMPLES.conjunto(planta, id),
    ator: (id, modelo) => {
      const m = modelo ? pessoas.get(modelo) : undefined;
      return m ? new AtorModelado(id, m) : FORMAS_SIMPLES.ator(id, modelo);
    },
  };
}
