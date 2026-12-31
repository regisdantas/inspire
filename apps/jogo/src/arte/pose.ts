import type { AnimationClip, Object3D } from 'three';

/** Números de uma pose: um quatérnio por osso e o deslocamento do quadril em relação ao repouso. */
export interface Pose3D {
  giros: Float32Array;
  quadril: [number, number, number];
}

export interface Animacao {
  id: string;
  dura: number;
  repete: boolean;
  /** Só mexe da cintura para cima. */
  alto: boolean;
  /** Metros por segundo em que o pé não escorrega. */
  velocidade: number;
  /** Trilhas por osso, na ordem do esqueleto; ausente onde a animação não manda. */
  trilhas: ({ tempos: ArrayLike<number>; valores: ArrayLike<number> } | null)[];
  quadril: { tempos: ArrayLike<number>; valores: ArrayLike<number> } | null;
}

export const novaPose = (ossos: number): Pose3D => ({
  giros: new Float32Array(ossos * 4),
  quadril: [0, 0, 0],
});

export function copiar(de: Pose3D, para: Pose3D): void {
  para.giros.set(de.giros);
  for (const i of [0, 1, 2] as const) para.quadril[i] = de.quadril[i];
}

/** Interpolação esférica dentro dos vetores, sem criar objetos: roda para cada osso a cada quadro. */
export function misturarGiro(
  a: ArrayLike<number>,
  ia: number,
  b: ArrayLike<number>,
  ib: number,
  t: number,
  saida: Float32Array,
  is: number,
): void {
  let d = 0;
  for (let k = 0; k < 4; k++) d += a[ia + k]! * b[ib + k]!;
  const sinal = d < 0 ? -1 : 1;
  d = Math.min(1, Math.abs(d));
  let [pa, pb] = [1 - t, t];
  if (d < 0.9995) {
    const o = Math.acos(d);
    const s = Math.sin(o);
    pa = Math.sin((1 - t) * o) / s;
    pb = Math.sin(t * o) / s;
  }
  let n = 0;
  for (let k = 0; k < 4; k++) {
    const x = a[ia + k]! * pa + b[ib + k]! * pb * sinal;
    saida[is + k] = x;
    n += x * x;
  }
  n = 1 / Math.sqrt(n);
  for (let k = 0; k < 4; k++) saida[is + k]! *= n;
}

function achar(tempos: ArrayLike<number>, t: number): [i: number, f: number] {
  const n = tempos.length;
  if (n < 2 || t <= tempos[0]!) return [0, 0];
  if (t >= tempos[n - 1]!) return [n - 2, 1];
  let [a, b] = [0, n - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (tempos[m]! <= t) a = m;
    else b = m;
  }
  return [a, (t - tempos[a]!) / (tempos[b]! - tempos[a]!)];
}

/** Escreve em `saida` os ossos que a animação move. Os outros ficam como estavam. */
export function amostrar(a: Animacao, tempo: number, saida: Pose3D): void {
  const t = a.repete ? ((tempo % a.dura) + a.dura) % a.dura : Math.min(tempo, a.dura);
  for (let o = 0; o < a.trilhas.length; o++) {
    const trilha = a.trilhas[o];
    if (!trilha) continue;
    const [i, f] = achar(trilha.tempos, t);
    const j = trilha.tempos.length > 1 ? i + 1 : i;
    misturarGiro(trilha.valores, i * 4, trilha.valores, j * 4, f, saida.giros, o * 4);
  }
  if (a.quadril) {
    const { tempos, valores } = a.quadril;
    const [i, f] = achar(tempos, t);
    const j = tempos.length > 1 ? i + 1 : i;
    for (const k of [0, 1, 2] as const)
      saida.quadril[k] = valores[i * 3 + k]! + (valores[j * 3 + k]! - valores[i * 3 + k]!) * f;
  }
}

/** Passa de uma pose a outra, com `t` de 0 a 1. `quais` limita aos ossos dados. */
export function misturar(
  a: Pose3D,
  b: Pose3D,
  t: number,
  saida: Pose3D,
  quais?: readonly number[],
): void {
  if (quais) {
    for (const o of quais) misturarGiro(a.giros, o * 4, b.giros, o * 4, t, saida.giros, o * 4);
    return;
  }
  for (let o = 0; o < a.giros.length; o += 4)
    misturarGiro(a.giros, o, b.giros, o, t, saida.giros, o);
  for (const k of [0, 1, 2] as const)
    saida.quadril[k] = a.quadril[k] + (b.quadril[k] - a.quadril[k]) * t;
}

/** Lê os clipes do GLB na ordem de ossos dada. */
export function lerAnimacoes(
  clipes: readonly AnimationClip[],
  ossos: readonly string[],
  repouso: Object3D,
): Map<string, Animacao> {
  const quadril0 = repouso.getObjectByName('pelvis')!.position;
  const saida = new Map<string, Animacao>();
  for (const c of clipes) {
    const extras = c.userData as Partial<Animacao>;
    const de = (osso: string, campo: string) => {
      const t = c.tracks.find((x) => x.name === `${osso}.${campo}`);
      return t ? { tempos: t.times, valores: t.values } : null;
    };
    const posicao = de('pelvis', 'position');
    saida.set(c.name, {
      id: c.name,
      dura: c.duration,
      repete: extras.repete ?? false,
      alto: extras.alto ?? false,
      velocidade: extras.velocidade ?? 1,
      trilhas: ossos.map((o) => de(o, 'quaternion')),
      quadril: posicao && {
        tempos: posicao.tempos,
        valores: Float32Array.from(
          posicao.valores,
          (v, i) => v - quadril0.getComponent(i % 3),
        ),
      },
    });
  }
  return saida;
}
