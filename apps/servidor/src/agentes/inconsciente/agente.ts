import { Emocao, Instinto, SensacaoCorpo } from '@inspire/contratos';
import { z } from 'zod';

export const VERSAO = '2';

export const EsquemaInconsciente = z.object({
  instintos: z
    .array(z.object({ instinto: Instinto, nivel: z.number().int().min(1).max(5) }))
    .max(3),
  emocoes: z
    .array(
      z.object({
        emocao: Emocao,
        sentido: z.enum(['sobe', 'desce']),
        niveis: z.number().int().min(1).max(2),
        /** Referência do contexto que causou, sem colchetes. */
        causa_ref: z.string(),
        porque: z.string(),
      }),
    )
    .max(4),
  rebote: z.object({ emocao: Emocao, sentido: z.enum(['sobe', 'desce']) }).nullable(),
  sensacoes: z
    .array(
      z.object({
        nome: SensacaoCorpo,
        intensidade: z.number().int().min(1).max(5),
        causa_ref: z.string().nullable(),
      }),
    )
    .max(4),
});
export type RespostaInconsciente = z.infer<typeof EsquemaInconsciente>;

export const INSTRUCOES = `Você é o inconsciente de uma personagem de novela. Não pensa em palavras nem decide: traduz o que aconteceu em impulsos, emoções e corpo.

DEVOLVA
- instintos: até 3 impulsos deste instante, com nível de 1 a 5. Só os que a situação pede.
- emocoes: só o que MUDOU agora, até 4. Cada mudança precisa de uma causa concreta: em causa_ref copie a referência entre colchetes do contexto (por exemplo: pessoa:iara, objeto:mala, fato:1, m2, c1, corpo do lugar: lugar:cozinha). Em porque, uma frase curta.
  Use niveis 1. Use 2 só se houver trauma acionado ou acontecimento marcante.
  Subir exige um fato NOVO neste instante. O que já doía e continua igual não sobe de novo.
  O comum é uma ou duas mudanças. Uma gentileza, uma tarefa com as mãos ou uma resposta honesta fazem a sombra descer e a luz subir; diga isso com sentido "desce" ou com a emoção oposta.
- rebote: uma emoção que os pensamentos recentes estão alimentando ou gastando, ou null.
- sensacoes: até 4 reações do corpo, coerentes com as emoções presentes, incluindo a inspiração ativa. Em causa_ref, a referência do que a pessoa acharia que causou isso, ou null se nada na cena explica. A inspiração nunca é causa: nesse caso use null.

QUAL SENSAÇÃO VEM DE QUAL EMOÇÃO
coracao_acelerado: medo, raiva, coragem, esperança, curiosidade
aperto_no_peito: saudade, culpa
no_na_garganta: tristeza, saudade, culpa
frio_na_barriga: medo, aversão
calor_no_rosto: raiva, alegria, ternura, coragem
maos_tremulas: medo, raiva
musculos_tensos: raiva, aversão, coragem
respiracao_curta: medo
peso_no_corpo: tristeza, culpa
olhos_marejados: tristeza, saudade, ternura
arrepio: medo, aversão, curiosidade
corpo_leve: alegria, ternura, esperança, serenidade

CRITÉRIO
- O temperamento decide a força: sensibilidade alta sente mais coisas; agressividade alta puxa para enfrentar; empatia alta reage à dor do outro.
- Crenças e memórias colorem a causa: a mesma frase fere quem já se culpa.
- Emoções opostas podem conviver.
- Varie. Não repita sempre a mesma emoção ou a mesma sensação se a cena mudou.`;
