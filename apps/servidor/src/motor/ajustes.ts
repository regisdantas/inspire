/**
 * Todos os números calibráveis do motor. Mudou aqui, mudou o jogo inteiro.
 * Regras de origem: seções 5, 6 e 7 do CLAUDE.md.
 */
export const AJUSTES = {
  emocao: {
    /** Quanto uma emoção pode mudar em um tick comum. */
    limite_por_tick: 1,
    /** Quanto pode mudar com trauma acionado ou evento marcante. */
    limite_em_choque: 2,
    /** Sem choque, a emoção própria sobe até aqui. "Muito alta" fica para os golpes de verdade. */
    teto_sem_choque: 4,
    /** Quantas emoções podem subir no mesmo tick: vale a ordem de força das propostas. */
    subidas_por_tick: 3,
    /**
     * Ticks sem causa nova até andar um nível em direção ao normal.
     * Quem acabou de assentar descansa um tick a menos que isso antes de poder subir de novo.
     */
    ticks_para_acalmar: 4,
    /** "Muito alta" é um pico: assenta mais depressa do que o resto. */
    ticks_para_acalmar_no_pico: 2,
    /** Nível a partir do qual duas emoções opostas viram conflito. */
    nivel_de_conflito: 3,
    /** Nível a partir do qual uma experiência fica gravada na memória longa. */
    nivel_marcante: 4,
  },
  inspiracao: {
    /** Ticks de vida: perde um terço por tick e some no terceiro. */
    duracao_em_ticks: 3,
    /** Repetir a mesma emoção soma este tanto. */
    soma_ao_repetir: 1,
    /** Força a partir da qual a emoção própria sobe um nível. */
    nivel_do_rastro: 4,
  },
  estranhamento: {
    /** Nível de emoção sem causa que causa estranheza. */
    nivel_da_emocao: 3,
    ticks_para_descer: 4,
    /** A sensação chega à consciência como "sem causa aparente". */
    percebe_sem_causa: 2,
    /** Os pensamentos podem interpretar o que sentem. */
    interpreta: 3,
  },
  sensacao: {
    /** Máximo de sensações do corpo emocional ao mesmo tempo. */
    maximo_do_corpo: 4,
    maximo_do_ambiente: 3,
    /** Emoção a partir daqui aparece no corpo mesmo se a IA esquecer. */
    nivel_que_sempre_aparece: 3,
  },
  decisao: {
    opcoes: { minimo: 3, maximo: 5 },
    motivos_minimos: 2,
    racionalidade: {
      base: 1,
      reflexao: { alto: 0.5, baixo: -0.25 },
      autocontrole: { alto: 0.25, baixo: -0.25 },
      emocao_forte: { alta: -0.5, muito_alta: -0.75 },
      minimo: 0.5,
      maximo: 2.5,
    },
    /** Multiplicador do atributo do temperamento, por peso. */
    temperamento: { baixo: 0.6, medio: 1, alto: 1.5 },
    /** Cada nível de instinto ativo soma isto ao peso da opção que o segue. */
    por_nivel_de_instinto: 0.25,
    repeticao: { segunda: 0.4, terceira: 0.15 },
    /** Quantos ticks para trás contam como repetição. */
    janela_de_repeticao: 8,
  },
  memoria: {
    curta_maximo: 20,
    curta_ticks: 12,
    /** Minutos pulados entre cenas que separam "há pouco" de "antes". */
    salto_que_separa: 60,
    recuperar: { memorias: 6, conhecimentos: 4, crencas: 4 },
    pontuacao: { semelhanca: 0.6, importancia: 0.2, recencia: 0.2 },
    /** Ticks até a recência cair pela metade. */
    meia_vida_da_recencia: 12,
    semelhanca_de_duplicata: 0.9,
    operacoes_da_reflexao: 3,
    /** Ticks até um mesmo trauma poder disparar de novo. */
    descanso_do_trauma: 6,
    /** Força mínima do instinto que um trauma dispara. */
    instinto_do_trauma: 4,
  },
  confianca: { mudanca_por_tick: 1 },
  personalidade: { por_traco: 1, tracos_por_cena: 3 },
  texto: {
    palavras_pensamento: 18,
    palavras_fala: 25,
    /** Folga antes de recusar um texto que passou um pouco do limite. */
    folga: 5,
    palavras_batida: { alvo_minimo: 35, um_npc: 60, dois_npcs: 90 },
  },
  camera: {
    duracao_minima_ms: 2000,
    /** Quantas vezes seguidas o mesmo ângulo e alvo podem aparecer. */
    repeticoes: 2,
    planos_lembrados: 5,
  },
  duracao: {
    /** Ação sem fala: tempo para o gesto ser lido. */
    acao_ms: 2200,
    evento_ms: 2600,
    silencio_ms: 1400,
    pensamento_ms: 1500,
    fala_ms: 1200,
  },
} as const;
