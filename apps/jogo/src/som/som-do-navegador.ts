import type { ClimaDoSom, Sonoplastia } from '../cena/sonoplastia.ts';
import {
  arquivoDoMapa,
  camadasDaTrilha,
  CAMADAS_DA_TRILHA,
  CORACAO,
  FOLEGO,
  LUGARES,
  misturar,
  PASSOS,
  SOB_A_VOZ,
  somDaMudanca,
  todosOsSons,
  TROVOES,
  volumeDoMapa,
  type Avulso,
  type Mudanca,
} from './receitas.ts';

const RAIZ = `${import.meta.env.BASE_URL}arte/sons/`;
/** Os laços trazem um pedaço a mais no fim; tocar a partir daqui evita a borda do arquivo. */
const FOLGA_S = 0.05;
const ABERTO_HZ = 19_000;
/** Quanto sobra do lugar e da música enquanto alguém fala ou pensa. */
const SOB_FALA = { mundo: 0.5, musica: 0.45 };
const SOB_PENSAMENTO = { mundo: 0.4, musica: 0.55 };
const RECOLHIDO = { nada: [1, 1], pausa: [0.45, 0], silencio: [0, 0] } as const;

interface Laco {
  volume: GainNode;
  fonte: AudioBufferSourceNode;
  /** Some da mesa quando fica mudo por um tempo. */
  mudoDesde: number;
}

const sortear = <T>(x: readonly T[]): T => x[Math.floor(Math.random() * x.length)]!;
const entre = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Som do jogo em Web Audio: lugar em camadas, efeitos, corpo e trilha.
 *
 *   laços e efeitos → mundo (abafa no pensamento) ─┐
 *   coração e fôlego ──────────────────────────────┼→ mestre → limitador → saída
 *   cinco camadas da trilha → música ──────────────┘
 */
export class SomDoNavegador implements Sonoplastia {
  private ctx: AudioContext | null = null;
  private mundo!: GainNode;
  private abafo!: BiquadFilterNode;
  private lugar!: GainNode;
  private efeitos!: GainNode;
  private intimo!: GainNode;
  private musica!: GainNode;
  /** Último ponto antes da saída; exposto para medir nos ensaios. */
  saida: AudioNode | null = null;

  private readonly guardados = new Map<string, Promise<AudioBuffer | null>>();
  private periodos: Record<string, number> = {};
  private readonly lacos = new Map<string, Laco>();
  private readonly camadas: GainNode[] = [];
  private inicioDaTrilha = 0;
  private linha: { fonte: AudioBufferSourceNode; volume: GainNode } | null = null;

  private volumes = { ambiente: 0.7, trilha: 0.5 };
  private som = '';
  private clima: ClimaDoSom = { chuva: 0, vento: 1, mar: 1, trovoada: false, luz: 'tarde' };
  private tensao = 0;
  private voz: 'fala' | 'pensamento' | null = null;
  private recolhido: keyof typeof RECOLHIDO = 'nada';
  private sensacao = { coracao: 0, folego: 0, abafado: 0 };
  private proximos = new Map<Avulso, number>();
  private proximaBatida = 0;
  private proximoFolego = 0;
  private ultimoPasso = '';

  /** Só pode ser chamado depois de um clique: antes disso o navegador não deixa sair som. */
  async ligar(): Promise<void> {
    if (this.ctx) return void (await this.ctx.resume());
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.ctx = ctx;
    const no = (ganho: number, para: AudioNode) => {
      const g = ctx.createGain();
      g.gain.value = ganho;
      g.connect(para);
      return g;
    };
    const limitador = ctx.createDynamicsCompressor();
    limitador.threshold.value = -9;
    limitador.ratio.value = 8;
    limitador.attack.value = 0.004;
    limitador.release.value = 0.2;
    limitador.connect(ctx.destination);
    this.saida = limitador;
    this.abafo = ctx.createBiquadFilter();
    this.abafo.type = 'lowpass';
    this.abafo.frequency.value = ABERTO_HZ;
    this.abafo.Q.value = 0.4;
    this.abafo.connect(limitador);
    this.mundo = no(0, this.abafo);
    this.lugar = no(1, this.mundo);
    this.efeitos = no(1, this.mundo);
    this.intimo = no(0, limitador);
    this.musica = no(0, limitador);
    await ctx.resume();
    this.periodos = await fetch(`${RAIZ}lacos.json`)
      .then((r) => r.json() as Promise<Record<string, number>>)
      .catch(() => ({}));
    this.equilibrar(1.5);
    setInterval(() => this.tique(), 250);
    void this.abrirTrilha();
    this.arrumarLugar();
    // O resto chega sem pressa, para o primeiro uso não atrasar.
    for (const nome of todosOsSons()) await this.trazer(nome);
  }

  volume(v: { ambiente: number; trilha: number }): void {
    this.volumes = v;
    this.equilibrar(0.2);
  }

  // ------------------------------------------------------------ pedidos do palco

  ambiente(som: string, clima: ClimaDoSom): void {
    if (som !== this.som) this.proximos.clear();
    this.som = som;
    this.clima = clima;
    this.arrumarLugar();
  }

  trilha(tensao: number): void {
    this.tensao = tensao;
    this.arrumarTrilha(5);
  }

  tocar(som: string): void {
    if (som in SOB_A_VOZ) return void this.abrirLinha(SOB_A_VOZ[som]!);
    void this.disparar(arquivoDoMapa(som), volumeDoMapa(som));
  }

  objeto(m: Mudanca): void {
    const som = somDaMudanca(m);
    if (som) void this.disparar(som, 0.7);
  }

  passo(naTerra: boolean, forca: number): void {
    const chao = naTerra ? 'terra' : (LUGARES[this.som]?.chao ?? 'madeira');
    // Nunca o mesmo pé duas vezes: a repetição é o que denuncia a gravação.
    const som = sortear(PASSOS[chao].filter((x) => x !== this.ultimoPasso));
    this.ultimoPasso = som;
    void this.disparar(som, forca * entre(0.7, 1), entre(0.93, 1.07));
  }

  trovao(): void {
    const perto = Math.random() < 0.3;
    // O clarão chega antes do som.
    const espera = perto ? entre(0.15, 0.5) : entre(1.2, 3.2);
    void this.disparar(sortear(TROVOES[perto ? 'perto' : 'longe']), perto ? 0.95 : 0.75, 1, espera);
  }

  sobVoz(modo: 'fala' | 'pensamento' | null): void {
    if (this.voz && !modo) this.fecharLinha();
    this.voz = modo;
    this.equilibrar(modo ? 0.18 : 0.55);
  }

  corpo(e: { coracao: number; folego: number; abafado: number }): void {
    this.sensacao = e;
    this.equilibrar(0.8);
  }

  recolher(quanto: keyof typeof RECOLHIDO): void {
    if (this.recolhido === quanto) return;
    this.recolhido = quanto;
    if (quanto === 'silencio') this.fecharLinha();
    this.equilibrar(quanto === 'nada' ? 0.8 : 1.2);
  }

  // ------------------------------------------------------------ mesa

  /** Leva um botão até um valor sem degrau. `s` é quase o tempo todo do caminho. */
  private levar(p: AudioParam, valor: number, s: number): void {
    const { currentTime } = this.ctx!;
    p.cancelScheduledValues(currentTime);
    p.setTargetAtTime(valor, currentTime, Math.max(0.01, s / 3));
  }

  private equilibrar(s: number): void {
    if (!this.ctx) return;
    const [lugar, musica] = RECOLHIDO[this.recolhido];
    const sob =
      this.voz === 'pensamento'
        ? SOB_PENSAMENTO
        : this.voz === 'fala'
          ? SOB_FALA
          : { mundo: 1, musica: 1 };
    this.levar(this.mundo.gain, this.volumes.ambiente * 1.4 * lugar * sob.mundo, s);
    this.levar(this.musica.gain, this.volumes.trilha * 1.3 * musica * sob.musica, s * 1.5);
    this.levar(this.intimo.gain, this.recolhido === 'nada' ? this.volumes.ambiente : 0, s);
    const abafado = Math.max(this.voz === 'pensamento' ? 0.8 : 0, this.sensacao.abafado * 0.85);
    // Em oitavas, que é como o ouvido mede: 0 é tudo aberto, 1 é debaixo d'água.
    this.levar(this.abafo.frequency, ABERTO_HZ * 2 ** (-6 * abafado), s);
  }

  private trazer(nome: string): Promise<AudioBuffer | null> {
    let g = this.guardados.get(nome);
    if (!g) {
      g = fetch(`${RAIZ}${nome}.ogg`)
        .then((r) => {
          if (!r.ok) throw new Error(`${r.status}`);
          return r.arrayBuffer();
        })
        .then((b) => this.ctx!.decodeAudioData(b))
        .catch((e: unknown) => {
          console.warn(`Som ${nome} não carregou:`, e);
          return null;
        });
      this.guardados.set(nome, g);
    }
    return g;
  }

  private async disparar(nome: string, ganho: number, tom = 1, espera = 0, para?: AudioNode) {
    if (!this.ctx || this.recolhido === 'silencio') return;
    const pedido = this.ctx.currentTime;
    const som = await this.trazer(nome);
    // Chegou tarde demais para fazer sentido na cena.
    if (!som || this.ctx.currentTime - pedido > 1.5 + espera) return;
    const fonte = this.ctx.createBufferSource();
    fonte.buffer = som;
    fonte.playbackRate.value = tom;
    const volume = this.ctx.createGain();
    volume.gain.value = ganho;
    fonte.connect(volume).connect(para ?? this.efeitos);
    fonte.start(Math.max(this.ctx.currentTime, pedido + espera));
    fonte.onended = () => volume.disconnect();
  }

  private repetir(nome: string, som: AudioBuffer, para: AudioNode, quando = 0, desde?: number) {
    const ctx = this.ctx!;
    const periodo = this.periodos[nome] ?? som.duration - FOLGA_S;
    const fonte = ctx.createBufferSource();
    fonte.buffer = som;
    fonte.loop = true;
    fonte.loopStart = FOLGA_S;
    fonte.loopEnd = FOLGA_S + periodo;
    const volume = ctx.createGain();
    volume.gain.value = 0;
    fonte.connect(volume).connect(para);
    fonte.start(quando, FOLGA_S + (desde ?? Math.random() * periodo));
    return { fonte, volume };
  }

  // ------------------------------------------------------------ lugar

  private arrumarLugar(): void {
    if (!this.ctx) return;
    const alvo = misturar(this.som, this.clima);
    for (const nome of new Set([...Object.keys(alvo), ...this.lacos.keys()]))
      void this.porLaco(nome, alvo[nome] ?? 0);
  }

  private async porLaco(nome: string, ganho: number): Promise<void> {
    let l = this.lacos.get(nome);
    if (!l) {
      if (!ganho) return;
      const som = await this.trazer(nome);
      // Enquanto o arquivo vinha, a cena pode ter mudado.
      ganho = misturar(this.som, this.clima)[nome] ?? 0;
      l = this.lacos.get(nome);
      if (!som || (!l && !ganho)) return;
      if (!l) this.lacos.set(nome, (l = { ...this.repetir(nome, som, this.lugar), mudoDesde: 0 }));
    }
    l.mudoDesde = ganho ? 0 : l.mudoDesde || this.ctx!.currentTime;
    this.levar(l.volume.gain, ganho, 2.4);
  }

  /** Quatro vezes por segundo: sons soltos, corpo, voltas da trilha e limpeza. */
  private tique(): void {
    const ctx = this.ctx!;
    const agora = ctx.currentTime;
    for (const [nome, l] of this.lacos) {
      if (!l.mudoDesde || agora - l.mudoDesde < 8) continue;
      l.fonte.stop();
      l.volume.disconnect();
      this.lacos.delete(nome);
    }
    if (this.recolhido !== 'nada') return;
    for (const a of LUGARES[this.som]?.avulsos ?? []) {
      const quando = this.proximos.get(a);
      if (quando !== undefined && agora < quando) continue;
      this.proximos.set(a, agora + entre(...a.cada));
      if (quando !== undefined && (a.quando?.(this.clima) ?? true))
        void this.disparar(sortear(a.sons), a.ganho * entre(0.5, 1), entre(0.92, 1.06));
    }
    this.pulsar(agora);
    this.arrumarTrilha(6);
  }

  private pulsar(agora: number): void {
    const { coracao, folego } = this.sensacao;
    // Marca as batidas um pouco adiante, para o compasso não depender do relógio da página.
    if (coracao > 0.1) {
      this.proximaBatida = Math.max(this.proximaBatida, agora);
      while (this.proximaBatida < agora + 0.5) {
        const espera = this.proximaBatida - agora;
        void this.disparar(CORACAO, 0.18 + coracao * 0.42, 1 + coracao * 0.12, espera, this.intimo);
        this.proximaBatida += 60 / (66 + coracao * 58);
      }
    }
    if (folego > 0.1 && agora >= this.proximoFolego && !this.voz) {
      const tom = 1 + folego * 0.35;
      void this.disparar(FOLEGO, 0.12 + folego * 0.3, tom, 0, this.intimo);
      this.proximoFolego = agora + 3 / tom + 0.7 * (1 - folego);
    }
  }

  // ------------------------------------------------------------ trilha

  private async abrirTrilha(): Promise<void> {
    const sons = await Promise.all(CAMADAS_DA_TRILHA.map((n) => this.trazer(n)));
    // Todas começam juntas e assim ficam: têm o mesmo tamanho.
    this.inicioDaTrilha = this.ctx!.currentTime + 0.1;
    sons.forEach((som, i) => {
      if (!som) return;
      const nome = CAMADAS_DA_TRILHA[i]!;
      this.camadas[i] = this.repetir(nome, som, this.musica, this.inicioDaTrilha, 0).volume;
    });
    this.arrumarTrilha(6);
  }

  private arrumarTrilha(s: number): void {
    if (!this.ctx || !this.camadas.length) return;
    const periodo = this.periodos[CAMADAS_DA_TRILHA[0]] ?? 66;
    const volta = Math.max(0, Math.floor((this.ctx.currentTime - this.inicioDaTrilha) / periodo));
    camadasDaTrilha(this.tensao, volta).forEach((g, i) => {
      if (this.camadas[i]) this.levar(this.camadas[i].gain, g, s);
    });
  }

  // ------------------------------------------------------------ telefone

  private async abrirLinha(nome: string): Promise<void> {
    if (!this.ctx) return;
    const som = await this.trazer(nome);
    if (!som || this.linha) return;
    this.linha = this.repetir(nome, som, this.intimo);
    this.levar(this.linha.volume.gain, 1.6, 0.15);
    // Se a voz não vier, a linha não fica aberta para sempre.
    const minha = this.linha;
    setTimeout(() => this.linha === minha && !this.voz && this.fecharLinha(), 6000);
  }

  private fecharLinha(): void {
    const l = this.linha;
    if (!l) return;
    this.linha = null;
    this.levar(l.volume.gain, 0, 0.12);
    l.fonte.stop(this.ctx!.currentTime + 0.5);
  }
}
