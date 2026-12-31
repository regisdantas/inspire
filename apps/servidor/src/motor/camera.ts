import type { ParteBatida, Plano } from '@inspire/contratos';
import { AJUSTES } from './ajustes.ts';
import { duracaoEstimada } from './batida.ts';

export interface PlanoLembrado {
  angulo: string;
  alvo: string;
}

/** Regra reserva da seção 15.3: usada quando a Diretora falha ou deixa buraco. */
export function planoReserva(p: ParteBatida, protagonista: string, alternar: boolean): Plano {
  const quem = p.personagem ?? protagonista;
  const base = { parte: p.id, alvo_id: quem, movimento: 'parada' as const };
  if (p.destino) return { ...base, angulo: 'geral', alvo: 'personagem', movimento: 'seguir' };
  if (p.tipo === 'fala') return { ...base, angulo: 'ombro', alvo: 'rosto' };
  if (p.tipo === 'pensamento') {
    return alternar
      ? { ...base, alvo_id: protagonista, angulo: 'olhos', alvo: 'olhar' }
      : { ...base, alvo_id: protagonista, angulo: 'detalhe', alvo: 'rosto' };
  }
  if (p.tipo === 'acao') return { ...base, angulo: 'medio', alvo: 'personagem' };
  if (p.objeto) return { ...base, alvo_id: p.objeto.id, angulo: 'detalhe', alvo: 'objeto' };
  return { ...base, angulo: 'geral', alvo: 'personagem' };
}

const OUTRO_ANGULO: Record<Plano['angulo'], Plano['angulo']> = {
  olhos: 'medio',
  ombro: 'medio',
  medio: 'ombro',
  geral: 'medio',
  detalhe: 'medio',
};

/** Confere a decupagem: alvos existentes, planos de 2 s ou mais, sem repetir três vezes. */
export function planejarPlanos(entrada: {
  sugeridos: readonly Plano[] | null;
  partes: readonly ParteBatida[];
  recentes: readonly PlanoLembrado[];
  protagonista: string;
  personagens: readonly string[];
  objetos: readonly string[];
}): { planos: Plano[]; recentes: PlanoLembrado[] } {
  const { partes, protagonista } = entrada;
  const existe = (p: Plano) =>
    p.alvo === 'objeto'
      ? entrada.objetos.includes(p.alvo_id)
      : entrada.personagens.includes(p.alvo_id);
  const porParte = new Map<string, Plano>();
  for (const p of entrada.sugeridos ?? []) {
    if (!porParte.has(p.parte) && existe(p)) porParte.set(p.parte, p);
  }
  const usarReserva = porParte.size === 0;
  const planos: Plano[] = [];
  const recentes = [...entrada.recentes];
  let noPlano = Infinity;
  partes.forEach((parte, i) => {
    let plano = porParte.get(parte.id);
    // A imagem fixa do mapa manda na câmera; quem mudou de lugar precisa ser visto chegando.
    if (parte.destino || (!plano && (usarReserva || i === 0))) {
      plano = planoReserva(parte, protagonista, i % 2 === 1);
    }
    const curto = noPlano < AJUSTES.camera.duracao_minima_ms && !parte.destino;
    if (plano && !curto) {
      const ultimos = recentes.slice(-AJUSTES.camera.repeticoes);
      const repetido =
        ultimos.length === AJUSTES.camera.repeticoes &&
        ultimos.every((u) => u.angulo === plano!.angulo && u.alvo === plano!.alvo_id);
      const final = repetido
        ? {
            ...plano,
            angulo: OUTRO_ANGULO[plano.angulo],
            alvo: 'personagem' as const,
            alvo_id: plano.alvo === 'objeto' ? protagonista : plano.alvo_id,
          }
        : plano;
      planos.push(final);
      recentes.push({ angulo: final.angulo, alvo: final.alvo_id });
      noPlano = 0;
    }
    noPlano += duracaoEstimada(parte);
  });
  return { planos, recentes: recentes.slice(-AJUSTES.camera.planos_lembrados) };
}
