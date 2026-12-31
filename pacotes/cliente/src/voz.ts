import type { VozSintetica } from '@inspire/contratos';

export type ModoDeVoz = 'fala' | 'pensamento' | 'narracao';

export interface PedidoDeVoz {
  texto: string;
  voz: VozSintetica;
  modo: ModoDeVoz;
  /** Endereço de uma gravação que substitui a voz sintética. */
  audio?: string | null;
  /** Avisa cada trecho quando a voz chega nele: a legenda anda junto. */
  aoTrecho?: (trecho: string) => void;
}

/** Tudo o que fala passa por aqui. Trocar o motor de voz não muda o resto. */
export interface ServicoDeVoz {
  /** Termina quando a voz termina. Nunca falha: sem voz, dura o tempo de ler. */
  falar(pedido: PedidoDeVoz, sinal?: AbortSignal): Promise<void>;
  estimar(pedido: Pick<PedidoDeVoz, 'texto' | 'voz' | 'modo'>): number;
  calar(): void;
  preparar(): Promise<void>;
  velocidade: number;
  volume: number;
  ligada: boolean;
}

export const VELOCIDADE = { padrao: 2, minima: 0.8, maxima: 2.5 } as const;
const MODO: Record<ModoDeVoz, { volume: number; velocidade: number }> = {
  fala: { volume: 1, velocidade: 1 },
  pensamento: { volume: 0.7, velocidade: 0.9 },
  narracao: { volume: 0.85, velocidade: 1.1 },
};
/** Letras por segundo de uma voz em português na velocidade 1. */
const LETRAS_POR_SEGUNDO = 14.5;
const PAUSA_MS = 180;
const MAXIMO_DO_TRECHO_MS = 12_000;
/** O que cabe em três linhas de legenda. Só mensagens longas passam disso. */
const LETRAS_NA_LEGENDA = 170;

export function ritmoDe(voz: VozSintetica, modo: ModoDeVoz, velocidade: number): number {
  return velocidade * voz.ritmo * MODO[modo].velocidade;
}

export function estimarFala(texto: string, ritmo: number): number {
  return Math.round((texto.length / (LETRAS_POR_SEGUNDO * ritmo)) * 1000 + PAUSA_MS);
}

/**
 * Corta em trechos curtos, de preferência na pontuação: o Chrome interrompe falas longas, e a
 * legenda não pode cobrir a cena.
 */
export function dividirTexto(texto: string, ritmo: number, limite = MAXIMO_DO_TRECHO_MS): string[] {
  const cabe = Math.floor(((limite - PAUSA_MS) / 1000) * LETRAS_POR_SEGUNDO * ritmo);
  const maximo = Math.max(20, Math.min(LETRAS_NA_LEGENDA, cabe));
  const trechos: string[] = [];
  let resto = texto.trim();
  while (resto.length > maximo) {
    const janela = resto.slice(0, maximo + 1);
    const corte =
      [/[.!?…](?=\s)/g, /[,;:—](?=\s)/g, /\s/g]
        .map((r) => [...janela.matchAll(r)].at(-1))
        .find((m) => m && m.index > 0)?.index ?? maximo - 1;
    trechos.push(resto.slice(0, corte + 1).trim());
    resto = resto.slice(corte + 1).trim();
  }
  if (resto) trechos.push(resto);
  return trechos;
}

interface VozDisponivel {
  name: string;
  lang: string;
}

const FEMININAS = /francisca|thalita|maria|luciana|leila|fernanda|vit[óo]ria|female|google/i;
const MASCULINAS = /antonio|ant[ôo]nio|daniel|felipe|fabio|f[áa]bio|donato|humberto|julio|male\b/i;

/** Preferida pelo nome; depois, a melhor do mesmo gênero; depois, qualquer pt-BR. */
export function escolherVoz<V extends VozDisponivel>(
  vozes: readonly V[],
  desejada: VozSintetica,
  evitar?: string,
): V | null {
  const pt = vozes.filter((v) => /^pt([-_]br)?$/i.test(v.lang));
  const brasileiras = pt.filter((v) => /br/i.test(v.lang));
  const lista = brasileiras.length ? brasileiras : pt;
  for (const nome of desejada.preferidas) {
    const achada = lista.find((v) => v.name.toLowerCase().includes(nome.toLowerCase()));
    if (achada) return achada;
  }
  const padrao = desejada.genero === 'feminina' ? FEMININAS : MASCULINAS;
  const contrario = desejada.genero === 'feminina' ? MASCULINAS : FEMININAS;
  const doGenero = lista.filter((v) => padrao.test(v.name) && !contrario.test(v.name));
  const naturais = [...doGenero].sort(
    (a, b) => Number(/natural/i.test(b.name)) - Number(/natural/i.test(a.name)),
  );
  return naturais.find((v) => v.name !== evitar) ?? naturais[0] ?? lista[0] ?? null;
}

export const dormir = (ms: number, sinal?: AbortSignal) =>
  new Promise<void>((ok) => {
    if (sinal?.aborted) return ok();
    const fim = () => {
      clearTimeout(relogio);
      sinal?.removeEventListener('abort', fim);
      ok();
    };
    const relogio = setTimeout(fim, ms);
    sinal?.addEventListener('abort', fim);
  });

/** Passa os trechos no tempo que cada um tomaria, repartindo a duração pelo tamanho deles. */
async function lerEmSilencio(
  p: PedidoDeVoz,
  ritmo: number,
  dura_ms: number,
  sinal?: AbortSignal,
): Promise<void> {
  const trechos = dividirTexto(p.texto, ritmo);
  const letras = trechos.reduce((s, t) => s + t.length, 0);
  for (const trecho of trechos) {
    if (sinal?.aborted) return;
    p.aoTrecho?.(trecho);
    await dormir((dura_ms * trecho.length) / letras, sinal);
  }
}

/** Sem som: cada fala dura o tempo de ser lida. Usada nos testes e quando não há voz. */
export class VozSilenciosa implements ServicoDeVoz {
  velocidade: number = VELOCIDADE.padrao;
  volume = 1;
  ligada = true;
  /** Acelera a espera, para os testes não durarem um episódio. */
  aceleracao = 1;

  estimar({ texto, voz, modo }: Pick<PedidoDeVoz, 'texto' | 'voz' | 'modo'>): number {
    return estimarFala(texto, ritmoDe(voz, modo, this.velocidade)) / this.aceleracao;
  }
  falar(p: PedidoDeVoz, sinal?: AbortSignal): Promise<void> {
    return lerEmSilencio(p, ritmoDe(p.voz, p.modo, this.velocidade), this.estimar(p), sinal);
  }
  calar(): void {}
  async preparar(): Promise<void> {}
}

/** Web Speech API. Navegador oficial: Edge no Windows, com as vozes naturais. */
export class VozDoNavegador implements ServicoDeVoz {
  velocidade: number = VELOCIDADE.padrao;
  volume = 1;
  ligada = true;
  private vozes: SpeechSynthesisVoice[] = [];
  /** Referência viva: sem ela o Chrome descarta a fala antes do fim. */
  private atual: SpeechSynthesisUtterance | null = null;
  private gravacao: HTMLAudioElement | null = null;
  private readonly sintese = globalThis.speechSynthesis as SpeechSynthesis | undefined;

  /** A lista de vozes carrega com atraso: espera por ela, mas não para sempre. */
  async preparar(limite_ms = 3000): Promise<void> {
    const { sintese } = this;
    if (!sintese) return;
    const ler = () => {
      this.vozes = sintese.getVoices();
      return this.vozes.length > 0;
    };
    sintese.addEventListener('voiceschanged', ler);
    if (ler()) return;
    await new Promise<void>((ok) => {
      const relogio = setTimeout(ok, limite_ms);
      sintese.addEventListener(
        'voiceschanged',
        () => {
          clearTimeout(relogio);
          ok();
        },
        { once: true },
      );
    });
    ler();
  }

  get disponivel(): boolean {
    return this.vozes.some((v) => /^pt/i.test(v.lang));
  }

  estimar({ texto, voz, modo }: Pick<PedidoDeVoz, 'texto' | 'voz' | 'modo'>): number {
    return estimarFala(texto, ritmoDe(voz, modo, this.velocidade));
  }

  async falar(pedido: PedidoDeVoz, sinal?: AbortSignal): Promise<void> {
    if (sinal?.aborted) return;
    const ritmo = ritmoDe(pedido.voz, pedido.modo, this.velocidade);
    if (!this.ligada || (!pedido.audio && !this.disponivel)) {
      await lerEmSilencio(pedido, ritmo, this.estimar(pedido), sinal);
      return;
    }
    if (pedido.audio && (await this.tocarGravacao(pedido, pedido.audio, sinal))) return;
    for (const trecho of dividirTexto(pedido.texto, ritmo)) {
      if (sinal?.aborted) return;
      pedido.aoTrecho?.(trecho);
      await this.dizer(trecho, pedido, ritmo, sinal);
    }
  }

  private dizer(texto: string, p: PedidoDeVoz, ritmo: number, sinal?: AbortSignal): Promise<void> {
    const sintese = this.sintese!;
    return new Promise((ok) => {
      const u = new SpeechSynthesisUtterance(texto);
      const voz = escolherVoz(this.vozes, p.voz);
      if (voz) u.voice = voz;
      u.lang = voz?.lang ?? 'pt-BR';
      u.rate = Math.min(4, ritmo);
      u.volume = this.volume * MODO[p.modo].volume;
      const fim = () => {
        clearTimeout(relogio);
        sinal?.removeEventListener('abort', parar);
        if (this.atual === u) this.atual = null;
        ok();
      };
      const parar = () => {
        sintese.cancel();
        fim();
      };
      // Se o fim da fala nunca chegar, a cena não pode ficar presa.
      const relogio = setTimeout(parar, estimarFala(texto, ritmo) * 2 + 3000);
      u.onend = fim;
      u.onerror = fim;
      sinal?.addEventListener('abort', parar);
      this.atual = u;
      sintese.speak(u);
    });
  }

  private async tocarGravacao(
    pedido: PedidoDeVoz,
    endereco: string,
    sinal?: AbortSignal,
  ): Promise<boolean> {
    const audio = new Audio(endereco);
    audio.volume = this.volume;
    this.gravacao = audio;
    try {
      await audio.play();
    } catch {
      return false;
    }
    const acabou = new AbortController();
    const fim = new Promise<void>((ok) => {
      audio.onended = () => ok();
      audio.onerror = () => ok();
      sinal?.addEventListener('abort', () => {
        audio.pause();
        ok();
      });
    });
    const dura = Number.isFinite(audio.duration)
      ? audio.duration * 1000
      : estimarFala(pedido.texto, pedido.voz.ritmo);
    void lerEmSilencio(pedido, pedido.voz.ritmo, dura, acabou.signal);
    await fim;
    acabou.abort();
    this.gravacao = null;
    return true;
  }

  calar(): void {
    this.sintese?.cancel();
    this.gravacao?.pause();
  }
}
