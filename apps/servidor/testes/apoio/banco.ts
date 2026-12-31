import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { PASTA_MIGRACOES, type Banco } from '../../src/banco/conexao.ts';
import * as tabelas from '../../src/banco/tabelas.ts';

/** PostgreSQL de verdade, dentro do processo: os testes não dependem do Docker. */
export async function bancoDeTeste(): Promise<{ banco: Banco; fechar: () => Promise<void> }> {
  const cliente = new PGlite({ extensions: { vector } });
  await cliente.exec('create extension if not exists vector');
  const banco = drizzle(cliente, { schema: tabelas });
  await migrate(banco, { migrationsFolder: PASTA_MIGRACOES });
  return { banco: banco as unknown as Banco, fechar: () => cliente.close() };
}
