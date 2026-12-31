import { Instinto, MarcaAcao, TipoReacao } from '@inspire/contratos';
import { z } from 'zod';
import { ESTILO, SO_SABE } from '../estilo.ts';

export const VERSAO = '2';

export const EsquemaDecisao = z.object({
  reacoes: z
    .array(
      z.object({
        tipo: TipoReacao,
        acao: z.string(),
        alvo: z.string().nullable(),
        gesto: z.string(),
        fala: z.string().nullable(),
        intencao: Instinto.nullable(),
        coerencia: z.number().int().min(1).max(5),
        marcas: z.array(MarcaAcao).max(2),
        motivos: z.array(z.string()).min(2).max(4),
      }),
    )
    .min(3)
    .max(5),
});
export type RespostaDecisao = z.infer<typeof EsquemaDecisao>;

const CAMPOS = `CADA REAÇÃO TEM
- tipo:
  impulso: age já, com o que tem. Vai de responder uma pergunta a arrombar uma porta.
  observar_fora: para e repara no lugar, em um objeto ou em alguém, antes de agir.
  observar_dentro: para e repara no próprio corpo e nos próprios pensamentos, antes de agir.
  refletir: para e revê o que lembra, sabe e acredita, antes de agir.
- acao: no impulso, o id exato de uma das "Ações possíveis". Nos outros tipos, "observar" ou "refletir".
- alvo: a referência exata de um dos alvos daquela ação (pessoa:iara, ponto:janela, saida:varanda, objeto:mala), ou null se a ação não pede alvo. Em observar_fora, o que será observado, ou null para o ambiente todo.
- gesto: o que se vê o corpo dela fazer, em terceira pessoa, até 12 palavras, sem dizer o que ela sente. Comece pelo verbo no presente, sem o nome dela: "Empurra o prato", "Abre a gaveta". Em memorizar, escreva aqui o que ela guarda, em primeira pessoa. Em raciocinar, o raciocínio dela.
- fala: o que ela diz em voz alta, até 25 palavras, ou null. Obrigatória em falar. Outras ações também podem ter fala, se houver alguém para ouvir.
- intencao: o impulso por trás (fugir, enfrentar, proteger, aproximar_se, esconder, paralisar, explorar, desabafar), ou null.
- coerencia: de 1 a 5, o quanto combina com quem ela é e com o que quer agora. Dê notas diferentes entre si; 5 é raro.
- marcas: até 2 entre agressiva, arriscada, social, cuidadosa, insistente. Só as que valem.
- motivos: de 2 a 4 referências do contexto que justificam, copiadas sem colchetes (p1, m3, c2, k1, r4, corpo:arrepio, lugar:cozinha, objeto:mala, pessoa:iara, fato:1).`;

export const INSTRUCOES = `Você propõe o que uma personagem de novela poderia fazer neste instante. Você não escolhe: outra parte sorteia entre as suas propostas. Por isso todas precisam ser possíveis, concretas e bem diferentes entre si.

DEVOLVA de 3 a 5 reações.

${CAMPOS}

CRITÉRIO
- Ofereça caminhos que levem a lugares diferentes: enfrentar, recuar, ajudar, mexer em algo, sair, calar. Não faça cinco versões da mesma fala.
- Pelo menos duas reações devem mexer no mundo: usar uma ação de objeto, ir a outro ponto ou sair. Se há ação de objeto que muda a situação, ofereça.
- No máximo uma reação de cada tipo que não seja impulso.
- Se ela já perguntou algo e não teve resposta, não pergunte de novo do mesmo jeito: mude de tática.
- A fala responde ao que acabou de ser dito e tenta conseguir algo. Ela pode mentir, desviar, cutucar ou calar.
- Pense no temperamento: uma pessoa impulsiva tem opções bruscas; uma reflexiva, opções de parar e olhar. Mesmo assim, inclua ao menos uma opção fora do hábito dela.

${ESTILO}

${SO_SABE}`;

export const INSTRUCOES_AGIR = `Você propõe o que uma personagem de novela poderia fazer agora, depois de ter parado para reparar em algo. Você não escolhe: outra parte sorteia entre as suas propostas.

DEVOLVA de 3 a 5 reações. Agora TODAS são do tipo impulso: ela já parou, agora age.

${CAMPOS}

CRITÉRIO
- Use o que ela "acabou de reparar": pelo menos duas reações devem nascer disso.
- Ofereça caminhos diferentes. Pelo menos duas reações devem mexer no mundo.
- A fala tenta conseguir algo da outra pessoa. Ela pode mentir, desviar, cutucar ou calar.

${ESTILO}

${SO_SABE}`;
