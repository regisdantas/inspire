/**
 * Vitrine da arte: poses, rostos e modelos em luz neutra, para conferir antes de entrar em cena.
 * Uso: pnpm vitrine <gestos|rostos|posturas|passos|efeitos|leva> [--saida=pasta] [--quem=helena] [--so=sentar,olhar] [--perto]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLIPES } from '../apps/jogo/src/cena/gestos.ts';
import { abrirEnsaio } from './ensaio.ts';

const args = process.argv.slice(2);
const opcao = (nome: string) => args.find((a) => a.startsWith(`--${nome}=`))?.split('=')[1];
const tipo = args.find((a) => !a.startsWith('--')) ?? 'gestos';
const saida = resolve(opcao('saida') ?? 'node_modules/.cache/vitrine');
const quem = `personagens/${opcao('quem') ?? 'helena'}`;
const so = opcao('so')?.split(',');
const giro = Number(opcao('giro') ?? 25);
const todos = (opcao('quem') ? [opcao('quem')!] : ['helena', 'iara', 'tome']).map(
  (q) => `personagens/${q}`,
);
mkdirSync(saida, { recursive: true });

const EXPRESSOES = [
  'neutra',
  'atenta',
  'tensa',
  'triste',
  'terna',
  'assustada',
  'dura',
  'sorriso',
  'surpresa',
  'dor',
  'cansada',
];
/** Quem tem de estar sentado para o gesto fazer sentido. */
const SENTADOS = new Set(['remendar_rede', 'ler', 'escrever', 'falar_sentada']);

const { pagina, navegador, fechar } = await abrirEnsaio();
async function folha(nome: string, poses: { rotulo: string }[], colunas: number, lado: number) {
  const perto = args.includes('--perto') || tipo === 'rostos';
  const alvo = Number(opcao('alvo')) || undefined;
  const imagem = await pagina.evaluate(
    ([p, o]) => (window as never as { vitrine(p: unknown, o: unknown): string }).vitrine(p, o),
    [poses, { colunas, lado, perto, alvo }] as const,
  );
  const largura = colunas * lado;
  const altura = Math.ceil(poses.length / colunas) * lado;
  const rotulos = poses
    .map(
      (p, i) =>
        `<b style="left:${(i % colunas) * lado + 6}px;top:${Math.floor(i / colunas) * lado + 4}px">${p.rotulo}</b>`,
    )
    .join('');
  const p2 = await navegador.newPage({ viewport: { width: largura, height: altura } });
  await p2.setContent(
    `<style>body{margin:0}b{position:absolute;font:13px sans-serif;color:#fff;text-shadow:0 0 3px #000}</style><img src="${imagem}">${rotulos}`,
  );
  writeFileSync(`${saida}/${nome}.png`, await p2.screenshot());
  await p2.close();
  console.log(`${saida}/${nome}.png`);
}

try {
  if (tipo === 'rostos')
    for (const q of todos)
      await folha(
        `rostos-${q.split('/')[1]}`,
        EXPRESSOES.map((e) => ({ rotulo: e, modelo: q, expressao: e, segundos: 1.7, giro: 15 })),
        4,
        420,
      );
  if (tipo === 'posturas')
    await folha(
      'posturas',
      todos.flatMap((q) =>
        (
          [
            ['em_pe'],
            ['em_pe', 'falar'],
            ['sentada'],
            ['sentada', 'falar'],
            ['agachada'],
            ['encostada'],
          ] as const
        ).map(([postura, animacao]) => ({
          rotulo: `${postura} ${animacao ?? ''}`,
          modelo: q,
          postura,
          animacao,
          segundos: 2.4,
          giro: Number(opcao('giro') ?? 40),
        })),
      ),
      opcao('lado') ? 3 : 6,
      Number(opcao('lado') ?? 400),
    );
  if (tipo === 'passos')
    await folha(
      'passos',
      todos.flatMap((q) =>
        ['andar', 'correr'].flatMap((a) =>
          [0.9, 1.15, 1.4, 1.65].map((t) => ({
            rotulo: `${a} ${t}`,
            modelo: q,
            animacao: a,
            segundos: t,
            giro: 0,
          })),
        ),
      ),
      8,
      240,
    );
  if (tipo === 'efeitos')
    await folha(
      'efeitos',
      [
        'tremor_nas_maos',
        'postura_rigida',
        'encolher',
        'recuo_do_corpo',
        'passos_lentos',
        'rubor',
        'estremecimento',
      ].map((e) => ({
        rotulo: e,
        modelo: quem,
        efeitos: [{ sensacao: 'x', efeito: e, intensidade: 5 }],
        segundos: 2.6,
      })),
      4,
      420,
    );
  if (tipo === 'leva')
    for (const leva of so ?? ['corda_no_ombro', 'lampiao', 'celular'])
      await folha(
        leva,
        [
          ...[25, -60, 155, 205].map((g) => ({ rotulo: `parada ${g}`, giro: g, segundos: 1 })),
          { rotulo: 'andando', animacao: 'andar', segundos: 1.3 },
          { rotulo: 'correndo', animacao: 'correr', segundos: 1.1 },
          { rotulo: 'sentada', postura: 'sentada', segundos: 1 },
          { rotulo: 'gesto', animacao: 'puxar_corda', segundos: 0.8 },
        ].map((p) => ({ giro, ...p, modelo: quem, leva: `objetos/${leva}` })),
        4,
        480,
      );
  if (tipo === 'gestos') {
    const nomes = Object.keys(CLIPES).filter((n) => !so || so.includes(n));
    const poses = nomes.flatMap((n) => {
      const c = CLIPES[n]!;
      const postura = SENTADOS.has(n) ? 'sentada' : 'em_pe';
      const em = so ? [0.15, 0.35, 0.6, 0.85] : [c.contato ?? 0.5];
      return em.map((f) => ({
        rotulo: so ? `${n} ${f}` : n,
        modelo: quem,
        animacao: n,
        postura,
        segundos: c.dura * f,
        giro,
      }));
    });
    const [colunas, lado] = so ? [4, 420] : [9, 300];
    for (let i = 0; i * 27 < poses.length; i++)
      await folha(`gestos-${i + 1}`, poses.slice(i * 27, i * 27 + 27), colunas, lado);
  }
} finally {
  await fechar();
}
