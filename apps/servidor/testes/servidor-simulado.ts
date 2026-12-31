/** Servidor inteiro com IA de mentira e banco embutido. Só para os testes de tela. */
import { criarServidor } from '../src/rede/servidor.ts';
import { criarRepositorio } from '../src/banco/repositorio.ts';
import { bancoDeTeste } from './apoio/banco.ts';
import { criarIASimulada } from './apoio/ia-simulada.ts';
import { mare } from './apoio/mapa.ts';

const porta = Number(process.env.PORTA_SERVIDOR ?? 3190);
const { banco, fechar } = await bancoDeTeste();
const ia = criarIASimulada({
  atraso_ms: Number(process.env.ATRASO_IA_MS ?? 20),
  custo_usd: Number(process.env.CUSTO_IA_USD ?? 0.0005),
});
const app = await criarServidor({
  mapas: new Map([['mare-de-dentro', mare]]),
  recursos: {
    repo: criarRepositorio(banco),
    ia,
    avisar: (m, e) => console.error(m, e),
    config: {
      modelo_embeddings: 'simulada',
      cooldown_ms: 2000,
      gasto_aviso_usd: 0.5,
      gasto_limite_usd: 1,
      espera_do_condutor_ms: 10_000,
    },
  },
});
await app.listen({ host: '127.0.0.1', port: porta });
console.log(`Servidor simulado em http://127.0.0.1:${porta}`);
for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(
    sinal,
    () =>
      void app
        .close()
        .then(fechar)
        .then(() => process.exit(0)),
  );
}
