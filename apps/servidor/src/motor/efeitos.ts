import {
  nivelIntensidade,
  nivelPeso,
  type Cena,
  type Efeito,
  type ItemMente,
} from '@inspire/contratos';
import { avaliar, conhece } from './condicoes.ts';
import { evento, type Evento } from './eventos.ts';
import { clonar, personagem, type EstadoSessao } from './estado.ts';
import { exigir, type MapaIndexado } from './mapa-indexado.ts';
import { minutosDe } from './relogio.ts';
import type { Sorteio } from './sorteio.ts';

export interface NotaMotor {
  categoria: 'historia' | 'gatilho' | 'memoria' | 'sistema' | 'npc';
  personagem: string | null;
  texto: string;
}

/** Trabalho em andamento de uma etapa: estado novo, eventos percebidos e notas do console. */
export interface Rascunho {
  estado: EstadoSessao;
  eventos: Evento[];
  notas: NotaMotor[];
  /** Pedido de troca de cena ainda não atendido. */
  proxima_cena: string | null;
  encerrar: boolean;
  /** Quem ensinou ou revelou algo a quem, para o console. */
  aprendeu: { personagem: string; chave: string }[];
}

export function iniciarRascunho(estado: EstadoSessao): Rascunho {
  return {
    estado: clonar(estado),
    eventos: [],
    notas: [],
    proxima_cena: null,
    encerrar: false,
    aprendeu: [],
  };
}

/** Quem percebe o que acontece em um lugar, incluindo quem escuta à distância. */
export function quemPercebe(
  indice: MapaIndexado,
  estado: EstadoSessao,
  lugar: string | null,
): string[] {
  return Object.values(estado.personagens)
    .filter(
      (p) =>
        lugar === null || p.posicao.lugar === lugar || ouve(indice, estado, p.posicao.lugar, lugar),
    )
    .map((p) => p.id);
}

export function ouve(indice: MapaIndexado, estado: EstadoSessao, a: string, b: string): boolean {
  const liga = (x: string, y: string) =>
    indice.lugares.get(x)?.escuta.some((l) => l.lugar === y && avaliar(indice, estado, l.quando)) ??
    false;
  return a === b || liga(a, b) || liga(b, a);
}

export function novoItem(
  sorteio: Sorteio,
  tick: number,
  dados: Pick<ItemMente, 'especie' | 'origem' | 'texto' | 'importancia'> & Partial<ItemMente>,
): ItemMente {
  return {
    id: sorteio.uuid(),
    chave: null,
    versao: 1,
    trauma: null,
    criada_no_tick: tick,
    lembrada_no_tick: tick,
    expira_no_tick: null,
    encerrada_no_tick: null,
    substitui_id: null,
    motivo: null,
    ...dados,
  };
}

export function ensinar(
  indice: MapaIndexado,
  r: Rascunho,
  quem: string,
  chave: string,
  sorteio: Sorteio,
): boolean {
  if (conhece(r.estado, quem, chave)) return false;
  const c = exigir(indice.conhecimentos, chave, 'Conhecimento');
  r.estado.itens[quem] = [
    ...(r.estado.itens[quem] ?? []),
    novoItem(sorteio, r.estado.mundo.tick, {
      especie: 'conhecimento',
      chave,
      origem: 'aprendizado',
      texto: c.texto,
      importancia: nivelPeso(c.peso),
    }),
  ];
  r.aprendeu.push({ personagem: quem, chave });
  r.notas.push({ categoria: 'memoria', personagem: quem, texto: `Aprendeu: ${c.texto}` });
  return true;
}

export function aplicarEfeitos(
  indice: MapaIndexado,
  r: Rascunho,
  efeitos: readonly Efeito[],
  sorteio: Sorteio,
  lugar: string | null = null,
): void {
  const { mundo } = r.estado;
  const protagonista = indice.mapa.protagonista;
  const juntar = (lista: string[], id: string) => {
    if (!lista.includes(id)) lista.push(id);
  };
  for (const e of efeitos) {
    if ('mudar_objeto' in e) {
      mundo.objetos[e.mudar_objeto] = e.para;
    } else if ('ensinar' in e) {
      const alunos =
        e.a === 'presentes'
          ? quemPercebe(indice, r.estado, personagem(r.estado, protagonista).posicao.lugar)
          : [e.a ?? protagonista];
      for (const quem of alunos) ensinar(indice, r, quem, e.ensinar, sorteio);
    } else if ('mover' in e) {
      const p = personagem(r.estado, e.mover);
      const destino = exigir(indice.lugares, e.para, 'Lugar');
      p.posicao = { lugar: e.para, ponto: e.ponto ?? destino.pontos[0]!.id };
      p.postura = 'em_pe';
      p.fazendo = null;
    } else if ('mudar_clima' in e) {
      Object.assign(mundo.ambiente, e.mudar_clima);
    } else if ('tocar_som' in e) {
      const som = indice.mapa.sons.find((s) => s.id === e.tocar_som);
      if (!som) throw new Error(`Som desconhecido no mapa: ${e.tocar_som}`);
      r.eventos.push(
        som.fala
          ? evento({
              tipo: 'voz',
              texto: som.fala.texto,
              personagem: som.fala.personagem,
              som: som.id,
              audio: som.fala.audio ?? null,
              lugar,
            })
          : evento({ tipo: 'som', texto: som.descricao, som: som.id, lugar }),
      );
    } else if ('fato_marcante' in e) {
      r.eventos.push(evento({ tipo: 'fato', texto: e.fato_marcante, marcante: true, lugar }));
    } else if ('marcar' in e) {
      juntar(mundo.marcadores, e.marcar);
    } else if ('somar_apoio' in e) {
      juntar(mundo.apoios, e.somar_apoio);
      r.notas.push({ categoria: 'historia', personagem: null, texto: `Apoio: ${e.somar_apoio}` });
    } else if ('ferir' in e) {
      const p = personagem(r.estado, e.ferir);
      p.ferimento = Math.max(p.ferimento, nivelIntensidade(e.nivel));
    } else if ('revelar_peca' in e) {
      if (!mundo.pecas.includes(e.revelar_peca)) {
        const peca = indice.mapa.pecas.find((p) => p.id === e.revelar_peca);
        if (!peca) throw new Error(`Peça desconhecida no mapa: ${e.revelar_peca}`);
        mundo.pecas.push(peca.id);
        r.notas.push({
          categoria: 'historia',
          personagem: protagonista,
          texto: `Peça da verdade: ${peca.nome}`,
        });
        r.estado.itens[protagonista] = [
          ...(r.estado.itens[protagonista] ?? []),
          novoItem(sorteio, mundo.tick, {
            especie: 'longa',
            origem: 'fato',
            chave: `peca_${peca.id}`,
            texto: peca.texto,
            importancia: 3,
          }),
        ];
      }
    } else if ('ir_para_cena' in e) {
      r.proxima_cena = e.ir_para_cena;
    } else {
      r.encerrar = true;
    }
  }
}

/** Roda os gatilhos do mapa até nenhum disparar. Cada um só dispara uma vez por chamada. */
export function dispararGatilhos(indice: MapaIndexado, r: Rascunho, sorteio: Sorteio): void {
  const ordem = [...indice.mapa.gatilhos].sort((a, b) => b.prioridade - a.prioridade);
  const nesta = new Set<string>();
  for (let volta = 0; volta < ordem.length + 1; volta++) {
    const gatilho = ordem.find(
      (g) =>
        !nesta.has(g.id) &&
        !(g.uma_vez && r.estado.mundo.gatilhos.includes(g.id)) &&
        avaliar(indice, r.estado, g.quando),
    );
    if (!gatilho) return;
    nesta.add(gatilho.id);
    if (gatilho.uma_vez) r.estado.mundo.gatilhos.push(gatilho.id);
    r.notas.push({ categoria: 'gatilho', personagem: null, texto: `Gatilho: ${gatilho.id}` });
    aplicarEfeitos(indice, r, gatilho.efeitos, sorteio);
  }
}

/** Entra na cena: acerta o relógio, aplica a entrada e deixa a abertura para o próximo tick. */
export function entrarNaCena(
  indice: MapaIndexado,
  r: Rascunho,
  id: string,
  sorteio: Sorteio,
): void {
  const cena = exigir(indice.cenas, id, 'Cena');
  const { mundo } = r.estado;
  mundo.cena = id;
  mundo.ticks_na_cena = 0;
  mundo.cena_nova = true;
  const antes = mundo.relogio;
  if (cena.hora)
    mundo.relogio = Math.max(antes, minutosDe(cena.hora, indice.mapa.ambiente.relogio));
  mundo.salto_da_cena = Math.round(mundo.relogio - antes);
  r.notas.push({ categoria: 'historia', personagem: null, texto: `Cena: ${cena.titulo}` });
  aplicarEntrada(indice, r, cena, sorteio);
}

export function aplicarEntrada(
  indice: MapaIndexado,
  r: Rascunho,
  cena: Cena,
  sorteio: Sorteio,
): void {
  for (const bloco of cena.entrada) {
    if (avaliar(indice, r.estado, bloco.quando)) aplicarEfeitos(indice, r, bloco.efeitos, sorteio);
  }
}

/** Atende trocas de cena pedidas por ação ou gatilho. */
export function atenderTrocaDeCena(indice: MapaIndexado, r: Rascunho, sorteio: Sorteio): boolean {
  if (!r.proxima_cena) return false;
  const destino = r.proxima_cena;
  r.proxima_cena = null;
  entrarNaCena(indice, r, destino, sorteio);
  dispararGatilhos(indice, r, sorteio);
  return true;
}

export interface AvancoDeCena {
  motivo: 'condicao' | 'maximo';
  fato: string | null;
}

/** Confere se a cena acabou. No máximo de ticks sempre há uma saída. */
export function conferirAvanco(
  indice: MapaIndexado,
  r: Rascunho,
  sorteio: Sorteio,
): AvancoDeCena | null {
  const { mundo } = r.estado;
  const cena = exigir(indice.cenas, mundo.cena, 'Cena');
  if (mundo.cena_nova) return null;
  let motivo: AvancoDeCena['motivo'] = 'condicao';
  let avanco =
    mundo.ticks_na_cena >= cena.minimo
      ? cena.avancos.find((a) => avaliar(indice, r.estado, a.quando))
      : undefined;
  if (!avanco && mundo.ticks_na_cena >= cena.maximo) {
    motivo = 'maximo';
    avanco = cena.garantido.find((a) => avaliar(indice, r.estado, a.quando));
    if (!avanco) throw new Error(`A cena ${cena.id} travou: sem avanço garantido`);
  }
  if (!avanco) return null;
  if (avanco.fato) {
    r.eventos.push(evento({ tipo: 'fato', texto: avanco.fato, marcante: true }));
  }
  aplicarEfeitos(indice, r, avanco.efeitos, sorteio);
  if (r.encerrar) return { motivo, fato: avanco.fato ?? null };
  const destino = avanco.para ?? r.proxima_cena;
  if (!destino) throw new Error(`Avanço sem destino na cena ${cena.id}`);
  r.proxima_cena = destino;
  atenderTrocaDeCena(indice, r, sorteio);
  return { motivo, fato: avanco.fato ?? null };
}

export function escolherFinal(indice: MapaIndexado, estado: EstadoSessao): string {
  const final = indice.mapa.finais.find((f) => avaliar(indice, estado, f.quando));
  if (!final) throw new Error('Nenhum final atende às condições');
  return final.id;
}
