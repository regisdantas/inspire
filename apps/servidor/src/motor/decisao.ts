import type {
  AcaoRecente,
  AtributoTemperamento,
  EstadoPersonagem,
  MarcaAcao,
  NiveisEmocao,
  TabelaDecisao,
  TipoReacao,
} from '@inspire/contratos';
import type { Reacao } from './acoes.ts';
import { AJUSTES } from './ajustes.ts';
import { maisForte } from './emocoes.ts';
import { sortearPorPeso } from './sorteio.ts';

const D = AJUSTES.decisao;

const ATRIBUTO_DO_TIPO: Record<TipoReacao, AtributoTemperamento> = {
  impulso: 'impulsividade',
  observar_fora: 'curiosidade',
  observar_dentro: 'sensibilidade',
  refletir: 'reflexao',
};
const ATRIBUTO_DA_MARCA: Record<MarcaAcao, AtributoTemperamento> = {
  agressiva: 'agressividade',
  arriscada: 'coragem',
  social: 'sociabilidade',
  cuidadosa: 'empatia',
  insistente: 'persistencia',
};

const fator = (peso: number) =>
  peso <= 1 ? D.temperamento.baixo : peso >= 3 ? D.temperamento.alto : D.temperamento.medio;

export function racionalidade(p: EstadoPersonagem, efetivas: NiveisEmocao): number {
  const r = D.racionalidade;
  let valor: number = r.base;
  if (p.temperamento.reflexao === 3) valor += r.reflexao.alto;
  if (p.temperamento.reflexao === 1) valor += r.reflexao.baixo;
  if (p.personalidade.autocontrole === 3) valor += r.autocontrole.alto;
  if (p.personalidade.autocontrole === 1) valor += r.autocontrole.baixo;
  const { nivel } = maisForte(efetivas);
  if (nivel === 4) valor += r.emocao_forte.alta;
  if (nivel >= 5) valor += r.emocao_forte.muito_alta;
  return Math.max(r.minimo, Math.min(r.maximo, valor));
}

function fatorRepeticao(reacao: Reacao, recentes: readonly AcaoRecente[], tick: number): number {
  const iguais = recentes.filter(
    (a) =>
      tick - a.tick <= D.janela_de_repeticao &&
      a.tipo === reacao.tipo &&
      a.alvo === reacao.alvo &&
      // Abrir, guardar e abrir de novo muda o objeto a cada vez, mas não traz nada novo.
      // Conversa é a exceção: falar com quem responde é sempre novidade.
      (!a.novidade || (a.acao === reacao.acao && a.acao !== 'falar')),
  ).length;
  if (iguais === 0) return 1;
  return iguais === 1 ? D.repeticao.segunda : D.repeticao.terceira;
}

export interface OpcaoCandidata {
  reacao: Reacao;
  motivos: { id: string; texto: string }[];
  descartada_por: string | null;
}

/**
 * peso = coerência ^ racionalidade × temperamento × instinto × repetição.
 * O sorteio usa o valor recebido, que vem da semente do tick.
 */
export function decidir(entrada: {
  personagem: EstadoPersonagem;
  efetivas: NiveisEmocao;
  opcoes: readonly OpcaoCandidata[];
  recentes: readonly AcaoRecente[];
  tick: number;
  sorteio: number;
}): TabelaDecisao | null {
  const { personagem: p, opcoes } = entrada;
  const expoente = racionalidade(p, entrada.efetivas);
  const avaliadas = opcoes.map(({ reacao, motivos, descartada_por }) => {
    const marcas = reacao.marcas.map((m) => fator(p.temperamento[ATRIBUTO_DA_MARCA[m]]));
    const media = marcas.length ? marcas.reduce((s, m) => s + m, 0) / marcas.length : 1;
    const nivel = reacao.intencao ? p.instintos[reacao.intencao] : 0;
    const coerencia = Math.max(1, Math.min(5, Math.round(reacao.coerencia)));
    const fatores = {
      coerencia: Math.pow(coerencia, expoente),
      temperamento: fator(p.temperamento[ATRIBUTO_DO_TIPO[reacao.tipo]]) * media,
      instinto: 1 + D.por_nivel_de_instinto * nivel,
      repeticao: fatorRepeticao(reacao, entrada.recentes, entrada.tick),
    };
    const peso = descartada_por
      ? 0
      : fatores.coerencia * fatores.temperamento * fatores.instinto * fatores.repeticao;
    return { reacao, motivos, descartada_por, coerencia, fatores, peso };
  });
  const total = avaliadas.reduce((s, o) => s + o.peso, 0);
  if (total <= 0) return null;
  return {
    racionalidade: expoente,
    sorteio: entrada.sorteio,
    escolhida: sortearPorPeso(
      avaliadas.map((o) => o.peso),
      entrada.sorteio,
    ),
    opcoes: avaliadas.map((o) => ({
      tipo: o.reacao.tipo,
      acao: o.reacao.acao,
      alvo: o.reacao.alvo,
      texto: o.reacao.gesto,
      fala: o.reacao.fala,
      intencao: o.reacao.intencao,
      coerencia: o.coerencia,
      motivos: o.motivos,
      fatores: o.fatores,
      peso: o.peso,
      chance: o.peso / total,
      descartada_por: o.descartada_por,
    })),
  };
}
