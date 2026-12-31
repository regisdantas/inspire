import type { EfeitoCorpo, Expressao, Vetor3 } from '@inspire/contratos';
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { fundirPorJunta } from './fundir.ts';
import { voltaCurta } from './geometria.ts';
import {
  amostrar,
  clipeDe,
  JUNTAS,
  passada,
  POSTURAS,
  type Clipe,
  type Junta,
  type Pose,
} from './gestos.ts';
import { tinta } from './materiais.ts';
import type { Corpo } from './planos.ts';

/** O que o palco pede a quem atua, seja feito de formas simples ou da arte final. */
export interface Ator {
  readonly id: string;
  readonly raiz: Object3D;
  readonly andando: boolean;
  corpo(): Corpo;
  colocar(posicao: Vetor3, rotacao: number, postura: string): void;
  /** Vai a pé pelos pontos dados. Termina ao chegar e se virar. */
  ir(caminho: Vetor3[], rotacaoFinal: number, correndo: boolean): Promise<void>;
  virar(rotacao: number): void;
  posar(postura: string): void;
  atuar(animacao: string | null): Clipe | null;
  parar(): void;
  olhar(alvo: Vetor3 | null): void;
  expressar(e: Expressao): void;
  /** Boca só mexe na fala; no pensamento fica parada. */
  falar(sim: boolean): void;
  sentir(efeitos: readonly EfeitoCorpo[]): void;
  mao(objeto: string): Object3D;
  atualizar(dt: number, vento: number): void;
}

export interface Visual {
  altura: number;
  pele: string;
  cabelo: string;
  cabeloLongo: boolean;
  preso: boolean;
  barba: string | null;
  tronco: string;
  mangas: string;
  avental: string | null;
  saia: string | null;
  pernas: string;
  sapato: string;
  largura: number;
  curvatura: number;
}

/** Quem é quem, por id de modelo. Um personagem novo é uma linha nova. */
const VISUAIS: Record<string, Visual> = {
  'personagens/helena': {
    altura: 1.68,
    pele: '#c08e6e',
    cabelo: '#2b1f1c',
    cabeloLongo: false,
    preso: true,
    barba: null,
    tronco: '#2f3a4a',
    mangas: '#2f3a4a',
    avental: null,
    saia: '#2f3a4a',
    pernas: '#23262d',
    sapato: '#5a2f28',
    largura: 1,
    curvatura: 0,
  },
  'personagens/iara': {
    altura: 1.63,
    pele: '#b98263',
    cabelo: '#3a241b',
    cabeloLongo: true,
    preso: false,
    barba: null,
    tronco: '#d7d2c0',
    mangas: '#b98263',
    avental: '#a8573f',
    saia: null,
    pernas: '#3f566b',
    sapato: '#6f5a48',
    largura: 0.97,
    curvatura: 0.03,
  },
  'personagens/tome': {
    altura: 1.74,
    pele: '#a2714f',
    cabelo: '#d9d5cb',
    cabeloLongo: false,
    preso: false,
    barba: '#e2ded3',
    tronco: '#c9a23c',
    mangas: '#c9a23c',
    avental: null,
    saia: null,
    pernas: '#4a4b45',
    sapato: '#2c332e',
    largura: 1.16,
    curvatura: 0.12,
  },
};
const PADRAO: Visual = {
  ...VISUAIS['personagens/helena']!,
  tronco: '#6a6f6b',
  mangas: '#6a6f6b',
  saia: null,
};

interface Rosto {
  sobrancelha: [altura: number, inclinacao: number];
  abertura: number;
  boca: [curva: number, abertura: number];
}
const ROSTOS: Record<Expressao, Rosto> = {
  neutra: { sobrancelha: [0, 0], abertura: 1, boca: [0, 0] },
  atenta: { sobrancelha: [0.004, 0.04], abertura: 1.1, boca: [0, 0] },
  tensa: { sobrancelha: [-0.005, -0.22], abertura: 0.85, boca: [-0.25, 0] },
  triste: { sobrancelha: [0.003, 0.34], abertura: 0.72, boca: [-0.6, 0] },
  terna: { sobrancelha: [0.003, 0.14], abertura: 0.85, boca: [0.45, 0] },
  assustada: { sobrancelha: [0.011, 0.3], abertura: 1.35, boca: [-0.3, 0.35] },
  dura: { sobrancelha: [-0.008, -0.38], abertura: 0.72, boca: [-0.4, 0] },
  sorriso: { sobrancelha: [0.004, 0.08], abertura: 0.85, boca: [0.85, 0.1] },
  surpresa: { sobrancelha: [0.013, 0.12], abertura: 1.35, boca: [0, 0.45] },
  dor: { sobrancelha: [-0.004, 0.42], abertura: 0.42, boca: [-0.7, 0.3] },
  cansada: { sobrancelha: [-0.002, 0.18], abertura: 0.58, boca: [-0.25, 0] },
};

const ANDAR = 1.25;
const CORRER = 3.1;
const frente = (r: number) => new Vector3(Math.sin(r), 0, Math.cos(r));

/** Corpo articulado feito de formas simples, com as camadas base, gesto, olhar, expressão e tremor. */
export class AtorSimples implements Ator {
  readonly raiz = new Group();
  private readonly v: Visual;
  private readonly j = {} as Record<Junta, Object3D>;
  private readonly atual = {} as Record<Junta, [number, number, number]>;
  private desce = 0;
  private readonly medidas: { perna: number; canela: number; tronco: number; braco: number };
  private postura = 'em_pe';
  private clipe: Clipe | null = null;
  private tempo = 0;
  private relogio = Math.random() * 10;
  private rotacao = 0;
  private rotacaoAlvo = 0;
  private rota: { pontos: Vector3[]; correndo: boolean; final: number; fim: () => void } | null =
    null;
  private fase = 0;
  private alvo: Vector3 | null = null;
  private giroCabeca = [0, 0];
  private falando = false;
  private rosto: Rosto = { sobrancelha: [0, 0], abertura: 1, boca: [0, 0] };
  private rostoAlvo: Rosto = ROSTOS.neutra;
  private efeitos = new Map<string, number>();
  private readonly olhos: Object3D[] = [];
  private readonly pupilas: Object3D[] = [];
  private readonly sobrancelhas: Object3D[] = [];
  private readonly boca = new Group();
  private readonly soltos: Object3D[] = [];
  private pele!: Mesh['material'];
  private readonly ancoras = new Map<string, Object3D>();
  readonly id: string;

  constructor(id: string, modelo: string | null) {
    this.id = id;
    this.v = VISUAIS[modelo ?? ''] ?? PADRAO;
    const h = this.v.altura;
    this.medidas = { perna: h * 0.245, canela: h * 0.25, tronco: h * 0.29, braco: h * 0.165 };
    this.raiz.name = id;
    this.montar();
    fundirPorJunta(this.raiz);
    for (const k of JUNTAS) this.atual[k] = [0, 0, 0];
  }

  // ------------------------------------------------------------ corpo

  private peca(pai: Object3D, g: BufferGeometry, cor: string, material = 'tecido'): Mesh {
    const m = new Mesh(g, tinta(cor, { material, local: true }));
    m.castShadow = true;
    m.receiveShadow = true;
    pai.add(m);
    return m;
  }

  private junta(nome: Junta, pai: Object3D, x: number, y: number, z = 0): Object3D {
    const o = new Object3D();
    o.position.set(x, y, z);
    pai.add(o);
    this.j[nome] = o;
    return o;
  }

  private montar(): void {
    const { v, medidas: m } = this;
    const l = v.largura;
    const quadril = this.junta('quadril', this.raiz, 0, m.perna + m.canela + 0.07);
    const membro = (
      pai: Object3D,
      r: number,
      c: number,
      cor: string,
      material = 'tecido',
      r2 = r * 0.85,
    ) => {
      this.peca(pai, new CylinderGeometry(r, r2, c, 10).translate(0, -c / 2, 0), cor, material);
      this.peca(pai, new SphereGeometry(r, 10, 8), cor, material);
    };

    this.peca(quadril, new SphereGeometry(0.155 * l, 14, 10).scale(1, 0.75, 0.78), v.pernas);
    const tronco = this.junta('tronco', quadril, 0, 0.04);
    const peito = this.junta('peito', tronco, 0, m.tronco * 0.5);
    this.peca(
      tronco,
      new CapsuleGeometry(0.135 * l, m.tronco * 0.42, 6, 14)
        .scale(1.02, 1, 0.76)
        .translate(0, m.tronco * 0.28, 0),
      v.tronco,
    );
    this.peca(
      peito,
      new CapsuleGeometry(0.15 * l, m.tronco * 0.24, 6, 14)
        .scale(1.12, 1, 0.76)
        .translate(0, m.tronco * 0.24, 0),
      v.tronco,
    );
    if (v.saia) {
      this.peca(
        quadril,
        new CylinderGeometry(0.15 * l, 0.225 * l, 0.44, 16, 1, true)
          .scale(1, 1, 0.8)
          .translate(0, -0.14, 0),
        v.saia,
      );
      this.peca(
        peito,
        new TorusGeometry(0.075, 0.032, 8, 16).rotateX(1.45).translate(0, m.tronco * 0.47, 0.01),
        v.saia,
      );
    }
    if (v.avental) {
      this.peca(
        tronco,
        new BoxGeometry(0.24, 0.3, 0.02).translate(0, m.tronco * 0.42, 0.118),
        v.avental,
      );
      this.peca(
        quadril,
        new CylinderGeometry(0.17, 0.22, 0.48, 14, 1, true, -1.15, 2.3)
          .scale(1, 1, 0.85)
          .translate(0, -0.18, 0.012),
        v.avental,
      );
    }

    const pescoco = this.junta('pescoco', peito, 0, m.tronco * 0.5);
    this.pele = this.peca(
      pescoco,
      new CylinderGeometry(0.047, 0.055, 0.11, 10).translate(0, 0.04, 0),
      v.pele,
      'pele',
    ).material;
    const cabeca = this.junta('cabeca', pescoco, 0, 0.09);
    this.montarCabeca(cabeca);

    for (const lado of ['e', 'd'] as const) {
      const s = lado === 'e' ? 1 : -1;
      const ombro = this.junta(`ombro_${lado}`, peito, s * 0.185 * l, m.tronco * 0.4);
      membro(ombro, 0.052 * l, m.braco, v.tronco);
      const cotovelo = this.junta(`cotovelo_${lado}`, ombro, 0, -m.braco);
      membro(
        cotovelo,
        0.043 * l,
        m.braco * 0.92,
        v.mangas,
        v.mangas === v.pele ? 'pele' : 'tecido',
        0.032 * l,
      );
      const mao = this.junta(`mao_${lado}`, cotovelo, 0, -m.braco * 0.95);
      this.peca(
        mao,
        new CapsuleGeometry(0.03, 0.06, 4, 8).scale(1.1, 1, 0.6).translate(0, -0.05, 0),
        v.pele,
        'pele',
      );
      this.peca(
        mao,
        new CapsuleGeometry(0.011, 0.03, 3, 6)
          .rotateZ(s * -0.5)
          .translate(-s * 0.032, -0.03, 0.012),
        v.pele,
        'pele',
      );

      const coxa = this.junta(`coxa_${lado}`, quadril, s * 0.088 * l, -0.02);
      membro(coxa, 0.078 * l, m.perna, v.pernas);
      const joelho = this.junta(`joelho_${lado}`, coxa, 0, -m.perna);
      membro(joelho, 0.058 * l, m.canela, v.pernas, 'tecido', 0.042 * l);
      const pe = this.junta(`pe_${lado}`, joelho, 0, -m.canela);
      this.peca(
        pe,
        new CapsuleGeometry(0.043, 0.14, 4, 10)
          .rotateX(Math.PI / 2)
          .scale(1, 0.75, 1)
          .translate(0, -0.03, 0.055),
        v.sapato,
      );
    }
  }

  private montarCabeca(cabeca: Object3D): void {
    const { v } = this;
    this.peca(
      cabeca,
      new SphereGeometry(0.105, 22, 18).scale(0.88, 1.12, 0.98).translate(0, 0.1, 0.005),
      v.pele,
      'pele',
    );
    this.peca(
      cabeca,
      new SphereGeometry(0.062, 14, 10).scale(1, 0.72, 0.9).translate(0, 0.022, 0.04),
      v.pele,
      'pele',
    );
    this.peca(
      cabeca,
      new SphereGeometry(0.0165, 8, 8).scale(0.8, 1.25, 1).translate(0, 0.082, 0.108),
      v.pele,
      'pele',
    );
    for (const s of [1, -1]) {
      this.peca(
        cabeca,
        new SphereGeometry(0.018, 8, 8).scale(0.5, 1.2, 0.9).translate(s * 0.092, 0.095, 0),
        v.pele,
        'pele',
      );
      const olho = new Group();
      olho.position.set(s * 0.036, 0.108, 0.088);
      this.peca(
        olho,
        new SphereGeometry(0.0165, 12, 10).scale(1.15, 0.85, 0.7),
        '#e9e4d8',
        'liso',
      ).castShadow = false;
      const pupila = this.peca(
        olho,
        new SphereGeometry(0.0082, 10, 8).scale(1, 1, 0.5).translate(0, 0, 0.0105),
        '#241a16',
        'liso',
      );
      pupila.castShadow = false;
      cabeca.add(olho);
      this.olhos.push(olho);
      this.pupilas.push(pupila);
      const sobrancelha = new Group();
      sobrancelha.position.set(s * 0.037, 0.135, 0.097);
      sobrancelha.userData.lado = s;
      this.peca(
        sobrancelha,
        new CapsuleGeometry(0.0042, 0.027, 3, 6).rotateZ(Math.PI / 2),
        v.barba ?? v.cabelo,
        'liso',
      ).castShadow = false;
      cabeca.add(sobrancelha);
      this.sobrancelhas.push(sobrancelha);
    }
    this.boca.position.set(0, 0.038, 0.099);
    const labio = this.peca(
      this.boca,
      new TorusGeometry(0.02, 0.0042, 6, 14, Math.PI).rotateZ(Math.PI),
      '#8c4f46',
      'liso',
    );
    labio.name = 'labio';
    const abertura = this.peca(
      this.boca,
      new SphereGeometry(0.014, 10, 8).scale(1.2, 1, 0.35),
      '#3a1a18',
      'liso',
    );
    abertura.name = 'abertura';
    labio.castShadow = abertura.castShadow = false;
    cabeca.add(this.boca);

    // Cabelo: calota puxada para trás; coque, comprido ou ralo.
    this.peca(
      cabeca,
      new SphereGeometry(0.113, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)
        .scale(0.93, 1.1, 1.02)
        .rotateX(-0.42)
        .translate(0, 0.108, -0.012),
      v.cabelo,
    );
    if (v.preso)
      this.peca(cabeca, new SphereGeometry(0.05, 12, 10).translate(0, 0.14, -0.118), v.cabelo);
    if (v.cabeloLongo) {
      const mecha = new Group();
      mecha.position.set(0, 0.12, -0.075);
      this.peca(
        mecha,
        new CapsuleGeometry(0.062, 0.22, 6, 12).scale(1.35, 1, 0.55).translate(0, -0.14, 0),
        v.cabelo,
      );
      cabeca.add(mecha);
      this.soltos.push(mecha);
    }
    if (v.barba) {
      this.peca(
        cabeca,
        new SphereGeometry(0.074, 16, 12, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58)
          .scale(1.08, 1.25, 1)
          .translate(0, 0.045, 0.028),
        v.barba,
      );
      this.peca(
        cabeca,
        new CapsuleGeometry(0.0095, 0.046, 4, 8).rotateZ(Math.PI / 2).translate(0, 0.058, 0.108),
        v.barba,
      );
    }
  }

  // ------------------------------------------------------------ direção

  get andando(): boolean {
    return this.rota !== null;
  }

  corpo(): Corpo {
    this.raiz.updateWorldMatrix(true, true);
    const em = (o: Object3D, x = 0, y = 0, z = 0): Vetor3 =>
      o.localToWorld(new Vector3(x, y, z)).toArray();
    const [a, b] = [em(this.j.mao_e, 0, -0.05), em(this.j.mao_d, 0, -0.05)];
    return {
      id: this.id,
      olhos: em(this.j.cabeca, 0, 0.108, 0.06),
      peito: em(this.j.peito, 0, this.medidas.tronco * 0.25, 0),
      maos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      pes: this.raiz.position.toArray(),
      rotacao: this.rotacao,
    };
  }

  colocar(posicao: Vetor3, rotacao: number, postura: string): void {
    this.rota?.fim();
    this.rota = null;
    this.raiz.position.set(...posicao);
    this.rotacao = this.rotacaoAlvo = this.raiz.rotation.y = rotacao;
    this.postura = postura;
    this.clipe = null;
    this.aplicar(1);
  }

  ir(caminho: Vetor3[], rotacaoFinal: number, correndo: boolean): Promise<void> {
    this.rota?.fim();
    this.postura = 'em_pe';
    this.clipe = null;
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
    this.postura = POSTURAS[postura] ? postura : 'em_pe';
  }

  atuar(animacao: string | null): Clipe | null {
    const c = clipeDe(animacao);
    if (c === this.clipe && c?.repete) return c;
    this.clipe = c;
    this.tempo = 0;
    if (c?.postura) this.posar(c.postura);
    return c;
  }

  parar(): void {
    this.clipe = null;
  }

  olhar(alvo: Vetor3 | null): void {
    this.alvo = alvo ? new Vector3(...alvo) : null;
  }

  expressar(e: Expressao): void {
    this.rostoAlvo = ROSTOS[e];
  }

  falar(sim: boolean): void {
    this.falando = sim;
  }

  sentir(efeitos: readonly EfeitoCorpo[]): void {
    this.efeitos = new Map(efeitos.map((e) => [e.efeito, e.intensidade / 5]));
    const rubor = Math.max(this.efeitos.get('rubor') ?? 0, 0);
    const m = this.pele as Material & { color: Color };
    m.color.set(this.v.pele).lerp(new Color('#c8503c'), rubor * 0.3);
  }

  mao(objeto: string): Object3D {
    let a = this.ancoras.get(objeto);
    if (!a) {
      a = new Object3D();
      this.ancoras.set(objeto, a);
    }
    // Corda vai no ombro; lampião pende da mão esquerda; o resto, na direita.
    if (/corda/.test(objeto)) {
      a.position.set(0.12, this.medidas.tronco * 0.3, 0);
      a.rotation.set(0, 0, 1.25);
      this.j.peito.add(a);
    } else if (/lampiao/.test(objeto)) {
      a.position.set(0, -0.12, 0.02);
      this.j.mao_e.add(a);
    } else {
      a.position.set(0, -0.09, 0.03);
      a.rotation.set(-1.2, 0, 0);
      this.j.mao_d.add(a);
    }
    return a;
  }

  // ------------------------------------------------------------ quadro a quadro

  private efeito(nome: string): number {
    return this.efeitos.get(nome) ?? 0;
  }

  atualizar(dt: number, vento: number): void {
    this.relogio += dt;
    this.tempo += dt;
    this.caminhar(dt);
    this.rotacao += voltaCurta(this.rotacao, this.rotacaoAlvo) * Math.min(1, dt * 7);
    this.raiz.rotation.y = this.rotacao;
    this.aplicar(Math.min(1, dt * 9));
    this.animarRosto(dt);
    for (const s of this.soltos) {
      s.rotation.x = -0.1 - vento * 0.05 + Math.sin(this.relogio * (1.5 + vento)) * 0.03 * vento;
      s.rotation.z = Math.sin(this.relogio * 1.3) * 0.03 * vento;
    }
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
        this.fase += passo * (r.correndo ? 3.1 : 4.6);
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

  private pose(): Pose {
    const base = POSTURAS[this.postura] ?? POSTURAS.em_pe!;
    if (this.rota) return { ...base, ...passada(this.fase, 1, this.rota.correndo) };
    if (!this.clipe) return base;
    return amostrar(this.clipe, this.tempo, base);
  }

  private aplicar(t: number): void {
    const pose = this.pose();
    const r = this.relogio;
    const curta = this.efeito('respiracao_audivel') + this.efeito('respiracao_pesada') * 0.6;
    const folego = Math.sin(r * (1.5 + curta * 2.6)) * (0.012 + curta * 0.03);
    const rigido = this.efeito('postura_rigida');
    const tremor = this.efeito('tremor_nas_maos');
    const encolhe = this.efeito('encolher') * 0.12 + this.efeito('recuo_do_corpo') * 0.1;
    const estremece =
      this.efeito('estremecimento') * (Math.sin(r * 0.9) > 0.93 ? Math.sin(r * 55) * 0.035 : 0);
    const extra: Pose = {
      tronco: [
        folego * 0.4 + this.efeito('passos_lentos') * 0.09 - this.efeito('recuo_do_corpo') * 0.12,
        estremece,
        0,
      ],
      peito: [-folego + this.v.curvatura + encolhe - rigido * 0.05, 0, 0],
      pescoco: [encolhe * 0.8 + this.efeito('passos_lentos') * 0.08, 0, 0],
      ombro_e: [0, 0, rigido * 0.06 - encolhe * 0.2],
      ombro_d: [0, 0, -rigido * 0.06 + encolhe * 0.2],
      mao_e: [Math.sin(r * 31) * 0.09 * tremor, 0, Math.sin(r * 37) * 0.07 * tremor],
      mao_d: [Math.sin(r * 34 + 1) * 0.09 * tremor, 0, Math.sin(r * 29) * 0.07 * tremor],
    };
    this.desce += ((pose.desce ?? 0) - this.desce) * t;
    this.j.quadril.position.y = this.medidas.perna + this.medidas.canela + 0.07 - this.desce;
    const [giro, inclina] = this.miraDaCabeca(t);
    for (const k of JUNTAS) {
      const alvo = pose[k] ?? [0, 0, 0];
      const a = this.atual[k];
      for (let i = 0; i < 3; i++) a[i] = a[i]! + (alvo[i]! - a[i]!) * t;
      const e = extra[k];
      this.j[k].rotation.set(a[0] + (e?.[0] ?? 0), a[1] + (e?.[1] ?? 0), a[2] + (e?.[2] ?? 0));
    }
    // Olhar: o tronco ajuda um pouco, a cabeça faz o resto.
    this.j.peito.rotation.y += giro * 0.18;
    this.j.pescoco.rotation.y += giro * 0.32;
    this.j.cabeca.rotation.y += giro * 0.5;
    this.j.cabeca.rotation.x += inclina;
  }

  private miraDaCabeca(t: number): [number, number] {
    let [giro, inclina] = [0, 0];
    if (this.alvo) {
      const p = this.raiz.position;
      const alturaDosOlhos = p.y + this.v.altura * 0.93 - this.desce;
      const [dx, dz] = [this.alvo.x - p.x, this.alvo.z - p.z];
      const d = Math.hypot(dx, dz);
      if (d > 0.15) {
        giro = Math.max(-1.25, Math.min(1.25, voltaCurta(this.rotacao, Math.atan2(dx, dz))));
        inclina = Math.max(-0.55, Math.min(0.6, Math.atan2(alturaDosOlhos - this.alvo.y, d)));
      }
    }
    const g = this.giroCabeca;
    g[0]! += (giro - g[0]!) * t * 0.6;
    g[1]! += (inclina - g[1]!) * t * 0.6;
    return [g[0]!, g[1]! * 0.7];
  }

  private animarRosto(dt: number): void {
    const t = Math.min(1, dt * 6);
    const [a, b] = [this.rosto, this.rostoAlvo];
    a.abertura += (b.abertura - a.abertura) * t;
    for (const i of [0, 1] as const) {
      a.sobrancelha[i] += (b.sobrancelha[i] - a.sobrancelha[i]) * t;
      a.boca[i] += (b.boca[i] - a.boca[i]) * t;
    }
    const r = this.relogio;
    const piscada = r % 4.3 < 0.13 ? 0.08 : 1;
    const marejado = 1 - this.efeito('bordas_borradas') * 0.18;
    for (const o of this.olhos) o.scale.y = a.abertura * piscada * marejado;
    for (const p of this.pupilas) p.position.x = this.giroCabeca[0]! * 0.005;
    for (const s of this.sobrancelhas) {
      s.position.y = 0.135 + a.sobrancelha[0];
      s.rotation.z = -(s.userData.lado as number) * a.sobrancelha[1];
    }
    // Sem o áudio à mão, a boca segue um ritmo de sílabas aproximado.
    const fala = this.falando ? Math.max(0, Math.sin(r * 17) * 0.5 + Math.sin(r * 11.3) * 0.5) : 0;
    const engole = this.efeito('engolir_em_seco') * (r % 5 < 0.25 ? 0.4 : 0);
    const labio = this.boca.getObjectByName('labio')!;
    labio.scale.set(1.15 - fala * 0.25, a.boca[0] === 0 ? 0.06 : a.boca[0], 1);
    labio.position.y = a.boca[0] * 0.012;
    const abre = Math.max(a.boca[1], fala * 0.85) - engole;
    const vao = this.boca.getObjectByName('abertura')!;
    vao.visible = abre > 0.05;
    vao.scale.set(1, Math.max(0.05, abre), 1);
  }

  /** Um passo à frente do corpo: usado para sair de cena. */
  adiante(metros: number): Vetor3 {
    return this.raiz.position.clone().addScaledVector(frente(this.rotacao), metros).toArray();
  }
}
