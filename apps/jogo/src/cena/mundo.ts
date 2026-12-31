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
import { AtorSimples, type Ator } from './ator.ts';
import { caminhar } from './caminho.ts';
import { construirConjunto } from './cenarios.ts';
import { Clima } from './clima.ts';
import { Mar } from './mar.ts';
import { tinta } from './materiais.ts';
import { Objetos, type FabricaDeModelos } from './objetos.ts';
import type { Corpo, Set as Cena } from './planos.ts';
import { colisoesDe, plantaDe, type Caixa, type LuzFixa, type Planta } from './planta.ts';
import { criarTerreno } from './terreno.ts';

type Lugar = Cenario['lugares'][number];

/** Quem constrói atores e modelos. A arte final troca a fábrica, não o mundo. */
export interface Fabrica {
  ator(id: string, modelo: string | null): Ator;
  modelo: FabricaDeModelos;
  conjunto(planta: Planta, id: string): Object3D;
}
export const FORMAS_SIMPLES: Fabrica = {
  ator: (id, modelo) => new AtorSimples(id, modelo),
  modelo: () => null,
  conjunto: construirConjunto,
};

/** Luz própria de um objeto aceso, por modelo. */
const LUZ_DE_OBJETO: Record<
  string,
  { cor: string; intensidade: number; alcance: number; sobe: number }
> = {
  'objetos/vela': { cor: '#ffb25a', intensidade: 7, alcance: 7, sobe: 0.3 },
  'objetos/lampiao': { cor: '#ffb862', intensidade: 6, alcance: 7, sobe: 0 },
  'objetos/lente': { cor: '#ffe2a6', intensidade: 26, alcance: 14, sobe: 1.4 },
  'objetos/holofote': { cor: '#fff0cf', intensidade: 16, alcance: 14, sobe: 1.4 },
  'objetos/radio': { cor: '#ffa04a', intensidade: 1, alcance: 2.5, sobe: 0.3 },
  'objetos/celular': { cor: '#bcd6ea', intensidade: 0.8, alcance: 1.6, sobe: 0.1 },
};
interface Porta {
  eixo: Object3D;
  vao: Vector3;
  abre: number;
}
const PONTUAIS = 5;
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
  private readonly emCena = new Map<string, Posicao>();
  private lugar!: Lugar;
  private ambiente: Ambiente | null = null;
  private readonly pontuais = Array.from(
    { length: PONTUAIS },
    () => new PointLight('#fff', 0, 6, 1.6),
  );
  private readonly principal = new SpotLight('#fff', 0, 14, 1.25, 0.7, 1.4);
  private readonly portas: Porta[];
  private readonly facho = new Group();
  private farol: 'apagado' | 'aceso' | 'sinal' = 'apagado';
  private relogio = 0;
  private olhar: Vetor3 | null = null;
  private readonly acesos = new Set<string>();
  parceiro: string | null = null;

  constructor(cenario: Cenario, fabrica: Fabrica = FORMAS_SIMPLES) {
    this.cenario = cenario;
    this.fabrica = fabrica;
    this.planta = plantaDe(cenario.mapa);
    this.lugares = new Map(cenario.lugares.map((l) => [l.id, l]));
    this.clima = new Clima(this.cena, this.mar);
    this.objetos = new Objetos(cenario, fabrica.modelo);
    for (const id of Object.keys(this.planta.conjuntos)) {
      this.cena.add(fabrica.conjunto(this.planta, id));
      this.colisoes.set(id, colisoesDe(this.planta, id));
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
    this.portas = this.criarPortas();
    this.criarFacho();
    this.irPara(cenario.lugares[0]!.id);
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

  irPara(lugar: string): void {
    this.lugar = this.lugarDe(lugar);
    this.arrumarLuzes(true);
    if (this.ambiente) this.definirAmbiente(this.ambiente, false);
  }

  definirAmbiente(a: Ambiente, imediato: boolean): void {
    this.ambiente = a;
    this.clima.definir(a, this.lugar.exposicao <= 1, this.abrigos(), imediato);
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
    const { posicao, rotacao } = this.ponto(a.posicao);
    ator.colocar(posicao, rotacao + (a.postura === 'de_costas' ? Math.PI : 0), a.postura);
    ator.expressar(a.expressao);
    ator.raiz.visible = true;
    this.registrar(a.personagem, a.posicao);
  }

  retirar(id: string): void {
    this.emCena.delete(id);
    const a = this.atores.get(id);
    if (a) a.raiz.visible = false;
  }

  presentes(): string[] {
    return [...this.emCena.keys()];
  }

  mudarObjeto(id: string, estado: string): void {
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
  }

  posicaoDoObjeto(id: string): Vetor3 | null {
    const o = this.objetos.de(id);
    if (!o) return null;
    if (!o.portador) return o.posicao;
    return this.atores.get(o.portador)?.corpo().maos ?? null;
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
        return alvo.id ? this.posicaoDoObjeto(alvo.id) : null;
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

  /** O que a câmera precisa saber para enquadrar. */
  enquadravel(): Cena {
    const corpos = new Map<string, Corpo>();
    for (const [id, p] of this.emCena) {
      if (this.lugarDe(p.lugar).conjunto !== this.lugar.conjunto) continue;
      const a = this.atores.get(id);
      if (a?.raiz.visible) corpos.set(id, a.corpo());
    }
    const objetos = new Map<string, Vetor3>();
    for (const o of this.objetos.todos()) {
      const p = this.posicaoDoObjeto(o.id);
      if (p) objetos.set(o.id, p);
    }
    return {
      lugar: this.lugar,
      corpos,
      objetos,
      protagonista: this.cenario.protagonista,
      parceiro: this.parceiro && corpos.has(this.parceiro) ? this.parceiro : null,
      colisoes: this.colisoes.get(this.lugar.conjunto) ?? [],
      olhar: this.olhar,
    };
  }

  // ------------------------------------------------------------ luz

  private luzesAcesas(): {
    posicao: Vector3;
    cor: string;
    intensidade: number;
    alcance: number;
    fixa: boolean;
  }[] {
    const luz = this.ambiente?.luz ?? 'tarde';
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
    p.userData.alvo = maior ? maior.intensidade * 4.5 : 0;
    if (maior) {
      p.color.set(maior.cor);
      p.position.copy(maior.posicao);
      p.distance = maior.alcance * 1.6;
      p.target.position.set(maior.posicao.x, minimo[1], maior.posicao.z + 0.01);
    }
    this.pontuais.forEach((luz, i) => {
      const l = luzes[i];
      luz.userData.alvo = l ? l.intensidade * (l === maior ? 0.55 : 1) * (l.fixa ? 1 : 1.3) : 0;
      if (!l) return;
      luz.color.set(l.cor);
      luz.position.copy(l.posicao);
      luz.distance = l.alcance * 1.5;
    });
    if (imediato) for (const l of [p, ...this.pontuais]) l.intensity = l.userData.alvo as number;
  }

  private criarPortas(): Porta[] {
    return Object.values(this.planta.conjuntos).flatMap((pecas) =>
      pecas.flatMap((p): Porta[] => {
        if (p.forma !== 'porta') return [];
        const eixo = new Object3D();
        eixo.position.set(...p.eixo);
        const folha = new Mesh(
          new BoxGeometry(p.largura - 0.02, p.altura, 0.05).translate(
            p.largura / 2,
            p.altura / 2,
            0,
          ),
          tinta(p.cor, { material: p.material, local: true }),
        );
        folha.castShadow = folha.receiveShadow = true;
        eixo.add(folha);
        this.cena.add(eixo);
        const vao = new Vector3(p.eixo[0] + p.largura / 2, p.eixo[1], p.eixo[2]);
        return [{ eixo, vao, abre: graus(p.abre) }];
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

  // ------------------------------------------------------------ quadro a quadro

  atualizar(dt: number, camera: Vector3, foco: Vector3): void {
    this.relogio += dt;
    this.mar.atualizar(dt);
    this.clima.atualizar(dt, camera, foco);
    const vento = this.lugar.exposicao >= 3 ? this.clima.forcaDoVento : 0.3;
    for (const a of this.atores.values()) if (a.raiz.visible) a.atualizar(dt, vento);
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
