import { Color, Mesh, ShaderMaterial, Vector3 } from 'three';
import { cortes, grade } from './geometria.ts';

const VERTICE = /* glsl */ `
uniform float uTempo;
uniform float uForca;
varying vec3 vMundo;
varying float vOnda;
#include <fog_pars_vertex>
float onda(vec2 p) {
  // O próprio mar se entorta: sem isso as cristas viram papel de parede.
  p += vec2(sin(p.y * 0.071 + uTempo * 0.05) * 5.0, sin(p.x * 0.053 - uTempo * 0.04) * 4.0);
  float grupo = 0.72 + 0.4 * sin(p.x * 0.037 + p.y * 0.021) * sin(p.y * 0.043 - p.x * 0.017 + 1.7);
  float h = sin(p.x * 0.09 + p.y * 0.21 - uTempo * 0.75) * 0.44;
  h += sin(p.x * -0.24 + p.y * 0.37 - uTempo * 1.15 + 1.3) * 0.27;
  h += sin(p.x * 0.53 + p.y * 0.41 - uTempo * 1.6 + 4.0) * 0.14;
  h += sin(p.x * -0.81 + p.y * 0.66 - uTempo * 2.1 + 2.0) * 0.07;
  return h * grupo * uForca;
}
void main() {
  vec4 mundo = modelMatrix * vec4(position, 1.0);
  vOnda = onda(mundo.xz);
  mundo.y += vOnda;
  vMundo = mundo.xyz;
  vec4 mvPosition = viewMatrix * mundo;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENTO = /* glsl */ `
uniform float uTempo;
uniform float uForca;
uniform vec3 uFundo;
uniform vec3 uRaso;
uniform vec3 uCeu;
uniform vec3 uLuz;
uniform vec3 uCorLuz;
varying vec3 vMundo;
varying float vOnda;
#include <common>
#include <fog_pars_fragment>
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float r2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 n = normalize(cross(dFdx(vMundo), dFdy(vMundo)));
  if (n.y < 0.0) n = -n;
  float distancia = length(cameraPosition - vMundo);
  float perto = 1.0 - smoothstep(12.0, 70.0, distancia);
  vec2 p = vMundo.xz;
  float a = r2(p * vec2(0.9, 2.2) + uTempo * vec2(0.25, -0.5));
  float b = r2(p * vec2(2.3, 4.6) - uTempo * vec2(0.4, 0.7));
  n = normalize(n + vec3(a - 0.5, 0.0, b - 0.5) * 0.7 * perto);
  vec3 v = normalize(cameraPosition - vMundo);
  float rasante = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  // Faixas de tinta: fundo, meio e crista.
  float faixa = smoothstep(-0.5, 0.6, vOnda / max(uForca, 0.2) + (a - 0.5) * 0.6);
  faixa = floor(faixa * 4.0 + (b - 0.5) * 0.8) / 4.0;
  vec3 cor = mix(uFundo, uRaso, clamp(faixa, 0.0, 1.0));
  cor = mix(cor, uCeu, rasante * 0.75);
  float brilho = pow(max(dot(reflect(-uLuz, n), v), 0.0), 60.0);
  cor += uCorLuz * smoothstep(0.25, 0.6, brilho) * 0.8;
  // Espuma rasgada: só no alto das cristas, em fiapos, e mais quando o mar cresce.
  float crista = vOnda / max(uForca, 0.2);
  float fiapo = r2(p * vec2(0.7, 2.6) + vec2(uTempo * 0.15, -uTempo * 0.35)) * 0.6 + r2(p * vec2(2.1, 5.5)) * 0.4;
  float corte = mix(0.86, 0.5, clamp(uForca / 2.4, 0.0, 1.0));
  float espuma = smoothstep(corte, corte + 0.22, crista + (fiapo - 0.5) * 0.5) * smoothstep(0.46, 0.66, fiapo);
  float costa = smoothstep(1.5, 0.0, abs(vMundo.z - 48.0 + a * 1.8)) * step(vMundo.x, -14.0) * smoothstep(0.35, 0.6, fiapo);
  vec3 branco = mix(uCeu, vec3(0.92, 0.95, 0.93), 0.35) * 1.15;
  cor = mix(cor, branco, clamp(espuma * 0.85 + costa * 0.6, 0.0, 0.85));
  gl_FragColor = vec4(cor, 1.0);
  #include <fog_fragment>
}`;

/** Mar pintado: ondas somadas, cor em faixas, espuma nas cristas. */
export class Mar {
  readonly malha: Mesh;
  private readonly u;
  private alvo = 0.6;

  constructor() {
    const material = new ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: FRAGMENTO,
      fog: true,
      uniforms: {
        uTempo: { value: 0 },
        uForca: { value: 0.6 },
        uFundo: { value: new Color('#16323b') },
        uRaso: { value: new Color('#3d6b6b') },
        uCeu: { value: new Color('#8aa3a8') },
        uLuz: { value: new Vector3(-0.5, 0.5, 0.5).normalize() },
        uCorLuz: { value: new Color('#ffffff') },
        fogColor: { value: new Color() },
        fogDensity: { value: 0 },
        fogNear: { value: 1 },
        fogFar: { value: 1000 },
      },
    });
    this.u = material.uniforms as Record<string, { value: never }>;
    this.malha = new Mesh(
      grade(cortes(-200, 220, -55, 85, 2, 7), cortes(10, 270, 40, 125, 2, 7)),
      material,
    );
    this.malha.name = 'mar';
  }

  /** Mesma conta do shader, para o barco subir e descer com a água. */
  alturaEm(x: number, z: number): number {
    const t = this.u.uTempo!.value as number;
    const sen = Math.sin;
    const px = x + sen(z * 0.071 + t * 0.05) * 5;
    const pz = z + sen(x * 0.053 - t * 0.04) * 4;
    const grupo = 0.72 + 0.4 * sen(px * 0.037 + pz * 0.021) * sen(pz * 0.043 - px * 0.017 + 1.7);
    const h =
      sen(px * 0.09 + pz * 0.21 - t * 0.75) * 0.44 +
      sen(px * -0.24 + pz * 0.37 - t * 1.15 + 1.3) * 0.27 +
      sen(px * 0.53 + pz * 0.41 - t * 1.6 + 4) * 0.14 +
      sen(px * -0.81 + pz * 0.66 - t * 2.1 + 2) * 0.07;
    return h * grupo * (this.u.uForca!.value as number);
  }

  agitar(nivel: number): void {
    this.alvo = 0.25 + nivel * 0.42;
  }

  colorir(fundo: Color, raso: Color, ceu: Color, luz: Vector3, corLuz: Color): void {
    (this.u.uFundo!.value as Color).copy(fundo);
    (this.u.uRaso!.value as Color).copy(raso);
    (this.u.uCeu!.value as Color).copy(ceu);
    (this.u.uLuz!.value as Vector3).copy(luz);
    (this.u.uCorLuz!.value as Color).copy(corLuz);
  }

  atualizar(dt: number): void {
    const u = this.u as unknown as Record<string, { value: number }>;
    u.uTempo!.value += dt;
    u.uForca!.value += (this.alvo - u.uForca!.value) * Math.min(1, dt * 0.4);
  }
}
