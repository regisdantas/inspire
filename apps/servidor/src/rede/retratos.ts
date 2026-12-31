import type {
  Cenario,
  Emocao,
  ResumoMapa,
  ResumoSessao,
  RetratoDebug,
  SituacaoSessao,
} from '@inspire/contratos';
import type { LinhaSalvamento, LinhaSessao } from '../banco/repositorio.ts';
import type { MapaCarregado } from '../mapa/carregar.ts';
import { emocoesEfetivas } from '../motor/emocoes.ts';
import { personagem, type EstadoSessao } from '../motor/estado.ts';
import { verObjeto } from '../motor/mapa-indexado.ts';
import { horaDe } from '../motor/relogio.ts';

export function resumoDoMapa({ mapa }: MapaCarregado): ResumoMapa {
  return {
    id: mapa.id,
    versao: mapa.versao,
    titulo: mapa.titulo,
    episodio: mapa.episodio.titulo,
    premissa: mapa.premissa,
    protagonista: mapa.personagens.find((p) => p.id === mapa.protagonista)!.nome,
    versoes: mapa.versoes_da_protagonista,
  };
}

/** Sem segredos, crenças nem finais: é o que o jogo precisa para encenar. */
export function cenarioDe({ mapa }: MapaCarregado): Cenario {
  return {
    mapa: mapa.id,
    titulo: mapa.titulo,
    episodio: mapa.episodio.titulo,
    protagonista: mapa.protagonista,
    lugares: mapa.lugares.map((l) => ({
      id: l.id,
      nome: l.nome,
      conjunto: l.conjunto,
      limites: l.limites,
      pontos: l.pontos,
      cameras: l.cameras,
      som: l.som,
      exposicao: l.exposicao,
    })),
    objetos: mapa.objetos.map((o) => ({
      id: o.id,
      nome: o.nome,
      lugar: o.lugar,
      posicao: o.posicao,
      rotacao: o.rotacao,
      modelo: o.modelo,
      estados: Object.fromEntries(
        Object.keys(o.estados).map((estado) => {
          const { portador, lugar, posicao, oculto, modelo, aceso } = verObjeto(o, estado);
          return [estado, { portador, lugar, posicao, oculto, modelo, aceso }];
        }),
      ),
    })),
    personagens: mapa.personagens.map((p) => ({
      id: p.id,
      nome: p.nome,
      papel: p.papel,
      modelo: p.modelo,
      voz: p.voz_sintetica,
    })),
  };
}

export function resumoDaSessao(
  sessao: LinhaSessao,
  salvamentos: readonly LinhaSalvamento[],
  mapa: MapaCarregado | undefined,
): ResumoSessao {
  const tituloDaCena = (id: string) => mapa?.cenas.get(id)?.titulo ?? id;
  return {
    id: sessao.id,
    mapa: sessao.mapa,
    titulo: mapa?.mapa.titulo ?? sessao.mapa,
    temperamento: sessao.temperamento_nome,
    situacao: sessao.situacao as SituacaoSessao,
    cena: tituloDaCena(sessao.cena),
    hora: horaDe(sessao.relogio),
    tick: sessao.tick,
    criada_em: sessao.criada_em.toISOString(),
    atualizada_em: sessao.atualizada_em.toISOString(),
    origem: sessao.origem,
    continuavel: mapa?.hash === sessao.mapa_hash && sessao.situacao !== 'encerrada',
    salvamentos: salvamentos.map((s) => ({
      id: s.id,
      nome: s.nome,
      tick: s.tick,
      cena: tituloDaCena(s.cena),
      hora: horaDe(s.relogio),
      criado_em: s.criado_em.toISOString(),
    })),
  };
}

/** Tudo o que há por dentro. Só o papel `debug` recebe. */
export function retratoDebug(mapa: MapaCarregado, estado: EstadoSessao): RetratoDebug {
  const heroi = personagem(estado, mapa.mapa.protagonista);
  const rotular = (lista: readonly { id: string; nome?: string; titulo?: string }[]) =>
    lista.map((x): [string, string] => [x.id, x.nome ?? x.titulo ?? x.id]);
  return {
    mundo: estado.mundo,
    relogio: horaDe(estado.mundo.relogio),
    personagens: Object.values(estado.personagens),
    itens: estado.itens,
    efetivas: emocoesEfetivas(heroi.emocoes, estado.mundo.inspiracoes) as Record<Emocao, number>,
    rotulos: Object.fromEntries([
      ...rotular(mapa.mapa.lugares),
      ...rotular(mapa.mapa.objetos),
      ...rotular(mapa.mapa.personagens),
      ...rotular(mapa.mapa.cenas),
    ]),
  };
}
