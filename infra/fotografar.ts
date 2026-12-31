/**
 * Ensaio fotográfico do jogo: uma imagem por enquadramento, sem servidor nem IA.
 * Uso: pnpm fotografar [filtro] [--saida=pasta] [--qualidade=media] [--webp] [--simples] [--pesos]
 *      --mira=x,y,z/x,y,z[/abertura] põe toda câmera fixa num ponto livre, para investigar.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Batida } from '@inspire/contratos';
import { carregarMapas } from '../apps/servidor/src/mapa/carregar.ts';
import { cenarioDe } from '../apps/servidor/src/rede/retratos.ts';
import { abrirEnsaio } from './ensaio.ts';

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
  {
    nome: 'corredor',
    lugar: 'cozinha',
    luz: 'crepusculo',
    camera: 'corredor',
    elenco: [[H, 'corredor', 'de_costas']],
  },
  {
    nome: 'quarto-mesa',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    camera: 'escrivaninha',
    objetos: { diario: 'lido', porta_quarto: 'aberta' },
  },
  { nome: 'bancada', lugar: 'galpao', luz: 'tarde', camera: 'bancada' },
  { nome: 'pier-tarde', lugar: 'pier', luz: 'tarde', camera: 'geral', elenco: [[H, 'meio']] },
  {
    nome: 'lente',
    lugar: 'sala_lanterna',
    luz: 'crepusculo',
    camera: 'lente',
    elenco: [[H, 'marcas']],
  },
  { nome: 'vao', lugar: 'farol_escada', luz: 'noite', camera: 'vao', elenco: [[H, 'alto']] },
  { nome: 'estrada', lugar: 'estrada', luz: 'tarde', camera: 'geral' },
  {
    nome: 'vila',
    lugar: 'varandim',
    luz: 'crepusculo',
    elenco: [[H, 'vila']],
    plano: ['olhos', 'olhar', H],
  },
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
  // Planos de perto que já deram defeito em um episódio inteiro.
  {
    nome: 'perto-vela',
    lugar: 'cozinha',
    luz: 'vela',
    chuva: 4,
    elenco: [[H, 'lado_da_mesa', 'em_pe', 'atenta']],
    plano: ['medio', 'personagem', H],
    objetos: { vela: 'acesa' },
  },
  {
    nome: 'perto-dois',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    elenco: [
      [H, 'porta', 'em_pe', 'atenta'],
      ['iara', 'porta', 'em_pe', 'triste'],
    ],
    plano: ['medio', 'personagem', H],
  },
  {
    nome: 'perto-lampada',
    lugar: 'galpao',
    luz: 'noite',
    elenco: [
      [H, 'bancada', 'em_pe', 'atenta'],
      ['tome', 'rede', 'em_pe', 'sorriso'],
    ],
    plano: ['medio', 'personagem', 'tome'],
  },
  {
    nome: 'perto-galpao',
    lugar: 'galpao',
    luz: 'tempestade',
    chuva: 5,
    elenco: [[H, 'porta', 'em_pe', 'tensa']],
    plano: ['medio', 'personagem', H],
    objetos: { corda_de_anselmo: 'com_helena' },
  },
  {
    nome: 'perto-pier',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    elenco: [[H, 'comeco', 'em_pe', 'assustada']],
    plano: ['medio', 'personagem', H],
    objetos: { corda_de_anselmo: 'com_helena' },
  },
  {
    nome: 'perto-pier-rosto',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    elenco: [[H, 'meio', 'em_pe', 'tensa']],
    plano: ['detalhe', 'rosto', H],
  },
  {
    nome: 'perto-varandim',
    lugar: 'varandim',
    luz: 'amanhecer',
    elenco: [[H, 'porta', 'em_pe', 'cansada']],
    plano: ['medio', 'personagem', H],
    objetos: { corda_de_anselmo: 'com_helena' },
  },
  {
    nome: 'perto-farol',
    lugar: 'farol_base',
    luz: 'tarde',
    elenco: [[H, 'latas', 'em_pe', 'atenta']],
    plano: ['geral', 'personagem', H],
  },
  {
    nome: 'perto-farol-porta',
    lugar: 'farol_base',
    luz: 'noite',
    elenco: [[H, 'porta', 'em_pe', 'atenta']],
    plano: ['medio', 'personagem', H],
  },
  {
    nome: 'perto-farol-latas',
    lugar: 'farol_base',
    luz: 'noite',
    elenco: [[H, 'latas', 'em_pe', 'atenta']],
    plano: ['medio', 'personagem', H],
  },
  {
    nome: 'perto-farol-pe_da_escada',
    lugar: 'farol_base',
    luz: 'noite',
    elenco: [[H, 'pe_da_escada', 'em_pe', 'atenta']],
    plano: ['medio', 'personagem', H],
  },
  {
    nome: 'perto-varanda-porta',
    lugar: 'varanda',
    luz: 'noite',
    elenco: [[H, 'porta', 'em_pe', 'triste']],
    plano: ['medio', 'personagem', H],
    objetos: { celular: 'com_helena' },
  },
  {
    nome: 'perto-riscos',
    lugar: 'sala_lanterna',
    luz: 'noite',
    elenco: [[H, 'chegada', 'agachada', 'atenta']],
    plano: ['detalhe', 'objeto', 'marcas_na_parede'],
  },
  {
    nome: 'perto-chapa',
    lugar: 'sala_lanterna',
    luz: 'noite',
    elenco: [[H, 'marcas', 'em_pe', 'triste']],
    plano: ['detalhe', 'olhos', H],
  },
  {
    nome: 'perto-barco',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    elenco: [[H, 'comeco', 'em_pe', 'tensa']],
    plano: ['detalhe', 'objeto', 'boa_hora'],
  },
  {
    nome: 'perto-lente',
    lugar: 'sala_lanterna',
    luz: 'noite',
    elenco: [[H, 'chegada', 'em_pe', 'atenta']],
    plano: ['detalhe', 'objeto', 'lente'],
  },
  {
    nome: 'geral-porta-aberta',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    elenco: [[H, 'porta', 'em_pe', 'atenta']],
    plano: ['geral', 'personagem', H],
    objetos: { porta_quarto: 'aberta' },
  },
  {
    nome: 'geral-porta-arrombada',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    elenco: [[H, 'porta', 'em_pe', 'atenta']],
    plano: ['geral', 'personagem', H],
    objetos: { porta_quarto: 'arrombada', lampiao: 'quebrado' },
  },
  {
    nome: 'geral-varanda-tarde',
    lugar: 'varanda',
    luz: 'crepusculo',
    elenco: [
      [H, 'grade', 'em_pe', 'atenta'],
      ['iara', 'porta', 'em_pe', 'tensa'],
    ],
    plano: ['geral', 'personagem', H],
  },
  {
    nome: 'geral-varanda-fim',
    lugar: 'varanda',
    luz: 'amanhecer',
    elenco: [
      [H, 'grade', 'em_pe', 'atenta'],
      ['iara', 'banco', 'sentada', 'tensa'],
    ],
    plano: ['geral', 'personagem', H],
  },
  {
    nome: 'geral-pier',
    lugar: 'pier',
    luz: 'tempestade',
    chuva: 5,
    elenco: [[H, 'comeco', 'em_pe', 'atenta']],
    plano: ['geral', 'personagem', H],
  },
  {
    nome: 'geral-escada',
    lugar: 'farol_escada',
    luz: 'noite',
    elenco: [[H, 'alto', 'em_pe', 'atenta']],
    plano: ['geral', 'personagem', H],
  },
  {
    nome: 'perto-porta-arrombada',
    lugar: 'quarto_anselmo',
    luz: 'noite',
    elenco: [[H, 'porta', 'em_pe', 'atenta']],
    plano: ['detalhe', 'objeto', 'porta_quarto'],
    objetos: { porta_quarto: 'arrombada', lampiao: 'quebrado' },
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
const mira = opcao('mira')
  ?.split('/')
  .map((p) => p.split(',').map(Number));
if (mira)
  for (const c of cenario.lugares.flatMap((l) => l.cameras))
    Object.assign(c, { posicao: mira[0], alvo: mira[1], abertura: mira[2]?.[0] ?? 50 });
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

/** Páginas lado a lado: cada uma monta o mundo uma vez e tira a sua parte das fotos. */
const JUNTAS = 4;

const { pagina, navegador, abrir, fechar } = await abrirEnsaio(
  `qualidade=${opcao('qualidade') ?? 'media'}${args.includes('--simples') ? '&simples' : ''}`,
);
try {
  const escolhidas = FOTOS.filter(
    (x) => !filtros.length || filtros.some((q) => x.nome.includes(q)),
  );
  const tiradas = new Map<string, string>();
  const fila = [...escolhidas];
  const fotografar = async (p: typeof pagina) => {
    await p.evaluate((c) => (window as never as { montar(c: unknown): void }).montar(c), cenario);
    // Prontos antes da primeira cena: o que passar disso depois é travada na placa de verdade.
    const programas = () => p.evaluate('window.programas()');
    console.log(`${String(await programas())} programas aquecidos`);
    for (let f = fila.shift(); f; f = fila.shift()) {
      const comeco = Date.now();
      const m = await p.evaluate(
        ([b, s]) =>
          (
            window as never as { fotografar(b: unknown, s: unknown): Record<string, string> }
          ).fotografar(b, s),
        [batidaDe(f), 1.6] as const,
      );
      if (args.includes('--pesos'))
        console.log(
          (await p.evaluate(() => (window as never as { pesos(): string[] }).pesos()))
            .slice(0, 26)
            .join('\n'),
        );
      const imagem = await p.screenshot({ path: `${saida}/${f.nome}.png` });
      if (args.includes('--webp'))
        await p.screenshot({ path: `${saida}/${f.nome}.webp`, type: 'webp', quality: 82 });
      tiradas.set(f.nome, imagem.toString('base64'));
      console.log(
        f.nome.padEnd(16),
        `${m.chamadas ?? '?'} chamadas`,
        `${m.visiveis ?? '?'} triângulos à vista`,
        `${m.triangulos ?? '?'} com sombras`,
        `${String(await programas())} programas`,
        `${Date.now() - comeco} ms`,
      );
    }
  };
  const outras = Math.min(JUNTAS, Math.ceil(escolhidas.length / 3)) - 1;
  await Promise.all([
    fotografar(pagina),
    ...Array.from({ length: outras }, async () => fotografar(await abrir())),
  ]);
  // Folhas de contato: doze por página, para olhar tudo de uma vez.
  const folha = await navegador.newPage({ viewport: { width: 1920, height: 1440 } });
  const nomes = escolhidas.map((f) => f.nome);
  for (let i = 0; i * 12 < nomes.length; i++) {
    const celulas = nomes
      .slice(i * 12, i * 12 + 12)
      .map(
        (n) => `<figure><img src="data:image/png;base64,${tiradas.get(n)}"><b>${n}</b></figure>`,
      );
    await folha.setContent(
      `<style>body{margin:0;display:grid;grid-template-columns:repeat(3,640px);background:#000}
       figure{margin:0;position:relative}img{width:640px;height:360px;display:block}
       b{position:absolute;left:8px;top:6px;font:14px sans-serif;color:#fff;text-shadow:0 0 4px #000}</style>${celulas.join('')}`,
    );
    await folha.screenshot({ path: `${saida}/folha-${i + 1}.png` });
  }
} finally {
  await fechar();
}
