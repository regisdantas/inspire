import {
  ATRIBUTOS_TEMPERAMENTO,
  DADOS_EMOCAO,
  EMOCOES,
  NOMES_INSTINTO,
  NOMES_PERSONALIDADE,
  NOMES_SENSACAO,
  NOMES_TEMPERAMENTO,
  nomeIntensidade,
  nomePeso,
  TRACOS_PERSONALIDADE,
  type Batida,
  type Emocao,
  type InspiracaoAtiva,
  type ItemMente,
  type NiveisEmocao,
} from '@inspire/contratos';
import type { NomeAgente } from '../ia/provedor.ts';
import type { AcaoPossivel } from '../motor/acoes.ts';
import { AJUSTES } from '../motor/ajustes.ts';
import { avaliar } from '../motor/condicoes.ts';
import { forcaDaInspiracao } from '../motor/emocoes.ts';
import { personagem, type EstadoSessao } from '../motor/estado.ts';
import { exigir, type MapaIndexado } from '../motor/mapa-indexado.ts';
import { curtas, type Recuperados } from '../motor/memoria.ts';
import type { ItemPercebido, Percepcao } from '../motor/percepcao.ts';
import { disposicaoDe } from '../motor/relacoes.ts';
import { palavrasGastas } from './texto.ts';

/** Referência citável em um contexto: o apelido curto que a IA vê e o que ele representa. */
export interface Referencia {
  id: string;
  texto: string;
}

export interface Contexto {
  texto: string;
  refs: Map<string, Referencia>;
}

export interface DadosContexto {
  indice: MapaIndexado;
  estado: EstadoSessao;
  percepcao: Percepcao;
  recuperados: Recuperados;
  /** Pensamentos deste tick, quando já existem. */
  pensamentos?: readonly string[];
  possiveis?: readonly AcaoPossivel[];
  /** O que a observação ou a reflexão trouxe antes de agir. */
  aprofundamento?: string | null;
  contradicoes?: readonly string[];
  /** Só o Inconsciente recebe. */
  traumas?: readonly ItemMente[];
  marcantes?: readonly string[];
  /** Aviso de correção depois de uma resposta inválida. */
  correcao?: string | null;
  fim_de_cena?: boolean;
}

/**
 * Único lugar que monta o que uma IA vê. É aqui que vale a regra 4: Pensamentos, Decisão e
 * Reflexão nunca recebem emoção, instinto, inspiração nem o estado interno dos outros.
 */
export function contextoDe(quem: string, agente: NomeAgente, d: DadosContexto): Contexto {
  const refs = new Map<string, Referencia>();
  const secoes: string[] = [];
  const secao = (titulo: string, linhas: readonly string[] | string) => {
    const corpo = typeof linhas === 'string' ? linhas : linhas.join('\n');
    if (corpo.trim()) secoes.push(`## ${titulo}\n${corpo}`);
  };
  const citavel = (apelido: string, id: string, texto: string) => {
    refs.set(apelido, { id, texto });
    return `[${apelido}]`;
  };
  const percebido = (i: ItemPercebido) =>
    `${citavel(i.ref, i.ref, `${i.nome}: ${i.descricao}`)} ${i.nome}: ${i.descricao}${i.detalhe ? `. De perto: ${i.detalhe}` : ''}`;
  const itens = (prefixo: string, lista: readonly ItemMente[]) =>
    lista.map(
      (i, n) =>
        `${citavel(`${prefixo}${n + 1}`, i.id, i.texto)} (${nomePeso(i.importancia)}) ${i.texto}`,
    );

  const { indice, estado, percepcao: p } = d;
  const eu = personagem(estado, quem);
  const mapa = exigir(indice.personagens, quem, 'Personagem');

  // ---- parte estável primeiro, para o cache
  secao(`Quem é ${mapa.nome}`, [mapa.ficha, `Jeito de falar: ${mapa.voz}`]);
  if (agente !== 'inconsciente') {
    secao(
      'Exemplos de fala (o tom, não para repetir)',
      mapa.falas_de_exemplo.map((f) => `- ${f}`),
    );
  }
  secao(
    'Temperamento (não muda)',
    ATRIBUTOS_TEMPERAMENTO.map(
      (a) => `${NOMES_TEMPERAMENTO[a]}: ${nomePeso(eu.temperamento[a])}`,
    ).join('; '),
  );
  secao(
    'Personalidade',
    TRACOS_PERSONALIDADE.map(
      (t) => `${NOMES_PERSONALIDADE[t]}: ${nomePeso(eu.personalidade[t])}`,
    ).join('; '),
  );
  secao(
    'O que quer agora',
    mapa.objetivos.filter((o) => avaliar(indice, estado, o.quando)).map((o) => `- ${o.texto}`),
  );

  // ---- mente
  secao('Crenças', itens('c', d.recuperados.crencas));
  secao('O que sabe', itens('k', d.recuperados.conhecimentos));
  secao('O que lembra', itens('m', d.recuperados.memorias));
  const agora = new Set(p.acontecimentos.map((a) => a.descricao));
  const recentes = curtas(estado.itens[quem] ?? []).filter((i) => !agora.has(i.texto));
  const vividas = recentes
    .filter((i) => i.origem !== 'pensamento')
    .map((i, n) => ({ i, linha: `${citavel(`r${n + 1}`, i.id, i.texto)} ${i.texto}` }));
  const { tick, ticks_na_cena, salto_da_cena } = estado.mundo;
  // Horas passaram entre as cenas: o que era urgente lá atrás não acontece mais agora.
  const separa = salto_da_cena >= AJUSTES.memoria.salto_que_separa;
  const deAntes = (i: ItemMente) => separa && i.criada_no_tick <= tick - ticks_na_cena;
  secao(
    `Antes, há cerca de ${horas(salto_da_cena)} (já acabou; as pessoas não estão mais naquela situação)`,
    vividas.filter((v) => deAntes(v.i)).map((v) => v.linha),
  );
  secao(
    'Há pouco, do mais antigo ao mais novo',
    vividas.filter((v) => !deAntes(v.i)).map((v) => v.linha),
  );
  const pensados = recentes.filter((i) => i.origem === 'pensamento').map((i) => i.texto);
  secao(
    'Pensamentos recentes (não repetir)',
    pensados.map((t) => `- ${t}`),
  );
  if (agente === 'pensamentos')
    secao('Palavras gastas', palavrasGastas(pensados.slice(-6)).join(', '));

  // ---- agora
  secao('Onde está', [
    `${percebido(p.lugar)}`,
    `Hora: ${p.hora}. Tempo: ${p.tempo}.`,
    `Corpo: ${p.corpo}.`,
  ]);
  secao('Quem está aqui', p.pessoas.length ? p.pessoas.map(percebido) : 'Ninguém. Está só.');
  secao('O que há em volta', p.objetos.map(percebido));
  secao(
    'Saídas',
    p.saidas.map((s) => `- ${s.rotulo}`),
  );
  secao('O que acabou de acontecer', p.acontecimentos.map(percebido));

  if (agente === 'inconsciente') {
    secao('Emoções próprias agora', emocoesEmPalavras(eu.emocoes));
    secao(
      'Inspiração ativa (vem de fora da cena; ninguém percebe)',
      inspiracoesEmPalavras(estado.mundo.inspiracoes),
    );
    secao(
      'Traumas acionados agora',
      (d.traumas ?? []).map(
        (t) =>
          `${citavel('trauma', t.id, t.texto)} ${t.texto} (puxa para: ${t.trauma ? NOMES_INSTINTO[t.trauma.instinto as keyof typeof NOMES_INSTINTO] : ''})`,
      ),
    );
    secao(
      'Acontecimentos marcantes',
      (d.marcantes ?? []).map((m) => `- ${m}`),
    );
  } else if (agente === 'npc') {
    const ditas = recentes
      .filter((i) => i.texto.startsWith('Eu disse'))
      .slice(-4)
      .map((i) => i.texto.replace(/^Eu disse[^:]*: /, ''));
    secao(
      'Suas últimas falas (não volte a elas)',
      ditas.map((t) => `- ${t}`),
    );
    secao('Palavras gastas', palavrasGastas(ditas).join(', '));
    secao('Como está por dentro (nunca diga em voz alta)', emocoesEmPalavras(eu.emocoes));
    secao(
      'Confiança nos outros',
      Object.entries(eu.confianca).map(
        ([id, nivel]) => `- ${indice.personagens.get(id)?.nome ?? id}: ${nomeIntensidade(nivel)}`,
      ),
    );
    secao(
      'O que esconde ou pode ensinar',
      mapa.segredos
        .filter((s) => !estado.mundo.segredos_revelados.includes(s.id))
        .map(
          (s) => `- ${s.id} | pode contar agora: ${disposicaoDe(indice, estado, s)} | ${s.texto}`,
        ),
    );
  } else {
    secao(
      'O que o corpo sente',
      eu.sensacoes.map((s) => {
        const causa = s.causa
          ? `, por causa de: ${s.causa}`
          : eu.estranhamento >= AJUSTES.estranhamento.percebe_sem_causa
            ? ', sem causa aparente'
            : '';
        const nome = NOMES_SENSACAO[s.nome];
        const ref = `corpo:${s.nome}`;
        return `${citavel(ref, ref, nome)} ${nome}, ${nomeIntensidade(s.intensidade)}${causa}`;
      }),
    );
    if (agente !== 'decisao' && eu.estranhamento >= AJUSTES.estranhamento.interpreta) {
      secao(
        'Algo não fecha',
        'Já faz um tempo que o corpo reage sem que nada em volta explique. Cabe a esta pessoa achar uma explicação que combine com o que ela acredita, ou deixar para lá.',
      );
    }
  }

  if (d.pensamentos?.length) {
    secao(
      'O que passou pela cabeça agora',
      d.pensamentos.map((t, n) => `${citavel(`p${n + 1}`, `pensamento:${n + 1}`, t)} ${t}`),
    );
  }
  if (d.contradicoes?.length) {
    secao(
      'Fatos que não combinam com o que acredita',
      d.contradicoes.map((c) => `- ${c}`),
    );
  }
  if (d.aprofundamento) secao('O que acabou de reparar', d.aprofundamento);
  if (d.possiveis) secao('Ações possíveis', acoesEmPalavras(d.possiveis));
  if (d.fim_de_cena) {
    secao('Fim de cena', 'A cena acabou. Diga também se algum traço da personalidade mudou.');
  }
  if (d.correcao) secao('Corrija a resposta anterior', d.correcao);
  return { texto: secoes.join('\n\n'), refs };
}

function horas(minutos: number): string {
  const h = Math.max(1, Math.round(minutos / 60));
  return h === 1 ? 'uma hora' : `${h} horas`;
}

function emocoesEmPalavras(niveis: NiveisEmocao): string {
  const presentes = EMOCOES.filter((e) => niveis[e] > 0).sort((a, b) => niveis[b] - niveis[a]);
  return (
    presentes.map((e) => `${DADOS_EMOCAO[e].nome}: ${nomeIntensidade(niveis[e])}`).join('; ') ||
    'nenhuma emoção forte'
  );
}

function inspiracoesEmPalavras(lista: readonly InspiracaoAtiva[]): string {
  return lista
    .map(
      (i) => `${DADOS_EMOCAO[i.emocao as Emocao].nome}: ${nomeIntensidade(forcaDaInspiracao(i))}`,
    )
    .join('; ');
}

function acoesEmPalavras(possiveis: readonly AcaoPossivel[]): string[] {
  return possiveis.map((a) => {
    if (a.objeto) return `- ${a.id}: ${a.rotulo}`;
    const alvos = a.alvos.map((x) => `${x.ref} (${x.rotulo})`).join(', ');
    return `- ${a.id}: ${a.rotulo}${alvos ? ` → alvos: ${alvos}` : ''}`;
  });
}

/** Contexto da Diretora: só o que está em cena, nunca estado interno. */
export function contextoDaDiretora(d: {
  indice: MapaIndexado;
  batida: Pick<Batida, 'cena' | 'elenco' | 'partes' | 'corpo'>;
  planos_recentes: readonly { angulo: string; alvo: string }[];
}): Contexto {
  const nome = (id: string) => d.indice.personagens.get(id)?.nome ?? id;
  const lugares = [...new Set(d.batida.elenco.map((e) => e.posicao.lugar))];
  const texto = [
    `## Lugar\n${lugares.map((l) => d.indice.lugares.get(l)?.nome ?? l).join('; ')}`,
    `## Em cena\n${d.batida.elenco.map((e) => `- ${e.personagem} (${nome(e.personagem)}): ${e.postura}`).join('\n')}`,
    `## Partes, em ordem\n${d.batida.partes
      .map(
        (p) =>
          `- ${p.id} | ${p.tipo} | ${p.personagem ?? 'ambiente'}${p.objeto ? ` | objeto ${p.objeto.id}` : ''} | ${p.texto}`,
      )
      .join('\n')}`,
    `## Corpo de ${nome(d.indice.mapa.protagonista)}\n${d.batida.corpo.map((c) => NOMES_SENSACAO[c.sensacao]).join('; ') || 'quieto'}`,
    `## Últimos planos\n${d.planos_recentes.map((p) => `${p.angulo} em ${p.alvo}`).join('; ') || 'nenhum'}`,
  ].join('\n\n');
  return { texto, refs: new Map() };
}
