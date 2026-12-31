import { randomUUID } from 'node:crypto';
import type {
  DadosDoCliente,
  EscolhaTemperamento,
  MensagemCliente,
  Temperamento,
} from '@inspire/contratos';
import type { LinhaSessao } from '../banco/repositorio.ts';
import { obterVetores, textosDoMapa } from '../ia/vetores.ts';
import type { MapaCarregado } from '../mapa/carregar.ts';
import { criarEstadoInicial } from '../motor/estado.ts';
import { criarSorteio } from '../motor/sorteio.ts';
import { exportarContexto } from './exportar.ts';
import { resumoDaSessao, resumoDoMapa } from './retratos.ts';
import { Recusa, Sala, type Cliente, type Recursos } from './sala.ts';

/** Conexão de um cliente: em que sala está, se estiver em alguma. */
export interface Conexao {
  cliente: Cliente;
  sala: Sala | null;
}

/** Recebe as mensagens já validadas e as leva à sala certa. */
export class Central {
  readonly salas = new Map<string, Sala>();
  private readonly mapas: ReadonlyMap<string, MapaCarregado>;
  private readonly r: Recursos;
  private readonly chave: string | undefined;

  constructor(mapas: ReadonlyMap<string, MapaCarregado>, recursos: Recursos, chave?: string) {
    this.mapas = mapas;
    this.r = recursos;
    this.chave = chave;
  }

  async receber(c: Conexao, m: MensagemCliente): Promise<void> {
    const { cliente } = c;
    switch (m.tipo) {
      case 'mapas.listar':
        cliente.enviar('mapas.lista', { mapas: [...this.mapas.values()].map(resumoDoMapa) }, m.id);
        return;
      case 'sessoes.listar':
        cliente.enviar('sessoes.lista', { sessoes: await this.listar() }, m.id);
        return;
      case 'sessao.criar': {
        const sessao_id = await this.criar(m.dados.mapa, m.dados.temperamento);
        cliente.enviar('sessao.criada', { sessao_id }, m.id);
        return;
      }
      case 'sessao.reiniciar': {
        const s = await this.exigirSessao(m.dados.sessao_id);
        const sessao_id = await this.nova(s.mapa, s.temperamento_nome, s.temperamento);
        cliente.enviar('sessao.criada', { sessao_id }, m.id);
        return;
      }
      case 'sessao.excluir':
        await this.excluir(m.dados.sessao_id);
        cliente.enviar('sessao.excluida', m.dados, m.id);
        return;
      case 'sessao.entrar':
        await this.entrar(c, m.dados, m.id);
        return;
      case 'salvamento.carregar': {
        const sessao_id = await this.carregar(m.dados.salvamento_id);
        cliente.enviar('sessao.criada', { sessao_id }, m.id);
        return;
      }
      case 'salvamento.excluir':
        await this.r.repo.excluirSalvamento(m.dados.salvamento_id);
        cliente.enviar('salvamento.excluido', m.dados, m.id);
        return;
      default:
        await this.naSala(c, m);
    }
  }

  private async naSala(c: Conexao, m: MensagemCliente): Promise<void> {
    const { cliente, sala } = c;
    if (!sala) throw new Recusa('fora_de_sessao', 'Entre em uma sessão primeiro.');
    switch (m.tipo) {
      case 'conducao.assumir':
        return sala.assumir(cliente);
      case 'conducao.soltar':
        return sala.soltar(cliente);
      case 'tick.pedir':
        return sala.pedirTick(cliente, m.dados, m.id);
      case 'batida.concluida':
        return sala.concluirBatida(cliente, m.dados);
      case 'inspiracao.enviar':
        return sala.inspirar(cliente, m.dados, m.id);
      case 'replay.pedir':
        return sala.rever(cliente, m.dados, m.id);
      case 'salvamento.criar': {
        const s = await this.exigirSessao(sala.id);
        const id = randomUUID();
        const { nome } = m.dados;
        // Salva a cena que está na tela, não a que já foi calculada à frente.
        const tick = Math.min(s.tick, s.exibida_ate);
        const { mundo } = await this.r.repo.lerEstado(s.id, tick);
        const { cena, relogio } = mundo;
        await this.r.repo.criarSalvamento({ id, sessao_id: s.id, tick, nome, cena, relogio });
        cliente.enviar('salvamento.criado', { salvamento_id: id, nome }, m.id);
        return;
      }
      case 'contexto.exportar': {
        if (cliente.papel !== 'debug') {
          throw new Recusa('so_debug', 'Só o painel de depuração pode copiar o contexto.');
        }
        const documento = await exportarContexto(this.r.repo, sala.id, sala.mapa, this.chave);
        cliente.enviar('contexto.exportado', { documento }, m.id);
        return;
      }
    }
  }

  sair(c: Conexao): void {
    c.sala?.sair(c.cliente);
    this.varrer();
    c.sala = null;
  }

  /** Ao desligar, espera os ticks em cálculo para nada ficar pela metade. */
  async fechar(): Promise<void> {
    await Promise.all([...this.salas.values()].map((s) => s.terminar()));
    for (const s of this.salas.values()) s.fechar();
    this.salas.clear();
  }

  // ---------------------------------------------------------------- sessões

  private async listar() {
    const linhas = await this.r.repo.listarSessoes();
    return linhas.map(({ sessao, salvamentos }) =>
      resumoDaSessao(sessao, salvamentos, this.mapas.get(sessao.mapa)),
    );
  }

  private async criar(mapa_id: string, escolha: EscolhaTemperamento): Promise<string> {
    const { mapa } = this.exigirMapa(mapa_id);
    if ('customizada' in escolha) return this.nova(mapa_id, 'Customizada', escolha.customizada);
    const versao = mapa.versoes_da_protagonista.find((v) => v.id === escolha.versao);
    if (!versao) throw new Recusa('mensagem_invalida', `Versão desconhecida: ${escolha.versao}`);
    return this.nova(mapa_id, versao.nome, versao.temperamento);
  }

  private async nova(mapa_id: string, nome: string, temperamento: Temperamento): Promise<string> {
    const { repo, ia, config } = this.r;
    const mapa = this.exigirMapa(mapa_id);
    const id = randomUUID();
    const { vetores } = await obterVetores(repo, ia, config.modelo_embeddings, textosDoMapa(mapa));
    await repo.criarSessao({
      id,
      mapa: mapa_id,
      mapa_versao: mapa.mapa.versao,
      mapa_hash: mapa.hash,
      temperamento_nome: nome,
      temperamento,
      protagonista: mapa.mapa.protagonista,
      semente: id,
      limite_usd: config.gasto_limite_usd,
      estado: criarEstadoInicial(mapa, temperamento, criarSorteio(`${id}:inicio`)),
      vetores,
    });
    return id;
  }

  private async entrar(c: Conexao, d: DadosDoCliente<'sessao.entrar'>, pedido: string) {
    const s = await this.exigirSessao(d.sessao_id);
    this.sair(c);
    c.cliente.papel = d.papel;
    let sala = this.salas.get(s.id);
    if (!sala) {
      sala = new Sala(s.id, this.exigirMapa(s.mapa), this.r);
      this.salas.set(s.id, sala);
    }
    c.sala = sala;
    await sala.entrar(c.cliente, pedido);
  }

  private async excluir(id: string): Promise<void> {
    const sala = this.salas.get(id);
    sala?.fechar();
    this.salas.delete(id);
    await this.r.repo.excluirSessao(id);
    sala?.difundir('sessao.excluida', { sessao_id: id });
  }

  /** Carregar cria uma sessão nova a partir do ponto. A original nunca muda. */
  private async carregar(salvamento_id: string): Promise<string> {
    const ponto = await this.r.repo.buscarSalvamento(salvamento_id);
    if (!ponto) throw new Recusa('sessao_inexistente', 'Este ponto salvo não existe.');
    const id = randomUUID();
    await this.r.repo.copiarSessao(ponto.sessao_id, ponto.tick, id, this.r.config.gasto_limite_usd);
    return id;
  }

  private async exigirSessao(id: string): Promise<LinhaSessao> {
    const sessao = await this.r.repo.buscarSessao(id);
    if (!sessao) throw new Recusa('sessao_inexistente', 'Esta sessão não existe.');
    return sessao;
  }

  private exigirMapa(id: string): MapaCarregado {
    const mapa = this.mapas.get(id);
    if (!mapa) throw new Recusa('mensagem_invalida', `Mapa desconhecido: ${id}`);
    return mapa;
  }

  private varrer(): void {
    for (const [id, sala] of this.salas) if (sala.vazia) this.salas.delete(id);
  }
}
