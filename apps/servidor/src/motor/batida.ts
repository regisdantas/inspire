import {
  DADOS_EMOCAO,
  EFEITO_SENSACAO,
  type AlvoOlhar,
  type Atuacao,
  type Batida,
  type Desfecho,
  type Emocao,
  type InspiracaoAtiva,
  type ParteBatida,
  type ParteFixa,
  type Sensacao,
} from '@inspire/contratos';
import { contarPalavras } from './acoes.ts';
import { AJUSTES } from './ajustes.ts';
import { avaliar, cre } from './condicoes.ts';
import { forcaDaInspiracao } from './emocoes.ts';
import type { EstadoSessao } from './estado.ts';
import type { Evento } from './eventos.ts';
import { exigir, type MapaIndexado } from './mapa-indexado.ts';
import { expressaoDe } from './sensacoes.ts';

export type ParteBruta = Omit<ParteBatida, 'id' | 'duracao_minima_ms'>;

export function parte(p: Partial<ParteBruta> & Pick<ParteBruta, 'tipo' | 'texto'>): ParteBruta {
  return {
    personagem: null,
    olhar: null,
    animacao: null,
    expressao: 'neutra',
    destino: null,
    objeto: null,
    som: null,
    audio: null,
    inicio: 'apos_anterior',
    ...p,
  };
}

export function olharDe(ref: string | null): AlvoOlhar | null {
  if (!ref) return null;
  const [tipo, id = ''] = ref.split(':');
  if (tipo === 'pessoa') return { tipo: 'personagem', id };
  if (tipo === 'objeto') return { tipo: 'objeto', id };
  if (tipo === 'ponto' || tipo === 'saida') return { tipo: 'ponto', id };
  return { tipo: 'longe', id: null };
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const frase = (t: string) => (/[.!?…"”]$/.test(t) ? maiuscula(t) : `${maiuscula(t)}.`);

/** Eventos do mundo viram partes. Um som sem voz se junta ao fato que ele acompanha. */
export function partesDosEventos(eventos: readonly Evento[]): ParteBruta[] {
  const partes: ParteBruta[] = [];
  const soltos: Evento[] = [];
  for (const e of eventos) {
    if (e.tipo === 'fala' || e.tipo === 'gesto' || e.tipo === 'movimento') continue;
    if (e.tipo === 'som') {
      soltos.push(e);
      continue;
    }
    if (e.tipo === 'voz') {
      partes.push(
        parte({
          tipo: 'fala',
          texto: e.texto,
          personagem: e.personagem,
          som: e.som,
          audio: e.audio,
        }),
      );
      continue;
    }
    partes.push(parte({ tipo: 'evento', texto: frase(e.texto), objeto: e.objeto, som: e.som }));
  }
  for (const s of soltos) {
    const livre = partes.find((p) => p.tipo === 'evento' && !p.som);
    if (livre) livre.som = s.som;
    else partes.unshift(parte({ tipo: 'evento', texto: frase(s.texto), som: s.som }));
  }
  return partes;
}

export function partesFixas(partes: readonly ParteFixa[]): ParteBruta[] {
  return partes.map((p) =>
    parte({
      tipo: p.tipo,
      texto: p.texto,
      personagem: p.personagem ?? null,
      animacao: p.animacao ?? null,
      som: p.som ?? null,
      objeto: p.mudar_objeto ? { id: p.mudar_objeto.id, estado: p.mudar_objeto.para } : null,
      destino: p.camera ? { lugar: p.camera.lugar, ponto: `camera:${p.camera.camera}` } : null,
    }),
  );
}

const FALADAS = new Set(['fala', 'pensamento']);

/** Palavras ditas pelos personagens. Gravações fixas do mapa não contam. */
export function palavrasDitas(partes: readonly ParteBruta[]): number {
  return partes
    .filter((p) => FALADAS.has(p.tipo) && !p.som)
    .reduce((s, p) => s + contarPalavras(p.texto), 0);
}

/** Corta pensamentos excedentes, do menos ao mais importante, até caber na batida. */
export function caberNoTempo(partes: readonly ParteBruta[], npcs: number): ParteBruta[] {
  const limite =
    npcs >= 2 ? AJUSTES.texto.palavras_batida.dois_npcs : AJUSTES.texto.palavras_batida.um_npc;
  const lista = [...partes];
  while (palavrasDitas(lista) > limite) {
    const pensamentos = lista.filter((p) => p.tipo === 'pensamento');
    if (pensamentos.length <= 1) break;
    lista.splice(lista.lastIndexOf(pensamentos.at(-1)!), 1);
  }
  return lista;
}

const DURACAO = {
  acao: AJUSTES.duracao.acao_ms,
  evento: AJUSTES.duracao.evento_ms,
  silencio: AJUSTES.duracao.silencio_ms,
  pensamento: AJUSTES.duracao.pensamento_ms,
  fala: AJUSTES.duracao.fala_ms,
};

export function numerar(partes: readonly ParteBruta[]): ParteBatida[] {
  return partes.map((p, i) => ({ ...p, id: `p${i + 1}`, duracao_minima_ms: DURACAO[p.tipo] }));
}

/** Tempo aproximado de cada parte na velocidade padrão, só para cortar planos curtos demais. */
export function duracaoEstimada(p: ParteBatida): number {
  const voz = FALADAS.has(p.tipo) ? contarPalavras(p.texto) * 210 : 0;
  return Math.max(p.duracao_minima_ms, voz);
}

export function montarElenco(indice: MapaIndexado, estado: EstadoSessao): Atuacao[] {
  const heroi = estado.personagens[indice.mapa.protagonista];
  const conjunto = indice.lugares.get(heroi?.posicao.lugar ?? '')?.conjunto;
  return Object.values(estado.personagens)
    .filter((p) => p.id === heroi?.id || indice.lugares.get(p.posicao.lugar)?.conjunto === conjunto)
    .map((p) => ({
      personagem: p.id,
      posicao: { ...p.posicao },
      postura: p.postura,
      expressao: expressaoDe(p.sensacoes),
    }));
}

export function escolherTransicao(entrada: {
  tick: number;
  salto_no_relogio: number;
  lugar_antes: string | null;
  lugar_agora: string;
  indice: MapaIndexado;
}): Batida['transicao'] {
  const { indice, lugar_antes, lugar_agora } = entrada;
  if (entrada.tick === 1) return 'escurecer';
  if (entrada.salto_no_relogio >= 180) return 'escurecer';
  if (entrada.salto_no_relogio >= 30) return 'passagem_de_tempo';
  const conjunto = (l: string | null) => (l ? indice.lugares.get(l)?.conjunto : undefined);
  return conjunto(lugar_antes) !== conjunto(lugar_agora) ? 'corte' : 'nenhuma';
}

export function efeitosDoCorpo(sensacoes: readonly Sensacao[]): Batida['corpo'] {
  return sensacoes.map((s) => ({
    sensacao: s.nome,
    intensidade: s.intensidade,
    efeito: EFEITO_SENSACAO[s.nome],
  }));
}

/** Pulso de luz: só no tick em que a inspiração entra em efeito. */
export function pulsos(inspiracoes: readonly InspiracaoAtiva[]): Batida['pulso'] {
  return inspiracoes
    .filter((i) => i.idade === 0)
    .map((i) => ({
      emocao: i.emocao as Emocao,
      cor: DADOS_EMOCAO[i.emocao as Emocao].cor,
      forca: forcaDaInspiracao(i),
    }));
}

/** Imagem final e gancho, conforme o que aconteceu. */
export function partesDoFinal(
  indice: MapaIndexado,
  estado: EstadoSessao,
  final: string,
): ParteBruta[] {
  const f = indice.mapa.finais.find((x) => x.id === final);
  if (!f) throw new Error(`Final desconhecido: ${final}`);
  return [...f.imagem, ...f.gancho]
    .filter((b) => avaliar(indice, estado, b.quando))
    .flatMap((b) => partesFixas(b.partes));
}

export function montarDesfecho(
  indice: MapaIndexado,
  estado: EstadoSessao,
  final: string,
): Desfecho {
  const heroi = indice.mapa.protagonista;
  const itens = estado.itens[heroi] ?? [];
  return {
    final,
    titulo: indice.mapa.finais.find((f) => f.id === final)?.titulo ?? final,
    escolhas: indice.mapa.marcadores
      .filter((m) => m.decisivo && estado.mundo.marcadores.includes(m.id))
      .map((m) => m.decisivo!),
    aprendeu: itens
      .filter((i) => i.especie === 'conhecimento' && i.origem !== 'mapa')
      .map((i) => i.texto),
    crencas: exigir(indice.personagens, heroi, 'Personagem')
      .crencas.filter((c) => !cre(estado, heroi, c.id))
      .map((c) => ({
        antes: c.texto,
        depois: itens.find((i) => i.origem === `reflexao:${c.id}`)?.texto ?? null,
      })),
  };
}
