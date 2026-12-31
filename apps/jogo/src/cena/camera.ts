import type { Batida, Plano, Vetor3 } from '@inspire/contratos';
import { PerspectiveCamera, Vector3 } from 'three';
import { livreAte, voltaCurta } from './geometria.ts';
import {
  cameraFixa,
  enquadrar,
  escolherLado,
  type Corpo,
  type Enquadramento,
  type Set as Cena,
} from './planos.ts';

type Movimento = Plano['movimento'];
export type AnguloTravado = Plano['angulo'] | null;

/** Efeitos do corpo da protagonista na imagem, de 0 a 1. */
export interface Tremores {
  respiracao: number;
  vertigem: number;
  peso: number;
  estremecimento: number;
}

const v3 = (p: Vetor3) => new Vector3(...p);

/** Quanto tempo o alvo pode ficar fora de vista antes de a câmera cortar para outro lugar. */
const PERDIDO_S = 0.5;
/** Entre um corte de socorro e outro, para não virar pisca-pisca. */
const SOCORRO_S = 1.4;
/** A partir deste ângulo com a câmera, só se vê a nuca. */
const DE_COSTAS = (115 * Math.PI) / 180;
/** Quanto a câmera anda, no máximo, ao aproximar ou afastar: de longe, 20% do caminho atravessaria a cena. */
const PASSEIO_M = 1.8;

/** Opera a câmera: corta para cada plano, move devagar dentro dele e nunca perde o alvo. */
export class Cinegrafista {
  readonly camera = new PerspectiveCamera(45, 16 / 9, 0.05, 420);
  readonly foco = new Vector3();
  movimentoReduzido = false;
  tremores: Tremores = { respiracao: 0, vertigem: 0, peso: 0, estremecimento: 0 };
  private quadro: Enquadramento | null = null;
  private movimento: Movimento = 'parada';
  private plano: Plano | null = null;
  private lado: 1 | -1 = 1;
  private idade = 0;
  private duracao = 5;
  private relogio = 0;
  private travado: AnguloTravado = null;
  /** Ângulo do plano no ar, já com a trava do espectador. */
  angulo = '';
  private respirando = false;
  private readonly ler: () => Cena | null;
  /** Desloca o alvo junto com quem está em quadro, com atraso de operador. */
  private readonly deriva = new Vector3();
  private origem: Vetor3 | null = null;
  private perdido = 0;

  constructor(ler: () => Cena | null) {
    this.ler = ler;
  }

  /** Nova batida: o lado do eixo é escolhido uma vez e vale até o fim dela. */
  novaBatida(): void {
    const cena = this.ler();
    if (cena) this.lado = escolherLado(cena);
  }

  travar(angulo: AnguloTravado): void {
    this.travado = angulo;
    if (this.plano) this.cortar(this.plano, this.duracao * 1000);
  }

  /** Mostra um plano da Diretora, ou o ângulo que o espectador travou. */
  cortar(plano: Plano, dura_ms: number): void {
    const cena = this.ler();
    if (!cena?.corpos.size) return;
    this.plano = plano;
    this.respirando = false;
    const p = this.travado ? travar(plano, this.travado, cena.protagonista) : plano;
    this.angulo = p.angulo;
    this.aplicar(enquadrar(p, cena, this.lado), p.movimento, dura_ms);
  }

  /** Enquanto a próxima batida não chega, a câmera passeia devagar pelo lugar. */
  respirar(): void {
    const cena = this.ler();
    const heroi = cena?.corpos.get(cena.protagonista);
    if (!cena || !heroi || this.respirando || this.travado) return;
    this.respirando = true;
    this.aplicar(cameraFixa(cena, heroi.peito), 'aproximar', 24_000);
  }

  /** Uma imagem do mapa está no ar: ninguém dirige a câmera. */
  get semPlano(): boolean {
    return this.plano === null;
  }

  /** Imagem fixa pedida pelo mapa: abertura de cena ou final. */
  fixar(q: Enquadramento, dura_ms: number): void {
    this.respirando = false;
    // Imagem do mapa não tem quem vigiar: ela fica até o próximo plano, mesmo sem ninguém à vista.
    this.plano = null;
    this.aplicar(q, 'aproximar', dura_ms);
  }

  private aplicar(q: Enquadramento, movimento: Movimento, dura_ms: number): void {
    this.quadro = q;
    this.movimento = movimento;
    this.idade = 0;
    this.duracao = Math.max(1.5, dura_ms / 1000);
    this.deriva.set(0, 0, 0);
    this.origem = this.ancora(q);
    this.perdido = 0;
    this.atualizar(0);
  }

  private ancora(q: Enquadramento): Vetor3 | null {
    const cena = this.ler();
    if (q.primeira_pessoa) return cena?.corpos.get(cena.protagonista)?.olhos ?? null;
    const c = q.segue ? cena?.corpos.get(q.segue) : undefined;
    if (!c) return null;
    // Quem senta ou se curva leva o quadro para baixo, a não ser que ele mostre mãos ou pés.
    const baixo = this.plano && ['maos', 'pes'].includes(this.plano.alvo);
    return [c.pes[0], baixo ? c.pes[1] : c.olhos[1], c.pes[2]];
  }

  /** Alguém andou para trás de uma parede ou saiu do quadro: corta para onde dá para ver. */
  private vigiar(dt: number, q: Enquadramento, cena: Cena): void {
    const quem = cena.corpos.get(q.segue ?? this.sujeito(cena));
    if (!quem || !this.plano || this.plano.alvo === 'objeto') return;
    const visivel = q.primeira_pessoa
      ? this.deriva.length() < 0.6
      : this.enxerga(quem.olhos, cena.colisoes) &&
        (q.segue !== null || this.noQuadro(v3(quem.peito)));
    const deCostas = !q.primeira_pessoa && this.pedeRosto() && this.pelasCostas(quem);
    this.perdido = visivel && !deCostas ? 0 : this.perdido + dt;
    if (this.perdido < PERDIDO_S || this.idade < SOCORRO_S) return;
    const resto = Math.max(2, this.duracao - this.idade) * 1000;
    if (visivel) {
      // Ela só se virou: o mesmo plano, refeito do lado em que o rosto está agora.
      this.aplicar(enquadrar(this.plano, cena, this.lado), this.movimento, resto);
      return;
    }
    // Ainda andando, um plano fechado perderia de novo: abre e espera ela parar.
    this.aplicar(cameraFixa(cena, quem.peito), 'parada', resto);
    if (this.enxerga(quem.olhos, cena.colisoes) && this.noQuadro(v3(quem.peito))) return;
    const medio: Plano = { ...this.plano, angulo: 'medio', alvo: 'personagem', alvo_id: quem.id };
    this.aplicar(enquadrar(medio, cena, this.lado), 'seguir', resto);
  }

  private pedeRosto(): boolean {
    const p = this.plano!;
    return ['detalhe', 'medio'].includes(p.angulo) && ['rosto', 'olhos'].includes(p.alvo);
  }

  private pelasCostas(quem: Corpo): boolean {
    const { x, z } = this.camera.position;
    const ate = Math.atan2(x - quem.olhos[0], z - quem.olhos[2]);
    return Math.abs(voltaCurta(quem.rotacao, ate)) > DE_COSTAS;
  }

  private sujeito(cena: Cena): string {
    const id = this.plano?.alvo_id ?? '';
    return cena.corpos.has(id) ? id : cena.protagonista;
  }

  private enxerga(ponto: Vetor3, colisoes: Cena['colisoes']): boolean {
    const de = this.camera.position;
    return livreAte(de.toArray(), ponto, colisoes) >= de.distanceTo(v3(ponto)) - 0.3;
  }

  private noQuadro(ponto: Vector3): boolean {
    this.camera.updateMatrixWorld();
    const p = ponto.project(this.camera);
    return p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1.1;
  }

  redimensionar(largura: number, altura: number): void {
    this.camera.aspect = largura / Math.max(1, altura);
    this.camera.updateProjectionMatrix();
  }

  atualizar(dt: number): void {
    const q = this.quadro;
    if (!q) return;
    this.idade += dt;
    this.relogio += dt;
    const cena = this.ler();
    const agora = this.ancora(q);
    if (agora && this.origem) {
      const alvo = new Vector3(
        agora[0] - this.origem[0],
        agora[1] - this.origem[1],
        agora[2] - this.origem[2],
      );
      if (q.primeira_pessoa) this.deriva.copy(alvo);
      else this.deriva.lerp(alvo, Math.min(1, dt * (this.movimento === 'seguir' ? 5 : 3)));
    }
    const posicao = v3(q.posicao);
    const foco = v3(q.alvo);
    if (!q.primeira_pessoa) foco.add(this.deriva);
    // Quem anda leva a câmera junto só em 'seguir'; nos outros planos ela gira no lugar.
    if (q.primeira_pessoa || this.movimento === 'seguir' || this.movimento === 'na_mao')
      posicao.add(this.deriva);
    else posicao.y += this.deriva.y * 0.75;

    const t = Math.min(1, this.idade / this.duracao);
    const s = t * t * (3 - 2 * t);
    const calma = this.movimentoReduzido ? 0.35 : 1;
    const ate = posicao.clone().sub(foco);
    switch (this.movimento) {
      case 'aproximar':
        ate.multiplyScalar(1 - Math.min(0.2, PASSEIO_M / ate.length()) * s * calma);
        break;
      case 'afastar':
        ate.multiplyScalar(1 + Math.min(0.18, PASSEIO_M / ate.length()) * s * calma);
        break;
      case 'orbitar':
        ate.applyAxisAngle(new Vector3(0, 1, 0), this.lado * 0.3 * s * calma);
        break;
      case 'acompanhar_olhar':
        if (cena?.olhar) {
          const espera = Math.max(0, Math.min(1, (this.idade - 0.7) / 1.6));
          foco.lerp(v3(cena.olhar), espera * espera * (3 - 2 * espera) * 0.45 * calma);
        }
        break;
      default:
        break;
    }
    if (this.movimento !== 'acompanhar_olhar') posicao.copy(foco).add(ate);
    if (cena && (this.movimento === 'afastar' || this.movimento === 'orbitar'))
      this.segurar(posicao, foco, cena);

    let inclinacao = 0;
    if (!this.movimentoReduzido) {
      const r = this.relogio;
      const x = this.tremores;
      const mao = this.movimento === 'na_mao' ? 1 : 0.16;
      const escala = Math.min(1, posicao.distanceTo(foco) * 0.35) * 0.02;
      posicao.x += (Math.sin(r * 1.7) + Math.sin(r * 2.9 + 1)) * escala * mao;
      posicao.y += (Math.sin(r * 2.1 + 2) + Math.sin(r * 3.7)) * escala * mao;
      posicao.y += Math.sin(r * 3.4) * 0.012 * x.respiracao - x.peso * 0.05;
      posicao.x += x.estremecimento * (Math.sin(r * 0.9) > 0.93 ? Math.sin(r * 50) * 0.006 : 0);
      inclinacao = Math.sin(r * 0.8) * 0.07 * x.vertigem + Math.sin(r * 1.3) * 0.004 * mao;
    }
    this.camera.position.copy(posicao);
    this.camera.lookAt(foco);
    this.camera.rotateZ(inclinacao);
    // Tela em pé ou estreita abre um pouco para não cortar ninguém.
    const abertura = this.camera.aspect < 1.3 ? q.abertura * 1.25 : q.abertura;
    if (Math.abs(this.camera.fov - abertura) > 0.01) {
      this.camera.fov = abertura;
      this.camera.updateProjectionMatrix();
    }
    this.foco.copy(foco);
    if (cena && dt > 0) this.vigiar(dt, q, cena);
  }

  /** Movimento nenhum atravessa parede. */
  private segurar(posicao: Vector3, foco: Vector3, cena: Cena): void {
    const d = posicao.distanceTo(foco);
    const livre = livreAte(foco.toArray(), posicao.toArray(), cena.colisoes);
    if (livre < d && livre > 0.3)
      posicao
        .sub(foco)
        .multiplyScalar((livre - 0.1) / d)
        .add(foco);
  }
}

function travar(plano: Plano, angulo: Plano['angulo'], protagonista: string): Plano {
  const alvo = angulo === 'detalhe' ? 'rosto' : 'personagem';
  const quem =
    angulo === 'geral' || angulo === 'olhos'
      ? protagonista
      : plano.alvo === 'objeto'
        ? protagonista
        : plano.alvo_id;
  return { ...plano, angulo, alvo, alvo_id: quem, movimento: 'seguir' };
}

/** Quanto dura cada plano: a soma das partes até o próximo corte. */
export function duracaoDoPlano(
  batida: Batida,
  plano: Plano,
  estimar: (parte: string) => number,
): number {
  const ordem = batida.partes.map((p) => p.id);
  const cortes = batida.planos.map((p) => ordem.indexOf(p.parte)).filter((i) => i >= 0);
  const i = Math.max(0, ordem.indexOf(plano.parte));
  const fim = Math.min(ordem.length, ...cortes.filter((c) => c > i));
  return ordem.slice(i, fim).reduce((s, id) => s + estimar(id), 0);
}
