import type { ItemMente } from '@inspire/contratos';
import { AJUSTES } from './ajustes.ts';
import { novoItem } from './efeitos.ts';
import type { EstadoSessao } from './estado.ts';
import type { Sorteio } from './sorteio.ts';

const M = AJUSTES.memoria;

/** 0,6 semelhança + 0,2 importância + 0,2 recência. */
export function pontuar(item: ItemMente, semelhanca: number, tick: number): number {
  const idade = Math.max(0, tick - item.lembrada_no_tick);
  const recencia = Math.pow(0.5, idade / M.meia_vida_da_recencia);
  return (
    M.pontuacao.semelhanca * Math.max(0, Math.min(1, semelhanca)) +
    M.pontuacao.importancia * ((item.importancia - 1) / 2) +
    M.pontuacao.recencia * recencia
  );
}

export interface Recuperados {
  memorias: ItemMente[];
  conhecimentos: ItemMente[];
  crencas: ItemMente[];
}

/** Escolhe o que volta à mente. Trauma acionado entra sempre. */
export function recuperar(
  itens: readonly ItemMente[],
  semelhancas: ReadonlyMap<string, number>,
  tick: number,
  acionados: readonly string[] = [],
): Recuperados {
  const melhores = (especie: ItemMente['especie'], quantos: number) =>
    itens
      .filter((i) => i.especie === especie)
      .map((i) => ({
        i,
        pontos: acionados.includes(i.id) ? 10 : pontuar(i, semelhancas.get(i.id) ?? 0, tick),
      }))
      .sort((a, b) => b.pontos - a.pontos)
      .slice(0, quantos)
      .map((x) => x.i);
  return {
    memorias: melhores('longa', M.recuperar.memorias),
    conhecimentos: melhores('conhecimento', M.recuperar.conhecimentos),
    crencas: melhores('crenca', M.recuperar.crencas),
  };
}

export function curtas(itens: readonly ItemMente[]): ItemMente[] {
  return itens.filter((i) => i.especie === 'curta');
}

/** Acrescenta memórias curtas respeitando prazo e tamanho. */
export function guardarCurtas(
  itens: readonly ItemMente[],
  novas: readonly { origem: string; texto: string; importancia?: number }[],
  tick: number,
  sorteio: Sorteio,
): ItemMente[] {
  const outras = itens.filter((i) => i.especie !== 'curta');
  const vivas = curtas(itens).filter((i) => (i.expira_no_tick ?? 0) > tick);
  const criadas = novas.map((n) =>
    novoItem(sorteio, tick, {
      especie: 'curta',
      origem: n.origem,
      texto: n.texto,
      importancia: n.importancia ?? 1,
      expira_no_tick: tick + M.curta_ticks,
    }),
  );
  return [...outras, ...[...vivas, ...criadas].slice(-M.curta_maximo)];
}

/** Lembrar renova o prazo. Nada muda no lugar: fecha a versão antiga e cria outra. */
export function renovar(
  itens: readonly ItemMente[],
  lembrados: readonly string[],
  tick: number,
  sorteio: Sorteio,
): ItemMente[] {
  return itens.map((i) =>
    lembrados.includes(i.id)
      ? {
          ...i,
          id: sorteio.uuid(),
          versao: i.versao + 1,
          substitui_id: i.id,
          criada_no_tick: tick,
          lembrada_no_tick: tick,
          expira_no_tick: i.especie === 'curta' ? tick + M.curta_ticks : null,
          motivo: 'lembrada',
        }
      : i,
  );
}

/** Reforça o item existente em vez de guardar uma duplicata. */
export function reforcar(
  itens: readonly ItemMente[],
  id: string,
  tick: number,
  sorteio: Sorteio,
): ItemMente[] {
  return itens.map((i) =>
    i.id === id
      ? {
          ...i,
          id: sorteio.uuid(),
          versao: i.versao + 1,
          substitui_id: i.id,
          importancia: Math.min(3, i.importancia + 1),
          criada_no_tick: tick,
          lembrada_no_tick: tick,
          motivo: 'aconteceu de novo',
        }
      : i,
  );
}

export interface SinaisDoTick {
  sons: readonly string[];
  textos: readonly string[];
  /** "objeto:id:estado" de tudo o que está à vista. */
  objetos: readonly string[];
  marcadores_novos: readonly string[];
  lugar: string;
}

const simples = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Traumas acionados por som, objeto, lugar, marcador ou palavra. */
export function traumasAcionados(
  itens: readonly ItemMente[],
  sinais: SinaisDoTick,
  tick: number,
): ItemMente[] {
  const texto = simples(sinais.textos.join(' \n '));
  return itens.filter((i) => {
    if (!i.trauma) return false;
    const descansando = i.lembrada_no_tick > 0 && tick - i.lembrada_no_tick < M.descanso_do_trauma;
    if (descansando) return false;
    return i.trauma.gatilhos.some((g) => {
      const [tipo, ...resto] = g.split(':');
      const valor = resto.join(':');
      if (tipo === 'som') return sinais.sons.includes(valor);
      if (tipo === 'objeto')
        return sinais.objetos.some((o) => o === valor || o.startsWith(`${valor}:`));
      if (tipo === 'lugar') return sinais.lugar === valor;
      if (tipo === 'marcador') return sinais.marcadores_novos.includes(valor);
      return texto.includes(simples(tipo === 'palavra' ? valor : g));
    });
  });
}

export interface OperacaoMemoria {
  tipo: 'reescrever' | 'fundir' | 'remover';
  /** Itens de origem: um para reescrever ou remover, dois ou mais para fundir. */
  itens: string[];
  texto: string | null;
  motivo: string;
  evidencias: string[];
}

export interface ResultadoReflexao {
  itens: ItemMente[];
  aplicadas: { operacao: OperacaoMemoria; antes: ItemMente[]; depois: ItemMente | null }[];
  recusadas: { operacao: OperacaoMemoria; porque: string }[];
}

/** Só a Reflexão chega aqui. Até três operações, cada uma com motivo e evidência. */
export function aplicarReflexao(
  itens: readonly ItemMente[],
  operacoes: readonly OperacaoMemoria[],
  tick: number,
  sorteio: Sorteio,
): ResultadoReflexao {
  let atuais = [...itens];
  const aplicadas: ResultadoReflexao['aplicadas'] = [];
  const recusadas: ResultadoReflexao['recusadas'] = [];
  for (const operacao of operacoes) {
    const recusar = (porque: string) => recusadas.push({ operacao, porque });
    if (aplicadas.length >= M.operacoes_da_reflexao) {
      recusar('passou de três operações');
      continue;
    }
    const alvos = operacao.itens
      .map((id) => atuais.find((i) => i.id === id))
      .filter((i): i is ItemMente => i !== undefined);
    if (alvos.length === 0 || alvos.length !== operacao.itens.length) {
      recusar('cita item que não existe');
      continue;
    }
    if (alvos.some((i) => i.especie === 'curta')) {
      recusar('memória curta não se reescreve');
      continue;
    }
    if (!operacao.motivo.trim() || operacao.evidencias.length === 0) {
      recusar('sem motivo ou evidência');
      continue;
    }
    if (
      operacao.tipo !== 'reescrever' &&
      alvos.some((i) => i.especie === 'conhecimento' && i.chave)
    ) {
      recusar('conhecimento com chave não pode sair');
      continue;
    }
    if (operacao.tipo === 'fundir' && alvos.length < 2) {
      recusar('fundir pede ao menos dois itens');
      continue;
    }
    const texto = operacao.texto?.trim();
    if (operacao.tipo !== 'remover' && !texto) {
      recusar('sem texto novo');
      continue;
    }
    const base = alvos[0]!;
    const mantemChave = base.especie === 'conhecimento';
    const depois =
      operacao.tipo === 'remover'
        ? null
        : novoItem(sorteio, tick, {
            especie: base.especie,
            // Guarda de qual item do mapa esta versão nasceu, para o resumo do fim do episódio.
            origem: base.chave
              ? `reflexao:${base.chave}`
              : base.origem.startsWith('reflexao:')
                ? base.origem
                : 'reflexao',
            // Uma crença reescrita deixa de ser a crença do mapa; o conhecimento continua sendo.
            chave: mantemChave ? base.chave : null,
            texto: texto!,
            importancia: Math.max(...alvos.map((i) => i.importancia)),
            versao: base.versao + 1,
            substitui_id: base.id,
            trauma: base.trauma,
            motivo: operacao.motivo,
          });
    const saem = new Set(alvos.map((i) => i.id));
    atuais = atuais.filter((i) => !saem.has(i.id));
    if (depois) atuais.push(depois);
    aplicadas.push({ operacao, antes: alvos, depois });
  }
  return { itens: atuais, aplicadas, recusadas };
}

/** Diferença entre dois estados, do jeito que o banco grava. */
export function diferencaDeItens(antes: EstadoSessao, depois: EstadoSessao) {
  const criados: { personagem: string; item: ItemMente }[] = [];
  const encerrados: { personagem: string; id: string }[] = [];
  for (const [personagem, lista] of Object.entries(depois.itens)) {
    const velhos = new Set((antes.itens[personagem] ?? []).map((i) => i.id));
    const novos = new Set(lista.map((i) => i.id));
    for (const item of lista) if (!velhos.has(item.id)) criados.push({ personagem, item });
    for (const id of velhos) if (!novos.has(id)) encerrados.push({ personagem, id });
  }
  return { criados, encerrados };
}
