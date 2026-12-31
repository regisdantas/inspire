import { DADOS_EMOCAO, nomeIntensidade, type Emocao } from '@inspire/contratos';
import { contextoDe, type Contexto } from '../agentes/contexto.ts';
import * as Decisao from '../agentes/decisao/agente.ts';
import * as Npc from '../agentes/npc/agente.ts';
import * as Reflexao from '../agentes/reflexao/agente.ts';
import {
  copiaGesto,
  limparFala,
  problemaDeTexto,
  semColchetes,
  semRepetir,
} from '../agentes/texto.ts';
import { acoesPossiveis, executar, motivoInvalida, type Reacao } from '../motor/acoes.ts';
import { AJUSTES } from '../motor/ajustes.ts';
import { olharDe, parte } from '../motor/batida.ts';
import { avaliar } from '../motor/condicoes.ts';
import { decidir, type OpcaoCandidata } from '../motor/decisao.ts';
import { aplicarEfeitos, ensinar, quemPercebe } from '../motor/efeitos.ts';
import { atualizarEmocoes } from '../motor/emocoes.ts';
import { emocoesNormais, personagem } from '../motor/estado.ts';
import { exigir } from '../motor/mapa-indexado.ts';
import { aplicarReflexao } from '../motor/memoria.ts';
import {
  montarPercepcao,
  observarDentro,
  observarFora,
  type AlvoObservacao,
} from '../motor/percepcao.ts';
import {
  ajustarConfianca,
  disposicaoDe,
  evoluirPersonalidade,
  vazamento,
} from '../motor/relacoes.ts';
import { expressaoDe, sensacoesDoAmbiente, sensacoesDoCorpo } from '../motor/sensacoes.ts';
import { criarSorteio } from '../motor/sorteio.ts';
import { colherEventos, lembranca } from './comum.ts';
import { dadosDeContexto } from './mente.ts';
import { registrar, type DepsTick, type TickEmCurso } from './tipos.ts';

const LIMITE_FALA = AJUSTES.texto.palavras_fala + AJUSTES.texto.folga;

/** Traduz as referências citadas para o id real do item ou da percepção. */
function citar(contexto: Contexto, motivos: readonly string[]) {
  const vistos = new Map<string, { id: string; texto: string }>();
  for (const m of motivos) {
    const ref = contexto.refs.get(semColchetes(m));
    if (ref) vistos.set(ref.id, ref);
  }
  return [...vistos.values()];
}

/** Etapa 5: a IA propõe, o código descarta o impossível, pesa e sorteia. */
export async function decisao(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const { estado } = t.r;
  const jaParou = t.aprofundamento !== null;
  t.possiveis = acoesPossiveis(indice, estado, t.heroi);
  const eu = personagem(estado, t.heroi);
  const sorteio = criarSorteio(`${t.semente}:decisao:${jaParou ? 2 : 1}`).proximo();

  const propor = async (correcao: string | null) => {
    const contexto = contextoDe(t.heroi, 'decisao', {
      ...dadosDeContexto(t, d),
      pensamentos: t.pensamentos,
      possiveis: t.possiveis,
      aprofundamento: t.aprofundamento?.texto ?? null,
      correcao,
    });
    const r = await d.chamador.gerar({
      agente: 'decisao',
      versao: Decisao.VERSAO,
      instrucoes: jaParou ? Decisao.INSTRUCOES_AGIR : Decisao.INSTRUCOES,
      entrada: contexto.texto,
      esquema: Decisao.EsquemaDecisao,
      raciocinio: 'low',
    });
    const opcoes = r.reacoes.map((x): OpcaoCandidata => {
      const doMapa = indice.acoes.get(x.acao)?.acao;
      const fala = x.fala ? limparFala(x.fala) || null : null;
      const reacao: Reacao = {
        ...x,
        alvo: x.alvo ? semColchetes(x.alvo) : null,
        fala,
        marcas: doMapa ? doMapa.marcas : x.marcas,
      };
      const motivos = citar(contexto, x.motivos);
      let descartada = motivoInvalida(t.possiveis, reacao, LIMITE_FALA);
      if (!descartada && jaParou && reacao.tipo !== 'impulso') descartada = 'já parou uma vez';
      if (!descartada && motivos.length < AJUSTES.decisao.motivos_minimos) {
        descartada = 'cita menos de dois motivos que existem';
      }
      if (!descartada && fala) {
        const problema = problemaDeTexto(fala, LIMITE_FALA);
        if (problema) descartada = `a fala ${problema}`;
      }
      return { reacao, motivos, descartada_por: descartada };
    });
    const tabela = decidir({
      personagem: eu,
      efetivas: t.efetivas,
      opcoes,
      recentes: estado.mundo.acoes_recentes,
      tick: t.numero,
      sorteio,
    });
    return { opcoes, tabela };
  };

  let r = await propor(null);
  if (!r.tabela) {
    const erros = [...new Set(r.opcoes.map((o) => o.descartada_por))].join('; ');
    r = await propor(`Nenhuma reação serviu: ${erros}. Use só ids e alvos do contexto.`);
  }
  t.tabela = r.tabela;
  if (!r.tabela) {
    t.reacao = null;
    registrar(t, 'decisao', t.heroi, 'Hesita: nenhuma proposta da IA era possível.');
    return;
  }
  const escolhida = r.opcoes[r.tabela.escolhida]!;
  t.reacao = escolhida.reacao;
  t.lembrados.push(
    ...escolhida.motivos.map((m) => m.id).filter((id) => /^[0-9a-f-]{36}$/.test(id)),
  );
  const chance = Math.round((r.tabela.opcoes[r.tabela.escolhida]?.chance ?? 0) * 100);
  registrar(
    t,
    'decisao',
    t.heroi,
    `${rotuloTipo(escolhida.reacao.tipo)}: ${escolhida.reacao.gesto || escolhida.reacao.acao} (${chance}%)`,
    r.tabela,
  );
}

const rotuloTipo = (tipo: Reacao['tipo']) =>
  ({
    impulso: 'Impulso',
    observar_fora: 'Observar fora',
    observar_dentro: 'Observar dentro',
    refletir: 'Refletir',
  })[tipo];

/** Etapa 6: observar ou refletir. Depois volta uma única vez à decisão, agora para agir. */
export async function aprofundamento(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const reacao = t.reacao!;
  const eu = personagem(t.r.estado, t.heroi);
  const expressao = expressaoDe(eu.sensacoes);
  let texto = '';
  let novidade = false;
  let animacao = 'olhar';
  if (reacao.tipo === 'observar_fora') {
    const [tipo, id = ''] = (reacao.alvo ?? '').split(':');
    const alvo: AlvoObservacao | null =
      tipo === 'objeto' || tipo === 'pessoa' ? { tipo, id } : null;
    ({ texto, novidade } = observarFora(indice, t.r, t.heroi, alvo, t.sorteio));
  } else if (reacao.tipo === 'observar_dentro') {
    texto = observarDentro(t.r.estado, t.heroi, t.pensamentos);
    animacao = 'mao_no_peito';
    novidade = true;
  } else {
    const r = await refletir(t, d, false);
    texto = r.texto;
    novidade = r.mudou;
  }
  // Refletir já virou pensamento; mostrar o raciocínio também como gesto diria tudo duas vezes.
  if (reacao.tipo !== 'refletir') {
    t.partes.push(
      parte({
        tipo: 'acao',
        texto: reacao.gesto,
        personagem: t.heroi,
        animacao,
        expressao,
        olhar: olharDe(reacao.alvo),
      }),
    );
  }
  t.aprofundamento = {
    tipo: reacao.tipo as Exclude<Reacao['tipo'], 'impulso'>,
    texto,
    novidade,
    alvo: reacao.alvo,
  };
  registrar(t, 'percepcao', t.heroi, texto);
  colherEventos(t, indice);
}

/** Reflexão: a única que reescreve, funde ou remove o que está guardado. */
export async function refletir(t: TickEmCurso, d: DepsTick, fimDeCena: boolean) {
  const { indice } = d;
  const { estado } = t.r;
  const eu = personagem(estado, t.heroi);
  const mapa = exigir(indice.personagens, t.heroi, 'Personagem');
  const extras: string[] = [];
  let mudou = false;
  if (!fimDeCena) {
    for (const c of indice.mapa.conhecimentos) {
      if (!c.por_reflexao || !avaliar(indice, estado, c.por_reflexao.quando)) continue;
      if (ensinar(indice, t.r, t.heroi, c.id, t.sorteio)) {
        extras.push(c.por_reflexao.lembranca);
        mudou = true;
      }
    }
  }
  const crencas = (estado.itens[t.heroi] ?? []).filter((i) => i.especie === 'crenca');
  const contradicoes = mapa.crencas
    .filter((c) => crencas.some((i) => i.chave === c.id))
    .flatMap((c) =>
      c.abalada_por
        .filter((a) => avaliar(indice, estado, a.quando))
        .map((a) => ({ crenca: c.id, texto: `"${c.texto}" × ${a.contradicao}` })),
    );
  // A crença contradita precisa estar à mão, mesmo que a busca não a tenha trazido.
  const dados = dadosDeContexto(t, d);
  const recuperados = {
    ...dados.recuperados,
    crencas: [
      ...crencas.filter((i) => contradicoes.some((c) => c.crenca === i.chave)),
      ...dados.recuperados.crencas.filter(
        (i) =>
          crencas.some((x) => x.id === i.id) && !contradicoes.some((c) => c.crenca === i.chave),
      ),
    ],
  };
  const contexto = contextoDe(t.heroi, 'reflexao', {
    ...dados,
    recuperados,
    pensamentos: t.pensamentos,
    contradicoes: contradicoes.map((c) => c.texto),
    aprofundamento: extras.join(' ') || null,
    fim_de_cena: fimDeCena,
  });
  const r = await d.chamador.gerar({
    agente: 'reflexao',
    versao: Reflexao.VERSAO,
    instrucoes: Reflexao.INSTRUCOES,
    entrada: contexto.texto,
    esquema: Reflexao.EsquemaReflexao,
    raciocinio: 'low',
  });
  const real = (ref: string) => contexto.refs.get(semColchetes(ref));
  const resultado = aplicarReflexao(
    estado.itens[t.heroi] ?? [],
    r.operacoes.map((o) => ({
      ...o,
      itens: o.itens.map((i) => real(i)?.id ?? i),
      evidencias: o.evidencias.map((e) => real(e)?.texto).filter((e) => e !== undefined),
    })),
    t.numero,
    t.sorteio,
  );
  estado.itens[t.heroi] = resultado.itens;
  for (const a of resultado.aplicadas) {
    mudou = true;
    const antes = a.antes.map((i) => `"${i.texto}"`).join(' + ');
    registrar(
      t,
      'memoria',
      t.heroi,
      `${antes} → ${a.depois ? `"${a.depois.texto}"` : 'largou'} (${a.operacao.motivo})`,
    );
  }
  for (const x of resultado.recusadas) {
    registrar(t, 'sistema', t.heroi, `Reflexão recusada: ${x.porque}`);
  }
  if (fimDeCena) {
    const { personalidade, aplicadas } = evoluirPersonalidade(
      eu.personalidade,
      r.tracos.map((x) => ({
        ...x,
        evidencias: x.evidencias.map((e) => real(e)?.texto).filter((e) => e !== undefined),
      })),
    );
    eu.personalidade = personalidade;
    for (const a of aplicadas) {
      registrar(
        t,
        'memoria',
        t.heroi,
        `Personalidade: ${a.traco} ${a.sentido} (${a.motivo}; ${a.evidencias.join('; ')})`,
      );
    }
  } else {
    const conclusao = semRepetir(limparFala(r.conclusao), t.pensamentos);
    if (conclusao) {
      t.partes.push(
        parte({
          tipo: 'pensamento',
          texto: conclusao,
          personagem: t.heroi,
          animacao: 'pensar',
          expressao: expressaoDe(eu.sensacoes),
        }),
      );
      registrar(t, 'pensamento', t.heroi, conclusao);
      t.pensamentos.push(conclusao);
    }
    extras.push(conclusao);
  }
  return { texto: extras.join(' '), mudou };
}

/** Etapa 7: a ação acontece, com os gatilhos dela. */
export function execucao(t: TickEmCurso, d: DepsTick): void {
  const { indice } = d;
  const eu = personagem(t.r.estado, t.heroi);
  const expressao = expressaoDe(eu.sensacoes);
  if (!t.reacao) {
    t.partes.push(
      parte({
        tipo: 'silencio',
        texto: 'Começa um gesto e não termina.',
        personagem: t.heroi,
        animacao: 'hesitar',
        expressao,
      }),
    );
    return;
  }
  const { reacao } = t;
  const ouvintes = [
    ...new Set([...t.presentes, ...quemPercebe(indice, t.r.estado, eu.posicao.lugar)]),
  ];
  const alvo = reacao.alvo?.startsWith('pessoa:') ? reacao.alvo.slice(7) : null;
  t.execucao = executar(indice, t.r, t.heroi, reacao, t.sorteio);
  const olhar = olharDe(t.execucao.olhar);
  const mental = reacao.acao === 'memorizar' || reacao.acao === 'raciocinar';
  if (mental) {
    t.partes.push(
      parte({
        tipo: 'pensamento',
        texto: reacao.gesto,
        personagem: t.heroi,
        animacao: 'pensar',
        expressao,
      }),
    );
    registrar(t, 'pensamento', t.heroi, reacao.gesto);
    t.pensamentos.push(reacao.gesto);
  } else {
    t.partes.push(
      parte({
        tipo: 'acao',
        texto: reacao.gesto,
        personagem: t.heroi,
        animacao: t.execucao.animacao,
        expressao,
        olhar,
        destino: t.execucao.destino,
      }),
    );
    t.percebidos.push({
      tipo: 'gesto',
      autor: t.heroi,
      alvo,
      texto: reacao.gesto,
      ouvintes,
      marcante: false,
    });
    registrar(t, 'acao', t.heroi, `${reacao.acao}: ${reacao.gesto}`);
  }
  if (reacao.fala) {
    t.partes.push(
      parte({
        tipo: 'fala',
        texto: reacao.fala,
        personagem: t.heroi,
        animacao: mental ? null : 'falar',
        expressao,
        olhar,
        inicio: mental ? 'apos_anterior' : 'junto',
      }),
    );
    t.percebidos.push({
      tipo: 'fala',
      autor: t.heroi,
      alvo,
      texto: reacao.fala,
      ouvintes,
      marcante: false,
    });
    registrar(t, 'fala', t.heroi, reacao.fala);
  }
  colherEventos(t, indice, [t.heroi]);
}

/** Etapa 8: cada NPC presente reage. O interpelado primeiro; o segundo já vê a resposta dele. */
export async function npcs(t: TickEmCurso, d: DepsTick): Promise<void> {
  const alvo = t.reacao?.alvo?.startsWith('pessoa:') ? t.reacao.alvo.slice(7) : null;
  const { estado } = t.r;
  const agora = quemPercebe(d.indice, estado, personagem(estado, t.heroi).posicao.lugar);
  // Quem estava com ela no começo ainda reage à saída; quem ela encontrou agora também.
  const ordem = [...new Set([...t.presentes, ...agora])]
    .filter((id) => id !== t.heroi)
    .sort((a, b) => Number(b === alvo) - Number(a === alvo));
  for (const id of ordem) await reagir(t, d, id);
}

async function reagir(t: TickEmCurso, d: DepsTick, id: string): Promise<void> {
  const { indice } = d;
  const { estado } = t.r;
  const eu = personagem(estado, id);
  const mapa = exigir(indice.personagens, id, 'Personagem');
  const nomes = new Set(Object.keys(estado.personagens));
  const recuperados = t.recuperados[id] ?? {
    memorias: (estado.itens[id] ?? []).filter((i) => i.especie === 'longa').slice(0, 6),
    conhecimentos: (estado.itens[id] ?? []).filter((i) => i.especie === 'conhecimento').slice(0, 4),
    crencas: (estado.itens[id] ?? []).filter((i) => i.especie === 'crenca').slice(0, 4),
  };
  const possiveis = acoesPossiveis(indice, estado, id).filter(
    (a) => a.id !== 'raciocinar' && a.id !== 'memorizar',
  );
  // Ela pode ter acabado de sair: ainda dá para dizer algo nas costas dela.
  const heroi = `pessoa:${t.heroi}`;
  if (!possiveis.some((a) => a.id === 'falar' && a.alvos.some((x) => x.ref === heroi))) {
    const falar = possiveis.find((a) => a.id === 'falar');
    const alvo = { ref: heroi, rotulo: 'Helena, que está saindo' };
    alvo.rotulo = `${personagem(estado, t.heroi).nome}, que está saindo`;
    if (falar) falar.alvos.push(alvo);
    else {
      possiveis.unshift({
        id: 'falar',
        rotulo: 'falar com alguém',
        alvos: [alvo],
        exige_alvo: true,
        marcas: ['social'],
        objeto: null,
      });
    }
  }
  const acontecimentos = t.percebidos
    .filter((p) => p.ouvintes.includes(id))
    .map((p) => lembranca(indice, id, p));
  const percepcao = montarPercepcao(indice, t.r, id, acontecimentos, t.sorteio);
  const escondidos = mapa.segredos.filter((s) => !estado.mundo.segredos_revelados.includes(s.id));
  const proibidos = escondidos.filter((s) => disposicaoDe(indice, estado, s) === 'não');

  const pedir = async (correcao: string | null) => {
    const contexto = contextoDe(id, 'npc', {
      indice,
      estado,
      percepcao,
      recuperados,
      possiveis,
      correcao,
    });
    const r = await d.chamador.gerar({
      agente: 'npc',
      versao: Npc.VERSAO,
      instrucoes: Npc.INSTRUCOES,
      entrada: contexto.texto,
      esquema: Npc.EsquemaNpc,
      raciocinio: 'low',
    });
    const fala = r.fala ? limparFala(r.fala) || null : null;
    const reacao: Reacao = {
      tipo: 'impulso',
      acao: r.acao,
      alvo: r.alvo ? semColchetes(r.alvo) : null,
      gesto: r.gesto,
      fala,
      intencao: null,
      coerencia: 3,
      marcas: indice.acoes.get(r.acao)?.acao.marcas ?? r.marcas,
      motivos: [],
    };
    const revelado = escondidos.find((s) => s.id === r.revela) ?? null;
    const escapou = fala ? vazamento(`${fala} ${r.gesto}`, proibidos) : null;
    let problema = motivoInvalida(possiveis, reacao, LIMITE_FALA);
    if (!problema && revelado && proibidos.includes(revelado)) {
      problema = `ainda não pode revelar "${revelado.id}"`;
    }
    if (!problema && escapou)
      problema = `a fala entrega "${escapou.id}", que não pode ser contado agora`;
    if (!problema && fala) {
      const p = problemaDeTexto(fala, LIMITE_FALA);
      if (p) problema = `a fala ${p}`;
    }
    return { r, reacao, revelado, problema, copiou: copiaGesto(r.gesto, gestos) };
  };

  const gestos = t.percebidos.filter((p) => p.tipo === 'gesto').map((p) => p.texto);
  let x = await pedir(null);
  const erro = x.problema ?? (x.copiou ? 'o gesto copia o que outra pessoa acabou de fazer' : null);
  if (erro) x = await pedir(`${erro}. Responda de novo, sem esse erro.`);
  const { r } = x;
  // Insistiu na cópia: fica só a fala, que é dela.
  if (x.copiou && x.reacao.fala) r.gesto = '';
  mudarEmocoesDoNpc(t, d, id, r.emocoes);
  const expressao = expressaoDe(eu.sensacoes);
  t.pensamentos_npc[id] = r.pensamento;
  registrar(t, 'npc', id, `(pensa) ${r.pensamento}`);

  if (x.problema) {
    // Falhou duas vezes: gesto mudo, e o caso fica registrado.
    registrar(t, 'sistema', id, `Hesita: ${x.problema}`);
    t.partes.push(
      parte({ tipo: 'silencio', texto: 'Hesita.', personagem: id, animacao: 'hesitar', expressao }),
    );
    return;
  }

  const lugar = eu.posicao.lugar;
  const ouvintes = [...new Set([...quemPercebe(indice, estado, lugar), t.heroi])];
  const alvo = x.reacao.alvo?.startsWith('pessoa:') ? x.reacao.alvo.slice(7) : null;
  const feito = executar(indice, t.r, id, x.reacao, t.sorteio);
  const olhar = olharDe(feito.olhar ?? heroi);
  if (r.gesto.trim() && x.reacao.acao !== 'esperar') {
    t.partes.push(
      parte({
        tipo: 'acao',
        texto: r.gesto,
        personagem: id,
        animacao: feito.animacao,
        expressao,
        olhar,
        destino: feito.destino,
      }),
    );
    t.percebidos.push({
      tipo: 'gesto',
      autor: id,
      alvo,
      texto: r.gesto,
      ouvintes,
      marcante: false,
    });
    registrar(t, 'acao', id, `${x.reacao.acao}: ${r.gesto}`);
  }
  if (x.reacao.fala) {
    t.partes.push(
      parte({
        tipo: 'fala',
        texto: x.reacao.fala,
        personagem: id,
        animacao: 'falar',
        expressao,
        olhar,
        inicio: r.gesto.trim() && x.reacao.acao !== 'esperar' ? 'junto' : 'apos_anterior',
      }),
    );
    t.percebidos.push({
      tipo: 'fala',
      autor: id,
      alvo,
      texto: x.reacao.fala,
      ouvintes,
      marcante: false,
    });
    registrar(t, 'fala', id, x.reacao.fala);
    if (alvo === t.heroi || !alvo) t.responderam.push(id);
  }
  if (x.revelado) {
    estado.mundo.segredos_revelados.push(x.revelado.id);
    aplicarEfeitos(indice, t.r, x.revelado.efeitos, t.sorteio, lugar);
    registrar(
      t,
      'npc',
      id,
      `Revelou: ${x.revelado.texto} (souberam: ${ouvintes.filter((o) => o !== id).join(', ')})`,
    );
    // Quem recebe uma confidência confia um pouco mais em quem a fez.
    const h = personagem(estado, t.heroi);
    h.confianca[id] = ajustarConfianca(h.confianca[id] ?? 0, 'sobe');
    for (const o of ouvintes) {
      if (o === id) continue;
      t.percebidos.push({
        tipo: 'fato',
        autor: id,
        alvo: null,
        texto: `${eu.nome} contou: ${x.revelado.texto}`,
        ouvintes: [o],
        marcante: x.revelado.tipo === 'segredo',
      });
    }
  }
  for (const c of r.confianca.slice(0, 2)) {
    const em = semColchetes(c.em)
      .replace(/^pessoa:/, '')
      .toLowerCase();
    if (em === id || !nomes.has(em)) continue;
    const de = eu.confianca[em] ?? 0;
    // Um nível por tick, mesmo que a IA cite a mesma pessoa duas vezes.
    if (de !== (t.antes.personagens[id]?.confianca[em] ?? 0)) continue;
    const para = ajustarConfianca(de, c.sentido);
    if (para === de) continue;
    eu.confianca[em] = para;
    registrar(
      t,
      'npc',
      id,
      `Confiança em ${indice.personagens.get(em)?.nome ?? em}: ${nomeIntensidade(de)} → ${nomeIntensidade(para)} (${c.motivo})`,
    );
  }
  colherEventos(t, indice, ouvintes.includes(t.heroi) ? [t.heroi] : []);
}

function mudarEmocoesDoNpc(
  t: TickEmCurso,
  d: DepsTick,
  id: string,
  propostas: { emocao: Emocao; sentido: 'sobe' | 'desce'; porque: string }[],
) {
  const eu = personagem(t.r.estado, id);
  const trauma = t.traumas[id]?.length ?? 0;
  const r = atualizarEmocoes({
    atuais: eu.emocoes,
    normais: emocoesNormais(eu.temperamento),
    propostas: propostas.map((p) => ({ ...p, niveis: trauma ? 2 : 1, causa: p.porque })),
    rebote: null,
    choque: trauma > 0 || t.marcantes.length > 0,
    ticks_sem_causa: eu.ticks_sem_causa,
  });
  eu.emocoes = r.emocoes;
  eu.ticks_sem_causa = r.ticks_sem_causa;
  eu.sensacoes = [
    ...sensacoesDoCorpo(eu.emocoes, []),
    ...sensacoesDoAmbiente({
      ambiente: t.r.estado.mundo.ambiente,
      lugar: exigir(d.indice.lugares, eu.posicao.lugar, 'Lugar'),
      esforco: eu.esforco,
      ferimento: eu.ferimento,
      luz_forte: false,
    }),
  ];
  for (const m of r.mudancas) {
    registrar(
      t,
      'npc',
      id,
      `${DADOS_EMOCAO[m.emocao].nome}: ${nomeIntensidade(m.de)} → ${nomeIntensidade(m.para)} (${m.causa})`,
    );
  }
}
