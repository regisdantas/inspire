import {
  criarMensagemCliente,
  MensagemServidor,
  type CodigoErro,
  type DadosDoCliente,
  type DadosDoServidor,
  type TipoCliente,
  type TipoServidor,
} from '@inspire/contratos';

export type Ligacao = 'conectando' | 'aberta' | 'caida';

/** O pedaço do WebSocket do navegador que usamos. Nos testes, um de mentira. */
export interface Soquete {
  readyState: number;
  send(texto: string): void;
  close(): void;
  onopen: ((e: never) => void) | null;
  onclose: ((e: never) => void) | null;
  onerror: ((e: never) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
}

export class ErroDoServidor extends Error {
  readonly codigo: CodigoErro;
  readonly tentar_de_novo: boolean;
  constructor(dados: DadosDoServidor<'erro'>) {
    super(dados.mensagem);
    this.name = 'ErroDoServidor';
    this.codigo = dados.codigo;
    this.tentar_de_novo = dados.tentar_de_novo;
  }
}

const ESPERAS_MS = [500, 1000, 2000, 4000, 8000];
const LIMITE_RESPOSTA_MS = 15_000;
const ABERTO = 1;

interface Pendente {
  tipo: TipoServidor;
  ok(dados: unknown): void;
  falha(erro: Error): void;
  relogio: ReturnType<typeof setTimeout>;
}

/** Canal único com o servidor. Valida tudo o que chega e se reconecta sozinho. */
export class Conexao {
  private soquete: Soquete | null = null;
  private tentativa = 0;
  private fechada = false;
  private readonly pendentes = new Map<string, Pendente>();
  private readonly abrirSoquete: () => Soquete;
  /** Toda mensagem válida que não é resposta de um `pedir`. */
  aoReceber: (m: MensagemServidor) => void = () => undefined;
  aoMudar: (l: Ligacao) => void = () => undefined;

  constructor(abrirSoquete: () => Soquete) {
    this.abrirSoquete = abrirSoquete;
  }

  abrir(): void {
    this.fechada = false;
    this.aoMudar('conectando');
    const s = this.abrirSoquete();
    this.soquete = s;
    s.onopen = () => {
      this.tentativa = 0;
      this.aoMudar('aberta');
    };
    s.onmessage = (e) => this.receber(e.data);
    s.onerror = () => undefined;
    s.onclose = () => {
      if (this.soquete !== s) return;
      this.soquete = null;
      for (const id of [...this.pendentes.keys()]) this.encerrar(id, new Error('A conexão caiu.'));
      this.aoMudar('caida');
      if (this.fechada) return;
      const espera = ESPERAS_MS[Math.min(this.tentativa++, ESPERAS_MS.length - 1)]!;
      setTimeout(() => !this.fechada && !this.soquete && this.abrir(), espera);
    };
  }

  fechar(): void {
    this.fechada = true;
    this.soquete?.close();
  }

  get aberta(): boolean {
    return this.soquete?.readyState === ABERTO;
  }

  enviar<T extends TipoCliente>(tipo: T, dados: DadosDoCliente<T>): string | null {
    if (!this.aberta) return null;
    const m = criarMensagemCliente(tipo, dados);
    this.soquete!.send(JSON.stringify(m));
    return m.id;
  }

  /** Envia e espera a resposta ligada a este pedido. */
  pedir<T extends TipoCliente, R extends TipoServidor>(
    tipo: T,
    dados: DadosDoCliente<T>,
    resposta: R,
  ): Promise<DadosDoServidor<R>> {
    return new Promise((ok, falha) => {
      const id = this.enviar(tipo, dados);
      if (!id) return falha(new Error('Sem conexão com o servidor.'));
      this.pendentes.set(id, {
        tipo: resposta,
        ok: ok as (d: unknown) => void,
        falha,
        relogio: setTimeout(
          () => this.encerrar(id, new Error('O servidor não respondeu.')),
          LIMITE_RESPOSTA_MS,
        ),
      });
    });
  }

  private encerrar(id: string, erro?: Error): Pendente | undefined {
    const p = this.pendentes.get(id);
    if (!p) return undefined;
    clearTimeout(p.relogio);
    this.pendentes.delete(id);
    if (erro) p.falha(erro);
    return p;
  }

  private receber(bruto: unknown): void {
    let texto: unknown;
    try {
      texto = JSON.parse(String(bruto));
    } catch {
      console.warn('Mensagem ilegível do servidor');
      return;
    }
    const lida = MensagemServidor.safeParse(texto);
    if (!lida.success) {
      console.warn('Mensagem fora do contrato', lida.error.issues[0]);
      return;
    }
    const m = lida.data;
    const pendente = m.resposta_a ? this.pendentes.get(m.resposta_a) : undefined;
    if (pendente && m.resposta_a && m.tipo === 'erro') {
      this.encerrar(m.resposta_a, new ErroDoServidor(m.dados));
      return;
    }
    if (pendente && m.resposta_a && m.tipo === pendente.tipo) {
      this.encerrar(m.resposta_a);
      pendente.ok(m.dados);
      return;
    }
    this.aoReceber(m);
  }
}

/** Abre o canal no mesmo endereço da página. */
export function soqueteDaPagina(): Soquete {
  const protocolo = location.protocol === 'https:' ? 'wss' : 'ws';
  return new WebSocket(`${protocolo}://${location.host}/ws`) as unknown as Soquete;
}
