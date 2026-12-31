/**
 * Sessão com a IA real, pelo servidor de verdade. Gasta créditos.
 * pnpm teste:ia --versao=cautelosa --ticks=6 --limite=0.10 --inspirar=3:coragem:5,7:medo:4
 * Sem --ticks, vai até o fim do episódio. A sessão fica no banco local e pode ser revista.
 */
import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Batida, Emocao, RetratoDebug } from '@inspire/contratos';
import { conectar } from '../../src/banco/conexao.ts';
import { criarRepositorio } from '../../src/banco/repositorio.ts';
import { lerAmbiente } from '../../src/config.ts';
import { criarOpenAI } from '../../src/ia/openai.ts';
import { carregarMapas } from '../../src/mapa/carregar.ts';
import { criarServidor } from '../../src/rede/servidor.ts';
import { conectarTeste } from '../apoio/rede.ts';

const { values: o } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    versao: { type: 'string', default: 'cautelosa' },
    ticks: { type: 'string', default: '100' },
    limite: { type: 'string', default: '0.10' },
    inspirar: { type: 'string', default: '' },
    sessao: { type: 'string' },
    roteiro: { type: 'string' },
  },
});
const ambiente = lerAmbiente();
if (!ambiente.OPENAI_API_KEY) throw new Error('Falta OPENAI_API_KEY no .env');
const conexao = conectar(ambiente.DATABASE_URL);
await conexao.migrar();
const repo = criarRepositorio(conexao.banco);
const app = await criarServidor({
  mapas: await carregarMapas(),
  chave: ambiente.OPENAI_API_KEY,
  recursos: {
    repo,
    ia: criarOpenAI({
      chave: ambiente.OPENAI_API_KEY,
      modelo: ambiente.OPENAI_MODEL,
      modelo_embeddings: ambiente.OPENAI_MODEL_EMBEDDINGS,
    }),
    avisar: (m, e) => console.error('!', m, e instanceof Error ? e.message : e),
    config: {
      modelo_embeddings: ambiente.OPENAI_MODEL_EMBEDDINGS,
      cooldown_ms: 0,
      gasto_aviso_usd: Number(o.limite) / 2,
      gasto_limite_usd: Number(o.limite),
      espera_do_condutor_ms: 10_000,
    },
  },
});
const endereco = await app.listen({ host: '127.0.0.1', port: 0 });
const c = await conectarTeste(`${endereco.replace('http', 'ws')}/ws`);
const sessao_id =
  o.sessao ??
  (
    await c.pedir(
      'sessao.criar',
      { mapa: 'mare-de-dentro', temperamento: { versao: o.versao } },
      'sessao.criada',
    )
  ).sessao_id;
const { sessao } = await c.pedir('sessao.entrar', { sessao_id, papel: 'debug' }, 'sessao.estado');
await c.pedir('conducao.assumir', {}, 'conducao.mudou');

const linhas: string[] = [`# ${sessao.temperamento} · ${sessao_id}`, ''];
const escrever = (texto: string) => {
  linhas.push(texto);
  console.log(texto);
};
const inspiracoes = o.inspirar
  .split(',')
  .filter(Boolean)
  .map((x) => x.split(':'))
  .map(([tick, emocao, nivel]) => ({
    tick: Number(tick),
    emocao: emocao as Emocao,
    intensidade: Number(nivel),
  }));

const calculos: number[] = [];
let cena = '';
for (let n = sessao.tick + 1; n <= sessao.tick + Number(o.ticks); n++) {
  for (const i of inspiracoes.filter((x) => x.tick === n)) {
    const { emocao, intensidade } = i;
    await c.pedir('inspiracao.enviar', { emocao, intensidade }, 'inspiracao.aceita');
    escrever(`   ✦ inspiração: ${emocao} ${intensidade}`);
  }
  const antes = c.recebidas.length;
  c.enviar('tick.pedir', { numero_esperado: n });
  const pronta = await Promise.race([
    c.esperar('batida.pronta', 180_000),
    c.esperar('erro', 180_000).then((e) => Promise.reject(new Error(`${e.codigo}: ${e.mensagem}`))),
  ]).catch((e: Error) => {
    escrever(`Parou: ${e.message}`);
    return null;
  });
  if (!pronta) break;
  calculos.push(pronta.calculo_ms);
  const retrato = c.recebidas.slice(antes).find((m) => m.tipo === 'estado.atualizado')
    ?.dados as RetratoDebug;
  cena = mostrar(pronta.batida, pronta.calculo_ms, retrato, cena);
  c.enviar('batida.concluida', { numero: n, duracao_ms: 12_000 });
  if (pronta.batida.desfecho) {
    escrever(`\nFIM: ${JSON.stringify(pronta.batida.desfecho, null, 1)}`);
    break;
  }
}

function mostrar(b: Batida, ms: number, r: RetratoDebug, anterior: string): string {
  if (b.cena.id !== anterior) escrever(`\n## ${b.cena.titulo}`);
  const heroi = r.personagens.find((p) => p.id === 'helena')!;
  const fortes = Object.entries(r.efetivas)
    .filter(([, v]) => v >= 3)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  escrever(
    `\n[${b.numero}] ${b.relogio} ${r.rotulos[heroi.posicao.lugar]} · ${(ms / 1000).toFixed(1)} s${fortes ? ` · ${fortes}` : ''}${heroi.estranhamento ? ` · estranhamento ${heroi.estranhamento}` : ''}`,
  );
  for (const p of b.partes) {
    const quem = p.personagem ? (r.rotulos[p.personagem] ?? p.personagem) : '';
    const forma = {
      pensamento: `  ${quem} (pensa): ${p.texto}`,
      fala: `  ${quem}: — ${p.texto}`,
      acao: `  ${quem} · ${p.texto}`,
      evento: `  ~ ${p.texto}`,
      silencio: `  ${quem} … ${p.texto}`,
    };
    escrever(forma[p.tipo]);
  }
  return b.cena.id;
}

// ---- medições
const { chamadas } = await repo.exportar(sessao_id);
const porAgente = new Map<string, typeof chamadas>();
for (const x of chamadas) porAgente.set(x.agente, [...(porAgente.get(x.agente) ?? []), x]);
const media = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1);
escrever(
  '\n| Agente | Chamadas | Latência média | Pior | Entrada | Em cache | Saída | US$ | Erros |',
);
escrever('|---|---|---|---|---|---|---|---|---|');
for (const [agente, l] of porAgente) {
  const lat = l.map((x) => x.latencia_ms);
  escrever(
    `| ${agente} | ${l.length} | ${(media(lat) / 1000).toFixed(1)} s | ${(Math.max(...lat) / 1000).toFixed(1)} s | ${Math.round(media(l.map((x) => x.tokens_entrada)))} | ${Math.round(media(l.map((x) => x.tokens_cache)))} | ${Math.round(media(l.map((x) => x.tokens_saida)))} | ${l.reduce((s, x) => s + x.custo_usd, 0).toFixed(5)} | ${l.filter((x) => x.erro).length} |`,
  );
}
const gasto = chamadas.reduce((s, x) => s + x.custo_usd, 0);
escrever(
  `\nTick: média ${(media(calculos) / 1000).toFixed(1)} s, pior ${(Math.max(0, ...calculos) / 1000).toFixed(1)} s. Gasto da sessão: US$ ${gasto.toFixed(5)}. Sessão: ${sessao_id}`,
);
await c.pedir('mapas.listar', {}, 'mapas.lista'); // esvazia a fila antes de fechar o banco
if (o.roteiro) await writeFile(o.roteiro, linhas.join('\n') + '\n');
c.fechar();
await app.close();
await conexao.fechar();
process.exit(0);
