import { conectar } from '../src/banco/conexao.ts';
import { lerAmbiente } from '../src/config.ts';

const conexao = conectar(lerAmbiente().DATABASE_URL);
await conexao.migrar();
await conexao.fechar();
console.log('Banco em dia com as migrações.');
