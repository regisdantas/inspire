import { DADOS_EMOCAO, nomeIntensidade, NOMES_INSTINTO, NOMES_SENSACAO } from '@inspire/contratos';
import { contextoDe, type DadosContexto } from '../agentes/contexto.ts';
import * as Inconsciente from '../agentes/inconsciente/agente.ts';
import * as Pensamentos from '../agentes/pensamentos/agente.ts';
import { limparFala, problemaDeTexto, semColchetes } from '../agentes/texto.ts';
import { AJUSTES } from '../motor/ajustes.ts';
import { montarElenco, parte, partesFixas } from '../motor/batida.ts';
import { avancarCenario } from '../motor/cenario.ts';
import { ouve } from '../motor/efeitos.ts';
import {
  atualizarEmocoes,
  atualizarEstranhamento,
  atualizarInspiracoes,
  conflitos,
  emocoesEfetivas,
  rastros,
} from '../motor/emocoes.ts';
import {
  emocoesNormais,
  instintosZerados,
  personagem,
  type EstadoSessao,
} from '../motor/estado.ts';
import { exigir, verObjeto, type MapaIndexado } from '../motor/mapa-indexado.ts';
import { curtas, recuperar, traumasAcionados, renovar } from '../motor/memoria.ts';
import { montarPercepcao, objetosPercebidos } from '../motor/percepcao.ts';
import { expressaoDe, sensacoesDoAmbiente, sensacoesDoCorpo } from '../motor/sensacoes.ts';
import { criarSorteio } from '../motor/sorteio.ts';
import { colherEventos, lembranca } from './comum.ts';
import { registrar, type DepsTick, type TickEmCurso } from './tipos.ts';

/** Etapa 1: cenário. Só código. */
export function iniciarTick(
  indice: MapaIndexado,
  antes: EstadoSessao,
  sementeDaSessao: string,
): TickEmCurso {
  const numero = antes.mundo.tick + 1;
  const semente = `${sementeDaSessao}:${numero}`;
  const sorteio = criarSorteio(semente);
  const { rascunho: r, abertura, salto_no_relogio } = avancarCenario(indice, antes, sorteio);
  const heroi = indice.mapa.protagonista;
  const lugar = personagem(r.estado, heroi).posicao.lugar;
  const t: TickEmCurso = {
    numero,
    semente,
    sorteio,
    antes,
    r,
    heroi,
    salto_no_relogio,
    lugar_antes: antes.mundo.tick > 0 ? personagem(antes, heroi).posicao.lugar : null,
    elenco: [],
    objetos_no_inicio: {},
    ambiente_no_inicio: r.estado.mundo.ambiente,
    relogio_no_inicio: r.estado.mundo.relogio,
    cena_no_inicio: r.estado.mundo.cena,
    lugar_no_inicio: lugar,
    presentes: [],
    percepcao: null as never,
    acontecimentos: [],
    marcantes: [],
    sons: [],
    recuperados: {},
    traumas: {},
    inspiracoes_usadas: [],
    efetivas: personagem(r.estado, heroi).emocoes,
    hesita: false,
    pensamentos: [],
    possiveis: [],
    tabela: null,
    reacao: null,
    lembrados: [],
    aprofundamento: null,
    execucao: null,
    responderam: [],
    pensamentos_npc: {},
    percebidos: [],
    partes: [],
    registros: [],
    vetores: new Map(),
    fim_de_cena: null,
    final: null,
    batida: null,
  };
  const cena = exigir(indice.cenas, r.estado.mundo.cena, 'Cena');
  colherEventos(t, indice);
  if (abertura.length) {
    registrar(t, 'historia', null, `${cena.titulo}: começa a cena`);
    t.partes.push(...partesFixas(abertura));
    const todos = Object.keys(r.estado.personagens).filter((id) =>
      ouve(indice, r.estado, r.estado.personagens[id]!.posicao.lugar, lugar),
    );
    for (const p of abertura) {
      if (p.som) t.sons.push(p.som);
      t.percebidos.push({
        tipo: p.tipo === 'fala' ? 'fala' : 'fato',
        autor: p.personagem ?? null,
        alvo: p.tipo === 'fala' && p.personagem !== heroi ? heroi : null,
        texto: p.texto,
        ouvintes: todos,
        marcante: false,
      });
      registrar(t, p.tipo === 'fala' ? 'fala' : 'historia', p.personagem ?? null, p.texto);
    }
  }
  // O que ficou do fim do tick anterior ainda está ressoando.
  const ultimas = curtas(antes.itens[heroi] ?? []).filter(
    (i) => i.criada_no_tick === antes.mundo.tick && i.origem !== 'pensamento' && i.versao === 1,
  );
  t.marcantes.push(...ultimas.filter((i) => i.importancia >= 3).map((i) => i.texto));
  t.acontecimentos = [
    ...ultimas.map((i) => i.texto),
    ...t.percebidos
      .filter((p) => p.ouvintes.includes(heroi))
      .map((p) => lembranca(indice, heroi, p)),
  ];
  t.percepcao = montarPercepcao(indice, r, heroi, t.acontecimentos, sorteio);
  colherEventos(t, indice);
  t.elenco = montarElenco(indice, r.estado);
  t.objetos_no_inicio = { ...r.estado.mundo.objetos };
  t.ambiente_no_inicio = { ...r.estado.mundo.ambiente };
  t.presentes = Object.values(r.estado.personagens)
    .filter((p) => p.id !== heroi && ouve(indice, r.estado, lugar, p.posicao.lugar))
    .map((p) => p.id);
  const vistos = [...t.percepcao.pessoas, ...t.percepcao.objetos];
  registrar(
    t,
    'percepcao',
    heroi,
    `${t.percepcao.lugar.nome}, ${t.percepcao.hora}, ${t.percepcao.tempo}. À vista: ${vistos.map((v) => v.nome).join(', ') || 'nada'}.`,
  );
  return t;
}

/** Etapa 2: o que volta à mente de quem está em cena. Código e embeddings. */
export async function subconsciente(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const { estado } = t.r;
  const quem = [t.heroi, ...t.presentes];
  const consultas = quem.map((id) => {
    const p = personagem(estado, id);
    const pensamentos = curtas(estado.itens[id] ?? [])
      .filter((i) => i.origem === 'pensamento')
      .slice(-3)
      .map((i) => i.texto);
    const corpo = p.sensacoes.filter((s) => s.intensidade >= 3).map((s) => NOMES_SENSACAO[s.nome]);
    return [t.percepcao.lugar.nome, ...t.acontecimentos.slice(-4), ...pensamentos, ...corpo].join(
      '. ',
    );
  });
  const vetores = await d.chamador.embutir(consultas);
  const semelhancas = await Promise.all(quem.map((id, i) => d.semelhancas(id, vetores[i]!)));
  const marcadores = estado.mundo.marcadores.filter((m) => !t.antes.mundo.marcadores.includes(m));
  quem.forEach((id, i) => {
    const itens = estado.itens[id] ?? [];
    const acionados = traumasAcionados(
      itens,
      {
        sons: t.sons,
        textos: t.acontecimentos,
        objetos: objetosPercebidos(indice, estado, id).map((o) => `${o.objeto.id}:${o.estado}`),
        marcadores_novos: marcadores,
        lugar: personagem(estado, id).posicao.lugar,
      },
      t.numero,
    );
    // Lembrar renova: a versão antiga fecha e a nova entra em descanso.
    if (acionados.length) {
      const ids = acionados.map((a) => a.id);
      estado.itens[id] = renovar(itens, ids, t.numero, t.sorteio);
      for (const a of acionados) registrar(t, 'memoria', id, `Trauma acionado: ${a.texto}`);
    }
    const novos = estado.itens[id]!.filter((x) => acionados.some((a) => a.id === x.substitui_id));
    t.traumas[id] = novos;
    t.recuperados[id] = recuperar(
      estado.itens[id] ?? [],
      semelhancas[i]!,
      t.numero,
      novos.map((n) => n.id),
    );
  });
  const { memorias, crencas, conhecimentos } = t.recuperados[t.heroi]!;
  registrar(
    t,
    'memoria',
    t.heroi,
    `Voltaram à mente ${memorias.length} memórias, ${crencas.length} crenças e ${conhecimentos.length} conhecimentos.`,
  );
}

export function dadosDeContexto(t: TickEmCurso, d: DepsTick): DadosContexto {
  return {
    indice: d.indice,
    estado: t.r.estado,
    percepcao: t.percepcao,
    recuperados: t.recuperados[t.heroi] ?? { memorias: [], crencas: [], conhecimentos: [] },
  };
}

/** Etapa 3: instintos, emoções, rebote, inspiração e sensações. IA com limites do código. */
export async function inconsciente(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const { mundo } = t.r.estado;
  const eu = personagem(t.r.estado, t.heroi);
  const novas = await d.inspiracoesNaFila();
  mundo.inspiracoes = atualizarInspiracoes(mundo.inspiracoes, novas);
  t.inspiracoes_usadas = novas.map((n) => n.id);
  for (const n of novas) {
    registrar(
      t,
      'inspiracao',
      null,
      `${DADOS_EMOCAO[n.emocao].nome} ${nomeIntensidade(n.intensidade)} entra em efeito`,
    );
  }

  const traumas = t.traumas[t.heroi] ?? [];
  const jaDividida = new Set(conflitos(eu.emocoes).map(([a]) => a));
  const contexto = contextoDe(t.heroi, 'inconsciente', {
    ...dadosDeContexto(t, d),
    traumas,
    marcantes: t.marcantes,
  });
  const resposta = await d.chamador.gerar({
    agente: 'inconsciente',
    versao: Inconsciente.VERSAO,
    instrucoes: Inconsciente.INSTRUCOES,
    entrada: contexto.texto,
    esquema: Inconsciente.EsquemaInconsciente,
    raciocinio: 'none',
  });

  const causa = (ref: string | null) =>
    ref ? (contexto.refs.get(semColchetes(ref)) ?? null) : null;
  const choque = traumas.length > 0 || t.marcantes.length > 0;
  const r = atualizarEmocoes({
    atuais: eu.emocoes,
    normais: emocoesNormais(eu.temperamento),
    propostas: resposta.emocoes
      .filter((e) => causa(e.causa_ref))
      .map((e) => ({ emocao: e.emocao, sentido: e.sentido, niveis: e.niveis, causa: e.porque })),
    rebote: resposta.rebote,
    choque,
    ticks_sem_causa: eu.ticks_sem_causa,
  });
  const comCausa = r.mudancas.filter((m) => m.para > m.de).map((m) => m.emocao);
  eu.estranhamento = atualizarEstranhamento({
    atual: eu.estranhamento,
    tick: t.numero,
    proprias: r.emocoes,
    inspiracoes: mundo.inspiracoes,
    com_causa: comCausa,
  });
  eu.emocoes = r.emocoes;
  eu.ticks_sem_causa = r.ticks_sem_causa;
  for (const emocao of rastros(mundo.inspiracoes)) {
    const de = eu.emocoes[emocao];
    eu.emocoes[emocao] = Math.min(5, de + 1);
    if (eu.emocoes[emocao] !== de) {
      r.mudancas.push({ emocao, de, para: eu.emocoes[emocao], causa: 'rastro da inspiração' });
    }
  }
  for (const m of r.mudancas) {
    registrar(
      t,
      'emocao',
      t.heroi,
      `${DADOS_EMOCAO[m.emocao].nome}: ${nomeIntensidade(m.de)} → ${nomeIntensidade(m.para)} (${m.causa})`,
    );
  }
  t.efetivas = emocoesEfetivas(eu.emocoes, mundo.inspiracoes);
  // Só o começo de um conflito trava o corpo; depois ela segue dividida, mas anda.
  t.hesita = conflitos(t.efetivas).some(([a]) => !jaDividida.has(a));

  eu.instintos = instintosZerados();
  for (const i of resposta.instintos) eu.instintos[i.instinto] = i.nivel;
  for (const trauma of traumas) {
    const instinto = trauma.trauma?.instinto;
    if (!instinto) continue;
    eu.instintos[instinto] = Math.max(eu.instintos[instinto], AJUSTES.memoria.instinto_do_trauma);
  }
  const fortes = resposta.instintos.map(
    (i) => `${NOMES_INSTINTO[i.instinto]} (${nomeIntensidade(eu.instintos[i.instinto])})`,
  );
  if (fortes.length) registrar(t, 'emocao', t.heroi, `Instintos: ${fortes.join(', ')}`);

  const lugar = exigir(indice.lugares, eu.posicao.lugar, 'Lugar');
  const luzForte = indice.mapa.objetos.some((o) => {
    const v = verObjeto(o, mundo.objetos[o.id] ?? o.estado_inicial);
    return o.modelo === null && v.aceso && v.lugar === lugar.id;
  });
  const doCorpo = sensacoesDoCorpo(
    t.efetivas,
    resposta.sensacoes.map((s) => ({
      nome: s.nome,
      intensidade: s.intensidade,
      causa: descreverCausa(causa(s.causa_ref)),
    })),
  );
  eu.sensacoes = [
    ...doCorpo,
    ...sensacoesDoAmbiente({
      ambiente: mundo.ambiente,
      lugar,
      esforco: eu.esforco,
      ferimento: eu.ferimento,
      luz_forte: luzForte,
    }),
  ];
  registrar(
    t,
    'sensacao',
    t.heroi,
    eu.sensacoes
      .map((s) => `${NOMES_SENSACAO[s.nome]} ${nomeIntensidade(s.intensidade)}`)
      .join(', ') || 'corpo quieto',
  );
}

/** A causa chega à consciência como coisa, pessoa ou lembrança. Nunca como emoção. */
function descreverCausa(ref: { id: string; texto: string } | null): string | null {
  if (!ref) return null;
  const [tipo] = ref.id.split(':');
  if (tipo === 'pessoa' || tipo === 'objeto' || tipo === 'lugar') {
    return ref.texto.split(':')[0]!.trim();
  }
  if (tipo === 'fato') return ref.texto.replace(/^acabou de acontecer:\s*/, '');
  return `uma lembrança: ${ref.texto}`;
}

/** Etapa 4: pensamentos involuntários. A IA não sabe o que a personagem sente por dentro. */
export async function pensamentos(t: TickEmCurso, d: DepsTick): Promise<void> {
  const limite = AJUSTES.texto.palavras_pensamento + AJUSTES.texto.folga;
  const pedir = async (correcao: string | null) => {
    const contexto = contextoDe(t.heroi, 'pensamentos', { ...dadosDeContexto(t, d), correcao });
    const r = await d.chamador.gerar({
      agente: 'pensamentos',
      versao: Pensamentos.VERSAO,
      instrucoes: Pensamentos.INSTRUCOES,
      entrada: contexto.texto,
      esquema: Pensamentos.EsquemaPensamentos,
      raciocinio: 'none',
    });
    const limpos = r.pensamentos.map(limparFala);
    return {
      bons: limpos.filter((p) => !problemaDeTexto(p, limite)),
      problemas: limpos.map((p) => problemaDeTexto(p, limite)).filter((p) => p !== null),
    };
  };
  let r = await pedir(null);
  if (!r.bons.length) {
    r = await pedir(`Nenhum pensamento serviu: ${r.problemas.join('; ')}. Escreva outros.`);
  }
  t.pensamentos = r.bons;
  const eu = personagem(t.r.estado, t.heroi);
  const expressao = expressaoDe(eu.sensacoes);
  if (t.hesita) {
    t.partes.push(
      parte({
        tipo: 'silencio',
        texto: 'Hesita, dividida.',
        personagem: t.heroi,
        animacao: 'hesitar',
        expressao,
      }),
    );
  }
  for (const texto of t.pensamentos) {
    t.partes.push(parte({ tipo: 'pensamento', texto, personagem: t.heroi, expressao }));
    registrar(t, 'pensamento', t.heroi, texto);
  }
}
