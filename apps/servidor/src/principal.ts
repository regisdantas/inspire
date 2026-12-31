import { conectar } from './banco/conexao.ts';
import { criarRepositorio } from './banco/repositorio.ts';
import { lerAmbiente } from './config.ts';
import { criarOpenAI } from './ia/openai.ts';
import { carregarMapas } from './mapa/carregar.ts';
import { criarServidor } from './rede/servidor.ts';

const ambiente = lerAmbiente();
if (!ambiente.OPENAI_API_KEY) {
  console.error('Falta OPENAI_API_KEY no .env. Veja .env.example.');
  process.exit(1);
}
const mapas = await carregarMapas();
const conexao = conectar(ambiente.DATABASE_URL);
await conexao.migrar().catch((erro: unknown) => {
  console.error('Banco fora do ar. Rode "pnpm banco:subir" e tente de novo.');
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});

const app = await criarServidor({
  mapas,
  chave: ambiente.OPENAI_API_KEY,
  registro: true,
  recursos: {
    repo: criarRepositorio(conexao.banco),
    ia: criarOpenAI({
      chave: ambiente.OPENAI_API_KEY,
      modelo: ambiente.OPENAI_MODEL,
      modelo_embeddings: ambiente.OPENAI_MODEL_EMBEDDINGS,
    }),
    config: {
      modelo_embeddings: ambiente.OPENAI_MODEL_EMBEDDINGS,
      cooldown_ms: ambiente.INSPIRACAO_COOLDOWN_MS,
      gasto_aviso_usd: ambiente.GASTO_AVISO_USD,
      gasto_limite_usd: ambiente.GASTO_LIMITE_USD,
      espera_do_condutor_ms: 10_000,
    },
    avisar: (mensagem, erro) =>
      console.error(mensagem, erro instanceof Error ? `(${erro.name}: ${erro.message})` : ''),
  },
});

// Só esta máquina: a chave da OpenAI está por trás deste endereço.
await app.listen({ host: '127.0.0.1', port: ambiente.PORTA_SERVIDOR });
console.log(`Inspire no ar em http://127.0.0.1:${ambiente.PORTA_SERVIDOR}`);

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sinal, () => {
    void app
      .close()
      .then(() => conexao.fechar())
      .then(() => process.exit(0));
  });
}
