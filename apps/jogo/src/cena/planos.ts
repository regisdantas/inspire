import type { Batida, Cenario, Plano, Vetor3 } from '@inspire/contratos';
import { dentroDe, livreAte, voltaCurta } from './geometria.ts';
import type { Caixa } from './planta.ts';

/** Onde estão as partes do corpo de alguém, em metros do mundo. */
export interface Corpo {
  id: string;
  olhos: Vetor3;
  peito: Vetor3;
  maos: Vetor3;
  pes: Vetor3;
  /** Para onde o corpo está virado, em radianos ao redor de Y. 0 olha para +Z. */
  rotacao: number;
}

export interface Enquadramento {
  posicao: Vetor3;
  alvo: Vetor3;
  /** Abertura vertical, em graus. */
  abertura: number;
  /** O que a câmera acompanha se quem está em quadro se mover. */
  segue: string | null;
  /** A câmera está nos olhos da protagonista e vai junto com a cabeça dela. */
  primeira_pessoa?: true;
}

/** Um objeto visto pela câmera: o meio dele, não o ponto em que se apoia. */
export interface Volume {
  centro: Vetor3;
  /** Metade da maior medida, em metros. */
  raio: number;
}

export interface Set {
  lugar: Cenario['lugares'][number];
  corpos: ReadonlyMap<string, Corpo>;
  objetos: ReadonlyMap<string, Volume>;
  protagonista: string;
  /** Com quem ela contracena: define o eixo da conversa. */
  parceiro: string | null;
  colisoes: readonly Caixa[];
  /** O que a protagonista olha agora. */
  olhar: Vetor3 | null;
}

const soma = (a: Vetor3, b: Vetor3): Vetor3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vezes = (a: Vetor3, n: number): Vetor3 => [a[0] * n, a[1] * n, a[2] * n];
const frente = (r: number): Vetor3 => [Math.sin(r), 0, Math.cos(r)];
const distancia = (a: Vetor3, b: Vetor3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Lado da câmera em relação ao eixo da conversa: onde sobra mais espaço. Vale a batida toda. */
export function escolherLado(set: Set): 1 | -1 {
  const heroi = set.corpos.get(set.protagonista);
  if (!heroi) return 1;
  const parceiro = set.parceiro ? set.corpos.get(set.parceiro) : undefined;
  const eixo = parceiro
    ? Math.atan2(parceiro.peito[0] - heroi.peito[0], parceiro.peito[2] - heroi.peito[2])
    : heroi.rotacao;
  const centro = parceiro ? vezes(soma(heroi.peito, parceiro.peito), 0.5) : heroi.peito;
  const espaco = (lado: number) => {
    const ponto = soma(centro, vezes(frente(eixo + (lado * Math.PI) / 2), 4));
    const limite = recortar(centro, ponto, set.lugar.limites);
    return Math.min(livreAte(centro, ponto, set.colisoes), distancia(centro, limite));
  };
  return espaco(1) >= espaco(-1) ? 1 : -1;
}

/** Encurta o segmento até caber na sala. */
function recortar(de: Vetor3, para: Vetor3, limites: { minimo: Vetor3; maximo: Vetor3 }): Vetor3 {
  let t = 1;
  for (let i = 0; i < 3; i++) {
    const d = para[i]! - de[i]!;
    if (d > 0) t = Math.min(t, (limites.maximo[i]! - 0.12 - de[i]!) / d);
    if (d < 0) t = Math.min(t, (limites.minimo[i]! + 0.12 - de[i]!) / d);
  }
  return soma(de, vezes([para[0] - de[0], para[1] - de[1], para[2] - de[2]], Math.max(0.05, t)));
}

/** Aberto ao tempo, a câmera pode sair dos limites do lugar; dentro de paredes, não. */
const aoArLivre = (l: Set['lugar']) => l.exposicao >= 3;

/** Giro e elevação, em radianos, de quem olha de um ponto para outro. */
function rumo(de: Vetor3, para: Vetor3): [giro: number, elevacao: number] {
  const [x, y, z] = [para[0] - de[0], para[1] - de[1], para[2] - de[2]];
  return [Math.atan2(x, z), Math.atan2(y, Math.hypot(x, z))];
}

/** Só o que passa da folga: dentro dela, a composição do mapa fica como foi pensada. */
const excesso = (desvio: number, folga: number) =>
  Math.sign(desvio) * Math.max(0, Math.abs(desvio) - folga);

/** Quanto girar uma câmera do mapa para a pessoa caber na imagem com alguma margem. */
function giroAte(c: Set['lugar']['cameras'][number], foco: Vetor3): [number, number] {
  const [giro, elevacao] = rumo(c.posicao, c.alvo);
  const [giroFoco, elevacaoFoco] = rumo(c.posicao, foco);
  const meia = (c.abertura * Math.PI) / 360;
  const largura = Math.atan(Math.tan(meia) * 1.6);
  return [
    excesso(voltaCurta(giro, giroFoco), largura * 0.65),
    excesso(elevacaoFoco - elevacao, meia * 0.5),
  ];
}

/** Daqui em diante, uma pessoa vira um pontinho: outra câmera do lugar pode servir melhor. */
const LONGE_M = 8.5;

/** A câmera fixa do lugar que melhor enxerga a personagem, virada até ela se preciso. */
export function cameraFixa(set: Set, foco: Vetor3): Enquadramento {
  const melhor = set.lugar.cameras
    .map((c, i) => {
      const d = distancia(c.posicao, foco);
      const visto = livreAte(c.posicao, foco, set.colisoes) >= d - 0.35;
      const vira = giroAte(c, foco);
      const falta = Math.hypot(...vira);
      const longe = Math.max(0, d - LONGE_M) * 0.2;
      const nota = (visto ? 8 : 0) + (falta ? 0 : 4) - falta * 1.3 - longe - i * 0.1;
      return { c, vira, nota };
    })
    .sort((a, b) => b.nota - a.nota)[0];
  if (!melhor) return { posicao: soma(foco, [3, 1.5, 3]), alvo: foco, abertura: 50, segue: null };
  const { c, vira } = melhor;
  const base = { posicao: c.posicao, abertura: c.abertura, segue: null };
  if (!vira[0] && !vira[1]) return { ...base, alvo: c.alvo };
  // Longe demais da composição do mapa não há o que preservar: ela vai para o meio.
  if (Math.hypot(...vira) > 1) return { ...base, alvo: foco };
  const [giro, elevacao] = rumo(c.posicao, c.alvo);
  const [g, e] = [giro + vira[0], elevacao + vira[1]];
  const d = distancia(c.posicao, foco);
  const direcao: Vetor3 = [Math.sin(g) * Math.cos(e), Math.sin(e), Math.cos(g) * Math.cos(e)];
  return { ...base, alvo: soma(c.posicao, vezes(direcao, d)) };
}

/** Graus a partir da frente do rosto. Chegar mais perto é melhor que dar a volta na pessoa. */
const GIROS = [
  [32, 48, 18, 65],
  [82, 100],
  [125, 150],
];

/** Mais perto que isto, um objeto visto pelos olhos dela vira uma mancha. */
const VISTA_MINIMA = 0.55;

/**
 * Objeto grande pede distância. Dentro de casa ela tem limite; um barco se vê de longe, ou a
 * câmera acaba dentro da cabine.
 */
const distanciaDoObjeto = (raio: number) => (raio > 1.3 ? raio * 2.6 : Math.min(raio * 3.4, 2.1));

/** Traduz o plano da Diretora em câmera, corrigindo parede no caminho e alvo perdido. */
export function enquadrar(plano: Plano, set: Set, lado: 1 | -1): Enquadramento {
  const heroi = set.corpos.get(set.protagonista)!;
  const corpo = set.corpos.get(plano.alvo_id) ?? heroi;
  const parceiro = set.parceiro ? set.corpos.get(set.parceiro) : undefined;
  const reserva = () => cameraFixa(set, corpo.peito);
  if (plano.angulo === 'geral') return reserva();

  const volume = plano.alvo === 'objeto' ? set.objetos.get(plano.alvo_id) : undefined;
  const objeto = volume?.centro;
  if (plano.angulo === 'olhos') {
    const alvo =
      objeto ??
      (corpo.id !== heroi.id ? corpo.olhos : null) ??
      set.olhar ??
      parceiro?.olhos ??
      soma(heroi.olhos, vezes(frente(heroi.rotacao), 3));
    const posicao = soma(heroi.olhos, vezes(direcaoPlana(heroi.olhos, alvo), 0.14));
    const d = distancia(posicao, alvo);
    // Nariz na parede não é vista de ninguém: melhor mostrar o rosto dela.
    if (d < VISTA_MINIMA || livreAte(posicao, alvo, set.colisoes) < Math.min(d - 0.35, 6)) {
      return enquadrar(
        { ...plano, angulo: 'detalhe', alvo: 'rosto', alvo_id: heroi.id },
        set,
        lado,
      );
    }
    return { posicao, alvo, abertura: 55, segue: null, primeira_pessoa: true };
  }

  if (plano.angulo === 'ombro') {
    const outro = corpo.id === heroi.id ? parceiro : heroi;
    // Sem ninguém para emprestar o ombro, vira plano médio.
    if (outro && outro.id !== corpo.id && distancia(outro.olhos, corpo.olhos) > 0.7) {
      const d = direcaoPlana(outro.olhos, corpo.olhos);
      // O lado é medido no eixo protagonista → parceiro: no contracampo a direção inverte.
      const s = corpo.id === heroi.id ? -lado : lado;
      const deLado: Vetor3 = [d[2] * s, 0, -d[0] * s];
      for (const [tras, fora] of [
        [0.75, 0.42],
        [0.5, 0.5],
        [0.2, 0.5],
        [0.1, 0.32],
      ] as const) {
        const posicao = soma(
          soma(outro.olhos, vezes(d, -tras)),
          soma(vezes(deLado, fora), [0, 0.1, 0]),
        );
        if (serve(posicao, corpo.olhos, set)) {
          return { posicao, alvo: soma(corpo.olhos, [0, -0.08, 0]), abertura: 34, segue: corpo.id };
        }
      }
    }
    return enquadrar({ ...plano, angulo: 'medio' }, set, lado);
  }

  const detalhe = plano.angulo === 'detalhe';
  const foco: Vetor3 =
    objeto ??
    {
      rosto: soma(corpo.olhos, [0, -0.06, 0]),
      olhos: corpo.olhos,
      maos: corpo.maos,
      bracos: vezes(soma(corpo.maos, corpo.peito), 0.5),
      pes: soma(corpo.pes, [0, 0.12, 0]),
      objeto: corpo.maos,
      personagem: detalhe ? corpo.olhos : soma(corpo.peito, [0, 0.12, 0]),
      olhar: set.olhar ?? corpo.olhos,
    }[plano.alvo];
  const ehRosto = !objeto && ['rosto', 'olhos', 'personagem'].includes(plano.alvo);
  const longe = volume
    ? Math.max(detalhe ? 0.95 : 1.8, distanciaDoObjeto(volume.raio))
    : detalhe
      ? plano.alvo === 'olhos'
        ? 0.8
        : 1.05
      : 1.75;
  const abertura = detalhe ? (plano.alvo === 'olhos' ? 22 : 30) : 38;
  // De frente e um pouco de lado; se houver parede ou móvel, gira e se aproxima até caber.
  const base = objeto
    ? Math.atan2(corpo.olhos[0] - foco[0], corpo.olhos[2] - foco[2])
    : corpo.rotacao;
  const altura = objeto ? 0.55 : ehRosto ? 0.05 : detalhe ? 0.35 : 0.2;
  for (const giros of GIROS) {
    for (const perto of [1, 0.8, 0.62, 0.5]) {
      for (const giro of giros) {
        for (const s of [lado, -lado]) {
          const a = base + (s * giro * Math.PI) / 180;
          const posicao = soma(foco, soma(vezes(frente(a), longe * perto), [0, altura, 0]));
          if (serve(posicao, foco, set)) {
            const segue = objeto ? null : corpo.id;
            return { posicao, alvo: foco, abertura: abertura / Math.sqrt(perto), segue };
          }
        }
      }
    }
  }
  return reserva();
}

function direcaoPlana(a: Vetor3, b: Vetor3): Vetor3 {
  const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(b[0] - a[0]) / d, 0, (b[2] - a[2]) / d];
}

/** Boa posição: dentro da sala, sem nada no meio e sem cabeça de outra pessoa na frente. */
export function serve(posicao: Vetor3, alvo: Vetor3, set: Set): boolean {
  const { minimo, maximo } = set.lugar.limites;
  if (!aoArLivre(set.lugar) && !dentroDe(posicao, { min: minimo, max: maximo }, 0.1)) return false;
  const d = distancia(posicao, alvo);
  // O alvo costuma encostar em um móvel: os últimos centímetros não contam.
  if (livreAte(posicao, alvo, set.colisoes) < d - 0.3) return false;
  for (const c of set.colisoes) if (dentroDe(posicao, c, -0.06)) return false;
  for (const c of set.corpos.values()) {
    if (Math.hypot(c.olhos[0] - posicao[0], c.olhos[2] - posicao[2]) < 0.28) return false;
    const pescoco: Caixa = {
      min: [c.olhos[0] - 0.2, c.pes[1], c.olhos[2] - 0.2],
      max: [c.olhos[0] + 0.2, c.olhos[1] + 0.12, c.olhos[2] + 0.2],
    };
    if (dentroDe(alvo, pescoco, -0.25)) continue;
    if (livreAte(posicao, alvo, [pescoco]) < d - 0.05) return false;
  }
  return true;
}

/** Plano que vale para uma parte: o último declarado até ela. */
export function planoDaParte(batida: Batida, parte: string): Plano | undefined {
  const ordem = new Map(batida.partes.map((p, i) => [p.id, i]));
  const i = ordem.get(parte) ?? 0;
  return batida.planos.filter((p) => (ordem.get(p.parte) ?? 0) <= i).at(-1);
}
