import type { Instinto, MarcaAcao, TipoReacao } from '@inspire/contratos';
import { avaliar } from './condicoes.ts';
import {
  aplicarEfeitos,
  conferirAvanco,
  dispararGatilhos,
  iniciarRascunho,
  novoItem,
  ouve,
  type Rascunho,
} from './efeitos.ts';
import { evento } from './eventos.ts';
import { personagem, type EstadoSessao } from './estado.ts';
import { exigir, type MapaIndexado } from './mapa-indexado.ts';
import { objetosPercebidos, POSTURAS } from './percepcao.ts';
import { criarSorteio, type Sorteio } from './sorteio.ts';

export interface AcaoPossivel {
  id: string;
  rotulo: string;
  /** Alvos aceitos, por referência: "pessoa:iara", "ponto:janela", "saida:varanda". */
  alvos: { ref: string; rotulo: string }[];
  exige_alvo: boolean;
  marcas: MarcaAcao[];
  objeto: string | null;
}

export interface Reacao {
  tipo: TipoReacao;
  acao: string;
  alvo: string | null;
  /** O que se vê, em poucas palavras. */
  gesto: string;
  fala: string | null;
  intencao: Instinto | null;
  coerencia: number;
  marcas: MarcaAcao[];
  /** Referências citadas: ids de itens ou da percepção. */
  motivos: string[];
}

/** Uma saída para fora da cena só vale se ela levar a algum lugar da história. */
function saidaLeva(
  indice: MapaIndexado,
  estado: EstadoSessao,
  quem: string,
  para: string,
): boolean {
  const cena = exigir(indice.cenas, estado.mundo.cena, 'Cena');
  if (cena.lugares.includes(para)) return true;
  if (quem !== indice.mapa.protagonista) return false;
  if (estado.mundo.ticks_na_cena < cena.minimo) return false;
  const ensaio = iniciarRascunho(estado);
  const lugar = exigir(indice.lugares, para, 'Lugar');
  personagem(ensaio.estado, quem).posicao = { lugar: para, ponto: lugar.pontos[0]!.id };
  const avanco = cena.avancos.some((a) => avaliar(indice, ensaio.estado, a.quando));
  return avanco && conferirAvanco(indice, ensaio, criarSorteio('ensaio'))?.motivo === 'condicao';
}

export function acoesPossiveis(
  indice: MapaIndexado,
  estado: EstadoSessao,
  quem: string,
): AcaoPossivel[] {
  const eu = personagem(estado, quem);
  const lugar = exigir(indice.lugares, eu.posicao.lugar, 'Lugar');
  const ouvintes = Object.values(estado.personagens)
    .filter((p) => p.id !== quem && ouve(indice, estado, eu.posicao.lugar, p.posicao.lugar))
    .map((p) => ({ ref: `pessoa:${p.id}`, rotulo: p.nome }));
  const objetos = objetosPercebidos(indice, estado, quem);
  const vistos = objetos.map((o) => ({ ref: `objeto:${o.objeto.id}`, rotulo: o.objeto.nome }));
  const destinos = [
    ...lugar.pontos
      .filter((p) => p.id !== eu.posicao.ponto)
      .map((p) => ({ ref: `ponto:${p.id}`, rotulo: p.nome })),
    ...lugar.saidas
      .filter((s) => avaliar(indice, estado, s.quando) && saidaLeva(indice, estado, quem, s.para))
      .map((s) => ({ ref: `saida:${s.para}`, rotulo: s.rotulo })),
  ];
  const base = { exige_alvo: true, marcas: [] as MarcaAcao[], objeto: null };
  const lista: AcaoPossivel[] = [];
  if (ouvintes.length) {
    lista.push({
      ...base,
      id: 'falar',
      rotulo: 'falar com alguém',
      alvos: ouvintes,
      marcas: ['social'],
    });
  }
  if (destinos.length) lista.push({ ...base, id: 'mover', rotulo: 'ir até', alvos: destinos });
  lista.push(
    { ...base, id: 'olhar', rotulo: 'olhar para', alvos: [...ouvintes, ...vistos] },
    {
      ...base,
      id: 'mudar_postura',
      rotulo: 'mudar de postura',
      alvos: POSTURAS.filter((p) => p !== eu.postura).map((p) => ({
        ref: `postura:${p}`,
        rotulo: p.replaceAll('_', ' '),
      })),
    },
    { ...base, id: 'gesticular', rotulo: 'fazer um gesto', alvos: ouvintes, exige_alvo: false },
    { ...base, id: 'raciocinar', rotulo: 'encadear um raciocínio', alvos: [], exige_alvo: false },
    {
      ...base,
      id: 'memorizar',
      rotulo: 'guardar na memória algo de agora',
      alvos: [],
      exige_alvo: false,
    },
    { ...base, id: 'esperar', rotulo: 'esperar em silêncio', alvos: [], exige_alvo: false },
  );
  for (const { objeto, comigo, visao } of objetos) {
    if (!comigo && visao.lugar !== eu.posicao.lugar) continue;
    for (const acao of objeto.acoes) {
      const podem = acao.quem ?? [indice.mapa.protagonista];
      if (!podem.includes(quem) || !avaliar(indice, estado, acao.quando)) continue;
      lista.push({
        id: acao.id,
        rotulo: acao.rotulo,
        alvos: [{ ref: `objeto:${objeto.id}`, rotulo: objeto.nome }],
        exige_alvo: false,
        marcas: acao.marcas,
        objeto: objeto.id,
      });
    }
  }
  return lista.filter((a) => !a.exige_alvo || a.alvos.length > 0);
}

export const contarPalavras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** Diz por que a reação não pode acontecer, ou null se pode. */
export function motivoInvalida(
  possiveis: readonly AcaoPossivel[],
  reacao: Reacao,
  maximoFala: number,
): string | null {
  if (reacao.fala && contarPalavras(reacao.fala) > maximoFala) return 'fala longa demais';
  if (reacao.tipo !== 'impulso') return null;
  const acao = possiveis.find((a) => a.id === reacao.acao);
  if (!acao) return `a ação "${reacao.acao}" não é possível agora`;
  if (acao.exige_alvo && !acao.alvos.some((a) => a.ref === reacao.alvo)) {
    return `o alvo "${reacao.alvo ?? 'nenhum'}" não serve para "${acao.id}"`;
  }
  if (acao.id === 'falar' && !reacao.fala?.trim()) return 'falar sem dizer nada';
  return null;
}

export interface ResultadoExecucao {
  novidade: boolean;
  /** Gesto ou animação principal, por id lógico. */
  animacao: string;
  destino: { lugar: string; ponto: string } | null;
  olhar: string | null;
}

/** Etapa 7: aplica a ação já validada e os gatilhos dela. */
export function executar(
  indice: MapaIndexado,
  r: Rascunho,
  quem: string,
  reacao: Reacao,
  sorteio: Sorteio,
): ResultadoExecucao {
  const { estado } = r;
  const eu = personagem(estado, quem);
  const de = eu.posicao.lugar;
  const antes = JSON.stringify([
    estado.mundo.objetos,
    estado.mundo.marcadores,
    estado.mundo.apoios,
    eu.posicao,
    estado.itens[quem]?.length,
  ]);
  const saida: ResultadoExecucao = {
    novidade: false,
    animacao: 'parado',
    destino: null,
    olhar: reacao.alvo && !/^(ponto|saida|postura):/.test(reacao.alvo) ? reacao.alvo : null,
  };
  eu.esforco = Math.max(0, eu.esforco - 1);
  const [, id = ''] = (reacao.alvo ?? '').split(':');
  const doMapa = indice.acoes.get(reacao.acao);

  if (doMapa) {
    const { objeto, acao } = doMapa;
    saida.animacao = acao.animacao;
    saida.olhar = `objeto:${objeto.id}`;
    eu.fazendo = quem === indice.mapa.protagonista ? null : acao.rotulo;
    aplicarEfeitos(indice, r, acao.efeitos, sorteio, de);
    if (eu.posicao.lugar !== de) saida.destino = { ...eu.posicao };
    r.eventos.push(
      evento({
        tipo: 'resultado',
        texto: acao.resultado,
        personagem: quem,
        lugar: eu.posicao.lugar,
        objeto: { id: objeto.id, estado: estado.mundo.objetos[objeto.id] ?? '' },
      }),
    );
    if (acao.animacao === 'sentar') eu.postura = 'sentada';
  } else if (reacao.acao === 'mover') {
    const lugar = exigir(indice.lugares, de, 'Lugar');
    saida.animacao = 'andar';
    if (reacao.alvo?.startsWith('saida:')) {
      const porta = lugar.saidas.find((s) => s.para === id);
      if (!porta) throw new Error(`Saída inexistente: ${id}`);
      eu.posicao = { lugar: porta.para, ponto: porta.ponto };
      eu.esforco = Math.max(eu.esforco, porta.esforco);
      if (quem === indice.mapa.protagonista) estado.mundo.relogio += porta.minutos;
      if (porta.esforco >= 4) saida.animacao = 'correr';
      else if (indice.lugares.get(porta.para)?.conjunto === 'farol' && lugar.conjunto === 'farol') {
        saida.animacao = 'subir_escada';
      }
    } else {
      eu.posicao = { lugar: de, ponto: id };
    }
    eu.postura = 'em_pe';
    eu.fazendo = null;
    saida.destino = { ...eu.posicao };
  } else if (reacao.acao === 'mudar_postura') {
    eu.postura = id || 'em_pe';
    saida.animacao = `postura_${eu.postura}`;
  } else if (reacao.acao === 'falar') {
    saida.animacao = 'falar';
  } else if (reacao.acao === 'gesticular') {
    saida.animacao = 'gesticular';
  } else if (reacao.acao === 'olhar') {
    saida.animacao = 'olhar';
  } else if (reacao.acao === 'raciocinar') {
    saida.animacao = 'pensar';
  } else if (reacao.acao === 'memorizar') {
    saida.animacao = 'pensar';
    const texto = reacao.gesto.trim();
    if (texto) {
      estado.itens[quem] = [
        ...(estado.itens[quem] ?? []),
        novoItem(sorteio, estado.mundo.tick, {
          especie: 'longa',
          origem: 'memorizado',
          texto,
          importancia: 2,
        }),
      ];
    }
  }
  if (reacao.fala?.trim()) {
    r.eventos.push(
      evento({ tipo: 'fala', texto: reacao.fala.trim(), personagem: quem, lugar: de }),
    );
  }
  const depois = JSON.stringify([
    estado.mundo.objetos,
    estado.mundo.marcadores,
    estado.mundo.apoios,
    eu.posicao,
    estado.itens[quem]?.length,
  ]);
  saida.novidade = antes !== depois;
  dispararGatilhos(indice, r, sorteio);
  return saida;
}
