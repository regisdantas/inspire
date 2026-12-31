import {
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearFilter,
  MeshToonMaterial,
  RedFormat,
  type IUniform,
  type Side,
  type Texture,
} from 'three';

/** Luz em faixas suaves: quatro patamares com transição curta, como tinta sobreposta. */
function rampa(): DataTexture {
  const n = 64;
  const patamares = [0.16, 0.42, 0.72, 1];
  const dados = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * patamares.length - 0.5;
    const a = Math.max(0, Math.min(patamares.length - 1, Math.floor(x)));
    const b = Math.min(patamares.length - 1, a + 1);
    const t = Math.min(1, Math.max(0, (x - a - 0.32) / 0.36));
    const s = t * t * (3 - 2 * t);
    dados[i] = Math.round((patamares[a]! + (patamares[b]! - patamares[a]!) * s) * 255);
  }
  const t = new DataTexture(dados, n, 1, RedFormat);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
export const RAMPA = rampa();

/** Manchas de tinta no espaço do mundo: quebra a cor lisa sem precisar de textura. */
const RUIDO = /* glsl */ `
float tintaHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float tintaRuido(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(tintaHash(i), tintaHash(i + vec3(1,0,0)), f.x), mix(tintaHash(i + vec3(0,1,0)), tintaHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(tintaHash(i + vec3(0,0,1)), tintaHash(i + vec3(1,0,1)), f.x), mix(tintaHash(i + vec3(0,1,1)), tintaHash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}`;

/** Direção do veio por material: madeira e tábua têm risco comprido, reboco tem mancha larga. */
const ESCALAS: Record<string, [number, number, number, number]> = {
  madeira: [2.2, 22, 22, 0.2],
  tabua: [9, 1.6, 9, 0.22],
  telha: [7, 7, 2.4, 0.26],
  reboco: [1.6, 1.1, 1.6, 0.13],
  pedra: [3.2, 3.2, 3.2, 0.24],
  ferro: [5, 5, 5, 0.16],
  tecido: [16, 5, 16, 0.12],
  pele: [7, 7, 7, 0.05],
  terra: [0.7, 0.7, 0.7, 0.26],
  liso: [4, 4, 4, 0.06],
};

export interface OpcoesDeTinta {
  material?: string;
  lado?: Side;
  corDeVertice?: boolean;
  brilho?: string;
  forca?: number;
  /** Ruído preso ao objeto, para quem se mexe não "nadar" na textura. */
  local?: boolean;
  transparente?: number;
}

const guardados = new Map<string, MeshToonMaterial>();

/** Única tinta do jogo. Mesma receita, mesmo material: poucas trocas de estado na placa. */
export function tinta(cor: string, o: OpcoesDeTinta = {}): MeshToonMaterial {
  const chave = JSON.stringify([cor, o]);
  const pronto = guardados.get(chave);
  if (pronto) return pronto;
  const m = new MeshToonMaterial({
    color: new Color(cor),
    gradientMap: RAMPA,
    side: o.lado ?? FrontSide,
    vertexColors: o.corDeVertice ?? false,
  });
  if (o.brilho) {
    m.emissive = new Color(o.brilho);
    m.emissiveIntensity = o.forca ?? 1;
  }
  if (o.transparente !== undefined) {
    m.transparent = true;
    m.opacity = o.transparente;
    m.depthWrite = false;
    m.side = DoubleSide;
  }
  pintar(m, o.material ?? 'liso', o.local ?? false);
  guardados.set(chave, m);
  return m;
}

export function pintar(m: MeshToonMaterial, material: string, local: boolean): void {
  const [x, y, z, forca] = ESCALAS[material] ?? ESCALAS.liso!;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTinta;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvTinta = ${local ? 'transformed' : '(modelMatrix * vec4(transformed, 1.0)).xyz'};`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTinta;\n${RUIDO}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 veio = vTinta * vec3(${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)});
        float mancha = tintaRuido(veio) * 0.65 + tintaRuido(veio * 2.7 + 9.0) * 0.35 - 0.5;
        diffuseColor.rgb *= 1.0 + mancha * ${(forca * 2).toFixed(3)};
        diffuseColor.rgb += vec3(0.02, 0.0, -0.02) * mancha;`,
      );
  };
  m.customProgramCacheKey = () => `tinta:${material}:${local}`;
}

/** Tinta de quem tem pele pintada à mão. O rubor sobe onde a máscara do modelo (R) manda. */
export function tintaDeGente(mapa: Texture | null): {
  material: MeshToonMaterial;
  rubor: IUniform<number>;
} {
  const rubor: IUniform<number> = { value: 0 };
  const material = new MeshToonMaterial({ map: mapa, gradientMap: RAMPA });
  material.onBeforeCompile = (s) => {
    s.uniforms.uRubor = rubor;
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 rubor;\nvarying float vRubor;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRubor = rubor.r;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uRubor;\nvarying float vRubor;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 0.62, 0.56), vRubor * uRubor);`,
      );
  };
  material.customProgramCacheKey = () => 'gente';
  return { material, rubor };
}
