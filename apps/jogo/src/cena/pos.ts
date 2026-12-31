import {
  Color,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { Paleta } from './clima.ts';

export type Qualidade = 'baixa' | 'media' | 'alta';

/** Efeitos sobre a imagem, de 0 a 1. */
export interface Imagem {
  /** Tela escura nas passagens. */
  escuro: number;
  bordas_escuras: number;
  bordas_borradas: number;
  batida: number;
  calor: number;
  clarao: number;
  pulso: number;
  cor_pulso: Color;
}

const VERTICE = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Revelação: exposição, curva de filme e correção de cor da cena. */
const REVELAR = /* glsl */ `
uniform sampler2D uCena; uniform sampler2D uProfundidade; uniform vec2 uPixel;
uniform float uPerto; uniform float uLonge; uniform float uExposicao;
uniform vec3 uSombras; uniform vec3 uLuzes; uniform float uCalor; uniform float uClarao; uniform float uTraco;
varying vec2 vUv;
float metros(vec2 uv) {
  float z = texture2D(uProfundidade, uv).x;
  return uPerto * uLonge / (uLonge - z * (uLonge - uPerto));
}
vec3 filme(vec3 x) { x = max(vec3(0.0), x); return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec3 cor = texture2D(uCena, vUv).rgb;
  cor = min(cor, vec3(24.0));
  // Contorno suave: onde a profundidade dobra de repente, a tinta escurece.
  float d = metros(vUv);
  vec2 p = uPixel * 1.4;
  float a = metros(vUv + vec2(p.x, 0.0)), b = metros(vUv - vec2(p.x, 0.0));
  float c = metros(vUv + vec2(0.0, p.y)), e = metros(vUv - vec2(0.0, p.y));
  float dobra = (abs(a + b - 2.0 * d) + abs(c + e - 2.0 * d)) / max(d, 0.4);
  float traco = smoothstep(0.03, 0.16, dobra) * (1.0 - smoothstep(25.0, 80.0, d)) * uTraco;
  cor = filme(cor * uExposicao * (1.0 + uClarao * 1.5));
  cor *= 1.0 - traco * 0.55;
  float l = dot(cor, vec3(0.2126, 0.7152, 0.0722));
  // Sombras e luzes puxam para as cores da cena; o meio fica com a cor da tinta.
  vec3 sombra = uSombras / max(0.02, dot(uSombras, vec3(0.333)));
  vec3 luz = uLuzes / max(0.02, dot(uLuzes, vec3(0.333)));
  cor = mix(cor, l * sombra, (1.0 - smoothstep(0.0, 0.34, l)) * 0.38);
  cor = mix(cor, cor * luz, smoothstep(0.35, 0.95, l) * 0.55);
  cor = mix(cor, cor * vec3(1.12, 1.0, 0.86), uCalor * 0.5);
  cor = mix(vec3(l), cor, 0.9);
  gl_FragColor = vec4(pow(clamp(cor, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

/** Pincelada: filtro de Kuwahara, que apaga o ruído e guarda as bordas, e depois as bordas da imagem. */
const PINTAR = /* glsl */ `
uniform sampler2D uImagem; uniform vec2 uPixel; uniform float uTempo;
uniform float uEscuro; uniform float uBordas; uniform float uBorrado; uniform float uBatida;
uniform float uPulso; uniform vec3 uCorPulso; uniform float uProporcao;
varying vec2 vUv;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float r2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void setor(vec2 uv, vec2 dx, vec2 dy, inout vec3 melhor, inout float menor) {
  vec3 m = vec3(0.0), s = vec3(0.0);
  for (int j = 0; j <= RAIO; j++) for (int i = 0; i <= RAIO; i++) {
    vec3 c = texture2D(uImagem, uv + dx * float(i) + dy * float(j)).rgb;
    m += c; s += c * c;
  }
  float n = float((RAIO + 1) * (RAIO + 1));
  m /= n;
  float v = dot(abs(s / n - m * m), vec3(1.0));
  if (v < menor) { menor = v; melhor = m; }
}
void main() {
  vec2 centro = vUv - 0.5;
  float borda = length(centro * vec2(min(uProporcao, 1.6), 1.0)) * 1.25;
  vec2 uv = vUv;
  // Coração acelerado: um leve pulso na imagem, só perto das bordas.
  uv -= centro * uBatida * 0.012 * smoothstep(0.2, 1.0, borda);
  // A pincelada torta: a grade do filtro gira devagar de um lugar para outro da tela.
  float giro = (r2(vUv * vec2(uProporcao, 1.0) * 5.0) - 0.5) * 2.2;
  float abre = 1.0 + uBorrado * smoothstep(0.3, 1.0, borda) * 3.5;
  vec2 x = vec2(cos(giro), sin(giro)) * uPixel * abre;
  vec2 y = vec2(-sin(giro), cos(giro)) * uPixel * abre;
  vec3 cor = vec3(0.0);
  float menor = 1e9;
  setor(uv, x, y, cor, menor);
  setor(uv, -x, y, cor, menor);
  setor(uv, x, -y, cor, menor);
  setor(uv, -x, -y, cor, menor);
  // Tela por baixo da tinta.
  float trama = r2(gl_FragCoord.xy * 0.55) * 0.6 + r2(gl_FragCoord.xy * vec2(0.16, 0.7)) * 0.4;
  cor *= 0.965 + trama * 0.07;
  float vinheta = smoothstep(0.45, 1.25, borda);
  cor *= 1.0 - vinheta * (0.42 + uBordas * 0.55);
  cor = mix(cor, uCorPulso, uPulso * (0.1 + 0.5 * smoothstep(0.25, 1.05, borda)));
  cor *= 1.0 - uEscuro;
  gl_FragColor = vec4(cor, 1.0);
}`;

const RAIOS: Record<Qualidade, number> = { baixa: 1, media: 2, alta: 3 };
export const PROPORCAO_DE_PIXEL: Record<Qualidade, number> = { baixa: 0.75, media: 1, alta: 1.5 };

/** A imagem final: cena revelada, contornada e repintada. */
export class Pintura {
  readonly imagem: Imagem = {
    escuro: 1,
    bordas_escuras: 0,
    bordas_borradas: 0,
    batida: 0,
    calor: 0,
    clarao: 0,
    pulso: 0,
    cor_pulso: new Color('#ffffff'),
  };
  private cena!: WebGLRenderTarget;
  private revelada!: WebGLRenderTarget;
  private readonly tela = new Scene();
  private readonly olho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadro: Mesh;
  private readonly revelar: ShaderMaterial;
  private readonly pintar: ShaderMaterial;

  constructor(qualidade: Qualidade) {
    const uniforme = (o: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
    this.revelar = new ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: REVELAR,
      depthTest: false,
      depthWrite: false,
      uniforms: uniforme({
        uCena: null,
        uProfundidade: null,
        uPixel: new Vector2(),
        uPerto: 0.05,
        uLonge: 420,
        uExposicao: 1,
        uSombras: new Color(),
        uLuzes: new Color(),
        uCalor: 0,
        uClarao: 0,
        uTraco: 1,
      }),
    });
    this.pintar = new ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: PINTAR,
      depthTest: false,
      depthWrite: false,
      defines: { RAIO: RAIOS[qualidade] },
      uniforms: uniforme({
        uImagem: null,
        uPixel: new Vector2(),
        uTempo: 0,
        uEscuro: 1,
        uBordas: 0,
        uBorrado: 0,
        uBatida: 0,
        uPulso: 0,
        uCorPulso: new Color(),
        uProporcao: 1.78,
      }),
    });
    this.quadro = new Mesh(new PlaneGeometry(2, 2), this.revelar);
    this.quadro.frustumCulled = false;
    this.tela.add(this.quadro);
  }

  redimensionar(largura: number, altura: number, qualidade: Qualidade): void {
    this.cena?.dispose();
    this.cena?.depthTexture?.dispose();
    this.revelada?.dispose();
    const profundidade = new DepthTexture(largura, altura, UnsignedIntType);
    profundidade.minFilter = profundidade.magFilter = NearestFilter;
    this.cena = new WebGLRenderTarget(largura, altura, {
      type: HalfFloatType,
      format: RGBAFormat,
      samples: qualidade === 'baixa' ? 0 : 4,
      depthTexture: profundidade,
    });
    this.revelada = new WebGLRenderTarget(largura, altura, {
      type: UnsignedByteType,
      depthBuffer: false,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    });
    this.pintar.defines.RAIO = RAIOS[qualidade];
    this.pintar.needsUpdate = true;
    const u = this.revelar.uniforms;
    u.uCena!.value = this.cena.texture;
    u.uProfundidade!.value = profundidade;
    (u.uPixel!.value as Vector2).set(1 / largura, 1 / altura);
    const p = this.pintar.uniforms;
    p.uImagem!.value = this.revelada.texture;
    // Em telas densas a pincelada cresce junto, para parecer pincelada e não ruído.
    const passo = Math.max(1, altura / 1080);
    (p.uPixel!.value as Vector2).set(passo / largura, passo / altura);
    p.uProporcao!.value = largura / altura;
  }

  desenhar(
    r: WebGLRenderer,
    mundo: Scene,
    camera: PerspectiveCamera,
    paleta: Paleta,
    dt: number,
  ): void {
    const i = this.imagem;
    const u = this.revelar.uniforms;
    u.uPerto!.value = camera.near;
    u.uLonge!.value = camera.far;
    u.uExposicao!.value = paleta.exposicao;
    (u.uSombras!.value as Color).copy(paleta.sombras);
    (u.uLuzes!.value as Color).copy(paleta.luzes);
    u.uCalor!.value = i.calor;
    u.uClarao!.value = i.clarao;
    const p = this.pintar.uniforms;
    p.uTempo!.value += dt;
    p.uEscuro!.value = i.escuro;
    p.uBordas!.value = i.bordas_escuras;
    p.uBorrado!.value = i.bordas_borradas;
    p.uBatida!.value = i.batida;
    p.uPulso!.value = i.pulso;
    (p.uCorPulso!.value as Color).copy(i.cor_pulso);

    r.setRenderTarget(this.cena);
    r.render(mundo, camera);
    this.quadro.material = this.revelar;
    r.setRenderTarget(this.revelada);
    r.render(this.tela, this.olho);
    this.quadro.material = this.pintar;
    r.setRenderTarget(null);
    r.render(this.tela, this.olho);
  }
}
