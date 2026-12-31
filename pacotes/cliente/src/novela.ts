import type {
  Batida,
  CodigoErro,
  Conducao,
  DadosDoCliente,
  Desfecho,
  Emocao,
  EscolhaTemperamento,
  EtapaTick,
  Gasto,
  MensagemServidor,
  Papel,
  Registro,
  ResumoMapa,
  ResumoSessao,
  RetratoDebug,
  Cenario,
} from '@inspire/contratos';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { Conexao, ErroDoServidor, type Ligacao, type Soquete } from './conexao.ts';
import { Maestro, type Encenador, type Modo } from './maestro.ts';

export interface Aviso {
  codigo: CodigoErro | 'local';
  mensagem: string;
  tentar_de_novo: boolean;
}

export interface EstadoNovela {
  ligacao: Ligacao;
  mapas: ResumoMapa[];
  sessoes: ResumoSessao[];
  sessao: ResumoSessao | null;
  cenario: Cenario | null;
  conducao: Conducao;
  gasto: Gasto | null;
  modo: Modo;
  /** Última batida exibida por inteiro e a que está na tela. */
  exibida: number;
  em_cena: Batida | null;
  ultima: Batida | null;
  esperando: boolean;
  calculando: EtapaTick | null;
  /** Instante, em `performance.now()`, em que a roda libera de novo. */
  livre_em: number;
  cooldown_ms: number;
  ultima_inspiracao: { emocao: Emocao; intensidade: number; em: number } | null;
  aviso: Aviso | null;
  desfecho: Desfecho | null;
  revendo: boolean;
  /** Só no painel: o que há por dentro, já no tempo da cena exibida. */
  retrato: RetratoDebug | null;
  registros: Registro[];
}

const INICIAL: EstadoNovela = {
  ligacao: 'conectando',
  mapas: [],
  sessoes: [],
  sessao: null,
  cenario: null,
  conducao: { condutor: null, voce: false },
  gasto: null,
  modo: 'parado',
  exibida: 0,
  em_cena: null,
  ultima: null,
  esperando: false,
  calculando: null,
  livre_em: 0,
  cooldown_ms: 2000,
  ultima_inspiracao: null,
  aviso: null,
  desfecho: null,
  revendo: false,
  retrato: null,
  registros: [],
};

/** Tudo o que uma tela sabe fazer com a novela. O jogo e o painel usam a mesma. */
export class Novela {
  readonly estado: StoreApi<EstadoNovela> = createStore(() => INICIAL);
  readonly conexao: Conexao;
  readonly maestro: Maestro;
  private readonly papel: Papel;
  private readonly encenador: Encenador;
  private readonly retratos = new Map<number, RetratoDebug>();
  private conduzia = false;
  private retomar: Exclude<Modo, 'parado'> = 'passo';
  private confirmar_gasto = false;

  constructor(o: { papel: Papel; encenador: Encenador; soquete: () => Soquete }) {
    this.papel = o.papel;
    this.encenador = o.encenador;
    this.conexao = new Conexao(o.soquete);
    this.conexao.aoMudar = (ligacao) => {
      this.mudar({ ligacao });
      if (ligacao === 'aberta') void this.voltar();
      if (ligacao === 'caida') this.conduzia = this.estado.getState().conducao.voce;
    };
    this.conexao.aoReceber = (m) => this.receber(m);
    this.maestro = new Maestro({
      encenador: {
        comecar: (batida) => this.comecar(batida),
        terminar: (batida) => this.terminar(batida),
      },
      pedir: (numero) => this.pedirTick(numero),
      concluida: (batida, duracao_ms) =>
        void this.conexao.enviar('batida.concluida', { numero: batida.numero, duracao_ms }),
      mudou: ({ modo, exibida, esperando }) => this.mudar({ modo, exibida, esperando }),
    });
  }

  abrir(): void {
    this.conexao.abrir();
  }

  private mudar(parte: Partial<EstadoNovela>): void {
    this.estado.setState(parte);
  }

  private get agora(): EstadoNovela {
    return this.estado.getState();
  }

  // ---------------------------------------------------------------- menu

  async atualizarMenu(): Promise<void> {
    const [{ mapas }, { sessoes }] = await Promise.all([
      this.conexao.pedir('mapas.listar', {}, 'mapas.lista'),
      this.conexao.pedir('sessoes.listar', {}, 'sessoes.lista'),
    ]);
    this.mudar({ mapas, sessoes });
  }

  criar = (mapa: string, temperamento: EscolhaTemperamento) =>
    this.abrirNova('sessao.criar', { mapa, temperamento });
  reiniciar = (sessao_id: string) => this.abrirNova('sessao.reiniciar', { sessao_id });
  carregarPonto = (salvamento_id: string) =>
    this.abrirNova('salvamento.carregar', { salvamento_id });

  private async abrirNova<T extends 'sessao.criar' | 'sessao.reiniciar' | 'salvamento.carregar'>(
    tipo: T,
    dados: DadosDoCliente<T>,
  ): Promise<void> {
    await this.tentar(async () => {
      const { sessao_id } = await this.conexao.pedir(tipo, dados, 'sessao.criada');
      await this.entrar(sessao_id);
    });
  }

  abrirSessao = (sessao_id: string) => this.tentar(() => this.entrar(sessao_id));

  /** Aceita o UUID de uma sessão ou de um ponto salvo. */
  abrirPorId = (id: string) =>
    this.tentar(async () => {
      try {
        await this.entrar(id);
      } catch (erro) {
        if (!(erro instanceof ErroDoServidor) || erro.codigo !== 'sessao_inexistente') throw erro;
        const { sessao_id } = await this.conexao.pedir(
          'salvamento.carregar',
          { salvamento_id: id },
          'sessao.criada',
        );
        await this.entrar(sessao_id);
      }
    });

  excluir = (sessao_id: string) =>
    this.tentar(async () => {
      await this.conexao.pedir('sessao.excluir', { sessao_id }, 'sessao.excluida');
      if (this.agora.sessao?.id === sessao_id) this.sair();
      await this.atualizarMenu();
    });

  excluirPonto = (salvamento_id: string) =>
    this.tentar(async () => {
      await this.conexao.pedir('salvamento.excluir', { salvamento_id }, 'salvamento.excluido');
      await this.atualizarMenu();
    });

  salvar = (nome: string) =>
    this.tentar(async () => {
      await this.conexao.pedir('salvamento.criar', { nome }, 'salvamento.criado');
      await this.atualizarMenu();
    });

  async entrar(sessao_id: string): Promise<void> {
    this.maestro.posicionar(0);
    this.retratos.clear();
    this.mudar({
      retrato: null,
      registros: [],
      desfecho: null,
      aviso: null,
      em_cena: null,
      revendo: false,
      calculando: null,
    });
    const r = await this.conexao.pedir(
      'sessao.entrar',
      { sessao_id, papel: this.papel },
      'sessao.estado',
    );
    this.maestro.posicionar(r.exibida_ate);
    this.mudar({
      sessao: r.sessao,
      cenario: r.cenario,
      conducao: r.conducao,
      gasto: r.gasto,
      ultima: r.ultima_batida,
      livre_em: performance.now() + r.cooldown_ms,
      exibida: r.exibida_ate,
      desfecho: r.sessao.tick === r.exibida_ate ? (r.ultima_batida?.desfecho ?? null) : null,
      aviso: r.erro ? { codigo: 'ia_indisponivel', mensagem: r.erro, tentar_de_novo: true } : null,
    });
    if (r.ultima_batida && r.ultima_batida.numero > r.exibida_ate) {
      this.maestro.chegou(r.ultima_batida);
    }
  }

  sair(): void {
    this.maestro.posicionar(0);
    this.conexao.enviar('conducao.soltar', {});
    this.retratos.clear();
    const { ligacao, mapas, sessoes } = this.agora;
    this.mudar({ ...INICIAL, ligacao, mapas, sessoes });
    // O menu precisa mostrar a sessão que acabou de andar.
    void this.atualizarMenu().catch(() => undefined);
  }

  /** Reconectou: volta para a mesma sessão e retoma o que estava pedindo. */
  private async voltar(): Promise<void> {
    await this.atualizarMenu().catch(() => undefined);
    const { sessao } = this.agora;
    if (!sessao) return;
    try {
      const r = await this.conexao.pedir(
        'sessao.entrar',
        { sessao_id: sessao.id, papel: this.papel },
        'sessao.estado',
      );
      this.mudar({ sessao: r.sessao, conducao: r.conducao, gasto: r.gasto });
      if (this.conduzia) this.conexao.enviar('conducao.assumir', {});
      if (r.ultima_batida) this.maestro.chegou(r.ultima_batida);
      this.maestro.refazerPedido();
    } catch {
      this.sair();
    }
  }

  // ---------------------------------------------------------------- condução

  passo = () => this.tocar('passo');
  correr = () => this.tocar('corrida');
  pausar = () => this.maestro.pausar();

  private tocar(modo: 'passo' | 'corrida'): void {
    const { conducao, sessao, desfecho, revendo } = this.agora;
    if (!sessao) return;
    if (revendo) return this.maestro.tocar('replay');
    if (desfecho) return;
    if (!conducao.voce) this.conexao.enviar('conducao.assumir', {});
    this.mudar({ aviso: null });
    this.retomar = modo;
    this.maestro.tocar(modo);
  }

  tentarDeNovo = () => this.tocar(this.retomar === 'corrida' ? 'corrida' : 'passo');

  confirmarGasto(): void {
    this.confirmar_gasto = true;
    this.tentarDeNovo();
  }

  private pedirTick(numero_esperado: number): void {
    const { confirmar_gasto } = this;
    this.confirmar_gasto = false;
    this.conexao.enviar('tick.pedir', { numero_esperado, confirmar_gasto });
  }

  // ---------------------------------------------------------------- espectador

  inspirar(emocao: Emocao, intensidade: number): void {
    if (performance.now() < this.agora.livre_em) return;
    this.conexao.enviar('inspiracao.enviar', { emocao, intensidade });
  }

  /** Reexibe do começo o que já foi gravado. Não gasta IA. */
  rever = () =>
    this.tentar(async () => {
      this.maestro.posicionar(0);
      this.mudar({ revendo: true, desfecho: null, aviso: null, em_cena: null, ultima: null });
      this.conexao.enviar('replay.pedir', {});
    });

  exportar = async (): Promise<string> =>
    (await this.conexao.pedir('contexto.exportar', {}, 'contexto.exportado')).documento;

  // ---------------------------------------------------------------- cena

  private comecar(batida: Batida) {
    const retrato = this.retratos.get(batida.numero);
    this.retratos.delete(batida.numero);
    this.mudar({ em_cena: batida, ultima: batida, ...(retrato ? { retrato } : {}) });
    return this.encenador.comecar(batida);
  }

  private terminar(batida: Batida): void {
    this.encenador.terminar?.(batida);
    this.mudar({ em_cena: null, desfecho: batida.desfecho });
  }

  private receber(m: MensagemServidor): void {
    switch (m.tipo) {
      case 'batida.pronta': {
        const { batida, calculo_ms, replay } = m.dados;
        const { revendo, conducao, sessao } = this.agora;
        if (replay !== revendo) return;
        if (sessao) {
          this.mudar({ sessao: { ...sessao, tick: Math.max(sessao.tick, batida.numero) } });
        }
        this.mudar({ calculando: null });
        this.maestro.chegou(batida, replay ? undefined : calculo_ms);
        if (!replay && !conducao.voce) this.maestro.tocar('acompanhar');
        return;
      }
      case 'replay.fim':
        if (this.agora.revendo) this.maestro.tocar('replay');
        return;
      case 'tick.andamento':
        this.mudar({ calculando: m.dados.etapa });
        return;
      case 'estado.atualizado': {
        // Guarda até a cena dele entrar: o painel não adianta o que vem depois.
        const { tick } = m.dados.mundo;
        if (tick <= this.agora.exibida || tick === this.agora.em_cena?.numero) {
          this.mudar({ retrato: m.dados });
        } else {
          this.retratos.set(tick, m.dados);
          if (!this.agora.retrato) this.mudar({ retrato: m.dados });
        }
        return;
      }
      case 'registro.novo': {
        const vistos = new Set(this.agora.registros.map((r) => r.id));
        const novos = m.dados.registros.filter((r) => !vistos.has(r.id));
        this.mudar({ registros: [...this.agora.registros, ...novos] });
        return;
      }
      case 'inspiracao.aceita': {
        const { emocao, intensidade, cooldown_ms } = m.dados;
        const em = performance.now();
        this.mudar({
          livre_em: em + cooldown_ms,
          cooldown_ms,
          ultima_inspiracao: { emocao, intensidade, em },
        });
        return;
      }
      case 'inspiracao.recusada':
        this.mudar({ livre_em: performance.now() + m.dados.cooldown_ms });
        return;
      case 'conducao.mudou': {
        const perdeu = this.agora.conducao.voce && !m.dados.voce;
        this.mudar({ conducao: m.dados });
        if (perdeu) this.maestro.pausar();
        return;
      }
      case 'gasto.aviso':
        this.mudar({ gasto: m.dados });
        return;
      case 'sessao.excluida':
        if (this.agora.sessao?.id === m.dados.sessao_id) this.sair();
        return;
      case 'erro':
        this.mudar({ aviso: m.dados, calculando: null });
        this.maestro.falhou();
        return;
      default:
        return;
    }
  }

  private async tentar(acao: () => Promise<void>): Promise<void> {
    try {
      await acao();
    } catch (erro) {
      const doServidor = erro instanceof ErroDoServidor;
      this.mudar({
        aviso: {
          codigo: doServidor ? erro.codigo : 'local',
          mensagem: erro instanceof Error ? erro.message : 'Algo falhou.',
          tentar_de_novo: false,
        },
      });
    }
  }

  fecharAviso = () => this.mudar({ aviso: null });
}
