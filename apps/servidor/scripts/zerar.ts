import { createInterface } from 'node:readline/promises';
import { conectar } from '../src/banco/conexao.ts';
import { lerAmbiente } from '../src/config.ts';

const url = new URL(lerAmbiente().DATABASE_URL);
const local = ['localhost', '127.0.0.1'].includes(url.hostname);
if (!local || url.port !== '55433' || url.pathname !== '/inspire') {
  throw new Error('Só apago o banco local deste projeto (porta 55433, banco inspire).');
}
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const resposta = await terminal.question(
  'Isto apaga TODAS as sessões do Inspire neste computador. Digite "zerar" para confirmar: ',
);
terminal.close();
if (resposta.trim() !== 'zerar') {
  console.log('Nada foi apagado.');
} else {
  const conexao = conectar(url.href);
  await conexao.cliente`drop schema public cascade`;
  await conexao.cliente`drop schema if exists drizzle cascade`;
  await conexao.cliente`create schema public`;
  await conexao.migrar();
  await conexao.fechar();
  console.log('Banco zerado e migrado. Rode pnpm banco:semear em seguida.');
}
