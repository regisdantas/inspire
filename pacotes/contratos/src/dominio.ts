import { z } from 'zod';
import { NivelIntensidade, NivelPeso } from './escalas.ts';

export const ATRIBUTOS_TEMPERAMENTO = [
  'sensibilidade',
  'impulsividade',
  'agressividade',
  'coragem',
  'curiosidade',
  'sociabilidade',
  'empatia',
  'reflexao',
  'persistencia',
] as const;
export const AtributoTemperamento = z.enum(ATRIBUTOS_TEMPERAMENTO);
export type AtributoTemperamento = z.infer<typeof AtributoTemperamento>;

export const NOMES_TEMPERAMENTO: Record<AtributoTemperamento, string> = {
  sensibilidade: 'Sensibilidade',
  impulsividade: 'Impulsividade',
  agressividade: 'Agressividade',
  coragem: 'Coragem',
  curiosidade: 'Curiosidade',
  sociabilidade: 'Sociabilidade',
  empatia: 'Empatia',
  reflexao: 'Reflexão',
  persistencia: 'Persistência',
};

export const Temperamento = z.object(
  Object.fromEntries(ATRIBUTOS_TEMPERAMENTO.map((a) => [a, NivelPeso])) as Record<
    AtributoTemperamento,
    typeof NivelPeso
  >,
);
export type Temperamento = z.infer<typeof Temperamento>;

export const TRACOS_PERSONALIDADE = [
  'confianca_nos_outros',
  'seguranca_de_si',
  'otimismo',
  'honestidade',
  'generosidade',
  'responsabilidade',
  'autocontrole',
  'flexibilidade',
  'independencia',
] as const;
export const TracoPersonalidade = z.enum(TRACOS_PERSONALIDADE);
export type TracoPersonalidade = z.infer<typeof TracoPersonalidade>;

export const NOMES_PERSONALIDADE: Record<TracoPersonalidade, string> = {
  confianca_nos_outros: 'Confiança nos outros',
  seguranca_de_si: 'Segurança de si',
  otimismo: 'Otimismo',
  honestidade: 'Honestidade',
  generosidade: 'Generosidade',
  responsabilidade: 'Responsabilidade',
  autocontrole: 'Autocontrole',
  flexibilidade: 'Flexibilidade',
  independencia: 'Independência',
};

export const Personalidade = z.object(
  Object.fromEntries(TRACOS_PERSONALIDADE.map((t) => [t, NivelPeso])) as Record<
    TracoPersonalidade,
    typeof NivelPeso
  >,
);
export type Personalidade = z.infer<typeof Personalidade>;

/** As 12 emoções, na ordem da roda: índice i e i+6 são opostos. */
export const EMOCOES = [
  'alegria',
  'ternura',
  'esperanca',
  'coragem',
  'curiosidade',
  'serenidade',
  'tristeza',
  'raiva',
  'saudade',
  'medo',
  'aversao',
  'culpa',
] as const;
export const Emocao = z.enum(EMOCOES);
export type Emocao = z.infer<typeof Emocao>;

export const DADOS_EMOCAO: Record<Emocao, { nome: string; cor: string; oposta: Emocao }> = {
  alegria: { nome: 'Alegria', cor: '#F5C542', oposta: 'tristeza' },
  ternura: { nome: 'Ternura', cor: '#F2A1B3', oposta: 'raiva' },
  esperanca: { nome: 'Esperança', cor: '#8FD19E', oposta: 'saudade' },
  coragem: { nome: 'Coragem', cor: '#E8743B', oposta: 'medo' },
  curiosidade: { nome: 'Curiosidade', cor: '#4FC3C7', oposta: 'aversao' },
  serenidade: { nome: 'Serenidade', cor: '#7FB2E5', oposta: 'culpa' },
  tristeza: { nome: 'Tristeza', cor: '#4A6FA5', oposta: 'alegria' },
  raiva: { nome: 'Raiva', cor: '#C6382C', oposta: 'ternura' },
  saudade: { nome: 'Saudade', cor: '#8E6BBF', oposta: 'esperanca' },
  medo: { nome: 'Medo', cor: '#3B3F6B', oposta: 'coragem' },
  aversao: { nome: 'Aversão', cor: '#7A8B3C', oposta: 'curiosidade' },
  culpa: { nome: 'Culpa', cor: '#6B5B53', oposta: 'serenidade' },
};

export const NiveisEmocao = z.object(
  Object.fromEntries(EMOCOES.map((e) => [e, NivelIntensidade])) as Record<
    Emocao,
    typeof NivelIntensidade
  >,
);
export type NiveisEmocao = z.infer<typeof NiveisEmocao>;

export const INSTINTOS = [
  'fugir',
  'enfrentar',
  'proteger',
  'aproximar_se',
  'esconder',
  'paralisar',
  'explorar',
  'desabafar',
] as const;
export const Instinto = z.enum(INSTINTOS);
export type Instinto = z.infer<typeof Instinto>;

export const NOMES_INSTINTO: Record<Instinto, string> = {
  fugir: 'fugir',
  enfrentar: 'enfrentar',
  proteger: 'proteger',
  aproximar_se: 'aproximar-se',
  esconder: 'esconder',
  paralisar: 'paralisar',
  explorar: 'explorar',
  desabafar: 'desabafar',
};

export const NiveisInstinto = z.object(
  Object.fromEntries(INSTINTOS.map((i) => [i, NivelIntensidade])) as Record<
    Instinto,
    typeof NivelIntensidade
  >,
);
export type NiveisInstinto = z.infer<typeof NiveisInstinto>;

export const SENSACOES_CORPO = [
  'coracao_acelerado',
  'aperto_no_peito',
  'no_na_garganta',
  'frio_na_barriga',
  'calor_no_rosto',
  'maos_tremulas',
  'musculos_tensos',
  'respiracao_curta',
  'peso_no_corpo',
  'olhos_marejados',
  'arrepio',
  'corpo_leve',
] as const;
export const SENSACOES_AMBIENTE = [
  'frio',
  'calor',
  'pele_molhada',
  'vento_no_corpo',
  'barulho_ensurdecedor',
  'vista_ofuscada',
  'vertigem',
  'cansaco',
  'dor',
] as const;
export const SENSACOES = [...SENSACOES_CORPO, ...SENSACOES_AMBIENTE] as const;
export const SensacaoCorpo = z.enum(SENSACOES_CORPO);
export type SensacaoCorpo = z.infer<typeof SensacaoCorpo>;
export const SensacaoAmbiente = z.enum(SENSACOES_AMBIENTE);
export type SensacaoAmbiente = z.infer<typeof SensacaoAmbiente>;
export const NomeSensacao = z.enum(SENSACOES);
export type NomeSensacao = z.infer<typeof NomeSensacao>;

/** Ligações da seção 5.7: de quais emoções cada sensação do corpo pode vir. */
export const ORIGEM_SENSACAO: Record<SensacaoCorpo, readonly Emocao[]> = {
  coracao_acelerado: ['medo', 'raiva', 'coragem', 'esperanca', 'curiosidade'],
  aperto_no_peito: ['saudade', 'culpa'],
  no_na_garganta: ['tristeza', 'saudade', 'culpa'],
  frio_na_barriga: ['medo', 'aversao'],
  calor_no_rosto: ['raiva', 'alegria', 'ternura', 'coragem'],
  maos_tremulas: ['medo', 'raiva'],
  musculos_tensos: ['raiva', 'aversao', 'coragem'],
  respiracao_curta: ['medo'],
  peso_no_corpo: ['tristeza', 'culpa'],
  olhos_marejados: ['tristeza', 'saudade', 'ternura'],
  arrepio: ['medo', 'aversao', 'curiosidade'],
  corpo_leve: ['alegria', 'ternura', 'esperanca', 'serenidade'],
};

export const NOMES_SENSACAO: Record<NomeSensacao, string> = {
  coracao_acelerado: 'coração acelerado',
  aperto_no_peito: 'aperto no peito',
  no_na_garganta: 'nó na garganta',
  frio_na_barriga: 'frio na barriga',
  calor_no_rosto: 'calor no rosto',
  maos_tremulas: 'mãos trêmulas',
  musculos_tensos: 'músculos tensos',
  respiracao_curta: 'respiração curta',
  peso_no_corpo: 'peso no corpo',
  olhos_marejados: 'olhos marejados',
  arrepio: 'arrepio',
  corpo_leve: 'corpo leve',
  frio: 'frio',
  calor: 'calor',
  pele_molhada: 'pele molhada',
  vento_no_corpo: 'vento no corpo',
  barulho_ensurdecedor: 'barulho ensurdecedor',
  vista_ofuscada: 'vista ofuscada',
  vertigem: 'vertigem',
  cansaco: 'cansaço',
  dor: 'dor',
};

/** O que cada sensação provoca no corpo e na imagem. Descrição por comportamento, não por técnica. */
export const EFEITO_SENSACAO: Record<NomeSensacao, string> = {
  coracao_acelerado: 'batida_do_coracao',
  aperto_no_peito: 'mao_no_peito_bordas_escuras',
  no_na_garganta: 'engolir_em_seco',
  frio_na_barriga: 'recuo_do_corpo',
  calor_no_rosto: 'rubor',
  maos_tremulas: 'tremor_nas_maos',
  musculos_tensos: 'postura_rigida',
  respiracao_curta: 'respiracao_audivel',
  peso_no_corpo: 'passos_lentos',
  olhos_marejados: 'bordas_borradas',
  arrepio: 'estremecimento',
  corpo_leve: 'postura_solta',
  frio: 'encolher',
  calor: 'tom_quente',
  pele_molhada: 'pele_molhada',
  vento_no_corpo: 'roupa_e_cabelo_ao_vento',
  barulho_ensurdecedor: 'som_abafado',
  vista_ofuscada: 'clarao',
  vertigem: 'inclinacao_da_camera',
  cansaco: 'respiracao_pesada',
  dor: 'proteger_o_ferimento',
};

export const TIPOS_REACAO = ['impulso', 'observar_fora', 'observar_dentro', 'refletir'] as const;
export const TipoReacao = z.enum(TIPOS_REACAO);
export type TipoReacao = z.infer<typeof TipoReacao>;

export const MARCAS_ACAO = ['agressiva', 'arriscada', 'social', 'cuidadosa', 'insistente'] as const;
export const MarcaAcao = z.enum(MARCAS_ACAO);
export type MarcaAcao = z.infer<typeof MarcaAcao>;

export const ACOES_UNIVERSAIS = [
  'falar',
  'mover',
  'olhar',
  'mudar_postura',
  'gesticular',
  'raciocinar',
  'memorizar',
  'esperar',
] as const;
export const AcaoUniversal = z.enum(ACOES_UNIVERSAIS);
export type AcaoUniversal = z.infer<typeof AcaoUniversal>;

/** Expressões do rosto, por id lógico. Cada cliente resolve como encenar. */
export const EXPRESSOES = [
  'neutra',
  'atenta',
  'tensa',
  'triste',
  'terna',
  'assustada',
  'dura',
  'sorriso',
  'surpresa',
  'dor',
  'cansada',
] as const;
export const Expressao = z.enum(EXPRESSOES);
export type Expressao = z.infer<typeof Expressao>;

export const ESPECIES_ITEM = ['curta', 'longa', 'crenca', 'conhecimento'] as const;
export const EspecieItem = z.enum(ESPECIES_ITEM);
export type EspecieItem = z.infer<typeof EspecieItem>;
