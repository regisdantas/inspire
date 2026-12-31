/** Página de ensaio: monta uma cena parada para ser fotografada. Não entra na construção do jogo. */
import { VozSilenciosa } from '@inspire/cliente';
import type { Batida, Cenario, EfeitoCorpo, Expressao } from '@inspire/contratos';
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import { carregarAcervo } from './arte/acervo.ts';
import { FORMAS_SIMPLES } from './cena/mundo.ts';
import { Palco } from './cena/palco.ts';
import type { Qualidade } from './cena/pos.ts';

const parametros = new URLSearchParams(location.search);
const palco = new Palco({
  voz: new VozSilenciosa(),
  qualidade: (parametros.get('qualidade') ?? 'media') as Qualidade,
});
document.body.append(palco.tela3d);
const fabrica = parametros.has('simples') ? FORMAS_SIMPLES : await carregarAcervo();
palco.vestir(fabrica);

export interface Pose {
  modelo: string;
  animacao?: string;
  postura?: string;
  expressao?: Expressao;
  efeitos?: EfeitoCorpo[];
  /** Modelos na mão, por nome de objeto. */
  leva?: string;
  segundos: number;
  giro?: number;
}

/** Vitrine: uma pose por quadro, com a personagem inteira ou só o rosto, em luz neutra. */
function vitrine(
  poses: Pose[],
  o: {
    colunas: number;
    perto?: boolean;
    lado: number;
    /** Altura a olhar de perto. */ alvo?: number;
  },
): string {
  const placa = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const linhas = Math.ceil(poses.length / o.colunas);
  placa.setSize(o.colunas * o.lado, linhas * o.lado);
  placa.shadowMap.enabled = true;
  placa.shadowMap.type = PCFShadowMap;
  placa.setScissorTest(true);
  poses.forEach((p, i) => {
    const cena = new Scene();
    cena.background = new Color('#8f9a98');
    const sol = new DirectionalLight('#fff1dc', 2.6);
    sol.position.set(2, 4, 3);
    sol.castShadow = true;
    cena.add(sol, new HemisphereLight('#c8d8e4', '#5b5048', 1.5));
    const ator = fabrica.ator(p.modelo, p.modelo);
    ator.colocar([0, 0, 0], ((p.giro ?? 25) * Math.PI) / 180, p.postura ?? 'em_pe');
    if (p.expressao) ator.expressar(p.expressao);
    if (p.efeitos) ator.sentir(p.efeitos);
    if (p.leva) ator.mao(p.leva).add(fabrica.modelo(p.leva, true) ?? new Object3D());
    cena.add(ator.raiz);
    if (p.animacao === 'andar' || p.animacao === 'correr')
      void ator.ir([[0, 0, 40]], 0, p.animacao === 'correr');
    else if (p.animacao) ator.atuar(p.animacao);
    for (let t = 0; t < p.segundos; t += 1 / 30) ator.atualizar(1 / 30, 0);
    const corpo = ator.corpo();
    const camera = new PerspectiveCamera(o.perto ? 22 : 30, 1, 0.05, 50);
    const [x, , z] = corpo.pes;
    const y = o.perto ? (o.alvo ?? corpo.olhos[1] - 0.03) : 0.85;
    camera.position.set(x, y + (o.perto ? 0.02 : 0.35), z + (o.perto ? 1.35 : 4));
    camera.lookAt(x, y, z);
    const [cx, cy] = [(i % o.colunas) * o.lado, (linhas - 1 - Math.floor(i / o.colunas)) * o.lado];
    placa.setViewport(cx, cy, o.lado, o.lado);
    placa.setScissor(cx, cy, o.lado, o.lado);
    placa.render(cena, camera);
  });
  const imagem = placa.domElement.toDataURL('image/png');
  placa.dispose();
  return imagem;
}

/** Triângulos por malha à vista, para saber onde cortar. */
function pesos(): string[] {
  const { cena } = (palco as unknown as { mundo: { cena: Object3D } }).mundo;
  const conta = new Map<string, number>();
  cena.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry as BufferGeometry;
    const n =
      ((g.index ?? g.getAttribute('position')).count / 3) * ((o as { count?: number }).count ?? 1);
    let dono: Object3D = o;
    while (dono.parent && dono.parent !== cena && dono.parent.name !== 'arredores')
      dono = dono.parent;
    const nome = `${dono.name || dono.type}/${(o.material as { name?: string }).name ?? ''}${o.castShadow ? ' +sombra' : ''}`;
    conta.set(nome, (conta.get(nome) ?? 0) + n);
  });
  return [...conta].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${Math.round(v)} ${k}`);
}

/** Onde a câmera do último quadro ficou de verdade, depois das correções. */
function camera(): Record<string, number[]> {
  const c = (palco as unknown as { cine: { camera: PerspectiveCamera } }).cine.camera;
  const mira = c.getWorldDirection(new Vector3());
  return { posicao: c.position.toArray(), direcao: mira.toArray(), abertura: [c.fov] };
}

/** Programas de vídeo já criados: depois do aquecimento, encenar não deve criar quase nenhum. */
const programas = () =>
  (palco as unknown as { placa: WebGLRenderer }).placa.info.programs?.length ?? 0;

Object.assign(window, {
  programas,
  camera,
  pesos,
  montar: (c: Cenario) => palco.montar(c),
  fotografar: (b: Batida, segundos: number) => palco.fotografar(b, segundos),
  vitrine,
  pronto: true,
});
