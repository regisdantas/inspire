import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const vazioViraAusente = (v: unknown) => (v === '' ? undefined : v);
const comPadrao = <T extends z.ZodType>(esquema: T) => z.preprocess(vazioViraAusente, esquema);

export const Ambiente = z.object({
  OPENAI_API_KEY: comPadrao(z.string().min(1).optional()),
  OPENAI_MODEL: comPadrao(z.string().default('gpt-6-luna')),
  OPENAI_MODEL_EMBEDDINGS: comPadrao(z.string().default('text-embedding-3-small')),
  DATABASE_URL: comPadrao(z.string().default('postgres://inspire:inspire@localhost:55433/inspire')),
  PORTA_SERVIDOR: comPadrao(z.coerce.number().int().default(3100)),
  INSPIRACAO_COOLDOWN_MS: comPadrao(z.coerce.number().int().min(0).default(2000)),
  GASTO_AVISO_USD: comPadrao(z.coerce.number().positive().default(0.5)),
  GASTO_LIMITE_USD: comPadrao(z.coerce.number().positive().default(1)),
});
export type Ambiente = z.infer<typeof Ambiente>;

/** Lê o `.env` da raiz e valida. A chave nunca sai do servidor. */
export function lerAmbiente(fonte: NodeJS.ProcessEnv = process.env): Ambiente {
  const arquivo = `${RAIZ}.env`;
  if (existsSync(arquivo)) process.loadEnvFile(arquivo);
  const lido = Ambiente.safeParse(fonte);
  if (!lido.success) {
    const campos = lido.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Variáveis de ambiente inválidas: ${campos}`);
  }
  return lido.data;
}
