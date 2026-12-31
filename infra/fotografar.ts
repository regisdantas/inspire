/**
 * Ensaio fotográfico do jogo: uma imagem por enquadramento, sem servidor nem IA.
 * Uso: pnpm fotografar [filtro] [--saida=pasta] [--qualidade=media] [--webp]
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import type { Batida } from '@inspire/contratos';
import { createServer } from 'vite';
import { carregarMapas } from '../apps/servidor/src/mapa/carregar.ts';
import { cenarioDe } from '../apps/servidor/src/rede/retratos.ts';

type Ambiente = Batida['ambiente'];
type Pose = [personagem: string, ponto: string, postura?: string, expressao?: string];
interface Foto {
  nome: string;
  lugar: string;
  luz: Ambiente['luz'];
  chuva?: number;
  mar?: number;
  elenco?: Pose[];
  plano?: [angulo: string, alvo: string, alvo_id: string];
  animacao?: string;
  quem?: string;
  camera?: string;
  objetos?: Record<string, string>;
  corpo?: [efeito: string, intensidade: number][];
  pulso?: string;
}

const H = 'helena';
const FOTOS: Foto[] = [
  { nome: 'casa-fora', lugar: 'varanda', luz: 'tarde', camera: 'geral', elenco: [[H, 'grade']] },
  {
    nome: 'casa-farol',
    lugar: 'varanda',
    luz: 'crepusculo',
    camera: 'farol_ao_fundo',
    elenco: [
      [H, 'grade'],
      ['iara', 'porta'],
    ],
    objetos: { luz_do_farol: 'acesa' },
  },
  {
    nome: 'cozinha-geral',
    lugar: 'cozinha',
    luz: 'tarde',
    camera: 'geral',
    elenco: [
      [H, 'porta_da_rua'],
      ['iara', 'pia', 'de_costas'],
    ],
  },
  {
    nome: 'cozinha-mesa',
    lugar: 'cozinha',
    luz: 'tarde',
    camera: 'mesa',
    elenco: [
      [H, 'mesa', 'sentada'],
      ['iara', 'cabeceira', 'sentada'],
    ],
  },
  {
    nome: 'cozinha-ombro',
    lugar: 'cozinha',
    luz: 'tarde',
    elenco: [
      [H, 'mesa', 'sentada', 'tensa'],
      ['iara', 'cabeceira', 'sentada', 'dura'],
    ],
    plano: ['ombro', 'rosto', H],
  },
  {
    nome: 'cozinha-iara',
    lugar: 'cozinha',
    luz: 'tarde',
    elenco: [
      [H, 'lado_da_mesa', 'em_pe', 'atenta'],
      ['iara', 'pia', 'em_pe', 'neutra'],
    ],
    plano: ['medio', 'personagem', 'iara'],
    quem: 'iara',
    animacao: 'lavar_louca',
  },
  {
    nome: 'cozinha-rosto',
    lugar: 'cozinha',
    luz: 'crepusculo',
    elenco: [[H, 'janela', 'em_pe', 'triste']],
    plano: ['detalhe', 'rosto', H],
    corpo: [['bordas_borradas', 4]],
  },
  {
    nome: 'cozinha-vela',
    lugar: 'cozinha',
    luz: 'vela',
    chuva: 4,
    camera: 'mesa',
    elenco: [
      [H, 'mesa', 'sentada'],
      ['iara', 'cabeceira', 'sentada'],
      ['tome', 'porta_da_rua'],
    ],
    objetos: { vela: 'acesa' },
  },
  {
    nome: 'quarto',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    camera: 'geral',
    elenco: [[H, 'escrivaninha']],
  },
  {
    nome: 'galpao',
    lugar: 'galpao',
    luz: 'noite',
    camera: 'geral',
    elenco: [
      [H, 'porta'],
      ['tome', 'rede', 'sentada'],
    ],
  },
  {
    nome: 'galpao-tome',
    lugar: 'galpao',
    luz: 'noite',
    elenco: [
      [H, 'porta'],
      ['tome', 'rede', 'sentada', 'sorriso'],
    ],
    plano: ['medio', 'personagem', 'tome'],
    quem: 'tome',
    animacao: 'remendar_rede',
  },
  {
    nome: 'pier',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    mar: 5,
    camera: 'geral',
    elenco: [
      [H, 'meio'],
      ['tome', 'comeco'],
    ],
  },
  {
    nome: 'pier-ponta',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    mar: 5,
    camera: 'ponta',
    elenco: [[H, 'ponta']],
    objetos: { boa_hora: 'a_deriva', holofote: 'na_passagem' },
  },
  {
    nome: 'farol-fora',
    lugar: 'farol_base',
    luz: 'noite',
    chuva: 2,
    camera: 'fora',
    elenco: [[H, 'porta']],
    objetos: { luz_do_farol: 'acesa', lente: 'acesa' },
  },
  {
    nome: 'farol-base',
    lugar: 'farol_base',
    luz: 'noite',
    camera: 'geral',
    elenco: [[H, 'pe_da_escada']],
  },
  {
    nome: 'farol-escada',
    lugar: 'farol_escada',
    luz: 'noite',
    camera: 'geral',
    elenco: [[H, 'meio']],
    animacao: 'subir_escada',
  },
  {
    nome: 'lanterna',
    lugar: 'sala_lanterna',
    luz: 'tempestade',
    chuva: 5,
    camera: 'geral',
    elenco: [[H, 'lente']],
    objetos: { lente: 'acesa', luz_do_farol: 'acesa' },
  },
  {
    nome: 'varandim',
    lugar: 'varandim',
    luz: 'amanhecer',
    camera: 'geral',
    elenco: [
      [H, 'mar'],
      ['iara', 'porta'],
      ['tome', 'vila'],
    ],
  },
  {
    nome: 'horizonte',
    lugar: 'varandim',
    luz: 'amanhecer',
    camera: 'horizonte',
    elenco: [[H, 'mar']],
  },
  { nome: 'estrada', lugar: 'estrada', luz: 'tarde', camera: 'geral' },
  {
    nome: 'retrovisor',
    lugar: 'estrada',
    luz: 'noite',
    camera: 'retrovisor',
    objetos: { luz_do_farol: 'acesa' },
  },
  {
    nome: 'mar-aberto',
    lugar: 'mar_aberto',
    luz: 'tempestade',
    chuva: 4,
    mar: 5,
    camera: 'geral',
    objetos: { boa_hora: 'a_deriva' },
  },
  {
    nome: 'pulso',
    lugar: 'cozinha',
    luz: 'crepusculo',
    elenco: [[H, 'janela', 'em_pe', 'terna']],
    plano: ['medio', 'personagem', H],
    pulso: '#F2A1B3',
  },
];

const args = process.argv.slice(2);
const opcao = (nome: string) => args.find((a) => a.startsWith(`--${nome}=`))?.split('=')[1];
const filtros = args.filter((a) => !a.startsWith('--')).flatMap((a) => a.split(','));
const saida = resolve(opcao('saida') ?? 'node_modules/.cache/ensaio');
mkdirSync(saida, { recursive: true });

const [mapa] = [...(await carregarMapas(resolve('mapas'))).values()];
const cenario = cenarioDe(mapa!);
const iniciais = Object.fromEntries(mapa!.mapa.objetos.map((o) => [o.id, o.estado_inicial]));

function batidaDe(f: Foto): Batida {
  const elenco = (f.elenco ?? []).map(
    ([personagem, ponto, postura = 'em_pe', expressao = 'neutra']) => ({
      personagem,
      posicao: { lugar: f.lugar, ponto },
      postura,
      expressao,
    }),
  );
  const quem = f.quem ?? elenco[0]?.personagem ?? null;
  return {
    numero: 1,
    cena: { id: f.nome, titulo: f.nome },
    relogio: '18:00',
    transicao: 'nenhuma',
    ambiente: {
      clima: 'aberto',
      luz: f.luz,
      mar: f.mar ?? 2,
      chuva: f.chuva ?? 0,
      vento: f.chuva ?? 1,
      trovoada: false,
      trilha: 0,
      som: 'nenhum',
      objetos: { ...iniciais, ...f.objetos },
    },
    elenco,
    partes: [
      {
        id: 'p1',
        tipo: 'silencio',
        personagem: f.camera ? (f.animacao ? quem : null) : quem,
        texto: '',
        olhar: null,
        animacao: f.animacao ?? null,
        expressao: elenco.find((e) => e.personagem === quem)?.expressao ?? 'neutra',
        destino: f.camera ? { lugar: f.lugar, ponto: `camera:${f.camera}` } : null,
        objeto: null,
        som: null,
        audio: null,
        inicio: 'apos_anterior',
        duracao_minima_ms: 0,
      },
    ],
    planos: f.plano
      ? [
          {
            parte: 'p1',
            angulo: f.plano[0],
            alvo: f.plano[1],
            alvo_id: f.plano[2],
            movimento: 'parada',
          },
        ]
      : [],
    corpo: (f.corpo ?? []).map(([efeito, intensidade]) => ({
      sensacao: 'aperto_no_peito',
      intensidade,
      efeito,
    })),
    pulso: f.pulso ? [{ emocao: 'ternura', cor: f.pulso, forca: 5 }] : [],
    desfecho: null,
  } as unknown as Batida;
}

const vite = await createServer({
  root: resolve('apps/jogo'),
  logLevel: 'error',
  server: { port: 5192, strictPort: true, hmr: false, watch: null },
  cacheDir: resolve('node_modules/.cache/vite-ensaio'),
});
await vite.listen();
const navegador = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 720 } });
pagina.on(
  'console',
  (m) =>
    m.type() !== 'debug' &&
    !/GPU stall|vite/.test(m.text()) &&
    console.log(`[${m.type()}] ${m.text()}`),
);
pagina.on('pageerror', (e) => console.log('ERRO', e.message));
try {
  await pagina.goto(`http://localhost:5192/ensaio.html?qualidade=${opcao('qualidade') ?? 'media'}`);
  await pagina.waitForFunction('typeof montar === "function"');
  await pagina.evaluate(
    (c) => (window as never as { montar(c: unknown): void }).montar(c),
    cenario,
  );
  const tiradas: { nome: string; imagem: string }[] = [];
  for (const f of FOTOS.filter((x) => !filtros.length || filtros.some((q) => x.nome.includes(q)))) {
    const comeco = Date.now();
    const m = await pagina.evaluate(
      ([b, s]) =>
        (
          window as never as { fotografar(b: unknown, s: unknown): Record<string, string> }
        ).fotografar(b, s),
      [batidaDe(f), 1.6] as const,
    );
    const imagem = await pagina.screenshot({ path: `${saida}/${f.nome}.png` });
    if (process.argv.includes('--webp'))
      await pagina.screenshot({ path: `${saida}/${f.nome}.webp`, type: 'webp', quality: 82 });
    tiradas.push({ nome: f.nome, imagem: imagem.toString('base64') });
    console.log(
      f.nome.padEnd(16),
      `${m.chamadas ?? '?'} chamadas`,
      `${m.triangulos ?? '?'} triângulos`,
      `${Date.now() - comeco} ms`,
    );
  }
  // Folhas de contato: doze por página, para olhar tudo de uma vez.
  const folha = await navegador.newPage({ viewport: { width: 1920, height: 1440 } });
  for (let i = 0; i * 12 < tiradas.length; i++) {
    const celulas = tiradas
      .slice(i * 12, i * 12 + 12)
      .map((t) => `<figure><img src="data:image/png;base64,${t.imagem}"><b>${t.nome}</b></figure>`);
    await folha.setContent(
      `<style>body{margin:0;display:grid;grid-template-columns:repeat(3,640px);background:#000}
       figure{margin:0;position:relative}img{width:640px;height:360px;display:block}
       b{position:absolute;left:8px;top:6px;font:14px sans-serif;color:#fff;text-shadow:0 0 4px #000}</style>${celulas.join('')}`,
    );
    await folha.screenshot({ path: `${saida}/folha-${i + 1}.png` });
  }
} finally {
  await navegador.close();
  await vite.close();
}
