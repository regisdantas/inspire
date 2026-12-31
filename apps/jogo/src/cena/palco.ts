import { dormir, type Encenador, type Passo, type ServicoDeVoz } from '@inspire/cliente';
import type {
  Batida,
  Cenario,
  ParteBatida,
  Posicao,
  Vetor3,
  VozSintetica,
} from '@inspire/contratos';
import { Color, WebGLRenderer, PCFShadowMap, NoToneMapping, LinearSRGBColorSpace } from 'three';
import { tela, type Legenda } from '../tela.ts';
import type { Ator } from './ator.ts';
import { Cinegrafista, duracaoDoPlano } from './camera.ts';
import { clipeDe } from './gestos.ts';
import { FORMAS_SIMPLES, Mundo, type Fabrica } from './mundo.ts';
import { planoDaParte } from './planos.ts';
import { Pintura, PROPORCAO_DE_PIXEL, type Qualidade } from './pos.ts';
import { SEM_SOM, type Sonoplastia } from './sonoplastia.ts';

const NARRADOR: VozSintetica = { genero: 'feminina', preferidas: [], ritmo: 1, filtro: 'nenhum' };
/** Tempo de ler uma legenda que ninguém diz em voz alta. */
const LER_MS = { base: 700, por_letra: 34 };
const ESCURECER_MS = 650;
const CARTAO_MS = 2100;
/** Destino que não é um ponto do chão, e sim uma câmera do lugar. */
const IMAGEM_FIXA = 'camera:';
/** Metros a pé que cabem em cena. Acima disso, um corte encurta o caminho. */
const ANDAR_NO_MAXIMO = 7;
const VELOCIDADE_A_PE = { andar: 1.25, correr: 3.1 };

export interface OpcoesDoPalco {
  voz: ServicoDeVoz;
  qualidade: Qualidade;
  fabrica?: Fabrica;
  som?: Sonoplastia;
  /** Acelera esperas que não são da voz. Só os testes usam. */
  pressa?: number;
}

/** Encena as batidas em 3D. Só obedece ao que veio do servidor: nada da história é decidido aqui. */
export class Palco implements Encenador {
  readonly tela3d = document.createElement('canvas');
  private readonly voz: ServicoDeVoz;
  private readonly som: Sonoplastia;
  private fabrica: Fabrica;
  private readonly pressa: number;
  private readonly placa: WebGLRenderer;
  private readonly pintura: Pintura;
  private readonly cine: Cinegrafista;
  private mundo: Mundo | null = null;
  private qualidade: Qualidade;
  private reduzido = false;
  private cena: string | null = null;
  private escuroAlvo = 1;
  private pulso: { cor: Color; forca: number; idade: number } | null = null;
  private corpo = { coracao: 0, bordas: 0, borrado: 0, calor: 0, clarao: 0 };
  private relogio = 0;
  private ultimoQuadro = 0;
  private pedido = 0;
  private medida = { quadros: 0, desde: 0 };

  constructor(o: OpcoesDoPalco) {
    this.voz = o.voz;
    this.som = o.som ?? SEM_SOM;
    this.fabrica = o.fabrica ?? FORMAS_SIMPLES;
    this.pressa = o.pressa ?? 1;
    this.qualidade = o.qualidade;
    this.placa = new WebGLRenderer({
      canvas: this.tela3d,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.placa.toneMapping = NoToneMapping;
    this.placa.outputColorSpace = LinearSRGBColorSpace;
    this.placa.shadowMap.enabled = true;
    this.placa.shadowMap.type = PCFShadowMap;
    this.placa.info.autoReset = false;
    this.pintura = new Pintura(o.qualidade);
    this.cine = new Cinegrafista(() => this.mundo?.enquadravel() ?? null);
    this.tela3d.setAttribute('role', 'img');
    this.tela3d.setAttribute('aria-label', 'Cena');
    tela.subscribe((agora, antes) => {
      if (agora.angulo !== antes.angulo) this.cine.travar(agora.angulo);
    });
  }

  // ------------------------------------------------------------ montagem

  /** Constrói o mundo de um mapa. Repetir com o mesmo cenário só limpa o elenco. */
  montar(cenario: Cenario): void {
    if (this.mundo?.cenario.mapa !== cenario.mapa) {
      this.mundo?.descartar();
      this.mundo = new Mundo(cenario, this.fabrica);
      this.mundo.clima.aoTrovejar = () => this.som.trovao();
      this.mundo.aoPisar = (naTerra, forca) => this.som.passo(naTerra, forca);
      this.mundo.aliviar(this.qualidade === 'baixa');
      this.aquecer(this.mundo);
    }
    for (const id of this.mundo.presentes()) this.mundo.retirar(id);
    this.cena = null;
    this.escuroAlvo = 1;
    this.pintura.imagem.escuro = 1;
    tela.setState({ legenda: null, cartao: null });
  }

  /**
   * Prepara de uma vez os programas de vídeo do mapa inteiro, enquanto a tela ainda está escura.
   * Sem isso, a placa para a imagem na primeira vez em que cada lugar aparece.
   */
  private aquecer(mundo: Mundo): void {
    void this.placa.compileAsync(mundo.cena, this.cine.camera).catch(() => undefined);
  }

  /** Troca as formas simples pela arte final. Vale para o próximo mundo montado. */
  vestir(fabrica: Fabrica): void {
    this.fabrica = fabrica;
    this.mundo?.descartar();
    this.mundo = null;
  }

  configurar(o: { qualidade: Qualidade; reduzido: boolean }): void {
    this.reduzido = o.reduzido;
    this.cine.movimentoReduzido = o.reduzido;
    if (o.qualidade === this.qualidade) return;
    this.qualidade = o.qualidade;
    this.mundo?.aliviar(o.qualidade === 'baixa');
    this.redimensionar(true);
  }

  iniciar(): void {
    if (this.pedido) return;
    let ultimoDesenho = -Infinity;
    const laco = (agora: number) => {
      this.pedido = requestAnimationFrame(laco);
      const dt = Math.min(0.1, (agora - this.ultimoQuadro) / 1000);
      this.ultimoQuadro = agora;
      // Nos testes a história anda acelerada e a placa é simulada: poucas imagens bastam.
      if (this.pressa > 1 && agora - ultimoDesenho < 500) return this.avancar(dt);
      ultimoDesenho = agora;
      this.quadro(dt);
    };
    this.ultimoQuadro = performance.now();
    this.pedido = requestAnimationFrame(laco);
  }

  parar(): void {
    cancelAnimationFrame(this.pedido);
    this.pedido = 0;
    this.som.recolher('silencio');
  }

  private redimensionar(forcar = false): void {
    const { clientWidth: l, clientHeight: a } = this.tela3d;
    if (!l || !a) return;
    const densidade = Math.min(window.devicePixelRatio, PROPORCAO_DE_PIXEL[this.qualidade]);
    const [largura, altura] = [Math.round(l * densidade), Math.round(a * densidade)];
    if (!forcar && this.tela3d.width === largura && this.tela3d.height === altura) return;
    this.placa.setSize(largura, altura, false);
    this.pintura.redimensionar(largura, altura, this.qualidade);
    this.cine.redimensionar(largura, altura);
  }

  // ------------------------------------------------------------ batida

  comecar(batida: Batida): Passo[] {
    const novaCena = batida.cena.id !== this.cena;
    const partida = this.cena === null;
    this.cena = batida.cena.id;
    const abertura = this.abrir(batida, novaCena, partida);
    return [abertura, ...batida.partes.map((p) => this.passo(batida, p))];
  }

  terminar(): void {
    tela.setState({ legenda: null });
    this.som.sobVoz(null);
  }

  /** Mostra como uma batida já exibida terminou: de onde a sessão continua. */
  retomar(batida: Batida): void {
    const mundo = this.mundo!;
    this.preparar(batida, true);
    this.sentir(batida);
    this.pulso = null;
    for (const p of batida.partes) {
      if (p.objeto) mundo.mudarObjeto(p.objeto.id, p.objeto.estado);
      if (!p.destino || !p.personagem || p.destino.ponto.startsWith(IMAGEM_FIXA)) continue;
      mundo.colocar({
        personagem: p.personagem,
        posicao: p.destino,
        postura: 'em_pe',
        expressao: p.expressao,
      });
    }
    this.voltarAoLugarDela();
    this.cena = batida.cena.id;
    this.escuroAlvo = 0;
    this.cine.respirar();
  }

  /** Monta uma batida parada, já iluminada: serve ao ensaio fotográfico. */
  ensaiar(batida: Batida): void {
    this.preparar(batida, true);
    this.sentir(batida);
    const p = batida.partes[0]!;
    if (p.destino?.ponto.startsWith(IMAGEM_FIXA)) this.mostrarImagemFixa(p, p.destino);
    else void this.atuar(p, new AbortController().signal);
    this.escuroAlvo = 0;
    this.pintura.imagem.escuro = 0;
  }

  /** A próxima cena ainda está sendo escrita: mar, respiração e câmera lenta. */
  respirar(): void {
    this.cine.respirar();
  }

  /** Põe tudo no lugar para a batida começar. Troca de cena ou de lugar passa pelo escuro. */
  private abrir(batida: Batida, novaCena: boolean, partida: boolean): Passo {
    const mundo = this.mundo;
    const heroi = batida.elenco.find((a) => a.personagem === mundo?.cenario.protagonista);
    const saltou =
      partida ||
      (heroi !== undefined && mundo?.posicaoDe(heroi.personagem)?.lugar !== heroi.posicao.lugar);
    const corte = novaCena || saltou || batida.transicao !== 'nenhuma';
    const duracao = corte ? ESCURECER_MS * 2 + (novaCena ? CARTAO_MS : 0) : 0;
    return {
      junto: false,
      estimar: () => duracao / this.pressa,
      executar: async (sinal) => {
        if (corte) {
          await this.apagar(sinal);
          this.preparar(batida, true);
          if (novaCena) {
            tela.setState({ cartao: { titulo: batida.cena.titulo, hora: batida.relogio } });
            await this.esperar(CARTAO_MS, sinal);
            tela.setState({ cartao: null });
          }
          this.escuroAlvo = 0;
          await this.esperar(ESCURECER_MS, sinal);
        } else this.preparar(batida, false);
        this.sentir(batida);
      },
    };
  }

  private preparar(batida: Batida, imediato: boolean): void {
    const mundo = this.mundo;
    if (!mundo) return;
    const heroi = batida.elenco.find((a) => a.personagem === mundo.cenario.protagonista);
    for (const id of mundo.presentes()) {
      if (!batida.elenco.some((a) => a.personagem === id)) mundo.retirar(id);
    }
    const fica = (a: Batida['elenco'][number]) => {
      const antes = mundo.posicaoDe(a.personagem);
      const mesmo = antes?.lugar === a.posicao.lugar && antes.ponto === a.posicao.ponto;
      return mesmo && !imediato;
    };
    for (const a of batida.elenco) if (!fica(a)) mundo.soltarVaga(a.personagem);
    for (const a of batida.elenco) {
      if (fica(a)) {
        const ator = mundo.ator(a.personagem);
        ator?.expressar(a.expressao);
        ator?.posar(a.postura);
      } else mundo.colocar(a);
    }
    if (heroi && mundo.lugarAtual.id !== heroi.posicao.lugar) mundo.irPara(heroi.posicao.lugar);
    mundo.definirAmbiente(batida.ambiente, imediato);
    for (const [id, estado] of Object.entries(batida.ambiente.objetos))
      mundo.mudarObjeto(id, estado);
    mundo.parceiro = this.parceiroDe(batida);
    this.som.ambiente(batida.ambiente.som, batida.ambiente);
    this.som.trilha(batida.ambiente.trilha);
    this.cine.novaBatida();
    const primeira = batida.partes[0]!;
    const plano = planoDaParte(batida, primeira.id);
    if (plano && imediato) this.cine.cortar(plano, 4000);
    this.tela3d.dataset.lugar = mundo.lugarAtual.id;
    this.tela3d.dataset.batida = String(batida.numero);
  }

  /** Quem mais contracena com ela nesta batida. */
  private parceiroDe(batida: Batida): string | null {
    const heroi = this.mundo?.cenario.protagonista;
    const conta = new Map<string, number>();
    for (const p of batida.partes) {
      if (p.personagem && p.personagem !== heroi)
        conta.set(p.personagem, (conta.get(p.personagem) ?? 0) + 1);
    }
    const presentes = batida.elenco.map((a) => a.personagem).filter((id) => id !== heroi);
    return presentes.sort((a, b) => (conta.get(b) ?? 0) - (conta.get(a) ?? 0))[0] ?? null;
  }

  /** Sensações no corpo e na imagem, e a luz que pulsa quando a inspiração entra em efeito. */
  private sentir(batida: Batida): void {
    const mundo = this.mundo;
    if (!mundo) return;
    const de = (efeito: string) =>
      (batida.corpo.find((e) => e.efeito === efeito)?.intensidade ?? 0) / 5;
    mundo.ator(mundo.cenario.protagonista)?.sentir(batida.corpo);
    this.corpo = {
      coracao: de('batida_do_coracao'),
      bordas: de('mao_no_peito_bordas_escuras'),
      borrado: de('bordas_borradas'),
      calor: Math.max(de('tom_quente'), de('rubor') * 0.5),
      clarao: de('clarao') * 0.5,
    };
    this.cine.tremores = {
      respiracao: Math.max(de('respiracao_audivel'), de('respiracao_pesada') * 0.7),
      vertigem: de('inclinacao_da_camera'),
      peso: de('passos_lentos'),
      estremecimento: de('estremecimento'),
    };
    this.som.corpo({
      coracao: this.corpo.coracao,
      folego: this.cine.tremores.respiracao,
      abafado: de('som_abafado'),
    });
    const mais = [...batida.pulso].sort((a, b) => b.forca - a.forca)[0];
    this.pulso = mais ? { cor: new Color(mais.cor), forca: mais.forca / 5, idade: 0 } : null;
  }

  // ------------------------------------------------------------ partes

  private passo(batida: Batida, p: ParteBatida): Passo {
    const estimar = () => this.duracao(p);
    return {
      junto: p.inicio === 'junto',
      estimar,
      executar: async (sinal) => {
        const mundo = this.mundo;
        if (!mundo) return;
        let plano = batida.planos.find((x) => x.parte === p.id);
        if (p.destino?.ponto.startsWith(IMAGEM_FIXA)) {
          this.mostrarImagemFixa(p, p.destino);
          plano = undefined;
        } else if (this.voltarAoLugarDela() || this.cine.semPlano) {
          plano ??= planoDaParte(batida, p.id);
        }
        const encena = this.atuar(p, sinal);
        if (plano) {
          this.cine.cortar(
            plano,
            duracaoDoPlano(batida, plano, (id) =>
              this.duracao(batida.partes.find((x) => x.id === id)!),
            ),
          );
        }
        await Promise.all([encena, this.dizer(p, sinal), this.esperar(p.duracao_minima_ms, sinal)]);
      },
    };
  }

  private mostrarImagemFixa(p: ParteBatida, destino: Posicao): void {
    const mundo = this.mundo!;
    if (mundo.lugarAtual.id !== destino.lugar) mundo.irPara(destino.lugar);
    const id = destino.ponto.slice(IMAGEM_FIXA.length);
    const c = mundo.lugarAtual.cameras.find((x) => x.id === id) ?? mundo.lugarAtual.cameras[0]!;
    this.cine.fixar(
      { posicao: c.posicao, alvo: c.alvo, abertura: c.abertura, segue: null },
      this.duracao(p) * 1.6,
    );
  }

  /** Depois de uma imagem de outro lugar, a cena volta para onde a protagonista está. */
  private voltarAoLugarDela(): boolean {
    const mundo = this.mundo!;
    const dela = mundo.posicaoDe(mundo.cenario.protagonista)?.lugar;
    if (!dela || dela === mundo.lugarAtual.id) return false;
    mundo.irPara(dela);
    return true;
  }

  private duracao(p: ParteBatida): number {
    const clipe = clipeDe(p.animacao);
    const gesto = clipe && !clipe.repete ? clipe.dura * 1000 : 0;
    const anda =
      p.destino && p.personagem && !p.destino.ponto.startsWith(IMAGEM_FIXA)
        ? this.tempoDeCaminhada(p.personagem, p.destino, p.animacao)
        : 0;
    const texto = this.falada(p)
      ? this.voz.estimar(this.pedidoDeVoz(p))
      : this.leitura(p) / this.pressa;
    return Math.max(texto, Math.max(p.duracao_minima_ms, gesto, anda) / this.pressa);
  }

  private leitura(p: ParteBatida): number {
    return p.texto
      ? LER_MS.base + (p.texto.length * LER_MS.por_letra * 2) / this.voz.velocidade
      : 0;
  }

  private tempoDeCaminhada(quem: string, para: Posicao, animacao: string | null): number {
    const mundo = this.mundo;
    const de = mundo?.posicaoDe(quem);
    if (!mundo || !de) return 0;
    if (!mundo.daParaIrAPe(de, para)) return 1600 + ESCURECER_MS * 2;
    const [a, b] = [mundo.ponto(de).posicao, mundo.ponto(para).posicao];
    const metros = Math.min(ANDAR_NO_MAXIMO, Math.hypot(a[0] - b[0], a[2] - b[2]) * 1.2);
    return (metros / VELOCIDADE_A_PE[animacao === 'correr' ? 'correr' : 'andar']) * 1000 + 500;
  }

  private falada = (p: ParteBatida) => p.tipo === 'fala' || p.tipo === 'pensamento';

  private pedidoDeVoz(p: ParteBatida) {
    const dono = this.mundo?.cenario.personagens.find((x) => x.id === p.personagem);
    return {
      texto: p.texto,
      voz: dono?.voz ?? NARRADOR,
      modo: p.tipo === 'pensamento' ? ('pensamento' as const) : ('fala' as const),
      audio: p.audio,
    };
  }

  private async dizer(p: ParteBatida, sinal: AbortSignal): Promise<void> {
    if (!p.texto) return;
    const dono = this.mundo?.cenario.personagens.find((x) => x.id === p.personagem);
    const tipo: Legenda['tipo'] = this.falada(p) ? (p.tipo as 'fala' | 'pensamento') : 'narracao';
    let legenda: Legenda | null = null;
    const mostrar = (texto: string) => {
      legenda = { tipo, nome: tipo === 'fala' ? (dono?.nome ?? null) : null, texto };
      tela.setState({ legenda });
    };
    if (tipo === 'narracao') {
      mostrar(p.texto);
      await this.esperar(this.leitura(p), sinal);
    } else {
      const ator = p.personagem ? this.mundo?.atores.get(p.personagem) : undefined;
      this.som.sobVoz(tipo);
      if (tipo === 'fala') ator?.falar(true);
      await this.voz.falar({ ...this.pedidoDeVoz(p), aoTrecho: mostrar }, sinal);
      ator?.falar(false);
      this.som.sobVoz(null);
    }
    if (tela.getState().legenda === legenda) tela.setState({ legenda: null });
  }

  /** Corpo, olhar, rosto, objeto e deslocamento de uma parte. */
  private async atuar(p: ParteBatida, sinal: AbortSignal): Promise<void> {
    const mundo = this.mundo!;
    if (p.som) this.som.tocar(p.som);
    const ator = p.personagem ? mundo.ator(p.personagem) : null;
    const emCena = p.personagem !== null && mundo.posicaoDe(p.personagem) !== undefined;
    if (!ator || !emCena || !p.personagem) {
      this.mexer(p);
      return;
    }
    ator.expressar(p.expressao);
    this.dirigirOlhares(p, ator);
    if (p.destino && !p.destino.ponto.startsWith(IMAGEM_FIXA)) {
      const de = mundo.posicaoDe(p.personagem)!;
      const muda = de.lugar !== p.destino.lugar || de.ponto !== p.destino.ponto;
      if (muda) await this.deslocar(p.personagem, ator, p.destino, p.animacao === 'correr', sinal);
      if (sinal.aborted) return;
    }
    const clipe = this.gesto(p, ator);
    if (p.objeto) {
      if (clipe) await this.esperar(clipe.dura * (clipe.contato ?? 0.5) * 1000, sinal);
      if (!sinal.aborted) this.mexer(p);
    }
    if (clipe && !clipe.repete) {
      await this.esperar(clipe.dura * (p.objeto ? 1 - (clipe.contato ?? 0.5) : 1) * 1000, sinal);
    }
  }

  /** O objeto muda de estado, com o seu barulho, a não ser que a parte já traga um som do mapa. */
  private mexer(p: ParteBatida): void {
    if (!p.objeto) return;
    const mudanca = this.mundo!.mudarObjeto(p.objeto.id, p.objeto.estado);
    if (!p.som) this.som.objeto(mudanca);
  }

  private gesto(p: ParteBatida, ator: Ator) {
    if (p.animacao && !['andar', 'correr'].includes(p.animacao)) return ator.atuar(p.animacao);
    if (p.tipo === 'fala') return ator.atuar('falar');
    // Aperto no peito forte: a mão sobe sozinha quando ela só pensa.
    if (p.tipo === 'pensamento' && this.corpo.bordas >= 0.6) return ator.atuar('mao_no_peito');
    if (p.tipo !== 'pensamento') ator.parar();
    return null;
  }

  /** Quem age olha para o alvo; quem está junto olha para quem fala. */
  private dirigirOlhares(p: ParteBatida, ator: Ator): void {
    const mundo = this.mundo!;
    const quem = p.personagem!;
    const heroi = mundo.cenario.protagonista;
    const outro = quem === heroi ? mundo.parceiro : heroi;
    const alvo =
      mundo.alvoDoOlhar(p.olhar, quem) ??
      (p.tipo === 'fala' && outro ? (mundo.atores.get(outro)?.corpo().olhos ?? null) : null);
    ator.olhar(alvo);
    if (quem === heroi) mundo.fixarOlhar(alvo);
    if (p.tipo !== 'fala') return;
    const olhos = ator.corpo().olhos;
    for (const id of mundo.presentes()) if (id !== quem) mundo.atores.get(id)?.olhar(olhos);
    if (quem !== heroi) mundo.fixarOlhar(olhos);
  }

  // ------------------------------------------------------------ deslocamento

  private async deslocar(
    quem: string,
    ator: Ator,
    para: Posicao,
    correndo: boolean,
    sinal: AbortSignal,
  ): Promise<void> {
    const mundo = this.mundo!;
    const de = mundo.posicaoDe(quem)!;
    const { posicao, rotacao } = mundo.vaga(para, quem);
    const heroi = quem === mundo.cenario.protagonista;
    const velocidade = VELOCIDADE_A_PE[correndo ? 'correr' : 'andar'];
    ator.olhar(null);
    const andar = async (pontos: Vetor3[], final: number) => {
      const metros = comprimento(ator.corpo().pes, pontos);
      const chegou = ator.ir(pontos, final, correndo);
      // Aba escondida para os quadros: o relógio garante que a cena não fique presa.
      await Promise.race([chegou, this.esperar((metros / velocidade) * 1700 + 1500, sinal)]);
    };
    if (mundo.daParaIrAPe(de, para)) {
      let pontos = mundo.caminho(quem, posicao);
      const inicio = ator.corpo().pes;
      if (comprimento(inicio, pontos) > ANDAR_NO_MAXIMO) {
        await andar(
          aparar(inicio, pontos, ANDAR_NO_MAXIMO / 2, 'comeco'),
          Math.atan2(posicao[0] - inicio[0], posicao[2] - inicio[2]),
        );
        if (sinal.aborted) return;
        pontos = aparar(inicio, pontos, ANDAR_NO_MAXIMO / 2, 'fim');
        const [antes, depois] = [pontos[0]!, pontos[1] ?? posicao];
        ator.colocar(antes, Math.atan2(depois[0] - antes[0], depois[2] - antes[2]), 'em_pe');
        pontos = pontos.slice(1);
      }
      if (heroi && mundo.lugarAtual.id !== para.lugar) mundo.irPara(para.lugar);
      if (!sinal.aborted) await andar(pontos, rotacao);
      if (ator.andando) ator.colocar(posicao, rotacao, 'em_pe');
    } else {
      // Outro lugar do mundo: sai andando, escurece e reaparece lá.
      const inicio = ator.corpo().pes;
      const rumo = Math.atan2(posicao[0] - inicio[0], posicao[2] - inicio[2]);
      const saida: Vetor3 = [
        inicio[0] + Math.sin(rumo) * 1.6,
        inicio[1],
        inicio[2] + Math.cos(rumo) * 1.6,
      ];
      await andar(mundo.caminho(quem, saida), rumo);
      if (heroi) await this.apagar(sinal);
      if (sinal.aborted) return;
      ator.colocar(posicao, rotacao, 'em_pe');
      if (heroi) {
        mundo.irPara(para.lugar);
        mundo.registrar(quem, para);
        this.cine.novaBatida();
        this.cine.cortar(
          { parte: '', angulo: 'geral', alvo: 'personagem', alvo_id: quem, movimento: 'parada' },
          4000,
        );
        this.escuroAlvo = 0;
        await this.esperar(ESCURECER_MS, sinal);
      }
    }
    mundo.registrar(quem, para);
    if (!heroi && mundo.lugarDe(para.lugar).conjunto !== mundo.lugarAtual.conjunto)
      mundo.retirar(quem);
    this.tela3d.dataset.lugar = mundo.lugarAtual.id;
  }

  private async apagar(sinal: AbortSignal): Promise<void> {
    this.escuroAlvo = 1;
    if (this.pintura.imagem.escuro < 0.98) await this.esperar(ESCURECER_MS, sinal);
  }

  private esperar(ms: number, sinal: AbortSignal): Promise<void> {
    return ms > 0 ? dormir(ms / this.pressa, sinal) : Promise.resolve();
  }

  // ------------------------------------------------------------ quadro

  quadro(dt: number): void {
    this.redimensionar();
    this.avancar(dt);
    this.desenhar(dt);
  }

  /** Anda com o mundo sem desenhar. */
  avancar(dt: number): void {
    const mundo = this.mundo;
    if (!mundo) return;
    this.relogio += dt;
    const i = this.pintura.imagem;
    i.escuro +=
      Math.sign(this.escuroAlvo - i.escuro) *
      Math.min(Math.abs(this.escuroAlvo - i.escuro), (dt * 1000 * this.pressa) / ESCURECER_MS);
    this.pulsar(dt, mundo);
    const suave = Math.min(1, dt * 1.5);
    const c = this.corpo;
    i.bordas_escuras += (c.bordas - i.bordas_escuras) * suave;
    i.bordas_borradas += (c.borrado - i.bordas_borradas) * suave;
    i.calor += (c.calor - i.calor) * suave;
    i.clarao += (c.clarao - i.clarao) * suave;
    // Duas batidas e uma pausa, mais rápidas quanto mais forte.
    const fase = (this.relogio * (1 + c.coracao * 0.9)) % 1;
    const toque =
      Math.exp(-(((fase - 0.1) / 0.05) ** 2)) + 0.6 * Math.exp(-(((fase - 0.32) / 0.05) ** 2));
    i.batida = this.reduzido ? 0 : toque * c.coracao;

    mundo.atualizar(dt, this.cine.camera.position, this.cine.foco);
    this.cine.atualizar(dt);
    if (this.tela3d.dataset.angulo !== this.cine.angulo)
      this.tela3d.dataset.angulo = this.cine.angulo;
  }

  desenhar(dt: number): void {
    const mundo = this.mundo;
    if (!mundo || !this.tela3d.width) return;
    this.placa.info.reset();
    this.pintura.desenhar(this.placa, mundo.cena, this.cine.camera, mundo.clima.paleta, dt);
    this.medir();
  }

  private pulsar(dt: number, mundo: Mundo): void {
    const i = this.pintura.imagem;
    const p = this.pulso;
    let forca = 0;
    if (p && !this.reduzido) {
      p.idade += dt;
      // Sobe rápido, pulsa duas vezes e some.
      const envelope = Math.min(1, p.idade / 0.5) * Math.max(0, 1 - p.idade / 5);
      forca = envelope * (0.7 + 0.3 * Math.sin(p.idade * 3.6)) * (0.35 + p.forca * 0.65);
      i.cor_pulso.copy(p.cor);
      if (p.idade > 5) this.pulso = null;
      mundo.clima.pulsar(p.cor, forca * 0.9);
    } else mundo.clima.pulsar(i.cor_pulso, 0);
    i.pulso = forca * 0.55;
  }

  /** Medidas no próprio elemento: servem aos testes e ao diagnóstico, sem nada global. */
  private medir(): void {
    const m = this.medida;
    m.quadros++;
    const segundos = (performance.now() - m.desde) / 1000;
    if (segundos < 1) return;
    this.tela3d.dataset.quadros = String(Math.round(m.quadros / segundos));
    this.anotarCusto();
    this.medida = { quadros: 0, desde: performance.now() };
  }

  private anotarCusto(): void {
    const { calls, triangles } = this.placa.info.render;
    this.tela3d.dataset.chamadas = String(calls);
    this.tela3d.dataset.triangulos = String(triangles);
  }

  /** Uma foto: anda alguns segundos sem desenhar e desenha uma vez. */
  fotografar(batida: Batida, segundos: number): Record<string, string | undefined> {
    this.redimensionar();
    this.ensaiar(batida);
    for (let t = 0; t < segundos; t += 1 / 30) this.avancar(1 / 30);
    this.desenhar(1 / 30);
    this.anotarCusto();
    const tudo = { ...this.tela3d.dataset };
    // De novo, sem refazer as sombras: sobra o que a câmera de fato vê.
    this.placa.shadowMap.autoUpdate = false;
    this.desenhar(0);
    this.anotarCusto();
    this.placa.shadowMap.autoUpdate = true;
    return { ...tudo, visiveis: this.tela3d.dataset.triangulos };
  }
}

function comprimento(de: Vetor3, pontos: readonly Vetor3[]): number {
  let [total, a] = [0, de];
  for (const b of pontos) {
    total += Math.hypot(b[0] - a[0], b[2] - a[2]);
    a = b;
  }
  return total;
}

/** Fica só com os primeiros ou os últimos metros de um caminho. */
export function aparar(
  de: Vetor3,
  pontos: readonly Vetor3[],
  metros: number,
  lado: 'comeco' | 'fim',
): Vetor3[] {
  const linha = lado === 'comeco' ? [de, ...pontos] : [de, ...pontos].reverse();
  const saida: Vetor3[] = [linha[0]!];
  let falta = metros;
  for (let i = 1; i < linha.length && falta > 0; i++) {
    const [a, b] = [linha[i - 1]!, linha[i]!];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const t = d > falta ? falta / d : 1;
    saida.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    falta -= d;
  }
  return lado === 'comeco' ? saida.slice(1) : saida.reverse();
}
