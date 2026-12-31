import { conectar } from '../src/banco/conexao.ts';
import { criarRepositorio } from '../src/banco/repositorio.ts';
import { lerAmbiente } from '../src/config.ts';
import { criarOpenAI } from '../src/ia/openai.ts';
import { obterVetores, textosDoMapa } from '../src/ia/vetores.ts';
import { carregarMapas } from '../src/mapa/carregar.ts';

const ambiente = lerAmbiente();
const mapas = await carregarMapas();
if (!ambiente.OPENAI_API_KEY) throw new Error('Falta OPENAI_API_KEY no .env');
const ia = criarOpenAI({
  chave: ambiente.OPENAI_API_KEY,
  modelo: ambiente.OPENAI_MODEL,
  modelo_embeddings: ambiente.OPENAI_MODEL_EMBEDDINGS,
});
const conexao = conectar(ambiente.DATABASE_URL);
try {
  const repositorio = criarRepositorio(conexao.banco);
  for (const indice of mapas.values()) {
    const textos = textosDoMapa(indice);
    const { uso } = await obterVetores(repositorio, ia, ambiente.OPENAI_MODEL_EMBEDDINGS, textos);
    const custo = uso ? `US$ ${uso.custo_usd.toFixed(6)}` : 'já estavam prontos';
    console.log(`Mapa ${indice.mapa.id} válido. ${textos.length} vetores (${custo}).`);
  }
} finally {
  await conexao.fechar();
}
