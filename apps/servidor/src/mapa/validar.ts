import type { Condicao, Efeito } from '@inspire/contratos';
import type { MapaIndexado } from '../motor/mapa-indexado.ts';

/** Confere tudo o que o formato sozinho não garante. Devolve problemas em português. */
export function validarMapa(indice: MapaIndexado): string[] {
  const { mapa } = indice;
  const problemas: string[] = [];
  const falta = (onde: string, tipo: string, id: string) =>
    problemas.push(`${onde}: ${tipo} "${id}" não existe`);

  const pecas = new Set(mapa.pecas.map((p) => p.id));
  const apoios = new Set(mapa.apoios.map((a) => a.id));
  const marcadores = new Set(mapa.marcadores.map((m) => m.id));
  const sons = new Set(mapa.sons.map((s) => s.id));
  const crencas = new Map(
    mapa.personagens.map((p) => [p.id, new Set(p.crencas.map((c) => c.id))] as const),
  );
  const marcados = new Set<string>();
  const consultados = new Set<string>();
  const ensinos = new Map<string, Set<string>>();

  const ponto = (onde: string, lugar: string, id: string) => {
    const l = indice.lugares.get(lugar);
    if (!l) falta(onde, 'lugar', lugar);
    else if (!l.pontos.some((p) => p.id === id)) falta(onde, `ponto de ${lugar}`, id);
  };
  const estadoDe = (onde: string, objeto: string, estado: string) => {
    const o = indice.objetos.get(objeto);
    if (!o) falta(onde, 'objeto', objeto);
    else if (!(estado in o.estados)) falta(onde, `estado de ${objeto}`, estado);
  };
  const pessoa = (onde: string, id: string) => {
    if (!indice.personagens.has(id)) falta(onde, 'personagem', id);
  };

  const condicao = (onde: string, c: Condicao | undefined): void => {
    if (!c) return;
    if ('todas' in c) return c.todas.forEach((x) => condicao(onde, x));
    if ('qualquer' in c) return c.qualquer.forEach((x) => condicao(onde, x));
    if ('nao' in c) return condicao(onde, c.nao);
    if ('cena' in c) {
      if (!indice.cenas.has(c.cena)) falta(onde, 'cena', c.cena);
    } else if ('objeto' in c) {
      for (const e of [c.estado].flat()) estadoDe(onde, c.objeto, e);
    } else if ('presente' in c) {
      pessoa(onde, c.presente);
      if (c.lugar && !indice.lugares.has(c.lugar)) falta(onde, 'lugar', c.lugar);
    } else if ('conhece' in c) {
      if (!indice.conhecimentos.has(c.conhece)) falta(onde, 'conhecimento', c.conhece);
    } else if ('cre' in c) {
      if (!crencas.get(c.personagem ?? mapa.protagonista)?.has(c.cre)) falta(onde, 'crença', c.cre);
    } else if ('confianca' in c) {
      pessoa(onde, c.confianca.de);
      pessoa(onde, c.confianca.em);
    } else if ('peca_revelada' in c) {
      if (!pecas.has(c.peca_revelada)) falta(onde, 'peça', c.peca_revelada);
    } else if ('marcador' in c) {
      consultados.add(c.marcador);
      if (!marcadores.has(c.marcador)) falta(onde, 'marcador', c.marcador);
    } else if ('apoios' in c) {
      if (c.apoios.tem && !apoios.has(c.apoios.tem)) falta(onde, 'apoio', c.apoios.tem);
    }
  };

  const efeitos = (onde: string, lista: readonly Efeito[]) => {
    for (const e of lista) {
      if ('mudar_objeto' in e) estadoDe(onde, e.mudar_objeto, e.para);
      else if ('ensinar' in e) {
        if (!indice.conhecimentos.has(e.ensinar)) falta(onde, 'conhecimento', e.ensinar);
        ensinos.set(e.ensinar, (ensinos.get(e.ensinar) ?? new Set()).add(onde));
        if (e.a && e.a !== 'presentes') pessoa(onde, e.a);
      } else if ('mover' in e) {
        pessoa(onde, e.mover);
        if (e.ponto) ponto(onde, e.para, e.ponto);
        else if (!indice.lugares.has(e.para)) falta(onde, 'lugar', e.para);
      } else if ('tocar_som' in e) {
        if (!sons.has(e.tocar_som)) falta(onde, 'som', e.tocar_som);
      } else if ('marcar' in e) {
        marcados.add(e.marcar);
        if (!marcadores.has(e.marcar)) falta(onde, 'marcador', e.marcar);
      } else if ('somar_apoio' in e) {
        if (!apoios.has(e.somar_apoio)) falta(onde, 'apoio', e.somar_apoio);
      } else if ('ferir' in e) pessoa(onde, e.ferir);
      else if ('revelar_peca' in e) {
        if (!pecas.has(e.revelar_peca)) falta(onde, 'peça', e.revelar_peca);
      } else if ('ir_para_cena' in e) {
        if (!indice.cenas.has(e.ir_para_cena)) falta(onde, 'cena', e.ir_para_cena);
      }
    }
  };

  repetidos('lugar', mapa.lugares, problemas);
  repetidos('objeto', mapa.objetos, problemas);
  repetidos('personagem', mapa.personagens, problemas);
  repetidos('conhecimento', mapa.conhecimentos, problemas);
  repetidos('cena', mapa.cenas, problemas);
  repetidos('gatilho', mapa.gatilhos, problemas);
  repetidos(
    'ação',
    mapa.objetos.flatMap((o) => o.acoes),
    problemas,
  );

  if (indice.personagens.get(mapa.protagonista)?.papel !== 'protagonista') {
    problemas.push(`a protagonista "${mapa.protagonista}" não tem esse papel`);
  }
  if (!indice.cenas.has(mapa.cena_inicial)) falta('raiz', 'cena', mapa.cena_inicial);

  for (const l of mapa.lugares) {
    const onde = `lugar ${l.id}`;
    efeitos(onde, l.ao_observar);
    for (const s of l.saidas) {
      ponto(`${onde}, saída`, s.para, s.ponto);
      condicao(`${onde}, saída ${s.para}`, s.quando);
    }
    for (const e of l.escuta) condicao(`${onde}, escuta`, e.quando);
    const { minimo, maximo } = l.limites;
    for (const p of l.pontos) {
      const fora = p.posicao.some((v, i) => v < minimo[i]! - 0.01 || v > maximo[i]! + 0.01);
      if (fora) problemas.push(`${onde}: o ponto ${p.id} está fora dos limites`);
    }
  }
  for (const o of mapa.objetos) {
    const onde = `objeto ${o.id}`;
    if (!indice.lugares.has(o.lugar)) falta(onde, 'lugar', o.lugar);
    if (!(o.estado_inicial in o.estados)) falta(onde, 'estado', o.estado_inicial);
    for (const v of o.visivel_de) if (!indice.lugares.has(v)) falta(onde, 'lugar', v);
    for (const e of Object.values(o.estados)) {
      if (e.lugar && !indice.lugares.has(e.lugar)) falta(onde, 'lugar', e.lugar);
      if (e.portador) pessoa(onde, e.portador);
    }
    efeitos(onde, o.ao_observar);
    for (const a of o.acoes) {
      condicao(`ação ${a.id}`, a.quando);
      efeitos(`ação ${a.id}`, a.efeitos);
      for (const q of a.quem ?? []) pessoa(`ação ${a.id}`, q);
    }
  }
  for (const p of mapa.personagens) {
    const onde = `personagem ${p.id}`;
    if (p.papel !== 'ausente') {
      if (!p.personalidade) problemas.push(`${onde}: sem personalidade`);
      if (p.papel === 'npc' && !p.temperamento) problemas.push(`${onde}: sem temperamento`);
      if (!p.inicio) problemas.push(`${onde}: sem lugar inicial`);
      else ponto(onde, p.inicio.lugar, p.inicio.ponto);
      if (p.falas_de_exemplo.length < 3) problemas.push(`${onde}: menos de 3 falas de exemplo`);
    }
    for (const c of p.crencas) c.abalada_por.forEach((a) => condicao(`${onde}, ${c.id}`, a.quando));
    for (const o of p.objetivos) condicao(`${onde}, objetivo`, o.quando);
    for (const id of p.sabe) if (!indice.conhecimentos.has(id)) falta(onde, 'conhecimento', id);
    for (const id of Object.keys(p.confianca)) pessoa(onde, id);
    for (const r of p.rotina) ponto(`${onde}, rotina`, r.lugar, r.ponto);
    for (const s of p.segredos) {
      condicao(`segredo ${s.id}`, s.disposicao.se_acolhido);
      condicao(`segredo ${s.id}`, s.disposicao.sim);
      efeitos(`segredo ${s.id}`, s.efeitos);
    }
  }
  for (const c of mapa.conhecimentos) {
    condicao(`conhecimento ${c.id}`, c.por_reflexao?.quando);
    if (c.por_reflexao) {
      ensinos.set(c.id, (ensinos.get(c.id) ?? new Set()).add('reflexão'));
    }
    for (const acao of c.libera) {
      const a = indice.acoes.get(acao);
      if (!a) falta(`conhecimento ${c.id}`, 'ação', acao);
      else if (!JSON.stringify(a.acao.quando ?? {}).includes(`"conhece":"${c.id}"`)) {
        problemas.push(`a ação ${acao} deveria exigir o conhecimento ${c.id}`);
      }
    }
  }
  for (const c of mapa.cenas) {
    const onde = `cena ${c.id}`;
    for (const l of c.lugares) if (!indice.lugares.has(l)) falta(onde, 'lugar', l);
    if (c.minimo > c.maximo) problemas.push(`${onde}: mínimo maior que o máximo`);
    for (const e of c.entrada) {
      condicao(onde, e.quando);
      efeitos(onde, e.efeitos);
    }
    for (const b of c.abertura) {
      condicao(onde, b.quando);
      for (const parte of b.partes) parteFixa(onde, parte);
    }
    for (const a of [...c.avancos, ...c.garantido]) {
      condicao(onde, a.quando);
      efeitos(onde, a.efeitos);
      if (a.para && !indice.cenas.has(a.para)) falta(onde, 'cena', a.para);
      if (!a.para && !a.efeitos.some((e) => 'encerrar' in e || 'ir_para_cena' in e)) {
        problemas.push(`${onde}: um avanço não leva a lugar nenhum`);
      }
    }
    const ultimo = c.garantido.at(-1);
    if (!ultimo) problemas.push(`${onde}: sem avanço garantido`);
    else if (ultimo.quando) problemas.push(`${onde}: o último avanço garantido tem condição`);
  }
  for (const g of mapa.gatilhos) {
    condicao(`gatilho ${g.id}`, g.quando);
    efeitos(`gatilho ${g.id}`, g.efeitos);
  }
  for (const f of mapa.finais) {
    condicao(`final ${f.id}`, f.quando);
    for (const b of [...f.imagem, ...f.gancho]) {
      condicao(`final ${f.id}`, b.quando);
      for (const parte of b.partes) parteFixa(`final ${f.id}`, parte);
    }
  }
  if (mapa.finais.at(-1)?.quando) problemas.push('o último final precisa valer sem condição');

  function parteFixa(onde: string, parte: (typeof mapa.finais)[0]['imagem'][0]['partes'][0]) {
    if (parte.personagem) pessoa(onde, parte.personagem);
    if (parte.som && !sons.has(parte.som)) falta(onde, 'som', parte.som);
    if (parte.mudar_objeto) estadoDe(onde, parte.mudar_objeto.id, parte.mudar_objeto.para);
    if (parte.camera) {
      const l = indice.lugares.get(parte.camera.lugar);
      if (!l?.cameras.some((c) => c.id === parte.camera!.camera)) {
        falta(onde, 'câmera', `${parte.camera.lugar}/${parte.camera.camera}`);
      }
    }
  }

  // Seção 10.4: todo conhecimento decisivo tem ao menos dois caminhos.
  for (const c of mapa.conhecimentos) {
    const caminhos = ensinos.get(c.id)?.size ?? 0;
    if (c.decisivo && caminhos < 2) {
      problemas.push(`o conhecimento ${c.id} tem só ${caminhos} caminho(s); precisa de dois`);
    }
  }
  for (const id of consultados) {
    if (marcadores.has(id) && !marcados.has(id)) {
      problemas.push(`o marcador ${id} é consultado, mas nada o marca`);
    }
  }
  return problemas;
}

function repetidos(tipo: string, lista: readonly { id: string }[], problemas: string[]) {
  const vistos = new Set<string>();
  for (const { id } of lista) {
    if (vistos.has(id)) problemas.push(`${tipo} "${id}" aparece duas vezes`);
    vistos.add(id);
  }
}
