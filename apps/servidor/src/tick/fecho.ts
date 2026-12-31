import type { ItemMente } from '@inspire/contratos';
import { contextoDaDiretora } from '../agentes/contexto.ts';
import * as Diretora from '../agentes/diretora/agente.ts';
import { AJUSTES } from '../motor/ajustes.ts';
import {
  caberNoTempo,
  efeitosDoCorpo,
  escolherTransicao,
  montarDesfecho,
  numerar,
  parte,
  partesDoFinal,
  pulsos,
} from '../motor/batida.ts';
import { planejarPlanos } from '../motor/camera.ts';
import { conferirAvanco, escolherFinal, novoItem } from '../motor/efeitos.ts';
import { maisForte } from '../motor/emocoes.ts';
import { personagem } from '../motor/estado.ts';
import { exigir } from '../motor/mapa-indexado.ts';
import { guardarCurtas, reforcar, renovar } from '../motor/memoria.ts';
import { horaDe } from '../motor/relogio.ts';
import { refletir } from './acao.ts';
import { colherEventos, lembranca } from './comum.ts';
import { registrar, type DepsTick, type TickEmCurso } from './tipos.ts';

/** Etapa 9: memórias, repetição, avanço de cena e fim do episódio. */
export async function retroalimentacao(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const { estado } = t.r;
  anotarRepeticao(t);
  const avanco = conferirAvanco(indice, t.r, t.sorteio);
  colherEventos(t, indice, [t.heroi]);
  guardarMemorias(t, d);
  if (avanco) {
    t.fim_de_cena = t.cena_no_inicio;
    registrar(
      t,
      'historia',
      null,
      `Fim da cena (${avanco.motivo === 'maximo' ? 'tempo esgotado' : 'condição atendida'})`,
    );
    await refletir(t, d, true);
  }
  if (t.r.encerrar) {
    t.final = escolherFinal(indice, estado);
    estado.mundo.final = t.final;
    t.partes.push(...partesDoFinal(indice, estado, t.final));
    registrar(
      t,
      'historia',
      null,
      `Final: ${indice.mapa.finais.find((f) => f.id === t.final)?.titulo}`,
    );
  }
  await vetorizar(t, d);
}

function anotarRepeticao(t: TickEmCurso) {
  const { mundo } = t.r.estado;
  const anotar = (tipo: string, acao: string, alvo: string | null, novidade: boolean) => {
    mundo.acoes_recentes = [
      ...mundo.acoes_recentes.filter(
        (a) => t.numero - a.tick < AJUSTES.decisao.janela_de_repeticao,
      ),
      { tick: t.numero, tipo, acao, alvo, novidade },
    ];
  };
  if (t.aprofundamento) {
    const a = t.aprofundamento;
    anotar(a.tipo, 'aprofundar', a.alvo, a.novidade);
  }
  if (t.reacao) {
    const alvo = t.reacao.alvo;
    const respondida = alvo?.startsWith('pessoa:') && t.responderam.includes(alvo.slice(7));
    anotar('impulso', t.reacao.acao, alvo, Boolean(t.execucao?.novidade || respondida));
  }
}

function guardarMemorias(t: TickEmCurso, d: DepsTick) {
  const { indice } = d;
  const { estado } = t.r;
  for (const id of Object.keys(estado.personagens)) {
    const vividos = t.percebidos.filter((p) => p.ouvintes.includes(id));
    const pensados =
      id === t.heroi ? t.pensamentos : [t.pensamentos_npc[id]].filter((p) => p !== undefined);
    if (!vividos.length && !pensados.length) continue;
    let itens = estado.itens[id] ?? [];
    if (id === t.heroi) itens = renovar(itens, t.lembrados, t.numero, t.sorteio);
    itens = guardarCurtas(
      itens,
      [
        ...pensados.map((texto) => ({ origem: 'pensamento', texto })),
        ...vividos.map((p) => ({
          origem: p.tipo === 'fala' ? 'fala' : p.tipo === 'gesto' ? 'acao' : 'percepcao',
          texto: lembranca(indice, id, p),
          importancia: p.marcante ? 3 : 1,
        })),
      ],
      t.numero,
      t.sorteio,
    );
    // Fato marcante vira memória longa na hora; com emoção alta, também o que mais pesou no tick.
    const marcantes = vividos.filter((p) => p.marcante || p.tipo === 'voz');
    const forte =
      id === t.heroi
        ? maisForte(t.efetivas).nivel
        : maisForte(estado.personagens[id]!.emocoes).nivel;
    const sobra =
      !marcantes.length && forte >= AJUSTES.emocao.nivel_marcante
        ? (vividos.findLast((p) => p.tipo === 'fala' && p.autor !== id) ??
          vividos.findLast((p) => p.autor === id && p.tipo !== 'resultado'))
        : undefined;
    const longas = [...marcantes, ...(sobra ? [sobra] : [])].slice(0, 3);
    for (const p of longas) {
      const texto = lembranca(indice, id, p);
      if (itens.some((i) => i.especie === 'longa' && i.texto === texto)) continue;
      itens = [
        ...itens,
        novoItem(t.sorteio, t.numero, {
          especie: 'longa',
          origem: 'fato',
          texto,
          importancia: p.marcante ? 3 : 2,
        }),
      ];
    }
    estado.itens[id] = itens;
  }
}

/** Dá vetor aos itens novos e troca duplicata por reforço. */
async function vetorizar(t: TickEmCurso, d: DepsTick) {
  const { estado } = t.r;
  const novos: { quem: string; item: ItemMente }[] = [];
  for (const [quem, itens] of Object.entries(estado.itens)) {
    const velhos = new Set((t.antes.itens[quem] ?? []).map((i) => i.id));
    for (const item of itens) {
      if (item.especie === 'curta' || velhos.has(item.id)) continue;
      // Versão renovada com o mesmo texto reaproveita o vetor que já está no banco.
      const anterior = (t.antes.itens[quem] ?? []).find((i) => i.id === item.substitui_id);
      if (anterior?.texto === item.texto) continue;
      novos.push({ quem, item });
    }
  }
  if (!novos.length) return;
  t.vetores = await d.vetores(novos.map((n) => n.item.texto));
  for (const { quem, item } of novos) {
    const vetor = t.vetores.get(item.texto);
    if (!vetor || item.especie !== 'longa' || item.substitui_id) continue;
    const semelhantes = await d.semelhancas(quem, vetor);
    const [igual] = [...semelhantes]
      .filter(([id, s]) => {
        const alvo = estado.itens[quem]!.find((i) => i.id === id);
        return s > AJUSTES.memoria.semelhanca_de_duplicata && alvo?.especie === 'longa';
      })
      .sort((a, b) => b[1] - a[1]);
    if (!igual) continue;
    estado.itens[quem] = reforcar(
      estado.itens[quem]!.filter((i) => i.id !== item.id),
      igual[0],
      t.numero,
      t.sorteio,
    );
    registrar(t, 'memoria', quem, `Reforçou uma lembrança: ${item.texto}`);
  }
}

/** Etapa 10: a Diretora escolhe os planos. Se só ela falhar, vale a regra reserva. */
export async function direcao(t: TickEmCurso, d: DepsTick): Promise<void> {
  const { indice } = d;
  const { mundo } = t.r.estado;
  if (!t.partes.length) {
    t.partes.push(
      parte({ tipo: 'silencio', texto: 'Silêncio.', personagem: t.heroi, animacao: 'parado' }),
    );
  }
  const npcsEmCena = new Set(t.partes.map((p) => p.personagem).filter((p) => p && p !== t.heroi))
    .size;
  const partes = numerar(caberNoTempo(t.partes, npcsEmCena));
  const cena = exigir(indice.cenas, t.cena_no_inicio, 'Cena');
  const eu = personagem(t.r.estado, t.heroi);
  const corpo = efeitosDoCorpo(eu.sensacoes);
  let sugeridos: Diretora.RespostaDiretora['planos'] | null = null;
  try {
    const contexto = contextoDaDiretora({
      indice,
      batida: { cena: { id: cena.id, titulo: cena.titulo }, elenco: t.elenco, partes, corpo },
      planos_recentes: mundo.planos_recentes,
    });
    const r = await d.chamador.gerar({
      agente: 'diretora',
      versao: Diretora.VERSAO,
      instrucoes: Diretora.INSTRUCOES,
      entrada: contexto.texto,
      esquema: Diretora.EsquemaDiretora,
      raciocinio: 'none',
    });
    sugeridos = r.planos.map((p) => ({
      ...p,
      alvo_id: p.alvo_id.replace(/^(pessoa|objeto):/, ''),
    }));
  } catch (erro) {
    registrar(
      t,
      'sistema',
      null,
      `Câmera pela regra reserva: ${erro instanceof Error ? erro.message : erro}`,
    );
  }
  const { planos, recentes } = planejarPlanos({
    sugeridos,
    partes,
    recentes: mundo.planos_recentes,
    protagonista: t.heroi,
    personagens: t.elenco.map((e) => e.personagem),
    objetos: [...indice.objetos.keys()],
  });
  mundo.planos_recentes = recentes;
  registrar(
    t,
    'direcao',
    null,
    planos
      .map((p) => `${p.parte}: ${p.angulo} em ${p.alvo} (${p.alvo_id}), ${p.movimento}`)
      .join(' · '),
  );
  const lugar = exigir(indice.lugares, t.lugar_no_inicio, 'Lugar');
  t.batida = {
    numero: t.numero,
    cena: { id: cena.id, titulo: cena.titulo },
    relogio: horaDe(t.relogio_no_inicio),
    transicao: escolherTransicao({
      tick: t.numero,
      salto_no_relogio: t.salto_no_relogio,
      lugar_antes: t.lugar_antes,
      lugar_agora: t.lugar_no_inicio,
      indice,
    }),
    ambiente: {
      ...t.ambiente_no_inicio,
      trilha: cena.tensao,
      som: lugar.som,
      objetos: t.objetos_no_inicio,
    },
    elenco: t.elenco,
    partes,
    planos,
    corpo,
    pulso: pulsos(mundo.inspiracoes),
    desfecho: t.final ? montarDesfecho(indice, t.r.estado, t.final) : null,
  };
}
