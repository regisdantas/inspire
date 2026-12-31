import type {
  Batida,
  CodigoErro,
  DadosDoCliente,
  DadosDoServidor,
  Gasto,
  Papel,
  TipoServidor,
} from '@inspire/contratos';
import type { LinhaSessao, Repositorio } from '../banco/repositorio.ts';
import { criarChamador, type OpcoesChamador } from '../ia/chamador.ts';
import { IAIndisponivel, type ProvedorIA } from '../ia/provedor.ts';
import { obterVetores } from '../ia/vetores.ts';
import type { MapaCarregado } from '../mapa/carregar.ts';
import type { PedidoInspiracao } from '../motor/emocoes.ts';
import { rodarTick } from '../tick/grafo.ts';
import { cenarioDe, resumoDaSessao, retratoDebug } from './retratos.ts';

/** Recusa com código conhecido: vira mensagem `erro` para quem pediu. */
export class Recusa extends Error {
  readonly codigo: CodigoErro;
  readonly tentar_de_novo: boolean;
  constructor(codigo: CodigoErro, mensagem: string, tentar_de_novo = false) {
    super(mensagem);
    this.name = 'Recusa';
    this.codigo = codigo;
    this.tentar_de_novo = tentar_de_novo;
  }
}

export interface Cliente {
  id: string;
  papel: Papel;
  enviar<T extends TipoServidor>(
    tipo: T,
    dados: DadosDoServidor<T>,
    resposta_a?: string | null,
  ): void;
}

export interface Config {
  modelo_embeddings: string;
  cooldown_ms: number;
  gasto_aviso_usd: number;
  gasto_limite_usd: number;
  /** Quanto tempo a condução espera por quem caiu. */
  espera_do_condutor_ms: number;
  tempos_ia?: OpcoesChamador['tempos'];
}

export interface Recursos {
  repo: Repositorio;
  ia: ProvedorIA;
  config: Config;
  avisar(mensagem: string, erro?: unknown): void;
}

/** Uma sessão aberta: quem assiste, quem conduz e o tick em cálculo. */
export class Sala {
  readonly clientes = new Set<Cliente>();
  readonly id: string;
  readonly mapa: MapaCarregado;
  private condutor: string | null = null;
  private soltura: NodeJS.Timeout | null = null;
  private calculando: { numero: number; fim: Promise<void> } | null = null;
  private livre_em = 0;
  private avisou_gasto = false;
  private encerrada = false;
  private readonly r: Recursos;

  constructor(id: string, mapa: MapaCarregado, recursos: Recursos) {
    this.id = id;
    this.mapa = mapa;
    this.r = recursos;
  }

  // ---------------------------------------------------------------- quem está

  async entrar(cliente: Cliente, resposta_a: string): Promise<void> {
    const { repo } = this.r;
    const sessao = await this.sessao();
    const [ultima] = sessao.tick ? await repo.lerBatidas(this.id, sessao.tick, sessao.tick) : [];
    this.clientes.add(cliente);
    if (this.condutor === cliente.id && this.soltura) {
      clearTimeout(this.soltura);
      this.soltura = null;
    }
    cliente.enviar(
      'sessao.estado',
      {
        sessao: resumoDaSessao(sessao, [], this.mapa),
        cenario: cenarioDe(this.mapa),
        conducao: this.conducaoPara(cliente),
        gasto: this.gastoDe(sessao),
        cooldown_ms: this.cooldown(),
        ultima_batida: ultima?.batida ?? null,
        exibida_ate: sessao.exibida_ate,
        erro: sessao.erro,
      },
      resposta_a,
    );
    if (cliente.papel === 'debug') {
      const [estado, registros] = await Promise.all([
        repo.lerEstado(this.id, sessao.tick),
        repo.lerRegistros(this.id),
      ]);
      cliente.enviar('registro.novo', { registros });
      cliente.enviar('estado.atualizado', retratoDebug(this.mapa, estado));
    }
  }

  sair(cliente: Cliente): void {
    this.clientes.delete(cliente);
    if (this.condutor !== cliente.id) return;
    // Quem caiu tem um tempo para voltar; depois a condução fica livre.
    this.soltura = setTimeout(() => this.passarConducao(null), this.r.config.espera_do_condutor_ms);
  }

  fechar(): void {
    this.encerrada = true;
    if (this.soltura) clearTimeout(this.soltura);
  }

  get vazia(): boolean {
    return !this.clientes.size && !this.calculando && !this.soltura;
  }

  /** Espera o cálculo em curso. Usado ao desligar o servidor. */
  async terminar(): Promise<void> {
    await this.calculando?.fim.catch(() => undefined);
  }

  // ---------------------------------------------------------------- condução

  assumir(cliente: Cliente): void {
    this.passarConducao(cliente.id);
  }

  soltar(cliente: Cliente): void {
    if (this.condutor === cliente.id) this.passarConducao(null);
  }

  private passarConducao(id: string | null): void {
    if (this.soltura) clearTimeout(this.soltura);
    this.soltura = null;
    this.condutor = id;
    for (const c of this.clientes) c.enviar('conducao.mudou', this.conducaoPara(c));
  }

  private conducaoPara(cliente: Cliente) {
    return { condutor: this.condutor, voce: this.condutor === cliente.id };
  }

  // ---------------------------------------------------------------- tick

  async pedirTick(
    cliente: Cliente,
    pedido: DadosDoCliente<'tick.pedir'>,
    resposta_a: string,
  ): Promise<void> {
    if (this.condutor !== cliente.id) {
      throw new Recusa('nao_e_condutor', 'Outra tela está conduzindo esta sessão.');
    }
    const numero = pedido.numero_esperado;
    // Pedido repetido da mesma batida: ela chega a todos quando ficar pronta.
    if (this.calculando?.numero === numero) return;
    if (this.calculando && numero > this.calculando.numero) {
      throw new Recusa('tick_em_andamento', 'Já há uma batida em cálculo.', true);
    }
    if (this.calculando) return this.reenviar(cliente, numero, resposta_a);
    // A vaga é reservada antes de qualquer espera: só um tick por sessão roda por vez.
    const fim = this.conferirECalcular(cliente, pedido, resposta_a).finally(() => {
      this.calculando = null;
    });
    this.calculando = { numero, fim };
    await fim;
  }

  private async reenviar(cliente: Cliente, numero: number, resposta_a: string): Promise<void> {
    const [feita] = await this.r.repo.lerBatidas(this.id, numero, numero);
    if (!feita?.batida) throw new Recusa('tick_fora_de_ordem', `A batida ${numero} não existe.`);
    const { batida, calculo_ms } = feita;
    cliente.enviar('batida.pronta', { batida, calculo_ms, replay: false }, resposta_a);
  }

  private async conferirECalcular(
    cliente: Cliente,
    pedido: DadosDoCliente<'tick.pedir'>,
    resposta_a: string,
  ): Promise<void> {
    const numero = pedido.numero_esperado;
    const sessao = await this.sessao();
    if (numero <= sessao.tick) return this.reenviar(cliente, numero, resposta_a);
    if (sessao.situacao === 'encerrada') {
      throw new Recusa('sessao_encerrada', 'O episódio terminou. Dá para rever ou reiniciar.');
    }
    if (sessao.mapa_hash !== this.mapa.hash) {
      throw new Recusa('mapa_mudou', 'O mapa mudou desde esta sessão. Ela pode ser só revista.');
    }
    if (numero !== sessao.tick + 1) {
      throw new Recusa('tick_fora_de_ordem', `A próxima batida é a ${sessao.tick + 1}.`);
    }
    // Exibindo a batida N, só a N+1 pode existir ou estar em cálculo.
    if (numero > sessao.exibida_ate + 2) {
      throw new Recusa('adiantado_demais', 'A história só anda uma batida à frente da cena.', true);
    }
    await this.conferirGasto(sessao, pedido.confirmar_gasto ?? false);
    await this.calcular(sessao, numero);
  }

  private async calcular(sessao: LinhaSessao, numero: number): Promise<void> {
    const { repo, ia, config } = this.r;
    const inicio = performance.now();
    try {
      const antes = await repo.lerEstado(this.id, sessao.tick);
      const chamador = criarChamador({
        provedor: ia,
        sessao_id: this.id,
        tick: numero,
        ...(config.tempos_ia ? { tempos: config.tempos_ia } : {}),
        cancelado: () => this.encerrada,
        gravar: async (linha) => this.acompanharGasto(sessao, await repo.gravarChamada(linha)),
      });
      const semUso = { tokens_entrada: 0, tokens_cache: 0, tokens_saida: 0, custo_usd: 0 };
      const { batida, depois, registros } = await rodarTick({
        antes,
        semente: sessao.semente,
        deps: {
          indice: this.mapa,
          chamador,
          vetores: async (textos) => {
            const embutir = async (t: readonly string[]) => ({
              vetores: await chamador.embutir(t),
              uso: semUso,
            });
            return (await obterVetores(repo, { embutir }, config.modelo_embeddings, textos))
              .vetores;
          },
          semelhancas: (quem, consulta) => repo.semelhancas(this.id, quem, consulta),
          inspiracoesNaFila: async () =>
            (await repo.inspiracoesNaFila(this.id)) as unknown as PedidoInspiracao[],
          andamento: (etapa) => this.difundir('tick.andamento', { numero, etapa }),
          gravar: (x) =>
            repo.gravarTick({
              ...x,
              sessao_id: this.id,
              semente: `${sessao.semente}:${numero}`,
              calculo_ms: Math.round(performance.now() - inicio),
            }),
        },
      });
      const calculo_ms = Math.round(performance.now() - inicio);
      this.difundir('registro.novo', { registros }, 'debug');
      this.difundir('estado.atualizado', retratoDebug(this.mapa, depois), 'debug');
      this.difundir('batida.pronta', { batida, calculo_ms, replay: false });
    } catch (erro) {
      if (this.encerrada) return;
      const daIA = erro instanceof IAIndisponivel;
      const mensagem = daIA ? 'A IA não respondeu. Nada foi perdido.' : 'Algo falhou neste tick.';
      this.r.avisar(`Tick ${numero} da sessão ${this.id} falhou`, erro);
      await repo.atualizarSessao(this.id, { situacao: 'erro', erro: mensagem });
      this.difundir('erro', {
        codigo: daIA ? 'ia_indisponivel' : 'interno',
        mensagem,
        tentar_de_novo: true,
      });
    }
  }

  // ---------------------------------------------------------------- gasto

  private gastoDe(s: Pick<LinhaSessao, 'gasto_usd' | 'gasto_autorizado_usd'>): Gasto {
    return {
      usd: s.gasto_usd,
      aviso_usd: this.r.config.gasto_aviso_usd,
      limite_usd: s.gasto_autorizado_usd,
      bloqueado: s.gasto_usd >= s.gasto_autorizado_usd,
    };
  }

  private async conferirGasto(sessao: LinhaSessao, confirmado: boolean): Promise<void> {
    if (sessao.gasto_usd < sessao.gasto_autorizado_usd) return;
    if (confirmado) {
      sessao.gasto_autorizado_usd = sessao.gasto_usd + this.r.config.gasto_limite_usd;
      await this.r.repo.atualizarSessao(this.id, {
        gasto_autorizado_usd: sessao.gasto_autorizado_usd,
      });
      this.difundir('gasto.aviso', this.gastoDe(sessao));
      return;
    }
    await this.r.repo.atualizarSessao(this.id, { situacao: 'pausada' });
    this.difundir('gasto.aviso', this.gastoDe(sessao));
    throw new Recusa(
      'limite_de_gasto',
      `A sessão chegou ao limite de US$ ${sessao.gasto_autorizado_usd.toFixed(2)}.`,
      true,
    );
  }

  /** O painel acompanha cada centavo; o jogo só recebe o aviso, uma vez. */
  private acompanharGasto(sessao: LinhaSessao, usd: number): void {
    const gasto = this.gastoDe({ ...sessao, gasto_usd: usd });
    this.difundir('gasto.aviso', gasto, 'debug');
    if (usd >= gasto.aviso_usd && !this.avisou_gasto) {
      this.avisou_gasto = true;
      this.difundir('gasto.aviso', gasto, 'jogo');
    }
  }

  // ---------------------------------------------------------------- espectador

  async inspirar(
    cliente: Cliente,
    { emocao, intensidade }: DadosDoCliente<'inspiracao.enviar'>,
    resposta_a: string,
  ): Promise<void> {
    const falta = this.cooldown();
    if (falta > 0) {
      const motivo = 'Ainda recarregando.';
      cliente.enviar('inspiracao.recusada', { motivo, cooldown_ms: falta }, resposta_a);
      return;
    }
    // O tempo começa a contar antes de gravar: dois cliques juntos não passam.
    const { cooldown_ms } = this.r.config;
    this.livre_em = performance.now() + cooldown_ms;
    const sessao = await this.sessao();
    if (sessao.situacao === 'encerrada') {
      const motivo = 'O episódio terminou.';
      cliente.enviar('inspiracao.recusada', { motivo, cooldown_ms }, resposta_a);
      return;
    }
    await this.r.repo.enfileirarInspiracao({
      sessao_id: this.id,
      id: crypto.randomUUID(),
      emocao,
      intensidade,
    });
    for (const c of this.clientes) {
      c.enviar(
        'inspiracao.aceita',
        { emocao, intensidade, cooldown_ms },
        c === cliente ? resposta_a : null,
      );
    }
  }

  private cooldown(): number {
    return Math.max(0, Math.ceil(this.livre_em - performance.now()));
  }

  async concluirBatida(
    cliente: Cliente,
    { numero, duracao_ms }: DadosDoCliente<'batida.concluida'>,
  ): Promise<void> {
    // Só o condutor marca o que já foi exibido; é isso que segura a história um tick à frente.
    if (this.condutor !== cliente.id) return;
    const sessao = await this.sessao();
    if (numero > sessao.tick) throw new Recusa('tick_fora_de_ordem', 'Essa batida não existe.');
    await this.r.repo.concluirBatida(this.id, numero, duracao_ms);
  }

  async rever(
    cliente: Cliente,
    pedido: DadosDoCliente<'replay.pedir'>,
    resposta_a: string,
  ): Promise<void> {
    const sessao = await this.sessao();
    const ate = Math.min(pedido.ate ?? sessao.tick, sessao.tick);
    const linhas = await this.r.repo.lerBatidas(this.id, pedido.a_partir_de ?? 1, ate);
    const batidas = linhas.filter((l): l is { batida: Batida; calculo_ms: number } =>
      Boolean(l.batida),
    );
    for (const { batida, calculo_ms } of batidas) {
      cliente.enviar('batida.pronta', { batida, calculo_ms, replay: true }, resposta_a);
    }
    cliente.enviar('replay.fim', { total: batidas.length }, resposta_a);
  }

  // ----------------------------------------------------------------

  private async sessao(): Promise<LinhaSessao> {
    const sessao = await this.r.repo.buscarSessao(this.id);
    if (!sessao) throw new Recusa('sessao_inexistente', 'Esta sessão não existe mais.');
    return sessao;
  }

  difundir<T extends TipoServidor>(tipo: T, dados: DadosDoServidor<T>, papel?: Papel): void {
    for (const c of this.clientes) if (!papel || c.papel === papel) c.enviar(tipo, dados);
  }
}
