import type { Ambiente } from '@inspire/contratos';
import {
  AmbientLight,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  LineSegments,
  Mesh,
  PointLight,
  ShaderChunk,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type Scene,
} from 'three';
import { suave } from './geometria.ts';
import type { Caixa } from './planta.ts';
import type { Mar } from './mar.ts';

type Luz = Ambiente['luz'];

// A sombra do sol some aos poucos na borda da área calculada, em vez de acabar num corte reto.
const FIM_DA_SOMBRA = 'return mix( 1.0, shadow, shadowIntensity );';
{
  const [antes, ...resto] = ShaderChunk.shadowmap_pars_fragment.split('float getPointShadow(');
  ShaderChunk.shadowmap_pars_fragment = [
    antes!.replaceAll(
      FIM_DA_SOMBRA,
      `vec2 daBorda = abs( shadowCoord.xy - 0.5 );
       return mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.4, 0.5, max( daBorda.x, daBorda.y ) ) ) );`,
    ),
    ...resto,
  ].join('float getPointShadow(');
}

/** Metros: lâmpada e chama têm corpo, então chegar bem perto não estoura ninguém. */
const CORPO_DA_LUZ = 0.9;
ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin.replace(
  'pow( lightDistance, decayExponent )',
  `pow( lightDistance + ${CORPO_DA_LUZ}, decayExponent )`,
);
/** Compensa o corpo da luz: a dois metros dela, a força é a pedida. */
export const forcaDaLuz = (pedida: number) => pedida * (1 + CORPO_DA_LUZ / 2);

/** Meia largura da área com sombra do sol, em metros: de perto é nítida; de longe, ampla. */
const ALCANCES_DA_SOMBRA = [16, 28, 44] as const;

export interface Paleta {
  alto: Color;
  horizonte: Color;
  nuvem: Color;
  sol: Color;
  forcaSol: number;
  direcao: Vector3;
  ceu: Color;
  chao: Color;
  ambiente: number;
  neblina: number;
  fundo: Color;
  raso: Color;
  /** Correção de cor final: sombras, luzes, contraste, saturação. */
  sombras: Color;
  luzes: Color;
  exposicao: number;
  /** Luz fria ao lado da câmera, de perto: separa a pessoa do fundo quando tudo está escuro. */
  retrato: number;
}

const c = (x: string) => new Color(x);
const v = (x: number, y: number, z: number) => new Vector3(x, y, z).normalize();

export const PALETAS: Record<Luz, Paleta> = {
  tarde: {
    alto: c('#7f99a3'),
    horizonte: c('#e9c08e'),
    nuvem: c('#d9c3ad'),
    sol: c('#ffd2a0'),
    forcaSol: 2.6,
    direcao: v(-0.85, 0.42, 0.45),
    ceu: c('#b9c7cc'),
    chao: c('#6f5f4b'),
    ambiente: 1.25,
    neblina: 0.0045,
    fundo: c('#24505a'),
    raso: c('#5f8f8a'),
    sombras: c('#2f4152'),
    luzes: c('#ffe9c9'),
    exposicao: 1.05,
    retrato: 0,
  },
  crepusculo: {
    alto: c('#34425f'),
    horizonte: c('#d0795a'),
    nuvem: c('#8a5f68'),
    sol: c('#ff9a62'),
    forcaSol: 1.5,
    direcao: v(-0.95, 0.16, 0.4),
    ceu: c('#6f7f9f'),
    chao: c('#4f3f3d'),
    ambiente: 0.95,
    neblina: 0.006,
    fundo: c('#1c3247'),
    raso: c('#5c6a77'),
    sombras: c('#26304d'),
    luzes: c('#ffd3b0'),
    exposicao: 1.05,
    retrato: 0.3,
  },
  noite: {
    alto: c('#0d1626'),
    horizonte: c('#2b405a'),
    nuvem: c('#22334a'),
    sol: c('#9fb9dd'),
    forcaSol: 0.75,
    direcao: v(0.4, 0.7, 0.55),
    ceu: c('#41557a'),
    chao: c('#1f2430'),
    ambiente: 0.75,
    neblina: 0.009,
    fundo: c('#0b1c2b'),
    raso: c('#28455a'),
    sombras: c('#16243f'),
    luzes: c('#ffe2bf'),
    exposicao: 1.12,
    retrato: 0.9,
  },
  vela: {
    alto: c('#080d16'),
    horizonte: c('#1b2838'),
    nuvem: c('#182231'),
    sol: c('#7f97bd'),
    forcaSol: 0.45,
    direcao: v(0.4, 0.7, 0.55),
    ceu: c('#33435f'),
    chao: c('#1a1a22'),
    ambiente: 0.55,
    neblina: 0.013,
    fundo: c('#08141f'),
    raso: c('#1f3646'),
    sombras: c('#121d36'),
    luzes: c('#ffd9a8'),
    exposicao: 1.2,
    retrato: 0.8,
  },
  tempestade: {
    alto: c('#0c141b'),
    horizonte: c('#2a3b44'),
    nuvem: c('#1c2a33'),
    sol: c('#93acbd'),
    forcaSol: 0.6,
    direcao: v(0.3, 0.75, 0.6),
    ceu: c('#435866'),
    chao: c('#1d2326'),
    ambiente: 0.75,
    neblina: 0.017,
    fundo: c('#0a1a20'),
    raso: c('#2c4a50'),
    sombras: c('#11262e'),
    luzes: c('#e8f0ea'),
    exposicao: 1.15,
    retrato: 2.8,
  },
  amanhecer: {
    alto: c('#8fb0c4'),
    horizonte: c('#f6cfa4'),
    nuvem: c('#f0b8a0'),
    sol: c('#ffdcb4'),
    forcaSol: 2.3,
    direcao: v(0.85, 0.28, 0.45),
    ceu: c('#c3d3dc'),
    chao: c('#7b6a5a'),
    ambiente: 1.25,
    neblina: 0.004,
    fundo: c('#2c5a68'),
    raso: c('#83aaa6'),
    sombras: c('#3a4c66'),
    luzes: c('#fff0da'),
    exposicao: 1.05,
    retrato: 0,
  },
};

const CEU_VERTICE = /* glsl */ `
varying vec3 vDirecao;
void main() {
  vDirecao = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const CEU_FRAGMENTO = /* glsl */ `
uniform vec3 uAlto; uniform vec3 uHorizonte; uniform vec3 uNuvem; uniform vec3 uSol;
uniform vec3 uDirecao; uniform float uTempo; uniform float uNuvens; uniform float uClarao;
varying vec3 vDirecao;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float r2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += r2(p) * a; p = p * 2.1 + 3.7; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDirecao);
  float alto = pow(clamp(d.y, 0.0, 1.0), 0.55);
  vec3 cor = mix(uHorizonte, uAlto, alto);
  vec2 p = d.xz / max(d.y + 0.18, 0.06);
  float n = fbm(p * vec2(0.8, 1.7) + uTempo * vec2(0.012, 0.005));
  float massa = smoothstep(0.62 - uNuvens * 0.32, 0.86 - uNuvens * 0.22, n);
  massa = floor(massa * 5.0 + 0.5) / 5.0;
  cor = mix(cor, uNuvem, massa * 0.75 * smoothstep(0.0, 0.12, d.y));
  float sol = max(dot(d, uDirecao), 0.0);
  cor += uSol * (pow(sol, 220.0) * 1.4 + pow(sol, 10.0) * 0.22) * (1.0 - massa * 0.7);
  cor += vec3(0.75, 0.82, 0.95) * uClarao * (0.4 + n);
  gl_FragColor = vec4(cor, 1.0);
}`;

const CHUVA_VERTICE = /* glsl */ `
uniform float uTempo; uniform float uVento; uniform vec3 uCentro;
uniform vec4 uAbrigos[6]; uniform float uTetos[6];
attribute vec4 aGota;
varying float vVisivel;
void main() {
  vec3 caixa = vec3(26.0, 15.0, 26.0);
  vec3 queda = vec3(uVento * 2.2, -(15.0 + aGota.w * 6.0), uVento * -1.2);
  vec3 p = aGota.xyz * caixa + queda * uTempo;
  p = mod(p - uCentro + caixa * 0.5, caixa) - caixa * 0.5 + uCentro;
  p += normalize(queda) * position.y * (0.4 + aGota.w * 0.3);
  vVisivel = 1.0;
  for (int i = 0; i < 6; i++) {
    vec4 a = uAbrigos[i];
    if (p.x > a.x && p.x < a.z && p.z > a.y && p.z < a.w && p.y < uTetos[i]) vVisivel = 0.0;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const CHUVA_FRAGMENTO = /* glsl */ `
uniform vec3 uCor; uniform float uForca;
varying float vVisivel;
void main() {
  if (vVisivel < 0.5) discard;
  gl_FragColor = vec4(uCor, 0.34 * uForca);
}`;

const GOTAS = 5000;

/** Céu, luz geral, neblina, chuva e relâmpago. Tudo muda devagar de um tempo para outro. */
export class Clima {
  readonly sol = new DirectionalLight('#fff', 1);
  readonly paleta: Paleta;
  private alvo: Paleta;
  private readonly ceu: Mesh;
  private readonly hemisferio = new HemisphereLight('#fff', '#888', 1);
  /** Luz da emoção: quase apagada, sobe quando a inspiração entra em efeito. */
  private readonly emocao = new AmbientLight('#fff', 0);
  private readonly retrato = new PointLight('#bcd2de', 0, 8, 1.1);
  private readonly neblina = new FogExp2('#888', 0.005);
  private readonly chuva: LineSegments;
  private ambiente: Ambiente | null = null;
  private interior = false;
  private clarao = 0;
  private proximoRaio = 6;
  private vento = 1;
  private readonly mar: Mar;
  aoTrovejar: () => void = () => undefined;

  constructor(cena: Scene, mar: Mar) {
    this.mar = mar;
    this.paleta = copiar(PALETAS.tarde);
    this.alvo = PALETAS.tarde;
    this.ceu = new Mesh(
      new SphereGeometry(1, 24, 16),
      new ShaderMaterial({
        vertexShader: CEU_VERTICE,
        fragmentShader: CEU_FRAGMENTO,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uAlto: { value: new Color() },
          uHorizonte: { value: new Color() },
          uNuvem: { value: new Color() },
          uSol: { value: new Color() },
          uDirecao: { value: new Vector3(0, 1, 0) },
          uTempo: { value: 0 },
          uNuvens: { value: 0.3 },
          uClarao: { value: 0 },
        },
      }),
    );
    this.ceu.frustumCulled = false;
    this.ceu.renderOrder = 1;

    const g = new BufferGeometry();
    const y = new Float32Array(GOTAS * 6);
    const gotas = new Float32Array(GOTAS * 8);
    for (let i = 0; i < GOTAS; i++) {
      const gota = [Math.random(), Math.random(), Math.random(), Math.random()];
      gotas.set([...gota, ...gota], i * 8);
      y[i * 6 + 4] = 1;
    }
    g.setAttribute('position', new BufferAttribute(y, 3));
    g.setAttribute('aGota', new BufferAttribute(gotas, 4));
    this.chuva = new LineSegments(
      g,
      new ShaderMaterial({
        vertexShader: CHUVA_VERTICE,
        fragmentShader: CHUVA_FRAGMENTO,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTempo: { value: 0 },
          uVento: { value: 1 },
          uCentro: { value: new Vector3() },
          uCor: { value: new Color('#c9d6da') },
          uForca: { value: 0 },
          uAbrigos: { value: Array.from({ length: 6 }, () => new Vector4()) },
          uTetos: { value: new Array<number>(6).fill(-99) },
        },
      }),
    );
    this.chuva.frustumCulled = false;
    this.chuva.renderOrder = 5;

    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(2048, 2048);
    this.sol.shadow.bias = -0.0006;
    this.sol.shadow.normalBias = 0.04;
    const s = this.sol.shadow.camera;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-16, 16, 16, -16, 1, 110];
    cena.fog = this.neblina;
    cena.add(this.ceu, this.hemisferio, this.emocao, this.retrato);
    cena.add(this.sol, this.sol.target, this.chuva);
  }

  /**
   * Entre quatro paredes o sol não alcança ninguém: a sombra dele é calculada uma vez,
   * na entrada, em vez de a cada quadro.
   */
  prenderSombra(presa: boolean): void {
    if (presa) this.alargarSombra(0);
    this.sol.shadow.autoUpdate = !presa;
    this.sol.shadow.needsUpdate = true;
  }

  engrossarSombra(sim: boolean): void {
    const { shadow } = this.sol;
    shadow.mapSize.setScalar(sim ? 1024 : 2048);
    shadow.map?.dispose();
    shadow.map = null;
    shadow.needsUpdate = true;
  }

  /** `raio` é a distância que a cena mostra: a do alvo da câmera ou a do chão lá embaixo. */
  alargarSombra(raio: number): void {
    const alcance = ALCANCES_DA_SOMBRA.find((x) => x >= raio) ?? ALCANCES_DA_SOMBRA.at(-1)!;
    const s = this.sol.shadow.camera;
    if (s.right === alcance) return;
    [s.left, s.right, s.top, s.bottom] = [-alcance, alcance, alcance, -alcance];
    s.updateProjectionMatrix();
    this.sol.shadow.needsUpdate = true;
  }

  definir(a: Ambiente, interior: boolean, abrigos: readonly Caixa[], imediato: boolean): void {
    this.ambiente = a;
    this.interior = interior;
    this.alvo = PALETAS[a.luz];
    this.mar.agitar(a.mar);
    const u = this.gotas;
    abrigos.slice(0, 6).forEach((x, i) => {
      (u.uAbrigos!.value as Vector4[])[i]!.set(x.min[0], x.min[2], x.max[0], x.max[2]);
      (u.uTetos!.value as number[])[i] = x.max[1] + 0.3;
    });
    for (let i = abrigos.length; i < 6; i++) (u.uTetos!.value as number[])[i] = -99;
    if (imediato) this.aproximar(1);
  }

  /** A luz da cena pulsa na cor da emoção inspirada. */
  pulsar(cor: Color, forca: number): void {
    this.emocao.color.copy(cor);
    this.emocao.intensity = forca;
  }

  relampejar(): void {
    this.clarao = 1;
    this.aoTrovejar();
  }

  private get gotas(): Record<string, { value: unknown }> {
    return (this.chuva.material as ShaderMaterial).uniforms;
  }

  private aproximar(t: number): void {
    const [a, b] = [this.paleta, this.alvo];
    for (const k of [
      'alto',
      'horizonte',
      'nuvem',
      'sol',
      'ceu',
      'chao',
      'fundo',
      'raso',
      'sombras',
      'luzes',
    ] as const) {
      a[k].lerp(b[k], t);
    }
    a.direcao.lerp(b.direcao, t).normalize();
    for (const k of ['forcaSol', 'ambiente', 'neblina', 'exposicao', 'retrato'] as const)
      a[k] += (b[k] - a[k]) * t;
  }

  atualizar(dt: number, camera: Vector3, foco: Vector3): void {
    this.aproximar(Math.min(1, dt * 0.35));
    const p = this.paleta;
    const chuva = this.ambiente?.chuva ?? 0;
    this.vento += ((this.ambiente?.vento ?? 1) - this.vento) * Math.min(1, dt * 0.5);

    if (this.ambiente?.trovoada) {
      this.proximoRaio -= dt;
      if (this.proximoRaio <= 0) {
        this.proximoRaio = 7 + Math.random() * 14;
        this.relampejar();
      }
    }
    this.clarao = Math.max(0, this.clarao - dt * (this.clarao > 0.6 ? 6 : 1.6));

    const u = (this.ceu.material as ShaderMaterial).uniforms;
    (u.uAlto!.value as Color).copy(p.alto);
    (u.uHorizonte!.value as Color).copy(p.horizonte);
    (u.uNuvem!.value as Color).copy(p.nuvem);
    (u.uSol!.value as Color).copy(p.sol).multiplyScalar(p.forcaSol / 2.6);
    (u.uDirecao!.value as Vector3).copy(p.direcao);
    u.uTempo!.value += dt * (1 + this.vento * 0.6);
    u.uNuvens!.value +=
      (Math.min(1, 0.25 + chuva * 0.18 + this.vento * 0.06) - u.uNuvens!.value) * Math.min(1, dt);
    u.uClarao!.value = this.clarao;

    this.neblina.color.copy(p.horizonte).lerp(p.alto, 0.25);
    this.neblina.density = p.neblina * (1 + chuva * 0.18);
    this.hemisferio.color.copy(p.ceu);
    this.hemisferio.groundColor.copy(p.chao);
    // Dentro de casa o céu entra só pelas janelas.
    this.hemisferio.intensity = p.ambiente * (this.interior ? 0.62 : 1) + this.clarao * 1.6;
    this.sol.color.copy(p.sol);
    this.sol.intensity = p.forcaSol + this.clarao * 3;
    this.sol.target.position.copy(foco);
    this.sol.position.copy(foco).addScaledVector(p.direcao, 52);
    this.iluminarDePerto(camera, foco);
    this.mar.colorir(p.fundo, p.raso, this.neblina.color, p.direcao, p.sol);

    const g = this.gotas;
    (g.uTempo as { value: number }).value += dt;
    g.uVento!.value = this.vento;
    (g.uCentro!.value as Vector3).copy(camera);
    g.uForca!.value = Math.min(1, chuva / 3.5);
    this.chuva.visible = chuva > 0;
    this.chuva.geometry.setDrawRange(0, Math.round((GOTAS * Math.min(5, chuva)) / 5) * 2);
  }

  private iluminarDePerto(camera: Vector3, foco: Vector3): void {
    const [x, z] = [camera.x - foco.x, camera.z - foco.z];
    const d = Math.hypot(x, z) || 1;
    // Três quartos: meio de frente, meio de lado, um pouco acima.
    this.retrato.position.set(
      foco.x + (x * 1.2 + z * 1.5) / d,
      foco.y + 0.9,
      foco.z + (z * 1.2 - x * 1.5) / d,
    );
    const perto = 1 - suave(3, 9, camera.distanceTo(foco));
    this.retrato.intensity = forcaDaLuz(this.paleta.retrato) * perto * (this.interior ? 0.3 : 1);
  }

  get forcaDoVento(): number {
    return this.vento;
  }
}

function copiar(p: Paleta): Paleta {
  return Object.fromEntries(
    Object.entries(p).map(([k, x]) => [k, typeof x === 'number' ? x : x.clone()]),
  ) as unknown as Paleta;
}
