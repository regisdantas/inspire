import { fileURLToPath } from 'node:url';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as tabelas from './tabelas.ts';

export type Banco = PgDatabase<PgQueryResultHKT, typeof tabelas>;
export const PASTA_MIGRACOES = fileURLToPath(new URL('../../migracoes', import.meta.url));

export function conectar(url: string) {
  const cliente = postgres(url, { onnotice: () => undefined, connect_timeout: 5 });
  const banco = drizzle(cliente, { schema: tabelas });
  return {
    banco: banco as unknown as Banco,
    cliente,
    migrar: async () => {
      await cliente`create extension if not exists vector`;
      await migrate(banco, { migrationsFolder: PASTA_MIGRACOES });
    },
    fechar: () => cliente.end(),
  };
}
