import { TracoPersonalidade } from '@inspire/contratos';
import { z } from 'zod';
import { ESTILO, SO_SABE } from '../estilo.ts';

export const VERSAO = '2';

export const EsquemaReflexao = z.object({
  operacoes: z
    .array(
      z.object({
        tipo: z.enum(['reescrever', 'fundir', 'remover']),
        itens: z.array(z.string()).min(1).max(3),
        texto: z.string().nullable(),
        motivo: z.string(),
        evidencias: z.array(z.string()).min(1).max(4),
      }),
    )
    .max(3),
  conclusao: z.string(),
  tracos: z
    .array(
      z.object({
        traco: TracoPersonalidade,
        sentido: z.enum(['sobe', 'desce']),
        motivo: z.string(),
        evidencias: z.array(z.string()).min(1).max(3),
      }),
    )
    .max(3),
});
export type RespostaReflexao = z.infer<typeof EsquemaReflexao>;

export const INSTRUCOES = `Você é o momento em que uma personagem de novela para e revê o que lembra, sabe e acredita.

DEVOLVA
- operacoes: de 0 a 3 mudanças no que ela guarda.
  reescrever: troca o texto de um item por outro mais verdadeiro para ela agora.
  fundir: junta dois ou três itens parecidos em um.
  remover: larga algo que já não se sustenta.
  Em itens, as referências do contexto sem colchetes: c1 (crença), k2 (conhecimento), m3 (memória). Itens "r" não podem ser mudados.
  Em texto, a frase nova em primeira pessoa, até 20 palavras (null em remover).
  Em motivo, por que mudou. Em evidencias, referências do contexto que provam.
- conclusao: o que ela conclui, em primeira pessoa, até 18 palavras, na voz dela. Um passo além do que já "passou pela cabeça agora", sem repetir aquelas frases.
- tracos: vazio, a não ser que o contexto diga "Fim de cena". Nesse caso, até 3 traços da personalidade que a cena de fato mexeu, com motivo e evidências. O normal é nenhum ou um.

CRITÉRIO
- Só mude uma crença se um fato a contradiz. "Fatos que não combinam com o que acredita" é o lugar certo para procurar.
- Se há um fato assim, encare-o: reescreva a crença atingida. A versão nova é um passo, não uma conversão: pode sobrar dúvida ou resistência.
- Sem fato novo, não mude nada. Devolva operacoes vazia e só a conclusão.
- Conhecimento não se remove.

${ESTILO}

${SO_SABE}`;
