import {
  DADOS_EMOCAO,
  EMOCOES,
  type Emocao,
  type InspiracaoAtiva,
  type NiveisEmocao,
} from '@inspire/contratos';
import { AJUSTES } from './ajustes.ts';

export interface PropostaEmocao {
  emocao: Emocao;
  sentido: 'sobe' | 'desce';
  niveis: number;
  causa: string;
}

export interface MudancaEmocao {
  emocao: Emocao;
  de: number;
  para: number;
  causa: string;
}

const limitar = (n: number) => Math.max(0, Math.min(5, n));

/** Aplica as propostas da IA dentro dos limites da seção 6.2. */
export function atualizarEmocoes(entrada: {
  atuais: NiveisEmocao;
  normais: NiveisEmocao;
  propostas: readonly PropostaEmocao[];
  rebote: { emocao: Emocao; sentido: 'sobe' | 'desce' } | null;
  choque: boolean;
  ticks_sem_causa: Record<string, number>;
}): { emocoes: NiveisEmocao; ticks_sem_causa: Record<string, number>; mudancas: MudancaEmocao[] } {
  const limite = entrada.choque ? AJUSTES.emocao.limite_em_choque : AJUSTES.emocao.limite_por_tick;
  const emocoes = { ...entrada.atuais };
  const semCausa: Record<string, number> = {};
  const mudancas: MudancaEmocao[] = [];
  const pedido = (emocao: Emocao) =>
    entrada.propostas
      .filter((p) => p.emocao === emocao)
      .reduce((s, p) => s + (p.sentido === 'sobe' ? 1 : -1) * Math.max(0, Math.round(p.niveis)), 0);
  // Ninguém sente tudo ao mesmo tempo: só as subidas mais fortes contam; empate, a primeira citada.
  const sobem = new Set(
    [...new Set(entrada.propostas.map((p) => p.emocao))]
      .filter((e) => pedido(e) > 0)
      .sort((a, b) => pedido(b) - pedido(a))
      .slice(0, AJUSTES.emocao.subidas_por_tick),
  );
  for (const emocao of EMOCOES) {
    const de = entrada.atuais[emocao];
    const minhas = entrada.propostas.filter((p) => p.emocao === emocao);
    const soma = pedido(emocao);
    let delta = soma > 0 && !sobem.has(emocao) ? 0 : Math.max(-limite, Math.min(limite, soma));
    let causa = minhas[0]?.causa ?? '';
    if (entrada.rebote?.emocao === emocao) {
      const empurrao = entrada.rebote.sentido === 'sobe' ? 1 : -1;
      // O rebote conta dentro do mesmo limite do tick.
      const novo = Math.max(-limite, Math.min(limite, delta + empurrao));
      if (novo !== delta && !causa) causa = 'carga dos pensamentos recentes';
      delta = novo;
    }
    const teto = entrada.choque ? 5 : Math.max(de, AJUSTES.emocao.teto_sem_choque);
    if (delta > 0) delta = Math.max(0, Math.min(delta, teto - de));
    const passados = entrada.ticks_sem_causa[emocao] ?? 0;
    // Contagem negativa é descanso: acabou de assentar e só um choque a faz subir antes do fim.
    if (delta > 0 && passados < -1 && !entrada.choque) delta = 0;
    // Bater no teto não alimenta: insistir na mesma dor também cansa, e ela assenta.
    const alimentada = delta !== 0;
    let espera = alimentada ? 0 : passados + 1;
    const prazo =
      de >= 5 ? AJUSTES.emocao.ticks_para_acalmar_no_pico : AJUSTES.emocao.ticks_para_acalmar;
    if (!alimentada && (espera >= prazo || (passados < 0 && espera === 0))) {
      const normal = entrada.normais[emocao];
      delta = Math.sign(normal - de);
      causa = 'o tempo passou sem nada novo';
      espera = normal < de ? -AJUSTES.emocao.ticks_para_acalmar : 0;
    }
    semCausa[emocao] = espera;
    const para = limitar(de + delta);
    if (para !== de) {
      emocoes[emocao] = para;
      mudancas.push({ emocao, de, para, causa });
    }
  }
  return { emocoes, ticks_sem_causa: semCausa, mudancas };
}

export function forcaDaInspiracao(i: InspiracaoAtiva): number {
  const { duracao_em_ticks: vida } = AJUSTES.inspiracao;
  return Math.max(0, Math.round((i.forca_original * (vida - i.idade)) / vida));
}

export interface PedidoInspiracao {
  id: string;
  emocao: Emocao;
  intensidade: number;
}

/** Envelhece as inspirações ativas e recebe as novas. Repetir a mesma emoção soma um nível. */
export function atualizarInspiracoes(
  ativas: readonly InspiracaoAtiva[],
  novas: readonly PedidoInspiracao[],
): InspiracaoAtiva[] {
  let lista = ativas
    .map((i) => ({ ...i, idade: i.idade + 1 }))
    .filter((i) => i.idade < AJUSTES.inspiracao.duracao_em_ticks && forcaDaInspiracao(i) > 0);
  for (const nova of novas) {
    const igual = lista.find((i) => i.emocao === nova.emocao);
    const forca = igual
      ? Math.max(forcaDaInspiracao(igual), nova.intensidade) + AJUSTES.inspiracao.soma_ao_repetir
      : nova.intensidade;
    lista = lista.filter((i) => i !== igual);
    lista.push({ id: nova.id, emocao: nova.emocao, forca_original: limitar(forca), idade: 0 });
  }
  return lista;
}

/** Emoções que recebem rastro: inspiração que acabou de entrar em alta ou mais. */
export function rastros(inspiracoes: readonly InspiracaoAtiva[]): Emocao[] {
  return inspiracoes
    .filter((i) => i.idade === 0 && forcaDaInspiracao(i) >= AJUSTES.inspiracao.nivel_do_rastro)
    .map((i) => i.emocao as Emocao);
}

/** A emoção efetiva é o maior valor entre a própria e a inspirada. */
export function emocoesEfetivas(
  proprias: NiveisEmocao,
  inspiracoes: readonly InspiracaoAtiva[],
): NiveisEmocao {
  const efetivas = { ...proprias };
  for (const i of inspiracoes) {
    const emocao = i.emocao as Emocao;
    efetivas[emocao] = Math.max(efetivas[emocao], forcaDaInspiracao(i));
  }
  return efetivas;
}

/** Pares opostos que coexistem com força: sensações misturadas e hesitação. */
export function conflitos(efetivas: NiveisEmocao): [Emocao, Emocao][] {
  const corte = AJUSTES.emocao.nivel_de_conflito;
  return EMOCOES.slice(0, 6)
    .map((e): [Emocao, Emocao] => [e, DADOS_EMOCAO[e].oposta])
    .filter(([a, b]) => efetivas[a] >= corte && efetivas[b] >= corte);
}

/** Sobe quando o que se sente vem da inspiração sem causa na cena; desce com o tempo. */
export function atualizarEstranhamento(entrada: {
  atual: number;
  tick: number;
  proprias: NiveisEmocao;
  inspiracoes: readonly InspiracaoAtiva[];
  com_causa: readonly Emocao[];
}): number {
  const estranhas = entrada.inspiracoes.some((i) => {
    const emocao = i.emocao as Emocao;
    const forca = forcaDaInspiracao(i);
    return (
      i.idade === 0 &&
      forca >= AJUSTES.estranhamento.nivel_da_emocao &&
      forca > entrada.proprias[emocao] &&
      !entrada.com_causa.includes(emocao)
    );
  });
  if (estranhas) return limitar(entrada.atual + 1);
  if (entrada.tick % AJUSTES.estranhamento.ticks_para_descer === 0)
    return limitar(entrada.atual - 1);
  return entrada.atual;
}

export function maisForte(niveis: NiveisEmocao): { emocao: Emocao; nivel: number } {
  let melhor: Emocao = EMOCOES[0];
  for (const e of EMOCOES) if (niveis[e] > niveis[melhor]) melhor = e;
  return { emocao: melhor, nivel: niveis[melhor] };
}
