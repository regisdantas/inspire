import {
  EMOCOES,
  ORIGEM_SENSACAO,
  SENSACOES_CORPO,
  type Ambiente,
  type Emocao,
  type Expressao,
  type Lugar,
  type NiveisEmocao,
  type NomeSensacao,
  type Sensacao,
  type SensacaoCorpo,
} from '@inspire/contratos';
import { AJUSTES } from './ajustes.ts';

export interface PropostaSensacao {
  nome: SensacaoCorpo;
  intensidade: number;
  /** Texto neutro do que a pessoa acha que causou, já traduzido pelo código. */
  causa: string | null;
}

/**
 * Sensações do corpo emocional. A IA sugere quais aparecem; o código só aceita as ligadas a uma
 * emoção presente (seção 5.7), nunca mais fortes que ela.
 */
export function sensacoesDoCorpo(
  efetivas: NiveisEmocao,
  propostas: readonly PropostaSensacao[],
): Sensacao[] {
  const teto = (s: SensacaoCorpo) => Math.max(...ORIGEM_SENSACAO[s].map((e) => efetivas[e]));
  const escolhidas = new Map<SensacaoCorpo, Sensacao>();
  for (const p of propostas) {
    const maximo = teto(p.nome);
    const intensidade = Math.max(1, Math.min(maximo, Math.round(p.intensidade)));
    if (maximo < 1 || escolhidas.has(p.nome)) continue;
    escolhidas.set(p.nome, { nome: p.nome, intensidade, causa: p.causa });
  }
  // Emoção forte sempre aparece no corpo, mesmo se a IA não a traduziu.
  for (const emocao of EMOCOES) {
    if (efetivas[emocao] < AJUSTES.sensacao.nivel_que_sempre_aparece) continue;
    const ligadas = SENSACOES_CORPO.filter((s) => ORIGEM_SENSACAO[s].includes(emocao));
    if (ligadas.some((s) => escolhidas.has(s))) continue;
    // Prefere a sensação mais própria: a que vem de menos emoções.
    const [propria] = [...ligadas].sort(
      (a, b) => ORIGEM_SENSACAO[a].length - ORIGEM_SENSACAO[b].length,
    );
    if (propria) {
      escolhidas.set(propria, { nome: propria, intensidade: efetivas[emocao], causa: null });
    }
  }
  return [...escolhidas.values()]
    .sort((a, b) => b.intensidade - a.intensidade)
    .slice(0, AJUSTES.sensacao.maximo_do_corpo);
}

/** Sensações do ambiente: só código, sem IA. */
export function sensacoesDoAmbiente(entrada: {
  ambiente: Ambiente;
  lugar: Lugar;
  esforco: number;
  ferimento: number;
  /** Luz forte acesa no próprio lugar. */
  luz_forte: boolean;
}): Sensacao[] {
  const { ambiente, lugar, esforco, ferimento } = entrada;
  const exposto = lugar.exposicao / 5;
  const nivel = (n: number) => Math.max(0, Math.min(5, Math.round(n)));
  const molhada = nivel(ambiente.chuva * exposto);
  const vento = nivel(ambiente.vento * exposto);
  const base = ambiente.temperatura === 'fria' ? 2 : 0;
  const candidatas: [NomeSensacao, number, string][] = [
    ['dor', nivel(ferimento), 'o ferimento'],
    ['frio', nivel(base + (molhada + vento) / 3 - (lugar.exposicao === 0 ? 2 : 0)), 'o tempo'],
    ['calor', ambiente.temperatura === 'quente' ? nivel(3 - lugar.exposicao / 2) : 0, 'o abafado'],
    ['pele_molhada', molhada, 'a chuva'],
    ['vento_no_corpo', vento, 'o vento'],
    [
      'barulho_ensurdecedor',
      nivel(lugar.ruido + Math.max(0, ambiente.mar - 3) * exposto - 1),
      'o barulho do lugar',
    ],
    ['vista_ofuscada', entrada.luz_forte ? 4 : 0, 'a luz da lente'],
    ['vertigem', nivel(lugar.altura - (lugar.exposicao >= 4 ? 1 : 2)), 'a altura'],
    ['cansaco', nivel(esforco), 'o esforço'],
  ];
  return candidatas
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, AJUSTES.sensacao.maximo_do_ambiente)
    .map(([nome, intensidade, causa]) => ({ nome, intensidade, causa }));
}

const EXPRESSAO_POR_SENSACAO: Partial<Record<NomeSensacao, Expressao>> = {
  olhos_marejados: 'triste',
  no_na_garganta: 'triste',
  aperto_no_peito: 'triste',
  peso_no_corpo: 'cansada',
  calor_no_rosto: 'dura',
  musculos_tensos: 'dura',
  coracao_acelerado: 'tensa',
  maos_tremulas: 'assustada',
  respiracao_curta: 'assustada',
  frio_na_barriga: 'assustada',
  arrepio: 'surpresa',
  corpo_leve: 'sorriso',
  dor: 'dor',
  cansaco: 'cansada',
};

/** O rosto mostra o corpo, nunca o nome da emoção. */
export function expressaoDe(sensacoes: readonly Sensacao[]): Expressao {
  const forte = [...sensacoes]
    .filter((s) => s.intensidade >= 2 && EXPRESSAO_POR_SENSACAO[s.nome])
    .sort((a, b) => b.intensidade - a.intensidade)[0];
  const leve = sensacoes.some((s) => s.nome === 'corpo_leve');
  if (!forte) return 'neutra';
  if (leve && forte.nome === 'olhos_marejados') return 'terna';
  return EXPRESSAO_POR_SENSACAO[forte.nome] ?? 'neutra';
}

export function emocoesDaSensacao(s: SensacaoCorpo): readonly Emocao[] {
  return ORIGEM_SENSACAO[s];
}
