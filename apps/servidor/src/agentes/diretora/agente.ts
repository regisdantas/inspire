import { ALVOS_PLANO, ANGULOS, MOVIMENTOS } from '@inspire/contratos';
import { z } from 'zod';

export const VERSAO = '1';

export const EsquemaDiretora = z.object({
  planos: z
    .array(
      z.object({
        parte: z.string(),
        angulo: z.enum(ANGULOS),
        alvo: z.enum(ALVOS_PLANO),
        alvo_id: z.string(),
        movimento: z.enum(MOVIMENTOS),
      }),
    )
    .min(1)
    .max(12),
});
export type RespostaDiretora = z.infer<typeof EsquemaDiretora>;

export const INSTRUCOES = `Você dirige a câmera de uma novela. Recebe uma cena curta já pronta e escolhe os planos. Não cria acontecimentos.

DEVOLVA planos, na ordem das partes. Cada plano tem:
- parte: o id da parte em que o plano começa. Uma parte sem plano continua no plano anterior.
- angulo: olhos (primeira pessoa da protagonista), ombro (por trás de quem ouve), medio (cintura para cima), geral (o lugar inteiro), detalhe (bem perto).
- alvo: rosto, olhos, maos, bracos, pes, objeto, personagem, ou olhar (o que a protagonista olha).
- alvo_id: o id do personagem ou do objeto.
- movimento: parada, seguir, aproximar, afastar, orbitar, acompanhar_olhar, na_mao.

COMO FILMAR
- Comece situando: na primeira parte de um lugar novo, use geral.
- Fala: ombro ou medio em quem fala. Às vezes vale mais o rosto de quem escuta.
- Pensamento: detalhe no rosto ou nos olhos, ou olhos (primeira pessoa) no que ela vê.
- Objeto que muda: detalhe no objeto ou nas mãos.
- Mudança de lugar: geral, com movimento seguir.
- Não repita o mesmo ângulo e alvo três vezes seguidas, contando os últimos planos.
- Prefira a câmera parada. Movimento só quando algo muda por dentro ou por fora.
- Menos planos é melhor: entre 2 e 6 por cena.`;
