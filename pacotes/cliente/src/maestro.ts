import type { Batida } from '@inspire/contratos';
import { Ritmo } from './ritmo.ts';

/** Um pedaço da cena: uma fala, um gesto, uma linha do console. */
export interface Passo {
  /** Começa junto com o anterior em vez de esperar por ele. */
  junto: boolean;
  estimar(): number;
  /** Termina quando a voz e a animação terminam. */
  executar(sinal: AbortSignal): Promise<void>;
}

/** Quem mostra a cena: o palco 3D ou o console do painel. */
export interface Encenador {
  comecar(batida: Batida): Passo[];
  terminar?(batida: Batida): void;
}

export type Modo = 'parado' | 'passo' | 'corrida' | 'acompanhar' | 'replay';

export interface SituacaoDoMaestro {
  modo: Modo;
  /** Última batida exibida por inteiro. */
  exibida: number;
  /** Batida que está na tela agora. */
  em_cena: number | null;
  /** A cena acabou e a próxima ainda não chegou: hora de deixar o ambiente respirar. */
  esperando: boolean;
}

export interface LigacoesDoMaestro {
  encenador: Encenador;
  pedir(numero: number): void;
  concluida(batida: Batida, duracao_ms: number): void;
  mudou(s: SituacaoDoMaestro): void;
  agora?(): number;
}

interface EmCena {
  batida: Batida;
  grupos: Passo[][];
  /** Próximo grupo a executar. Pausar guarda este lugar. */
  i: number;
  comeco: number;
}

const CONFERIR_A_CADA_MS = 200;
/** Pausa mais longa entre duas partes: acima disso parece defeito, não respiração. */
const RESPIRO_MAXIMO_MS = 1800;

/** Fila de batidas: exibe na ordem, pede a próxima na hora certa e para onde mandarem. */
export class Maestro {
  readonly ritmo = new Ritmo();
  private readonly guardadas = new Map<number, Batida>();
  private readonly l: LigacoesDoMaestro;
  private modo: Modo = 'parado';
  private exibida = 0;
  private atual: EmCena | null = null;
  private tocando = false;
  private esperando = false;
  private pedida = 0;
  private pedida_em = 0;
  private acordar: (() => void) | null = null;
  private corte = new AbortController();
  private readonly agora: () => number;

  constructor(ligacoes: LigacoesDoMaestro) {
    this.l = ligacoes;
    this.agora = ligacoes.agora ?? (() => performance.now());
  }

  get situacao(): SituacaoDoMaestro {
    return {
      modo: this.modo,
      exibida: this.exibida,
      em_cena: this.atual?.batida.numero ?? null,
      esperando: this.esperando,
    };
  }

  /** Recomeça em outro ponto. O que estava em cena é cortado. */
  posicionar(exibida: number): void {
    this.corte.abort();
    this.corte = new AbortController();
    this.guardadas.clear();
    this.atual = null;
    this.exibida = exibida;
    this.pedida = 0;
    this.modo = 'parado';
    this.esperando = false;
    this.despertar();
    this.avisar();
  }

  chegou(batida: Batida, calculo_ms?: number): void {
    if (calculo_ms !== undefined && calculo_ms > 0) this.ritmo.anotar(calculo_ms);
    if (batida.numero <= this.exibida) return;
    this.guardadas.set(batida.numero, batida);
    this.despertar();
  }

  /** O pedido não vai chegar. A cena em curso termina e então tudo para. */
  falhou(): void {
    this.pedida = 0;
    if (this.modo !== 'parado') this.mudarModo(this.atual ? 'passo' : 'parado');
  }

  tocar(modo: Exclude<Modo, 'parado'>): void {
    this.mudarModo(modo);
    void this.andar();
  }

  /** A parte que está sendo dita termina; depois tudo para. */
  pausar(): void {
    this.mudarModo('parado');
  }

  private mudarModo(modo: Modo): void {
    this.modo = modo;
    if (modo === 'parado') this.esperando = false;
    this.despertar();
    this.avisar();
  }

  private avisar(): void {
    this.l.mudou(this.situacao);
  }

  private despertar(): void {
    this.acordar?.();
    this.acordar = null;
  }

  private get pedeSozinho(): boolean {
    return this.modo === 'corrida' || this.modo === 'passo';
  }

  private async andar(): Promise<void> {
    if (this.tocando) return;
    this.tocando = true;
    const { signal } = this.corte;
    try {
      while (this.modo !== 'parado' && !signal.aborted) {
        if (!this.atual && !this.abrirProxima()) {
          if (this.modo === 'acompanhar' || this.modo === 'replay') {
            this.mudarModo('parado');
            break;
          }
          this.pedirProxima();
          this.esperando = true;
          this.avisar();
          await new Promise<void>((ok) => (this.acordar = ok));
          this.esperando = false;
          continue;
        }
        await this.exibir(this.atual!, signal);
      }
    } finally {
      this.tocando = false;
    }
    // Trocaram de sessão no meio e já mandaram tocar: a volta nova começa aqui.
    if (signal.aborted && this.modo !== 'parado') void this.andar();
  }

  private abrirProxima(): boolean {
    const batida = this.guardadas.get(this.exibida + 1);
    if (!batida) return false;
    this.guardadas.delete(batida.numero);
    const grupos: Passo[][] = [];
    for (const p of this.l.encenador.comecar(batida)) {
      if (p.junto && grupos.length) grupos.at(-1)!.push(p);
      else grupos.push([p]);
    }
    this.atual = { batida, grupos, i: 0, comeco: this.agora() };
    this.avisar();
    return true;
  }

  private async exibir(cena: EmCena, signal: AbortSignal): Promise<void> {
    while (cena.i < cena.grupos.length && this.modo !== 'parado') {
      const grupo = cena.grupos[cena.i]!;
      const inicio = this.agora();
      const conferir = () => this.pedirSeForHora(cena, this.agora() - inicio);
      conferir();
      const relogio = setInterval(conferir, CONFERIR_A_CADA_MS);
      try {
        await Promise.all(grupo.map((p) => p.executar(signal)));
      } finally {
        clearInterval(relogio);
      }
      if (signal.aborted) return;
      cena.i += 1;
      await this.respirar(cena);
      if (signal.aborted) return;
    }
    if (cena.i < cena.grupos.length) return;
    this.atual = null;
    this.exibida = cena.batida.numero;
    this.l.encenador.terminar?.(cena.batida);
    if (this.modo !== 'replay') {
      this.l.concluida(cena.batida, Math.round(this.agora() - cena.comeco));
    }
    if (cena.batida.desfecho || this.modo === 'passo') this.modo = 'parado';
    this.avisar();
  }

  private pedirSeForHora(cena: EmCena, decorrido_ms: number): void {
    // No Passo, tudo para depois da cena: não há por que calcular adiante.
    if (this.modo !== 'corrida' || cena.batida.desfecho) return;
    if (this.ritmo.horaDePedir(this.restante(cena, decorrido_ms))) this.pedirProxima();
  }

  private restante(cena: EmCena, decorrido_ms: number): number {
    const duracao = (g: Passo[]) => Math.max(0, ...g.map((p) => p.estimar()));
    const [atual, ...depois] = cena.grupos.slice(cena.i);
    return (
      Math.max(0, duracao(atual ?? []) - decorrido_ms) + depois.reduce((s, g) => s + duracao(g), 0)
    );
  }

  /**
   * Se a próxima cena vai demorar mais que o resto desta, a espera se reparte em pausas entre as
   * partes, em vez de virar um buraco no fim. Chegando a cena, a pausa acaba na hora.
   */
  private async respirar(cena: EmCena): Promise<void> {
    const partes = cena.grupos.length - cena.i;
    if (this.modo !== 'corrida' || !partes || this.pedida !== cena.batida.numero + 1) return;
    if (this.guardadas.has(this.pedida)) return;
    const calculo = this.ritmo.media_ms - (this.agora() - this.pedida_em);
    const pausa = Math.min(RESPIRO_MAXIMO_MS, (calculo - this.restante(cena, 0)) / (partes + 1));
    if (pausa < CONFERIR_A_CADA_MS) return;
    await new Promise<void>((ok) => {
      const relogio = setTimeout(ok, pausa);
      this.acordar = () => {
        clearTimeout(relogio);
        ok();
      };
    });
    this.acordar = null;
  }

  private pedirProxima(): void {
    if (!this.pedeSozinho) return;
    const numero = (this.atual?.batida.numero ?? this.exibida) + 1;
    if (this.pedida === numero || this.guardadas.has(numero)) return;
    this.pedida = numero;
    this.pedida_em = this.agora();
    this.l.pedir(numero);
  }

  /** Depois de reconectar, o pedido em aberto precisa ser refeito. */
  refazerPedido(): void {
    if (!this.pedida || this.guardadas.has(this.pedida) || this.pedida <= this.exibida) return;
    this.l.pedir(this.pedida);
  }
}
