import {
  Color,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshToonMaterial,
  type IUniform,
  type Material,
  type Object3D,
} from 'three';
import { RAMPA } from '../cena/materiais.ts';

/**
 * Como cada categoria é pintada. A ordem é a de `CATEGORIAS`, em `arte/scripts/oficina.py`:
 * o número viaja no alfa da cor do vértice e uma tinta só desenha tudo que é opaco.
 *
 * `veio`: riscos por metro ao longo e através da fibra, e a força deles.
 * `mancha`: manchas por metro e força. `tinge`: cor que aparece nas manchas mais fortes.
 * `brilho`: reflexo do céu e das lâmpadas. `fio`: voltas por metro de corda torcida.
 */
interface Categoria {
  nome: string;
  veio: [number, number, number];
  mancha: [number, number];
  tinge: string;
  tingir: number;
  brilho: number;
  fio?: number;
}
const c = (
  nome: string,
  veio: [number, number, number],
  mancha: [number, number],
  tinge = '#ffffff',
  tingir = 0,
  brilho = 0,
  fio = 0,
): Categoria => ({ nome, veio, mancha, tinge, tingir, brilho, fio });

export const CATEGORIAS: Categoria[] = [
  c('madeira', [1.7, 46, 0.42], [1.5, 0.2], '#6b4a34', 0.3),
  c('pintura', [2.2, 58, 0.12], [3.2, 0.14], '#8d7a5e', 0.4, 0.05),
  c('reboco', [5, 5, 0.09], [0.9, 0.16], '#a89c84', 0.28),
  c('telha', [10, 14, 0.24], [1.4, 0.24], '#6a6650', 0.35),
  c('pedra', [15, 15, 0.26], [2.4, 0.24], '#5f6350', 0.35),
  c('ferro', [18, 18, 0.2], [5, 0.2], '#a4552f', 0.7, 0.12),
  c('tecido', [90, 90, 0.16], [3, 0.16]),
  c('louca', [8, 8, 0.03], [2, 0.05], '#ffffff', 0, 0.45),
  c('esmalte', [10, 10, 0.04], [2, 0.08], '#8a6a4a', 0.18, 0.32),
  c('metal', [4, 60, 0.1], [4, 0.12], '#ffffff', 0, 0.7),
  c('latao', [6, 30, 0.12], [7, 0.24], '#5d5a34', 0.45, 0.65),
  c('papel', [40, 40, 0.07], [5, 0.1], '#b89a68', 0.25),
  c('borracha', [20, 20, 0.06], [4, 0.12], '#ffffff', 0, 0.14),
  c('corda', [40, 8, 0.2], [4, 0.14], '#6d5a3c', 0.2, 0, 26),
  c('barro', [26, 9, 0.16], [4, 0.2], '#d8b89a', 0.25),
  c('folha', [9, 70, 0.2], [6, 0.2], '#b0a45a', 0.3, 0.06),
  c('terra', [10, 10, 0.3], [1.4, 0.24]),
  c('vidro_escuro', [2, 2, 0.02], [2, 0.05], '#ffffff', 0, 0.6),
];

const n = (x: number) => x.toFixed(3);
const vetores = (nome: string, f: (k: Categoria) => number[]) =>
  `const vec4 ${nome}[${CATEGORIAS.length}] = vec4[${CATEGORIAS.length}](${CATEGORIAS.map(
    (k) => `vec4(${f(k).map(n).join(',')})`,
  ).join(',')});`;

const TABELAS = [
  vetores('VEIO', (k) => [...k.veio, k.brilho]),
  vetores('MANCHA', (k) => [...k.mancha, k.tingir, k.fio ?? 0]),
  vetores('TINGE', (k) => [...new Color(k.tinge).toArray(), 0]),
].join('\n');

const RUIDO = /* glsl */ `
float arteHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float arteRuido(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(arteHash(i), arteHash(i + vec2(1, 0)), f.x),
             mix(arteHash(i + vec2(0, 1)), arteHash(i + vec2(1, 1)), f.x), f.y) - 0.5;
}
/** Some com o detalhe que ficaria menor que um pixel: sem isso, a tábua ferve ao longe. */
float arteFino(vec2 x) {
  vec2 d = fwidth(x);
  return 1.0 - smoothstep(0.35, 1.1, max(d.x, d.y));
}`;

/** Aplica a pintura por categoria a um material toon. `local` fixa a categoria de tudo. */
function pintar(m: MeshToonMaterial, fixa: number | null, extra = ''): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vVeio;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvVeio = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vVeio;\n${TABELAS}\n${RUIDO}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        int categoria = ${fixa ?? `clamp(int(vColor.a * 255.0 + 0.5), 0, ${CATEGORIAS.length - 1})`};
        vec4 veio = VEIO[categoria];
        vec4 mancha = MANCHA[categoria];
        vec2 fibra = vVeio * veio.xy;
        fibra.y += arteRuido(vVeio * vec2(1.1, 3.0)) * veio.y * 0.05;
        float risco = arteRuido(fibra) * 0.7 * arteFino(fibra) + arteRuido(fibra * vec2(1.7, 2.6) + 7.0) * 0.5 * arteFino(fibra * 2.6);
        vec2 larga = vVeio * mancha.x;
        float nodoa = arteRuido(larga) * 0.65 + arteRuido(larga * 2.9 + 3.0) * 0.35;
        diffuseColor.rgb *= 1.0 + (risco * veio.z + nodoa * mancha.y) * 2.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.35 + TINGE[categoria].rgb * dot(diffuseColor.rgb, vec3(0.5)),
          smoothstep(0.12, 0.34, nodoa + risco * 0.2) * mancha.z);
        diffuseColor.rgb += vec3(0.018, 0.0, -0.02) * nodoa;
        if (mancha.w > 0.0) {
          float torce = fract(vVeio.x * mancha.w + vVeio.y * 2.0);
          float sulco = smoothstep(0.0, 0.3, torce) * smoothstep(1.0, 0.7, torce);
          diffuseColor.rgb *= mix(0.86, 0.55 + 0.6 * sulco, arteFino(vVeio * vec2(mancha.w, 2.0)));
        }
        ${extra}`,
      )
      // A borda da faixa de luz treme um pouco, como quem a pintou com pincel largo.
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        normal = normalize(normal + vec3(nodoa, arteRuido(larga * 1.7 + 11.0), risco * veio.z) * 0.34);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `if (veio.w > 0.0) {
          vec3 reflexo = reflect(-normalize(vViewPosition), normal);
          float alto = smoothstep(0.35, 0.8, reflexo.y) * 0.5 + smoothstep(0.9, 0.97, reflexo.y) * 0.9;
          outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse * 0.6 + 0.012) * alto * veio.w;
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `arte:${fixa}:${extra.length}`;
}

/** Não recebem nem fazem sombra. */
const SEM_CORPO = ['vidro', 'agua', 'cristal', 'lampada'];
/** Estes acendem um por um: cada peça leva a sua cópia do material. */
const ACENDEM = ['lampada', 'cristal'];

/** Folha ao vento: quanto mais alta, mais balança. A luz bate igual nos dois lados dela. */
function balancar(m: MeshToonMaterial): void {
  const { onBeforeCompile } = m;
  m.onBeforeCompile = (s, placa) => {
    onBeforeCompile.call(m, s, placa);
    s.uniforms.uVento = vento;
    s.uniforms.uTempo = tempo;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uVento;\nuniform float uTempo;')
      .replace(
        '#include <project_vertex>',
        `#ifdef USE_INSTANCING
          vec2 raizDaPlanta = instanceMatrix[3].xz;
          float rajada = sin(uTempo * 1.7 + raizDaPlanta.x * 0.35 + raizDaPlanta.y * 0.22) * 0.6
            + sin(uTempo * 4.3 + raizDaPlanta.x * 1.9 + transformed.x * 2.0) * 0.25 + 0.5;
          float solto = min(transformed.y, 1.0) * 0.11 + max(0.0, transformed.y - 1.0) * 0.035;
          transformed.xz += vec2(0.9, 0.45) * rajada * solto * (0.3 + uVento);
        #endif
        #include <project_vertex>`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    );
  };
  m.customProgramCacheKey = () => 'arte:planta';
}

export interface Tintas {
  de(nome: string): Material;
}

/** Vento que passa por folhas e redes; o palco diz o quanto. */
export const vento: IUniform<number> = { value: 0 };
export const tempo: IUniform<number> = { value: 0 };

/** Um material por grupo, dividido por todos os modelos da arte. */
export function criarTintas(): Tintas {
  const prontas = new Map<string, Material>();
  const indice = (nome: string) => CATEGORIAS.findIndex((k) => k.nome === nome);
  const fazer = (nome: string): Material => {
    const m = new MeshToonMaterial({ gradientMap: RAMPA, vertexColors: true, side: FrontSide });
    m.name = nome;
    // Paredes e telhados têm uma face só: a sombra vale para os dois lados.
    m.shadowSide = DoubleSide;
    switch (nome) {
      case 'vidro':
      case 'agua':
        m.transparent = true;
        m.depthWrite = false;
        m.side = DoubleSide;
        m.opacity = nome === 'vidro' ? 0.22 : 0.55;
        pintar(m, indice('louca'), `diffuseColor.a = ${nome === 'vidro' ? '0.22' : '0.55'};`);
        break;
      case 'cristal':
        // Vidro grosso da lente: apagado é verde-água; aceso, brasa clara.
        m.transparent = true;
        m.depthWrite = false;
        m.emissive = new Color('#ffcf7a');
        m.emissiveIntensity = 0;
        pintar(m, indice('vidro_escuro'), 'diffuseColor.a = 0.62;');
        break;
      case 'rede':
      case 'grelha': {
        // Malha em losango na rede; fendas na grelha de ferro, que de longe se fecham:
        // finas demais, a pincelada as misturaria com o que está atrás.
        m.side = DoubleSide;
        const corte =
          nome === 'rede'
            ? `vec2 malha = abs(fract(vVeio * 22.0) - 0.5);
               if (max(malha.x, malha.y) < 0.5 - 0.09 / max(0.35, arteFino(vVeio * 22.0))) discard;`
            : `if (fwidth(vVeio.y * 15.0) < 0.22 && abs(fract(vVeio.y * 15.0) - 0.5) < 0.13 && abs(fract(vVeio.x * 4.0) - 0.5) < 0.45) discard;`;
        pintar(m, indice(nome === 'rede' ? 'corda' : 'ferro'), corte);
        break;
      }
      case 'planta':
        m.side = DoubleSide;
        pintar(m, indice('folha'));
        balancar(m);
        break;
      case 'lampada':
        m.emissive = new Color('#ffd79a');
        m.emissiveIntensity = 0;
        pintar(m, indice('louca'));
        break;
      default:
        pintar(m, null);
    }
    return m;
  };
  return {
    de(nome) {
      let m = prontas.get(nome);
      if (!m) prontas.set(nome, (m = fazer(nome)));
      return m;
    },
  };
}

/** Troca os materiais do GLB, que só trazem o nome do grupo, pelas tintas do jogo. */
export function vestirModelo(raiz: Object3D, tintas: Tintas): Object3D {
  raiz.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const nome = (o.material as Material).name;
    // Cada lâmpada acende sozinha.
    o.material = tintas.de(nome);
    if (ACENDEM.includes(nome)) {
      const { onBeforeCompile, customProgramCacheKey } = o.material;
      o.material = Object.assign(o.material.clone(), { onBeforeCompile, customProgramCacheKey });
    }
    o.receiveShadow = !SEM_CORPO.includes(nome);
    o.castShadow = o.receiveShadow && nome !== 'revestimento';
  });
  return raiz;
}

/** Brilho de lâmpada, vidro e chama de um modelo já vestido. O nó `aceso` só existe com luz. */
export function acender(raiz: Object3D, aceso: boolean): void {
  raiz.traverse((o) => {
    if (o.name === 'aceso') o.visible = aceso;
    if (!(o instanceof Mesh)) return;
    const m = o.material as MeshToonMaterial;
    if (!ACENDEM.includes(m.name)) return;
    const { onBeforeCompile, customProgramCacheKey } = m;
    o.material = Object.assign(m.clone(), {
      onBeforeCompile,
      customProgramCacheKey,
      emissiveIntensity: !aceso ? 0 : m.name === 'cristal' ? 0.55 : 2.2,
    });
  });
}
