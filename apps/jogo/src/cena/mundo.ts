import type { AlvoOlhar, Ambiente, Atuacao, Cenario, Posicao, Vetor3 } from '@inspire/contratos';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PointLight,
  Scene,
  SpotLight,
  Vector3,
} from 'three';
import type { Arredores } from '../arte/natureza.ts';
import type { Mudanca } from '../som/receitas.ts';
import { tempo, vento } from '../arte/tinta-da-arte.ts';
import { AtorSimples, type Ator } from './ator.ts';
import { caminhar } from './caminho.ts';
import { construirConjunto } from './cenarios.ts';
import { Clima, forcaDaLuz } from './clima.ts';
import { Mar } from './mar.ts';
import { tinta } from './materiais.ts';
import { Objetos, type FabricaDeModelos } from './objetos.ts';
import type { Corpo, Set as Cena, Volume } from './planos.ts';
import {
  colisoesDe,
  folhaFechada,
  plantaDe,
  tapamDe,
  type Caixa,
  type LuzFixa,
  type Peca,
  type Planta,
} from './planta.ts';
import { vagaAoLado } from './vagas.ts';
import { altura, criarTerreno } from './terreno.ts';

type Lugar = Cenario['lugares'][number];

const PASSADA_M = 0.68;

/** Quem constrói atores e modelos. A arte final troca a fábrica, não o mundo. */
export interface Fabrica {
  ator(id: string, modelo: string | null): Ator;
  modelo: FabricaDeModelos;
  conjunto(planta: Planta, id: string): Object3D;
  /** Folha de porta com a dobradiça na origem, voltada para +X. */
  porta(id: string): Object3D | null;
  arredores(): Arredores | null;
}
export const FORMAS_SIMPLES: Fabrica = {
  ator: (id, modelo) => new AtorSimples(id, modelo),
  modelo: () => null,
  conjunto: construirConjunto,
  porta: () => null,
  arredores: () => null,
};

/** Luz própria de um objeto aceso, por modelo. */
const LUZ_DE_OBJETO: Record<
  string,
  { cor: string; intensidade: number; alcance: number; sobe: number }
> = {
  'objetos/vela': { cor: '#ffc48a', intensidade: 5.2, alcance: 8, sobe: 0.3 },
  'objetos/lampiao': { cor: '#ffc48a', intensidade: 5, alcance: 8, sobe: 0 },
  'objetos/lente': { cor: '#ffdc9a', intensidade: 9, alcance: 12, sobe: 1.35 },
  'objetos/holofote': { cor: '#fff0cf', intensidade: 7, alcance: 14, sobe: 1.5 },
  'objetos/radio': { cor: '#ffa04a', intensidade: 1, alcance: 2.5, sobe: 0.3 },
  'objetos/celular': { cor: '#bcd6ea', intensidade: 0.8, alcance: 1.6, sobe: 0.1 },
};
interface Porta {
  conjunto: string;
  folha: Caixa;
  eixo: Object3D;
  vao: Vector3;
  abre: number;
}
function folhaSimples(p: Extract<Peca, { forma: 'porta' }>): Object3D {
  const folha = new Mesh(
    new BoxGeometry(p.largura - 0.02, p.altura, 0.05).translate(p.largura / 2, p.altura / 2, 0),
    tinta(p.cor, { material: p.material, local: true }),
  );
  folha.castShadow = folha.receiveShadow = true;
  return folha;
}
/** Daqui para mais, a folha já deixa ver do outro lado. */
const ENTREABERTA = 0.35;
const PONTUAIS = 5;
/** Mais suave que a física, para o canto da sala não sumir. */
const QUEDA_DA_LUZ = 1;
const graus = (g: number) => (g * Math.PI) / 180;

/** Cenário, elenco, objetos e luzes de um mapa inteiro. Não sabe o que é uma batida. */
export class Mundo {
  readonly cena = new Scene();
  readonly mar = new Mar();
  readonly clima: Clima;
  readonly objetos: Objetos;
  readonly atores = new Map<string, Ator>();
  readonly cenario: Cenario;
  private readonly planta: Planta;
  private readonly fabrica: Fabrica;
  private readonly lugares: Map<string, Lugar>;
  private readonly colisoes = new Map<string, Caixa[]>();
  private readonly tapam = new Map<string, Caixa[]>();
  private readonly emCena = new Map<string, Posicao>();
  /** Onde cada um fica de fato: o ponto do mapa ou um passo ao lado dele. */
  private readonly vagas = new Map<string, Vetor3>();
  private lugar!: Lugar;
  private ambiente: Ambiente | null = null;
  private readonly pontuais = Array.from(
    { length: PONTUAIS },
    () => new PointLight('#fff', 0, 6, QUEDA_DA_LUZ),
  );
  private readonly principal = new SpotLight('#fff', 0, 14, 1.25, 0.7, QUEDA_DA_LUZ);
  private readonly portas: Porta[];
  private readonly arredores: Arredores | null;
  /** Miolo de cada conjunto: só existe para quem está nele. */
  private readonly miolos = new Map<string, Object3D>();
  private readonly telhados = new Map<string, Object3D>();
  private readonly flutuam: Object3D[] = [];
  private readonly facho = new Group();
  private farol: 'apagado' | 'aceso' | 'sinal' = 'apagado';
  private relogio = 0;
  private olhar: Vetor3 | null = null;
  private readonly acesos = new Set<string>();
  private readonly estados = new Map<string, string>();
  /** Onde cada um pisou por último, para contar passos. */
  private readonly pegadas = new Map<string, Vector3>();
  aoPisar: (naTerra: boolean, forca: number) => void = () => undefined;
  parceiro: string | null = null;

  constructor(cenario: Cenario, fabrica: Fabrica = FORMAS_SIMPLES) {
    this.cenario = cenario;
    this.fabrica = fabrica;
    this.planta = plantaDe(cenario.mapa);
    this.lugares = new Map(cenario.lugares.map((l) => [l.id, l]));
    this.clima = new Clima(this.cena, this.mar);
    this.objetos = new Objetos(cenario, fabrica.modelo);
    for (const id of Object.keys(this.planta.conjuntos)) {
      const conjunto = fabrica.conjunto(this.planta, id);
      this.cena.add(conjunto);
      const miolo = conjunto.getObjectByName('miolo');
      if (miolo) this.miolos.set(id, miolo);
      conjunto.traverse((o) => {
        if (o.name === 'telhado') this.telhados.set(id, o);
        if (o.name.startsWith('flutua_')) this.flutuam.push(o);
      });
      this.colisoes.set(id, colisoesDe(this.planta, id));
      this.tapam.set(id, tapamDe(this.planta, id));
    }
    this.cena.add(
      criarTerreno(),
      this.mar.malha,
      this.objetos.raiz,
      ...this.pontuais,
      this.principal,
      this.principal.target,
    );
    this.principal.castShadow = true;
    this.principal.shadow.mapSize.set(1024, 1024);
    this.principal.shadow.bias = -0.003;
    this.principal.shadow.normalBias = 0.05;
    this.principal.shadow.radius = 3;
    this.principal.shadow.camera.near = 0.3;
    this.arredores = fabrica.arredores();
    if (this.arredores) this.cena.add(this.arredores.raiz);
    this.portas = this.criarPortas();
    this.criarFacho();
    this.irPara(cenario.lugares[0]!.id);
  }

  /** Placa fraca: sem capim, sem sombra das lâmpadas e com a do sol mais grossa. */
  aliviar(leve: boolean): void {
    this.principal.castShadow = !leve;
    this.clima.engrossarSombra(leve);
    this.arredores?.raiz.traverse((o) => {
      if (o.name.startsWith('capim')) o.visible = !leve;
    });
  }

  // ------------------------------------------------------------ lugares

  get lugarAtual(): Lugar {
    return this.lugar;
  }

  lugarDe(id: string): Lugar {
    const l = this.lugares.get(id);
    if (!l) throw new Error(`Lugar ${id} não existe no cenário`);
    return l;
  }

  ponto(p: Posicao): { posicao: Vetor3; rotacao: number } {
    const l = this.lugarDe(p.lugar);
    const achado = l.pontos.find((x) => x.id === p.ponto) ?? l.pontos[0]!;
    return { posicao: achado.posicao, rotacao: graus(achado.rotacao) };
  }

  /** O ponto do mapa, reservado para alguém. Se já há gente nele, um passo ao lado. */
  vaga(p: Posicao, quem: string): { posicao: Vetor3; rotacao: number; aoLado: boolean } {
    const { posicao, rotacao } = this.ponto(p);
    const { conjunto, limites } = this.lugarDe(p.lugar);
    this.vagas.delete(quem);
    const gente = [...this.vagas.values()].filter((v) => Math.abs(v[1] - posicao[1]) < 1);
    const obstaculos = this.colisoes.get(conjunto) ?? [];
    const livre = vagaAoLado(posicao, rotacao, gente, obstaculos, limites);
    this.vagas.set(quem, livre);
    return { posicao: livre, rotacao, aoLado: livre !== posicao };
  }

  /** Quem vai mudar de lugar não segura mais o ponto antigo. */
  soltarVaga(quem: string): void {
    this.vagas.delete(quem);
  }

  irPara(lugar: string): void {
    this.lugar = this.lugarDe(lugar);
    for (const [id, m] of this.miolos) m.visible = id === this.lugar.conjunto;
    const fechado = this.lugar.exposicao === 0;
    for (const [id, t] of this.telhados) t.visible = !fechado || id !== this.lugar.conjunto;
    this.clima.prenderSombra(fechado);
    this.arrumarLuzes(true);
    if (this.ambiente) this.definirAmbiente(this.ambiente, false);
  }

  definirAmbiente(a: Ambiente, imediato: boolean): void {
    this.ambiente = a;
    this.clima.definir(a, this.lugar.exposicao <= 1, this.abrigos(), imediato);
    this.acenderLampadas();
    this.arrumarLuzes(imediato);
  }

  /** Telhados: debaixo deles não chove. */
  private abrigos(): Caixa[] {
    return Object.values(this.planta.conjuntos).flatMap((pecas) =>
      pecas.flatMap((p): Caixa[] => {
        if ((p.forma === undefined || p.forma === 'caixa') && /^(teto|beiral)/.test(p.id))
          return [p];
        if (p.forma !== 'cone') return [];
        const [x, z] = p.centro;
        const r = p.raio * 0.86;
        return [{ min: [x - r, 0, z - r], max: [x + r, p.y[0], z + r] }];
      }),
    );
  }

  /** Mesmo conjunto e mesmo andar: dá para ir a pé sem cortar. */
  daParaIrAPe(de: Posicao, para: Posicao): boolean {
    const [a, b] = [this.lugarDe(de.lugar), this.lugarDe(para.lugar)];
    return (
      a.conjunto === b.conjunto &&
      Math.abs(this.ponto(de).posicao[1] - this.ponto(para).posicao[1]) < 0.5
    );
  }

  caminho(id: string, para: Vetor3): Vetor3[] {
    const de = this.atores.get(id)!.corpo().pes;
    const { conjunto } = this.lugar;
    const pisos = (this.planta.conjuntos[conjunto] ?? []).filter(
      (p): p is Extract<typeof p, Caixa> =>
        (p.forma === undefined || p.forma === 'caixa') &&
        Math.abs(p.max[1] - de[1]) < 0.3 &&
        (p.max[0] - p.min[0]) * (p.max[2] - p.min[2]) > 6,
    );
    const areas: Caixa[] = pisos.length
      ? pisos
      : [...this.lugares.values()]
          .filter((l) => l.conjunto === conjunto && Math.abs(l.limites.minimo[1] - de[1]) < 0.5)
          .map((l) => ({ min: l.limites.minimo, max: l.limites.maximo }));
    const pontos = caminhar(de, para, { areas, obstaculos: this.colisoes.get(conjunto) ?? [] });
    // A altura do piso acompanha o caminho: o pátio fica um degrau acima do píer.
    const n = pontos.length;
    return pontos.map((p, i): Vetor3 => [p[0], de[1] + ((para[1] - de[1]) * (i + 1)) / n, p[2]]);
  }

  // ------------------------------------------------------------ elenco

  ator(id: string): Ator | null {
    const pronto = this.atores.get(id);
    if (pronto) return pronto;
    const p = this.cenario.personagens.find((x) => x.id === id);
    if (!p?.modelo) return null;
    const novo = this.fabrica.ator(id, p.modelo);
    this.atores.set(id, novo);
    this.cena.add(novo.raiz);
    return novo;
  }

  posicaoDe(id: string): Posicao | undefined {
    return this.emCena.get(id);
  }

  registrar(id: string, p: Posicao): void {
    this.emCena.set(id, p);
  }

  colocar(a: Atuacao): void {
    const ator = this.ator(a.personagem);
    if (!ator) return;
    const { posicao, rotacao, aoLado } = this.vaga(a.posicao, a.personagem);
    // A cadeira já tem dono: quem chega depois fica de pé.
    const postura = aoLado && a.postura === 'sentada' ? 'em_pe' : a.postura;
    ator.colocar(posicao, rotacao + (postura === 'de_costas' ? Math.PI : 0), postura);
    ator.expressar(a.expressao);
    ator.raiz.visible = true;
    this.registrar(a.personagem, a.posicao);
  }

  retirar(id: string): void {
    this.emCena.delete(id);
    this.vagas.delete(id);
    const a = this.atores.get(id);
    if (a) a.raiz.visible = false;
  }

  presentes(): string[] {
    return [...this.emCena.keys()];
  }

  mudarObjeto(id: string, estado: string): Mudanca {
    const antes = this.aparencia(id, this.estados.get(id));
    const depois = this.aparencia(id, estado);
    this.estados.set(id, estado);
    this.objetos.mudar(id, estado, (quem, o) => this.ator(quem)?.mao(o) ?? null);
    const o = this.cenario.objetos.find((x) => x.id === id);
    if (o?.estados[estado]?.aceso) this.acesos.add(id);
    else this.acesos.delete(id);
    // Fonte de luz sem modelo próprio é o clarão do farol, visto de toda parte.
    if (o && o.modelo === null && Object.values(o.estados).some((e) => e.aceso)) {
      this.farol = !o.estados[estado]?.aceso ? 'apagado' : estado === 'sinal' ? 'sinal' : 'aceso';
      this.facho.position.set(...o.posicao);
    }
    this.arrumarLuzes(false);
    return {
      modelo: depois.modelo,
      virou: antes.modelo !== depois.modelo,
      acendeu: depois.aceso && !antes.aceso,
    };
  }

  private aparencia(id: string, estado: string | undefined) {
    const o = this.cenario.objetos.find((x) => x.id === id);
    const e = estado === undefined ? undefined : o?.estados[estado];
    return { modelo: e?.modelo ?? o?.modelo ?? null, aceso: e?.aceso ?? false };
  }

  volumeDoObjeto(id: string): Volume | null {
    const o = this.objetos.de(id);
    if (!o?.portador) return o?.volume ?? null;
    const maos = this.atores.get(o.portador)?.corpo().maos;
    return maos ? { centro: maos, raio: 0 } : null;
  }

  /** Ponto do mundo que alguém olha. */
  alvoDoOlhar(alvo: AlvoOlhar | null, quem: string): Vetor3 | null {
    if (!alvo) return null;
    const eu = this.atores.get(quem)?.corpo();
    switch (alvo.tipo) {
      case 'personagem':
        return alvo.id && alvo.id !== quem
          ? (this.atores.get(alvo.id)?.corpo().olhos ?? null)
          : null;
      case 'objeto':
        return alvo.id ? (this.volumeDoObjeto(alvo.id)?.centro ?? null) : null;
      case 'ponto': {
        const p = this.lugar.pontos.find((x) => x.id === alvo.id)?.posicao;
        return p ? [p[0], p[1] + 1.3, p[2]] : null;
      }
      case 'longe':
        return eu
          ? [
              eu.olhos[0] + Math.sin(eu.rotacao) * 20,
              eu.olhos[1] - 0.6,
              eu.olhos[2] + Math.cos(eu.rotacao) * 20,
            ]
          : null;
    }
  }

  fixarOlhar(p: Vetor3 | null): void {
    this.olhar = p;
  }

  /** O cômodo em que ela está de fato: a caminho de outro, a câmera ainda trabalha neste. */
  private comodo(): Lugar {
    const pes = this.atores.get(this.cenario.protagonista)?.corpo().pes;
    const contem = ({ limites: { minimo, maximo } }: Lugar) =>
      pes!.every((v, i) => v >= minimo[i]! - 0.3 && v <= maximo[i]! + 0.3);
    if (!pes || contem(this.lugar)) return this.lugar;
    const { conjunto } = this.lugar;
    return (
      [...this.lugares.values()].find((l) => l.conjunto === conjunto && contem(l)) ?? this.lugar
    );
  }

  /** O que a câmera precisa saber para enquadrar. */
  enquadravel(): Cena {
    const corpos = new Map<string, Corpo>();
    for (const [id, p] of this.emCena) {
      if (this.lugarDe(p.lugar).conjunto !== this.lugar.conjunto) continue;
      const a = this.atores.get(id);
      if (a?.raiz.visible) corpos.set(id, a.corpo());
    }
    const objetos = new Map<string, Volume>();
    const tapado: Caixa[] = [];
    for (const o of this.objetos.todos()) {
      if (o.tapa.length && this.lugarDe(o.lugar).conjunto === this.lugar.conjunto) {
        tapado.push(...o.tapa);
      }
      const v = this.volumeDoObjeto(o.id);
      if (v) objetos.set(o.id, v);
    }
    const portas = this.portas
      .filter(
        (p) => p.conjunto === this.lugar.conjunto && Math.abs(p.eixo.rotation.y) < ENTREABERTA,
      )
      .map((p) => p.folha);
    return {
      lugar: this.comodo(),
      corpos,
      objetos,
      protagonista: this.cenario.protagonista,
      parceiro: this.parceiro && corpos.has(this.parceiro) ? this.parceiro : null,
      colisoes: [
        ...(this.colisoes.get(this.lugar.conjunto) ?? []),
        ...(this.tapam.get(this.lugar.conjunto) ?? []),
        ...tapado,
        ...portas,
      ],
      olhar: this.olhar,
    };
  }

  // ------------------------------------------------------------ luz

  private get luzDoDia(): Ambiente['luz'] {
    return this.ambiente?.luz ?? 'tarde';
  }

  /** Lâmpadas do cenário: o bulbo claro acompanha a luz que ele dá. */
  private acenderLampadas(): void {
    this.arredores?.acender(this.luzDoDia);
    for (const l of this.planta.luzes) {
      const bulbo = this.cena.getObjectByName(`luz_${l.id}`);
      if (!(bulbo instanceof Mesh)) continue;
      const m = bulbo.material as { emissiveIntensity?: number };
      m.emissiveIntensity = l.acesa_em.includes(this.luzDoDia) ? 2.2 : 0;
    }
  }

  private luzesAcesas(): {
    posicao: Vector3;
    cor: string;
    intensidade: number;
    alcance: number;
    fixa: boolean;
  }[] {
    const luz = this.luzDoDia;
    const fixas = this.planta.luzes
      .filter((l: LuzFixa) => l.conjunto === this.lugar.conjunto && l.acesa_em.includes(luz))
      .map((l) => ({
        posicao: new Vector3(...l.posicao),
        cor: l.cor,
        intensidade: l.intensidade,
        alcance: l.alcance,
        fixa: true,
      }));
    const moveis = this.cenario.objetos.flatMap((o) => {
      const atual = this.objetos.de(o.id);
      const l = LUZ_DE_OBJETO[o.modelo ?? ''];
      if (!atual || !l || !this.acesos.has(o.id)) return [];
      const p = atual.raiz.getWorldPosition(new Vector3());
      return [
        {
          posicao: p.setY(p.y + l.sobe),
          cor: l.cor,
          intensidade: l.intensidade,
          alcance: l.alcance,
          fixa: false,
        },
      ];
    });
    return [...fixas, ...moveis];
  }

  /** Reparte as poucas luzes da placa entre as que mais importam para o lugar. */
  private arrumarLuzes(imediato: boolean): void {
    const { minimo, maximo } = this.lugar.limites;
    const centro = new Vector3(
      (minimo[0] + maximo[0]) / 2,
      minimo[1] + 1.5,
      (minimo[2] + maximo[2]) / 2,
    );
    const luzes = this.luzesAcesas().sort(
      (a, b) => a.posicao.distanceTo(centro) / a.alcance - b.posicao.distanceTo(centro) / b.alcance,
    );
    const maior = luzes.find((l) => l.fixa && l.posicao.distanceTo(centro) < l.alcance);
    const p = this.principal;
    p.userData.alvo = maior ? forcaDaLuz(maior.intensidade) * 3.1 : 0;
    p.shadow.autoUpdate = !!maior;
    if (maior) {
      p.color.set(maior.cor);
      p.position.copy(maior.posicao);
      p.distance = maior.alcance * 1.6;
      p.target.position.set(maior.posicao.x, minimo[1], maior.posicao.z + 0.01);
    }
    this.pontuais.forEach((luz, i) => {
      const l = luzes[i];
      luz.userData.alvo = l
        ? forcaDaLuz(l.intensidade) * (l === maior ? 0.32 : 0.59) * (l.fixa ? 1 : 1.3)
        : 0;
      if (!l) return;
      luz.color.set(l.cor);
      luz.position.copy(l.posicao);
      luz.distance = l.alcance * 1.5;
    });
    if (imediato) for (const l of [p, ...this.pontuais]) l.intensity = l.userData.alvo as number;
  }

  private criarPortas(): Porta[] {
    return Object.entries(this.planta.conjuntos).flatMap(([conjunto, pecas]) =>
      pecas.flatMap((p): Porta[] => {
        if (p.forma !== 'porta') return [];
        const eixo = new Object3D();
        eixo.position.set(...p.eixo);
        const folha = this.fabrica.porta(p.id) ?? folhaSimples(p);
        eixo.add(folha);
        this.cena.add(eixo);
        const vao = new Vector3(p.eixo[0] + p.largura / 2, p.eixo[1], p.eixo[2]);
        return [{ conjunto, folha: folhaFechada(p), eixo, vao, abre: graus(p.abre) }];
      }),
    );
  }

  private criarFacho(): void {
    const g = new ConeGeometry(7, 90, 24, 6, true).translate(0, -45, 0).rotateX(-Math.PI / 2);
    // Some com a distância: a soma de luz usa a cor, então apagar é escurecer o fim do cone.
    const y = g.getAttribute('position');
    const cores = new Float32Array(y.count * 3);
    for (let i = 0; i < y.count; i++)
      cores.fill(1 - Math.min(1, Math.abs(y.getZ(i)) / 90), i * 3, i * 3 + 3);
    g.setAttribute('color', new BufferAttribute(cores, 3));
    const m = new MeshBasicMaterial({
      color: new Color('#ffe7b8'),
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
    for (const lado of [0, Math.PI]) {
      const f = new Mesh(g, m);
      f.rotation.y = lado;
      this.facho.add(f);
    }
    this.facho.visible = false;
    this.cena.add(this.facho);
  }

  /** Clarão do farol: gira a cada doze segundos, ou pisca três curtos e um longo. */
  private girarFacho(): void {
    const m = (this.facho.children[0] as Mesh).material as MeshBasicMaterial;
    this.facho.visible = this.farol !== 'apagado';
    if (this.farol === 'aceso') {
      this.facho.rotation.y = (this.relogio / 12) * Math.PI * 2;
      m.opacity = 0.075;
    } else if (this.farol === 'sinal') {
      const t = this.relogio % 6;
      const ligado = [0, 0.8, 1.6].some((i) => t >= i && t < i + 0.35) || (t >= 2.6 && t < 4.2);
      m.opacity = ligado ? 0.11 : 0;
    }
  }

  /** Um passo a cada tanto andado: mais longo na corrida, mais baixo de longe. */
  private pisar(id: string, a: Ator, camera: Vector3): void {
    const p = a.raiz.position;
    const antes = this.pegadas.get(id);
    if (!antes || !a.andando) return void this.pegadas.set(id, p.clone());
    if (antes.distanceTo(p) < PASSADA_M) return;
    antes.copy(p);
    const naTerra = this.lugar.exposicao >= 3 && Math.abs(p.y - altura(p.x, p.z)) < 0.15;
    this.aoPisar(naTerra, Math.min(0.6, 2.2 / Math.max(1, camera.distanceTo(p))));
  }

  // ------------------------------------------------------------ quadro a quadro

  atualizar(dt: number, camera: Vector3, foco: Vector3): void {
    this.relogio += dt;
    this.mar.atualizar(dt);
    this.clima.atualizar(dt, camera, foco);
    if (this.lugar.exposicao > 0)
      this.clima.alargarSombra(
        Math.max(camera.distanceTo(foco), (foco.y - altura(foco.x, foco.z)) * 1.3),
      );
    tempo.value += dt;
    vento.value = this.clima.forcaDoVento * 0.35;
    const sopro = this.lugar.exposicao >= 3 ? this.clima.forcaDoVento : 0.3;
    for (const [id, a] of this.atores) {
      if (!a.raiz.visible) continue;
      a.atualizar(dt, sopro);
      this.pisar(id, a, camera);
    }
    for (const o of this.flutuam) {
      const { x, z } = o.position;
      o.position.y = this.mar.alturaEm(x, z);
      o.rotation.set(
        Math.sin(this.relogio * 0.8) * 0.14,
        0,
        Math.sin(this.relogio * 1.1 + 1) * 0.16,
      );
    }
    for (const { eixo, vao, abre } of this.portas) {
      const passando = [...this.atores.values()].some(
        (a) => a.raiz.visible && a.andando && a.raiz.position.distanceTo(vao) < 1.6,
      );
      eixo.rotation.y += ((passando ? -abre : 0) - eixo.rotation.y) * Math.min(1, dt * 5);
    }
    this.girarFacho();
    // Barcos sobem e descem com a água.
    for (const o of this.objetos.todos()) {
      if (o.portador || o.posicao[1] > 0.6) continue;
      const p = o.raiz.position;
      p.y = o.posicao[1] + this.mar.alturaEm(p.x, p.z) * 0.8;
      o.raiz.rotation.z = Math.sin(this.relogio * 0.9 + p.x) * 0.05;
      o.raiz.rotation.x = Math.sin(this.relogio * 0.7) * 0.04;
    }
    const chama = 0.92 + Math.sin(this.relogio * 11) * 0.03 + Math.sin(this.relogio * 23.7) * 0.05;
    for (const l of [this.principal, ...this.pontuais]) {
      l.intensity += ((l.userData.alvo as number) * chama - l.intensity) * Math.min(1, dt * 4);
    }
    // Luz carregada na mão anda com quem a carrega.
    if (this.acesos.size) this.arrumarLuzes(false);
  }

  descartar(): void {
    this.cena.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
  }
}
