import type { Personalidade, Segredo, TracoPersonalidade } from '@inspire/contratos';
import { AJUSTES } from './ajustes.ts';
import { avaliar } from './condicoes.ts';
import type { EstadoSessao } from './estado.ts';
import type { MapaIndexado } from './mapa-indexado.ts';

/** Confiança muda no máximo um nível por tick. */
export function ajustarConfianca(atual: number, sentido: 'sobe' | 'desce' | 'igual'): number {
  const passo = AJUSTES.confianca.mudanca_por_tick;
  const delta = sentido === 'sobe' ? passo : sentido === 'desce' ? -passo : 0;
  return Math.max(0, Math.min(5, atual + delta));
}

export type Disposicao = 'não' | 'se acolhido' | 'sim';

export function disposicaoDe(
  indice: MapaIndexado,
  estado: EstadoSessao,
  segredo: Segredo,
): Disposicao {
  const { sim, se_acolhido } = segredo.disposicao;
  if (sim && avaliar(indice, estado, sim)) return 'sim';
  if (se_acolhido && avaliar(indice, estado, se_acolhido)) return 'se acolhido';
  return 'não';
}

export interface MudancaTraco {
  traco: TracoPersonalidade;
  sentido: 'sobe' | 'desce';
  motivo: string;
  evidencias: string[];
}

/** Fim de cena: no máximo um nível por traço e três traços, sempre com motivo e evidência. */
export function evoluirPersonalidade(
  atual: Personalidade,
  propostas: readonly MudancaTraco[],
): { personalidade: Personalidade; aplicadas: MudancaTraco[] } {
  const personalidade = { ...atual };
  const aplicadas: MudancaTraco[] = [];
  for (const p of propostas) {
    if (aplicadas.length >= AJUSTES.personalidade.tracos_por_cena) break;
    if (aplicadas.some((a) => a.traco === p.traco)) continue;
    if (!p.motivo.trim() || p.evidencias.length === 0) continue;
    const novo = Math.max(1, Math.min(3, atual[p.traco] + (p.sentido === 'sobe' ? 1 : -1)));
    if (novo === atual[p.traco]) continue;
    personalidade[p.traco] = novo;
    aplicadas.push(p);
  }
  return { personalidade, aplicadas };
}

const simples = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Procura no texto um trecho que entregue um segredo sem permissão. */
export function vazamento(texto: string, segredos: readonly Segredo[]): Segredo | null {
  const t = simples(texto);
  return segredos.find((s) => s.vazamentos.some((v) => t.includes(simples(v)))) ?? null;
}
