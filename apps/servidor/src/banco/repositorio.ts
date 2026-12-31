import { createHash } from 'node:crypto';
import type {
  Batida,
  EstadoPersonagem,
  ItemMente,
  Registro,
  Temperamento,
} from '@inspire/contratos';
import { and, asc, cosineDistance, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { diferencaDeItens } from '../motor/memoria.ts';
import type { EstadoSessao } from '../motor/estado.ts';
import type { Banco } from './conexao.ts';
import * as t from './tabelas.ts';

export type LinhaSessao = typeof t.sessoes.$inferSelect;
export type LinhaSalvamento = typeof t.salvamentos.$inferSelect;
export type LinhaChamada = typeof t.chamadas_ia.$inferInsert;
export type LinhaInspiracao = typeof t.inspiracoes.$inferSelect;
type Transacao = Parameters<Parameters<Banco['transaction']>[0]>[0];

const TABELAS_DE_ITEM = [t.memorias, t.crencas, t.conhecimentos] as const;
const tabelaDe = (especie: ItemMente['especie']) =>
  especie === 'crenca' ? t.crencas : especie === 'conhecimento' ? t.conhecimentos : t.memorias;

export const hashTexto = (modelo: string, texto: string) =>
  createHash('sha256').update(`${modelo}\n${texto}`).digest('hex');

export function criarRepositorio(banco: Banco) {
  // ---------------------------------------------------------------- gravação de estado

  async function inserirItens(
    tx: Transacao,
    sessao_id: string,
    itens: readonly { personagem: string; item: ItemMente }[],
    vetores: ReadonlyMap<string, number[]>,
  ) {
    const comuns = ({ personagem, item }: (typeof itens)[number]) => ({
      sessao_id,
      id: item.id,
      personagem,
      chave: item.chave,
      origem: item.origem,
      texto: item.texto,
      importancia: item.importancia,
      versao: item.versao,
      criada_no_tick: item.criada_no_tick,
      lembrada_no_tick: item.lembrada_no_tick,
      substitui_id: item.substitui_id,
      motivo: item.motivo,
      embedding: vetores.get(item.texto) ?? null,
    });
    const de = (...especies: ItemMente['especie'][]) =>
      itens.filter((i) => especies.includes(i.item.especie));
    const memorias = de('curta', 'longa');
    if (memorias.length) {
      await tx.insert(t.memorias).values(
        memorias.map((i) => ({
          ...comuns(i),
          prazo: i.item.especie,
          expira_no_tick: i.item.expira_no_tick,
          trauma: i.item.trauma,
        })),
      );
    }
    const crencas = de('crenca');
    if (crencas.length) await tx.insert(t.crencas).values(crencas.map(comuns));
    const saberes = de('conhecimento');
    if (saberes.length) await tx.insert(t.conhecimentos).values(saberes.map(comuns));
  }

  async function inserirEstados(tx: Transacao, sessao_id: string, estado: EstadoSessao) {
    await tx.insert(t.estados).values(
      Object.values(estado.personagens).map((p) => ({
        sessao_id,
        personagem: p.id,
        tick: estado.mundo.tick,
        emocoes: p.emocoes,
        instintos: p.instintos,
        sensacoes: p.sensacoes,
        personalidade: p.personalidade,
        estranhamento: p.estranhamento,
        confianca: p.confianca,
        corpo: {
          posicao: p.posicao,
          postura: p.postura,
          fazendo: p.fazendo,
          ferimento: p.ferimento,
          esforco: p.esforco,
          ticks_sem_causa: p.ticks_sem_causa,
        },
      })),
    );
  }

  // ---------------------------------------------------------------- sessões

  async function criarSessao(dados: {
    id: string;
    mapa: string;
    mapa_versao: string;
    mapa_hash: string;
    temperamento_nome: string;
    temperamento: Temperamento;
    protagonista: string;
    semente: string;
    limite_usd: number;
    estado: EstadoSessao;
    vetores: ReadonlyMap<string, number[]>;
  }): Promise<void> {
    const { estado } = dados;
    await banco.transaction(async (tx) => {
      await tx.insert(t.sessoes).values({
        id: dados.id,
        mapa: dados.mapa,
        mapa_versao: dados.mapa_versao,
        mapa_hash: dados.mapa_hash,
        temperamento_nome: dados.temperamento_nome,
        temperamento: dados.temperamento,
        semente: dados.semente,
        cena: estado.mundo.cena,
        relogio: estado.mundo.relogio,
        gasto_autorizado_usd: dados.limite_usd,
      });
      await tx.insert(t.personagens).values(
        Object.values(estado.personagens).map((p) => ({
          sessao_id: dados.id,
          id: p.id,
          nome: p.nome,
          protagonista: p.id === dados.protagonista,
          temperamento: p.temperamento,
        })),
      );
      await tx.insert(t.ticks).values({
        sessao_id: dados.id,
        numero: 0,
        mundo: estado.mundo,
        semente: dados.semente,
        calculo_ms: 0,
      });
      await inserirEstados(tx, dados.id, estado);
      const itens = Object.entries(estado.itens).flatMap(([personagem, lista]) =>
        lista.map((item) => ({ personagem, item })),
      );
      await inserirItens(tx, dados.id, itens, dados.vetores);
    });
  }

  async function buscarSessao(id: string): Promise<LinhaSessao | null> {
    const [linha] = await banco.select().from(t.sessoes).where(eq(t.sessoes.id, id));
    return linha ?? null;
  }

  async function atualizarSessao(id: string, dados: Partial<typeof t.sessoes.$inferInsert>) {
    await banco
      .update(t.sessoes)
      .set({ ...dados, atualizada_em: new Date() })
      .where(eq(t.sessoes.id, id));
  }

  async function listarSessoes() {
    const linhas = await banco.select().from(t.sessoes).orderBy(desc(t.sessoes.atualizada_em));
    const pontos = await banco.select().from(t.salvamentos).orderBy(desc(t.salvamentos.criado_em));
    return linhas.map((sessao) => ({
      sessao,
      salvamentos: pontos.filter((p) => p.sessao_id === sessao.id),
    }));
  }

  const excluirSessao = async (id: string) => {
    await banco.delete(t.sessoes).where(eq(t.sessoes.id, id));
  };

  /** Estado vigente ao fim de um tick. */
  async function lerEstado(sessao_id: string, tick: number): Promise<EstadoSessao> {
    const vigente = (x: (typeof TABELAS_DE_ITEM)[number]) =>
      and(
        eq(x.sessao_id, sessao_id),
        lte(x.criada_no_tick, tick),
        sql`(${x.encerrada_no_tick} is null or ${x.encerrada_no_tick} > ${tick})`,
      );
    const [[mundo], pessoas, corpos, memorias, crencas, saberes] = await Promise.all([
      banco
        .select()
        .from(t.ticks)
        .where(and(eq(t.ticks.sessao_id, sessao_id), eq(t.ticks.numero, tick))),
      banco.select().from(t.personagens).where(eq(t.personagens.sessao_id, sessao_id)),
      banco
        .select()
        .from(t.estados)
        .where(and(eq(t.estados.sessao_id, sessao_id), eq(t.estados.tick, tick))),
      banco.select(semVetor(t.memorias)).from(t.memorias).where(vigente(t.memorias)),
      banco.select(semVetor(t.crencas)).from(t.crencas).where(vigente(t.crencas)),
      banco.select(semVetor(t.conhecimentos)).from(t.conhecimentos).where(vigente(t.conhecimentos)),
    ]);
    if (!mundo) throw new Error(`Tick ${tick} não existe na sessão ${sessao_id}`);
    const itens: Record<string, ItemMente[]> = Object.fromEntries(pessoas.map((p) => [p.id, []]));
    const guardar = (especie: ItemMente['especie'] | null, linhas: LinhaDeItem[]) => {
      for (const l of linhas) {
        itens[l.personagem]?.push({
          id: l.id,
          especie: especie ?? (l.prazo as 'curta' | 'longa'),
          chave: l.chave,
          origem: l.origem,
          texto: l.texto,
          importancia: l.importancia,
          versao: l.versao,
          trauma: (l.trauma ?? null) as ItemMente['trauma'],
          criada_no_tick: l.criada_no_tick,
          lembrada_no_tick: l.lembrada_no_tick,
          expira_no_tick: l.expira_no_tick ?? null,
          encerrada_no_tick: null,
          substitui_id: l.substitui_id,
          motivo: l.motivo,
        });
      }
    };
    guardar('crenca', crencas);
    guardar(null, memorias as LinhaDeItem[]);
    guardar('conhecimento', saberes);
    for (const lista of Object.values(itens)) {
      lista.sort((a, b) => a.criada_no_tick - b.criada_no_tick || a.id.localeCompare(b.id));
    }
    const personagens: Record<string, EstadoPersonagem> = {};
    for (const p of pessoas) {
      const e = corpos.find((c) => c.personagem === p.id);
      if (!e) throw new Error(`Estado de ${p.id} ausente no tick ${tick}`);
      personagens[p.id] = {
        id: p.id,
        nome: p.nome,
        temperamento: p.temperamento,
        personalidade: e.personalidade,
        emocoes: e.emocoes,
        instintos: e.instintos,
        sensacoes: e.sensacoes,
        estranhamento: e.estranhamento,
        confianca: e.confianca,
        ...e.corpo,
      };
    }
    return { mundo: mundo.mundo, personagens, itens };
  }

  /** Etapa 11: tudo de um tick em uma única transação, ou nada. */
  async function gravarTick(dados: {
    sessao_id: string;
    antes: EstadoSessao;
    depois: EstadoSessao;
    batida: Batida;
    registros: readonly Registro[];
    inspiracoes_usadas: readonly string[];
    vetores: ReadonlyMap<string, number[]>;
    semente: string;
    calculo_ms: number;
    encerrada: boolean;
  }): Promise<void> {
    const { sessao_id, depois } = dados;
    const tick = depois.mundo.tick;
    const { criados, encerrados } = diferencaDeItens(dados.antes, depois);
    await banco.transaction(async (tx) => {
      await tx.insert(t.ticks).values({
        sessao_id,
        numero: tick,
        mundo: depois.mundo,
        batida: dados.batida,
        semente: dados.semente,
        calculo_ms: dados.calculo_ms,
      });
      await inserirEstados(tx, sessao_id, depois);
      const ids = encerrados.map((e) => e.id);
      if (ids.length) {
        for (const tabela of TABELAS_DE_ITEM) {
          await tx
            .update(tabela)
            .set({ encerrada_no_tick: tick })
            .where(and(eq(tabela.sessao_id, sessao_id), inArray(tabela.id, ids)));
        }
      }
      // Item reforçado ou renovado mantém o texto: reaproveita o vetor que já existe.
      await inserirItens(tx, sessao_id, criados, dados.vetores);
      for (const { item } of criados) {
        if (!item.substitui_id || dados.vetores.has(item.texto) || item.especie === 'curta')
          continue;
        const tabela = tabelaDe(item.especie);
        await tx.execute(sql`
          update ${tabela} as novo set embedding = velho.embedding
          from ${tabela} as velho
          where novo.sessao_id = ${sessao_id} and novo.id = ${item.id}
            and velho.sessao_id = ${sessao_id} and velho.id = ${item.substitui_id}
            and velho.texto = novo.texto`);
      }
      if (dados.registros.length) {
        await tx.insert(t.eventos).values(dados.registros.map((r) => ({ ...r, sessao_id })));
      }
      if (dados.inspiracoes_usadas.length) {
        await tx
          .update(t.inspiracoes)
          .set({ tick })
          .where(
            and(
              eq(t.inspiracoes.sessao_id, sessao_id),
              inArray(t.inspiracoes.id, [...dados.inspiracoes_usadas]),
            ),
          );
      }
      await tx
        .update(t.sessoes)
        .set({
          tick,
          cena: depois.mundo.cena,
          relogio: depois.mundo.relogio,
          situacao: dados.encerrada ? 'encerrada' : 'ativa',
          erro: null,
          atualizada_em: new Date(),
        })
        .where(eq(t.sessoes.id, sessao_id));
    });
  }

  // ---------------------------------------------------------------- batidas e registros

  const lerBatidas = (sessao_id: string, de: number, ate: number) =>
    banco
      .select({ batida: t.ticks.batida, calculo_ms: t.ticks.calculo_ms })
      .from(t.ticks)
      .where(
        and(
          eq(t.ticks.sessao_id, sessao_id),
          gte(t.ticks.numero, Math.max(1, de)),
          lte(t.ticks.numero, ate),
        ),
      )
      .orderBy(asc(t.ticks.numero));

  async function lerRegistros(sessao_id: string, desde = 0): Promise<Registro[]> {
    const linhas = await banco
      .select()
      .from(t.eventos)
      .where(and(eq(t.eventos.sessao_id, sessao_id), gte(t.eventos.tick, desde)))
      .orderBy(asc(t.eventos.tick), asc(t.eventos.ordem));
    return linhas.map(({ sessao_id: _, ...r }) => r as Registro);
  }

  async function concluirBatida(sessao_id: string, numero: number, duracao_ms: number) {
    await banco
      .update(t.ticks)
      .set({ exibicao_ms: duracao_ms })
      .where(and(eq(t.ticks.sessao_id, sessao_id), eq(t.ticks.numero, numero)));
    await banco
      .update(t.sessoes)
      .set({ exibida_ate: sql`greatest(${t.sessoes.exibida_ate}, ${numero})` })
      .where(eq(t.sessoes.id, sessao_id));
  }

  // ---------------------------------------------------------------- inspirações

  async function enfileirarInspiracao(dados: {
    sessao_id: string;
    id: string;
    emocao: string;
    intensidade: number;
  }) {
    await banco.insert(t.inspiracoes).values(dados);
  }

  const inspiracoesNaFila = (sessao_id: string): Promise<LinhaInspiracao[]> =>
    banco
      .select()
      .from(t.inspiracoes)
      .where(and(eq(t.inspiracoes.sessao_id, sessao_id), isNull(t.inspiracoes.tick)))
      .orderBy(asc(t.inspiracoes.enviada_em));

  // ---------------------------------------------------------------- IA

  /** Fora da transação do tick: o gasto existe mesmo quando o tick falha. */
  async function gravarChamada(linha: LinhaChamada): Promise<number> {
    return banco.transaction(async (tx) => {
      await tx.insert(t.chamadas_ia).values(linha);
      const [s] = await tx
        .update(t.sessoes)
        .set({ gasto_usd: sql`${t.sessoes.gasto_usd} + ${linha.custo_usd ?? 0}` })
        .where(eq(t.sessoes.id, linha.sessao_id))
        .returning({ gasto: t.sessoes.gasto_usd });
      return s?.gasto ?? 0;
    });
  }

  async function lerVetores(modelo: string, textos: readonly string[]) {
    const porHash = new Map(textos.map((x) => [hashTexto(modelo, x), x]));
    const achados = new Map<string, number[]>();
    if (!porHash.size) return achados;
    const linhas = await banco
      .select()
      .from(t.embeddings)
      .where(inArray(t.embeddings.hash, [...porHash.keys()]));
    for (const l of linhas) achados.set(porHash.get(l.hash)!, l.vetor);
    return achados;
  }

  async function guardarVetores(modelo: string, vetores: ReadonlyMap<string, number[]>) {
    if (!vetores.size) return;
    await banco
      .insert(t.embeddings)
      .values(
        [...vetores].map(([texto, vetor]) => ({ hash: hashTexto(modelo, texto), modelo, vetor })),
      )
      .onConflictDoNothing();
  }

  /** Semelhança de cosseno entre a consulta e cada item vigente com vetor. */
  async function semelhancas(sessao_id: string, personagem: string, consulta: number[]) {
    const mapa = new Map<string, number>();
    const partes = await Promise.all(
      TABELAS_DE_ITEM.map((x) =>
        banco
          .select({
            id: x.id,
            semelhanca: sql<number>`1 - (${cosineDistance(x.embedding, consulta)})`.mapWith(Number),
          })
          .from(x)
          .where(
            and(
              eq(x.sessao_id, sessao_id),
              eq(x.personagem, personagem),
              isNull(x.encerrada_no_tick),
              sql`${x.embedding} is not null`,
            ),
          ),
      ),
    );
    for (const l of partes.flat()) mapa.set(l.id, l.semelhanca);
    return mapa;
  }

  // ---------------------------------------------------------------- salvamentos

  async function criarSalvamento(dados: typeof t.salvamentos.$inferInsert) {
    await banco.insert(t.salvamentos).values(dados);
  }

  async function buscarSalvamento(id: string): Promise<LinhaSalvamento | null> {
    const [linha] = await banco.select().from(t.salvamentos).where(eq(t.salvamentos.id, id));
    return linha ?? null;
  }

  const excluirSalvamento = async (id: string) => {
    await banco.delete(t.salvamentos).where(eq(t.salvamentos.id, id));
  };

  /** Cópia da sessão até o tick do ponto salvo. O original nunca muda. */
  async function copiarSessao(origem: string, tick: number, destino: string, limite_usd: number) {
    await banco.transaction(async (tx) => {
      const [s] = await tx.select().from(t.sessoes).where(eq(t.sessoes.id, origem));
      const [w] = await tx
        .select()
        .from(t.ticks)
        .where(and(eq(t.ticks.sessao_id, origem), eq(t.ticks.numero, tick)));
      if (!s || !w) throw new Error('O ponto salvo não existe mais');
      const agora = new Date();
      await tx.insert(t.sessoes).values({
        ...s,
        id: destino,
        origem,
        tick,
        cena: w.mundo.cena,
        relogio: w.mundo.relogio,
        exibida_ate: Math.min(s.exibida_ate, tick),
        situacao: w.mundo.final ? 'encerrada' : 'ativa',
        gasto_usd: 0,
        gasto_autorizado_usd: limite_usd,
        erro: null,
        criada_em: agora,
        atualizada_em: agora,
      });
      const copiar = async (
        tabela: Parameters<Transacao['insert']>[0],
        colunas: string[],
        filtro: ReturnType<typeof sql>,
        trocas: Record<string, ReturnType<typeof sql>> = {},
      ) => {
        const nomes = sql.join(
          ['sessao_id', ...colunas].map((c) => sql.identifier(c)),
          sql`, `,
        );
        const valores = sql.join(
          [sql`${destino}::uuid`, ...colunas.map((c) => trocas[c] ?? sql`${sql.identifier(c)}`)],
          sql`, `,
        );
        await tx.execute(
          sql`insert into ${tabela} (${nomes}) select ${valores} from ${tabela} where sessao_id = ${origem} and ${filtro}`,
        );
      };
      await copiar(t.personagens, ['id', 'nome', 'protagonista', 'temperamento'], sql`true`);
      await copiar(
        t.estados,
        [
          'personagem',
          'tick',
          'emocoes',
          'instintos',
          'sensacoes',
          'personalidade',
          'estranhamento',
          'confianca',
          'corpo',
        ],
        sql`tick <= ${tick}`,
      );
      const item = [
        'id',
        'personagem',
        'chave',
        'origem',
        'texto',
        'importancia',
        'versao',
        'criada_no_tick',
        'lembrada_no_tick',
        'encerrada_no_tick',
        'substitui_id',
        'motivo',
        'embedding',
      ];
      const reabrir = {
        encerrada_no_tick: sql`case when encerrada_no_tick <= ${tick} then encerrada_no_tick end`,
      };
      const ate = sql`criada_no_tick <= ${tick}`;
      await copiar(t.memorias, [...item, 'prazo', 'expira_no_tick', 'trauma'], ate, reabrir);
      await copiar(t.crencas, item, ate, reabrir);
      await copiar(t.conhecimentos, item, ate, reabrir);
      await copiar(
        t.ticks,
        ['numero', 'mundo', 'batida', 'semente', 'calculo_ms', 'exibicao_ms', 'criado_em'],
        sql`numero <= ${tick}`,
      );
      await copiar(
        t.eventos,
        ['id', 'tick', 'ordem', 'categoria', 'personagem', 'texto', 'decisao'],
        sql`tick <= ${tick}`,
      );
      await copiar(
        t.inspiracoes,
        ['id', 'emocao', 'intensidade', 'tick', 'enviada_em'],
        sql`tick <= ${tick}`,
      );
    });
  }

  // ---------------------------------------------------------------- exportação

  async function exportar(sessao_id: string) {
    const de = <T extends { sessao_id: never }>(x: T) =>
      eq((x as never as typeof t.ticks).sessao_id, sessao_id);
    const [sessao, ticks, estados, eventos, inspiracoes, chamadas, memorias, crencas, saberes] =
      await Promise.all([
        buscarSessao(sessao_id),
        banco
          .select()
          .from(t.ticks)
          .where(de(t.ticks as never))
          .orderBy(asc(t.ticks.numero)),
        banco
          .select()
          .from(t.estados)
          .where(de(t.estados as never))
          .orderBy(asc(t.estados.tick)),
        lerRegistros(sessao_id),
        banco
          .select()
          .from(t.inspiracoes)
          .where(de(t.inspiracoes as never)),
        banco
          .select()
          .from(t.chamadas_ia)
          .where(de(t.chamadas_ia as never))
          .orderBy(asc(t.chamadas_ia.criada_em)),
        banco
          .select(semVetor(t.memorias))
          .from(t.memorias)
          .where(de(t.memorias as never)),
        banco
          .select(semVetor(t.crencas))
          .from(t.crencas)
          .where(de(t.crencas as never)),
        banco
          .select(semVetor(t.conhecimentos))
          .from(t.conhecimentos)
          .where(de(t.conhecimentos as never)),
      ]);
    return {
      sessao,
      ticks,
      estados,
      eventos,
      inspiracoes,
      chamadas,
      memorias,
      crencas,
      conhecimentos: saberes,
    };
  }

  return {
    criarSessao,
    buscarSessao,
    atualizarSessao,
    listarSessoes,
    excluirSessao,
    lerEstado,
    gravarTick,
    lerBatidas,
    lerRegistros,
    concluirBatida,
    enfileirarInspiracao,
    inspiracoesNaFila,
    gravarChamada,
    lerVetores,
    guardarVetores,
    semelhancas,
    criarSalvamento,
    buscarSalvamento,
    excluirSalvamento,
    copiarSessao,
    exportar,
  };
}
export type Repositorio = ReturnType<typeof criarRepositorio>;

interface LinhaDeItem {
  id: string;
  personagem: string;
  chave: string | null;
  origem: string;
  texto: string;
  importancia: number;
  versao: number;
  criada_no_tick: number;
  lembrada_no_tick: number;
  substitui_id: string | null;
  motivo: string | null;
  prazo?: string;
  expira_no_tick?: number | null;
  trauma?: unknown;
}

/** Colunas sem o vetor, que é grande e só serve para busca. */
function semVetor<T extends (typeof TABELAS_DE_ITEM)[number]>(tabela: T) {
  const { embedding: _embedding, enableRLS: _rls, ...colunas } = tabela;
  return colunas as Omit<
    T,
    | 'embedding'
    | 'enableRLS'
    | '_'
    | '$inferSelect'
    | '$inferInsert'
    | 'getSQL'
    | 'shouldOmitSQLParens'
  >;
}
