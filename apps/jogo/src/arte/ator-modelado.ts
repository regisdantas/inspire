import type { EfeitoCorpo, Expressao, Vetor3 } from '@inspire/contratos';
import {
  Matrix4,
  Object3D,
  Quaternion,
  Sphere,
  Vector3,
  type Bone,
  type IUniform,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type SkinnedMesh,
  Euler,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Ator } from '../cena/ator.ts';
import { voltaCurta } from '../cena/geometria.ts';
import { clipeDe, type Clipe } from '../cena/gestos.ts';
import { tintaDeGente } from '../cena/materiais.ts';
import type { Corpo } from '../cena/planos.ts';
import { amostrar, copiar, misturar, novaPose, type Animacao, type Pose3D } from './pose.ts';
import { CARAS, FORMAS, piscada, silabas, type Cara, type Forma } from './rosto.ts';

/** O que muda de um corpo para outro ao usar as mesmas animações, em radianos. */
export interface Jeito {
  /** Quanto a pessoa anda curvada. */
  curvatura: number;
  /** Quanto os antebraços sobem ao sentar, para a mão pousar na coxa e não afundar nela. */
  maos_no_colo: number;
}

/** O que a fábrica entrega para montar alguém: a cena do GLB e as animações, já na ordem dos ossos. */
export interface ModeloDePersonagem {
  cena: Object3D;
  ossos: readonly string[];
  animacoes: ReadonlyMap<string, Animacao>;
  /** Altura do quadril de quem serviu de medida para as animações. */
  quadrilDeReferencia: number;
  jeito: Jeito;
}

const ANDAR = 1.25;
const CORRER = 3.1;
const TROCA_S = 0.32;
/** Ao sentar, a animação leva o quadril esta distância para trás dos pés. */
const RECUO_AO_SENTAR = 0.24;
const CIMA = new Vector3(0, 1, 0);
const LADO = new Vector3(1, 0, 0);
const FUNDO = new Vector3(0, 0, 1);
/** Base de cada postura da batida. */
const POSTURAS: Record<string, string> = {
  em_pe: 'base_em_pe',
  sentada: 'base_sentada',
  agachada: 'base_agachada',
  encostada: 'base_encostada',
  de_costas: 'base_em_pe',
};
/** O que cabe no bolso só aparece no gesto que o usa, ou logo depois de ser pego. */
const DE_BOLSO: [objeto: RegExp, gestos: RegExp][] = [
  [/celular/, /celular/],
  [/chave/, /porta|cadeado/],
  [/fosforos/, /acender/],
  [/pagina|carta|contrato|diario/, /^ler$|escrever|rasgar|entregar/],
  [/bone/, /entregar/],
];
const A_MOSTRA_S = 2.5;
/** Do centro do lampião ao alto da alça, em metros. */
const ALCA = 0.085;
/** Ação que termina em uma postura: a transição é uma animação própria. */
const IMPOE: Record<string, string> = {
  sentar: 'sentada',
  sentada: 'sentada',
  agachar: 'agachada',
};
/** Animações que levam de uma postura a outra. */
const PASSAGENS = new Set(['sentar', 'levantar', 'agachar']);
const DO_ALTO = /^(spine|neck|head|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
const BRACO = (lado: 'l' | 'r') =>
  new RegExp(`^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky).*_${lado}$`);

const visivel = (o: Object3D): boolean => (o as Mesh).isMesh || o.children.some(visivel);

/** Toca uma animação por vez. Trocar parte de onde o corpo está, sem salto. */
class Canal {
  atual: Animacao | null = null;
  tempo = 0;
  ritmo = 1;
  private readonly saida: Pose3D;
  private readonly partida: Pose3D;
  private troca = 1;
  private pronta = false;

  constructor(repouso: Pose3D) {
    this.saida = { giros: repouso.giros.slice(), quadril: [...repouso.quadril] };
    this.partida = novaPose(repouso.giros.length / 4);
  }

  /** Segue no que já toca, ou troca. */
  manter(a: Animacao): void {
    if (this.atual !== a) this.tocar(a);
  }

  /** Começa do início, mesmo que já esteja nela. Quem repete não recomeça. */
  tocar(a: Animacao, imediato = false): void {
    if (this.atual === a && a.repete) return;
    copiar(this.saida, this.partida);
    this.troca = imediato || !this.pronta ? 1 : 0;
    this.atual = a;
    this.tempo = 0;
  }

  get acabou(): boolean {
    return !!this.atual && !this.atual.repete && this.tempo >= this.atual.dura;
  }

  avancar(dt: number): Pose3D {
    this.tempo += dt * this.ritmo;
    this.troca = Math.min(1, this.troca + dt / TROCA_S);
    if (this.atual) amostrar(this.atual, this.tempo, this.saida);
    this.pronta = true;
    if (this.troca < 1) {
      const t = this.troca * this.troca * (3 - 2 * this.troca);
      misturar(this.partida, this.saida, t, this.saida);
    }
    return this.saida;
  }
}

/** Personagem da arte final: pele, esqueleto e formas de expressão, com camadas de atuação por cima. */
export class AtorModelado implements Ator {
  readonly raiz = new Object3D();
  readonly id: string;
  private readonly m: ModeloDePersonagem;
  private readonly ossos: Bone[];
  private readonly ind: Map<string, number>;
  private readonly repouso: Pose3D;
  private readonly quadril0: Vector3;
  private readonly escala: number;
  private readonly cena: Object3D;
  /** Quanto o corpo vem à frente para o quadril assentar no ponto do mapa, e não atrás dele. */
  private assento = 0;
  private readonly rosto: SkinnedMesh | null;
  private readonly rubor: IUniform<number>[];
  private readonly olhos0 = new Vector3();
  private readonly alto: number[];
  private readonly bracos: { l: number[]; r: number[] };
  private readonly pose: Pose3D;
  private readonly doCorpo: Canal;
  private readonly doAlto: Canal;
  private readonly daMao: { l: Canal; r: Canal };
  private pesoAlto = 0;
  private pesoMao = { l: 0, r: 0 };
  private postura = 'em_pe';
  private gesto: { animacao: Animacao } | null = null;
  private reflexo: { animacao: Animacao; ate: number } | null = null;
  private relogio: number;
  private readonly semente: number;
  private rotacao = 0;
  private rotacaoAlvo = 0;
  private rota: { pontos: Vector3[]; correndo: boolean; final: number; fim: () => void } | null =
    null;
  private girando = false;
  private alvo: Vector3 | null = null;
  private mira = [0, 0, 0, 0];
  private falando = 0;
  private falandoAlvo = 0;
  private caraAlvo: Cara = CARAS.neutra;
  private readonly cara = new Float32Array(FORMAS.length);
  private efeitos = new Map<string, number>();
  private readonly ancoras = new Map<string, Object3D>();
  /** Quando cada objeto foi pego em cena. O que já veio com a pessoa não entra aqui. */
  private readonly pegou = new Map<string, number>();
  private tremeEm = 0;

  constructor(id: string, m: ModeloDePersonagem) {
    this.id = id;
    this.m = m;
    this.raiz.name = id;
    const cena = (this.cena = clone(m.cena));
    this.raiz.add(cena);
    this.ossos = m.ossos.map((n) => cena.getObjectByName(n) as Bone);
    this.ind = new Map(m.ossos.map((n, i) => [n, i]));
    this.repouso = novaPose(m.ossos.length);
    this.ossos.forEach((o, i) => o.quaternion.toArray(this.repouso.giros, i * 4));
    this.quadril0 = this.osso('pelvis').position.clone();
    this.raiz.updateMatrixWorld(true);
    this.escala = this.osso('pelvis').getWorldPosition(new Vector3()).y / m.quadrilDeReferencia;

    this.rosto = (cena.getObjectByName('rosto') as SkinnedMesh | undefined) ?? null;
    // A pele é de cada um: o rubor de uma pessoa não passa para outra.
    const peles = new Map<Material, ReturnType<typeof tintaDeGente>>();
    cena.traverse((o) => {
      const malha = o as SkinnedMesh;
      if (!malha.isSkinnedMesh) return;
      malha.castShadow = malha.receiveShadow = true;
      malha.boundingSphere = new Sphere(new Vector3(0, 0.9, 0), 1.5);
      const original = malha.material as MeshStandardMaterial;
      const pele = peles.get(original) ?? tintaDeGente(original.map);
      peles.set(original, pele);
      malha.material = pele.material;
    });
    this.rubor = [...peles.values()].map((p) => p.rubor);
    const olhos = (cena.getObjectByName('esqueleto')?.userData.olhos as Vetor3 | undefined) ?? [
      0, 1.55, 0.1,
    ];
    this.osso('head').worldToLocal(this.olhos0.set(0, olhos[1], olhos[2]));

    const quais = (r: RegExp) => m.ossos.flatMap((n, i) => (r.test(n) ? [i] : []));
    this.alto = quais(DO_ALTO);
    this.bracos = { l: quais(BRACO('l')), r: quais(BRACO('r')) };
    this.pose = { giros: this.repouso.giros.slice(), quadril: [0, 0, 0] };
    this.doCorpo = new Canal(this.repouso);
    this.doAlto = new Canal(this.repouso);
    this.daMao = { l: new Canal(this.repouso), r: new Canal(this.repouso) };
    this.semente = [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7);
    this.relogio = (this.semente % 50) / 5;
    this.doCorpo.tocar(this.animacao('base_em_pe'), true);
    this.aplicar(0);
  }

  private osso(nome: string): Bone {
    return this.ossos[this.ind.get(nome)!]!;
  }

  private animacao(id: string): Animacao {
    const a = this.m.animacoes.get(id) ?? this.m.animacoes.get('base_em_pe');
    if (!a) throw new Error(`Animação ${id} não existe`);
    return a;
  }

  // ------------------------------------------------------------ direção

  get andando(): boolean {
    return this.rota !== null;
  }

  corpo(): Corpo {
    this.raiz.updateWorldMatrix(true, true);
    const em = (o: string) => this.osso(o).getWorldPosition(new Vector3());
    const [a, b] = [em('hand_l'), em('hand_r')];
    return {
      id: this.id,
      olhos: this.osso('head').localToWorld(this.olhos0.clone()).toArray(),
      peito: em('spine_03').add(new Vector3(0, 0.08, 0)).toArray(),
      maos: a.add(b).multiplyScalar(0.5).toArray(),
      pes: this.raiz.position.toArray(),
      rotacao: this.rotacao,
    };
  }

  colocar(posicao: Vetor3, rotacao: number, postura: string): void {
    this.rota?.fim();
    this.rota = null;
    this.raiz.position.set(...posicao);
    this.rotacao = this.rotacaoAlvo = this.raiz.rotation.y = rotacao;
    this.gesto = null;
    this.pesoAlto = 0;
    this.postura = POSTURAS[postura] ? postura : 'em_pe';
    this.doCorpo.tocar(this.animacao(POSTURAS[this.postura]!), true);
    this.aplicar(0);
  }

  ir(caminho: Vetor3[], rotacaoFinal: number, correndo: boolean): Promise<void> {
    this.rota?.fim();
    this.postura = 'em_pe';
    this.gesto = null;
    return new Promise((fim) => {
      this.rota = {
        pontos: caminho.map((p) => new Vector3(...p)),
        correndo,
        final: rotacaoFinal,
        fim,
      };
    });
  }

  virar(rotacao: number): void {
    this.rotacaoAlvo = rotacao;
  }

  posar(postura: string): void {
    const nova = POSTURAS[postura] ? postura : 'em_pe';
    if (nova === this.postura) return;
    if (this.postura === 'sentada' && nova === 'em_pe')
      this.doCorpo.tocar(this.animacao('levantar'));
    this.postura = nova;
  }

  atuar(animacao: string | null): Clipe | null {
    const clipe = clipeDe(animacao);
    if (!animacao || !clipe) {
      this.gesto = null;
      return null;
    }
    const sentada = this.postura === 'sentada';
    const id = animacao === 'falar' && sentada ? 'falar_sentada' : animacao;
    const imposta = IMPOE[animacao];
    if (imposta) {
      // Quem já está na postura não a repete.
      if (this.postura !== imposta) this.doCorpo.tocar(this.animacao(animacao === 'agachar' ? 'agachar' : 'sentar'));
      this.postura = imposta;
      this.gesto = null;
      return clipe;
    }
    const nova = this.animacao(id);
    if (this.gesto?.animacao === nova && nova.repete) return clipe;
    this.gesto = { animacao: nova };
    if (nova.alto) this.doAlto.tocar(nova, this.pesoAlto < 0.02);
    else this.doCorpo.tocar(nova);
    return clipe;
  }

  parar(): void {
    this.gesto = null;
  }

  olhar(alvo: Vetor3 | null): void {
    this.alvo = alvo ? new Vector3(...alvo) : null;
  }

  expressar(e: Expressao): void {
    this.caraAlvo = CARAS[e];
  }

  falar(sim: boolean): void {
    this.falandoAlvo = sim ? 1 : 0;
  }

  sentir(efeitos: readonly EfeitoCorpo[]): void {
    this.efeitos = new Map(efeitos.map((e) => [e.efeito, e.intensidade / 5]));
    this.tremeEm = this.relogio + 1.5;
  }

  /** Lugar onde um objeto fica preso ao corpo. Criado uma vez por objeto. */
  mao(objeto: string): Object3D {
    if (this.gesto) this.pegou.set(objeto, this.relogio);
    const pronta = this.ancoras.get(objeto);
    if (pronta) return pronta;
    const a = new Object3D();
    a.name = `ancora_${objeto}`;
    this.ancoras.set(objeto, a);
    if (/corda/.test(objeto)) this.prenderNoTronco(a);
    else if (/lampiao/.test(objeto)) {
      this.prenderNaMao(a, 'l', 0.02, 0.085);
      a.userData.punho = a.position.clone();
    }
    else this.prenderNaMao(a, 'r', 0.028, 0.085);
    return a;
  }

  /** Posição de repouso de um osso, no espaço da personagem. */
  private emRepouso(nome: string): Vector3 {
    return new Vector3().setFromMatrixPosition(this.matrizDeRepouso(nome));
  }

  private matrizDeRepouso(nome: string): Matrix4 {
    const m = new Matrix4();
    let o: Object3D | null = this.osso(nome);
    while (o && o !== this.raiz) {
      const i = this.ind.get(o.name);
      const q = i === undefined ? o.quaternion : new Quaternion().fromArray(this.repouso.giros, i * 4);
      // Sentada, a personagem inteira recua para o assento: isso não faz parte do repouso.
      const p = o === this.cena ? new Vector3() : o.name === 'pelvis' ? this.quadril0 : o.position;
      m.premultiply(new Matrix4().compose(p, q, o.scale));
      o = o.parent;
    }
    return m;
  }

  /** Na palma: o objeto deita sobre ela, com o topo para a ponta dos dedos. */
  private prenderNaMao(a: Object3D, lado: 'l' | 'r', folga: number, adiante: number): void {
    const [punho, dedo, i, m] = ['hand', 'middle_01', 'index_01', 'pinky_01'].map((n) =>
      this.emRepouso(`${n}_${lado}`),
    ) as [Vector3, Vector3, Vector3, Vector3];
    const d = dedo.clone().sub(punho).normalize();
    const palma = i.clone().sub(m).cross(d).normalize().multiplyScalar(lado === 'r' ? 1 : -1);
    const z = d.clone().negate();
    const x = palma.clone().cross(z).normalize();
    const alvo = new Matrix4().makeBasis(x, palma, z.crossVectors(x, palma));
    alvo.setPosition(punho.addScaledVector(d, adiante).addScaledVector(palma, folga));
    this.matrizDeRepouso(`hand_${lado}`).invert().multiply(alvo).decompose(a.position, a.quaternion, a.scale);
    this.osso(`hand_${lado}`).add(a);
  }

  /** A tiracolo: o modelo já vem no espaço do corpo em repouso e acompanha o tronco. */
  private prenderNoTronco(a: Object3D): void {
    this.matrizDeRepouso('spine_03').invert().decompose(a.position, a.quaternion, a.scale);
    this.osso('spine_03').add(a);
  }

  // ------------------------------------------------------------ quadro a quadro

  private efeito(nome: string): number {
    return this.efeitos.get(nome) ?? 0;
  }

  atualizar(dt: number, vento: number): void {
    this.relogio += dt;
    this.caminhar(dt);
    const falta = voltaCurta(this.rotacao, this.rotacaoAlvo);
    this.rotacao += falta * Math.min(1, dt * (this.rota ? 7 : 5));
    this.raiz.rotation.y = this.rotacao;
    this.girando = !this.rota && Math.abs(falta) > (this.girando ? 0.12 : 0.6);
    this.aplicar(dt, vento);
    this.animarRosto(dt);
  }

  private caminhar(dt: number): void {
    const r = this.rota;
    if (!r) return;
    const lento = 1 - this.efeito('passos_lentos') * 0.3;
    let resta = (r.correndo ? CORRER : ANDAR * lento) * dt;
    const p = this.raiz.position;
    while (resta > 0 && r.pontos.length) {
      const alvo = r.pontos[0]!;
      const d = p.distanceTo(alvo);
      if (d > 0.02) {
        this.rotacaoAlvo = Math.atan2(alvo.x - p.x, alvo.z - p.z);
        // Só avança de verdade depois de se virar para o caminho.
        const virado = Math.max(0.25, Math.cos(voltaCurta(this.rotacao, this.rotacaoAlvo)));
        const passo = Math.min(d, resta * virado);
        p.lerp(alvo, passo / d);
        resta -= Math.max(passo, 1e-4);
        if (passo < d) return;
      }
      r.pontos.shift();
    }
    if (!r.pontos.length) {
      this.rotacaoAlvo = r.final;
      this.rota = null;
      r.fim();
    }
  }

  /** Que animação de corpo inteiro vale agora. */
  private escolherBase(): void {
    const c = this.doCorpo;
    c.ritmo = 1;
    if (this.rota) {
      const a = this.animacao(this.rota.correndo ? 'correr' : 'andar');
      c.manter(a);
      const lento = 1 - this.efeito('passos_lentos') * 0.3;
      c.ritmo = (this.rota.correndo ? CORRER : ANDAR * lento) / a.velocidade / this.escala;
      return;
    }
    if (this.gesto && !this.gesto.animacao.alto) return c.manter(this.gesto.animacao);
    // Sentar, agachar e levantar vão até o fim antes de virar postura.
    if (c.atual && PASSAGENS.has(c.atual.id) && !c.acabou) return;
    if (this.girando && this.postura === 'em_pe' && !this.gesto) {
      c.manter(this.animacao('andar'));
      c.ritmo = 0.9;
      return;
    }
    c.manter(this.animacao(POSTURAS[this.postura] ?? 'base_em_pe'));
  }

  private aplicar(dt: number, vento = 0): void {
    if (this.reflexo && this.relogio > this.reflexo.ate) {
      if (this.gesto?.animacao === this.reflexo.animacao) this.gesto = null;
      this.reflexo = null;
    }
    this.escolherBase();
    copiar(this.doCorpo.avancar(dt), this.pose);
    const noAlto = this.gesto?.animacao.alto ? 1 : 0;
    this.pesoAlto += (noAlto - this.pesoAlto) * Math.min(1, dt * 9);
    if (this.pesoAlto > 0.01) {
      const p = this.doAlto.avancar(dt);
      misturar(this.pose, p, this.pesoAlto, this.pose, this.alto);
    }
    this.guardar();
    this.segurar('l', 'com_lampiao', dt);
    this.segurar('r', 'com_objeto', dt);
    const g = this.pose.giros;
    this.ossos.forEach((o, i) => o.quaternion.fromArray(g, i * 4));
    const noAssento = this.postura === 'sentada' ? RECUO_AO_SENTAR * this.escala : 0;
    this.assento += (noAssento - this.assento) * (dt ? Math.min(1, dt * 4) : 1);
    this.cena.position.z = this.assento;
    const [x, y, z] = this.pose.quadril;
    this.osso('pelvis').position.set(
      this.quadril0.x + x * this.escala,
      this.quadril0.y + y * this.escala,
      this.quadril0.z + z * this.escala,
    );
    this.camadas(dt, vento);
    this.pender();
  }

  /** O lampião pende da alça: fica a prumo e balança, seja qual for o jeito da mão. */
  private pender(): void {
    const { pai, giro } = this.q;
    for (const a of this.ancoras.values()) {
      const punho = a.userData.punho as Vector3 | undefined;
      if (!punho) continue;
      pai.identity();
      for (let o = a.parent; o && o !== this.raiz; o = o.parent) pai.premultiply(o.quaternion);
      const amplo = this.andando ? 0.13 : 0.025;
      const ritmo = this.relogio * 4.4;
      a.quaternion
        .copy(pai.invert())
        .multiply(giro.setFromEuler(new Euler(Math.sin(ritmo) * amplo, 0, Math.cos(ritmo * 0.7) * amplo * 0.5)));
      a.position.set(0, -ALCA, 0).applyQuaternion(a.quaternion).add(punho);
    }
  }

  /** Mostra ou guarda o que cabe no bolso. */
  private guardar(): void {
    for (const [objeto, ancora] of this.ancoras) {
      const regra = DE_BOLSO.find(([o]) => o.test(objeto));
      if (!regra) continue;
      const usa = this.gesto !== null && regra[1].test(this.gesto.animacao.id);
      if (usa) this.pegou.set(objeto, this.relogio);
      ancora.visible = this.relogio - (this.pegou.get(objeto) ?? -Infinity) < A_MOSTRA_S;
    }
  }

  /** Quem leva algo na mão não o deixa cair: o braço carrega, a menos que um gesto precise dele. */
  private segurar(lado: 'l' | 'r', animacao: string, dt: number): void {
    const cheia = [...this.ancoras.values()].some(
      (a) => a.visible && a.parent === this.osso(`hand_${lado}`) && a.children.some(visivel),
    );
    const livre = !this.gesto || (lado === 'l' && this.gesto.animacao.alto);
    const alvo = cheia && livre ? 1 : 0;
    this.pesoMao[lado] += (alvo - this.pesoMao[lado]) * Math.min(1, dt * 7);
    if (this.pesoMao[lado] < 0.01) return;
    const canal = this.daMao[lado];
    canal.tocar(this.animacao(animacao), true);
    misturar(this.pose, canal.avancar(dt), this.pesoMao[lado], this.pose, this.bracos[lado]);
  }

  private readonly q = { pai: new Quaternion(), giro: new Quaternion(), t: new Quaternion() };

  /** Gira um osso em torno dos eixos da personagem, sejam quais forem os eixos dele. */
  private girar(nome: string, x: number, y: number, z = 0): void {
    if (!x && !y && !z) return;
    const o = this.osso(nome);
    const { pai, giro, t } = this.q;
    pai.identity();
    for (let p = o.parent; p && p !== this.raiz; p = p.parent) pai.premultiply(p.quaternion);
    giro.setFromAxisAngle(CIMA, y).multiply(t.setFromAxisAngle(LADO, x));
    if (z) giro.multiply(t.setFromAxisAngle(FUNDO, z));
    // local' = pai⁻¹ · giro · pai · local
    o.quaternion.premultiply(pai).premultiply(giro).premultiply(pai.invert());
  }

  /** Fôlego, tensão, tremor e olhar somados à animação. */
  private camadas(dt: number, vento: number): void {
    const r = this.relogio;
    const curta = this.efeito('respiracao_audivel') + this.efeito('respiracao_pesada') * 0.6;
    const folego = Math.sin(r * (1.5 + curta * 2.6)) * (0.008 + curta * 0.028);
    const rigido = this.efeito('postura_rigida');
    const encolhe = this.efeito('encolher') * 0.12 + this.efeito('recuo_do_corpo') * 0.1;
    const lento = this.efeito('passos_lentos');
    const curva = this.m.jeito.curvatura;
    // Contra o vento forte, o corpo se inclina um nada para a frente.
    const resiste = Math.max(0, vento - 2) * 0.012;
    this.girar('spine_01', lento * 0.07 - this.efeito('recuo_do_corpo') * 0.1 + curva * 0.4 + resiste, 0);
    this.girar('spine_03', -folego + curva * 0.6 + encolhe - rigido * 0.05, 0);
    this.girar('clavicle_l', 0, 0, folego * 0.8 + encolhe * 0.5 + rigido * 0.05);
    this.girar('clavicle_r', 0, 0, -folego * 0.8 - encolhe * 0.5 - rigido * 0.05);
    this.girar('neck_01', encolhe * 0.6 + lento * 0.08 - curva * 0.55, 0);
    const noColo = this.assento * this.m.jeito.maos_no_colo * (1 - this.pesoAlto);
    if (noColo > 0.001)
      for (const o of ['lowerarm_l', 'lowerarm_r']) this.girar(o, -noColo / RECUO_AO_SENTAR, 0);
    const tremor = this.efeito('tremor_nas_maos');
    if (tremor) {
      this.girar('hand_l', Math.sin(r * 31) * 0.07 * tremor, 0, Math.sin(r * 37) * 0.06 * tremor);
      this.girar('hand_r', Math.sin(r * 34 + 1) * 0.07 * tremor, 0, Math.sin(r * 29) * 0.06 * tremor);
    }
    if (this.efeito('estremecimento') && r > this.tremeEm && !this.gesto && !this.rota) {
      this.tremeEm = r + 7;
      this.atuarSozinho('estremecer');
    }
    this.mirar(dt);
  }

  /** Reflexo do corpo que ninguém pediu: toca e some. */
  private atuarSozinho(id: string): void {
    const animacao = this.animacao(id);
    this.gesto = { animacao };
    this.doAlto.tocar(animacao, this.pesoAlto < 0.02);
    this.reflexo = { animacao, ate: this.relogio + animacao.dura * 0.9 };
  }

  /** Olhos chegam primeiro, a cabeça acompanha, o tronco ajuda. */
  private mirar(dt: number): void {
    let [giro, inclina] = [0, 0];
    if (this.alvo && !this.rota) {
      const olhos = this.osso('head').localToWorld(this.olhos0.clone());
      const [dx, dy, dz] = [this.alvo.x - olhos.x, this.alvo.y - olhos.y, this.alvo.z - olhos.z];
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        giro = Math.max(-1.45, Math.min(1.45, voltaCurta(this.rotacao, Math.atan2(dx, dz))));
        inclina = Math.max(-0.6, Math.min(0.7, -Math.atan2(dy, d)));
      }
    }
    const m = this.mira as [number, number, number, number];
    const cabeca = Math.min(1, dt * 4.5);
    const alvoDaCabeca = [giro * 0.82, inclina * 0.72] as const;
    m[0] += (alvoDaCabeca[0] - m[0]) * cabeca;
    m[1] += (alvoDaCabeca[1] - m[1]) * cabeca;
    const olho = Math.min(1, dt * 16);
    m[2] += (Math.max(-0.42, Math.min(0.42, giro - m[0])) - m[2]) * olho;
    m[3] += (Math.max(-0.3, Math.min(0.3, inclina - m[1])) - m[3]) * olho;
    this.girar('spine_03', 0, m[0] * 0.16);
    this.girar('neck_01', m[1] * 0.4, m[0] * 0.36);
    this.girar('head', m[1] * 0.6, m[0] * 0.48);
  }

  private animarRosto(dt: number): void {
    const malha = this.rosto;
    const dic = malha?.morphTargetDictionary;
    const pesos = malha?.morphTargetInfluences;
    if (!malha || !dic || !pesos) return;
    this.falando += (this.falandoAlvo - this.falando) * Math.min(1, dt * 14);
    const r = this.relogio;
    const fala = silabas(r + this.semente);
    const engole = this.efeito('engolir_em_seco') * (r % 5 < 0.35 ? 0.7 : 0);
    const marejado = this.efeito('bordas_borradas');
    const [, , ox, oy] = this.mira as [number, number, number, number];
    // Os olhos nunca param de todo: pequenos saltos mantêm a pessoa viva.
    const salto = Math.sin(Math.floor(r * 1.7 + this.semente) * 12.9898) * 0.09;
    const extra: Cara = {
      piscar: Math.max(piscada(r, this.semente), marejado * 0.18),
      boca_aberta: fala.aberta * this.falando,
      bico: fala.bico * this.falando,
      sorriso: fala.sorriso * this.falando,
      labios_apertados: engole + this.efeito('postura_rigida') * 0.3,
      sobrancelha_triste: marejado * 0.25,
      sobrancelha_sobe: this.falando * Math.max(0, Math.sin(r * 1.1)) * 0.16,
      olhar_esquerda: Math.max(0, ox) / 0.42 + Math.max(0, salto),
      olhar_direita: Math.max(0, -ox) / 0.42 + Math.max(0, -salto),
      olhar_cima: Math.max(0, -oy) / 0.3,
      olhar_baixo: Math.max(0, oy) / 0.3,
    };
    const t = Math.min(1, dt * 5);
    FORMAS.forEach((f: Forma, i) => {
      const alvo = this.caraAlvo[f] ?? 0;
      this.cara[i]! += (alvo - this.cara[i]!) * t;
      const k = dic[f];
      if (k !== undefined) pesos[k] = Math.min(1, this.cara[i]! + (extra[f] ?? 0));
    });
    const calor = this.efeito('rubor') * 0.9;
    for (const u of this.rubor) u.value += (calor - u.value) * t;
  }
}
