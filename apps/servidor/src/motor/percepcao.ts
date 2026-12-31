import { nomeIntensidade, NOMES_SENSACAO, type Ambiente, type Lugar } from '@inspire/contratos';
import { avaliar } from './condicoes.ts';
import { aplicarEfeitos, ouve, type Rascunho } from './efeitos.ts';
import { personagem, type EstadoSessao } from './estado.ts';
import { exigir, verObjeto, type MapaIndexado } from './mapa-indexado.ts';
import { horaDe } from './relogio.ts';
import type { Sorteio } from './sorteio.ts';

export interface ItemPercebido {
  /** Id citável como motivo: "objeto:mala", "pessoa:iara", "lugar:cozinha". */
  ref: string;
  nome: string;
  descricao: string;
  detalhe: string | null;
}

export interface Percepcao {
  lugar: ItemPercebido;
  hora: string;
  tempo: string;
  pessoas: ItemPercebido[];
  objetos: ItemPercebido[];
  saidas: { ref: string; rotulo: string }[];
  corpo: string;
  /** O que acabou de acontecer, do mais antigo ao mais novo. */
  acontecimentos: ItemPercebido[];
}

export function descreverTempo(a: Ambiente, lugar: Lugar): string {
  const partes: string[] = [];
  const luz = {
    tarde: 'fim de tarde',
    crepusculo: 'quase noite',
    noite: 'noite fechada',
    vela: 'noite sem energia, só a chama de uma vela',
    tempestade: 'noite de tempestade',
    amanhecer: 'o dia clareando',
  }[a.luz];
  partes.push(luz);
  const dentro = lugar.exposicao === 0;
  if (a.chuva > 0) partes.push(`${dentro ? 'lá fora, ' : ''}chuva ${forca(a.chuva)}`);
  if (a.vento > 1) partes.push(`vento ${forca(a.vento)}`);
  if (a.mar > 2) partes.push(`mar ${a.mar >= 5 ? 'de ressaca' : 'agitado'}`);
  if (a.trovoada) partes.push('trovões');
  return partes.join(', ');
}

const forca = (n: number) => (n <= 1 ? 'fina' : n <= 2 ? 'fraca' : n <= 3 ? 'moderada' : 'forte');

/** Objetos que dá para notar de onde a pessoa está, com o estado atual. */
export function objetosPercebidos(indice: MapaIndexado, estado: EstadoSessao, quem: string) {
  const lugar = personagem(estado, quem).posicao.lugar;
  const presentes = new Set(
    Object.values(estado.personagens)
      .filter((p) => p.posicao.lugar === lugar)
      .map((p) => p.id),
  );
  return indice.mapa.objetos
    .map((objeto) => {
      const estadoAtual = estado.mundo.objetos[objeto.id] ?? objeto.estado_inicial;
      return { objeto, estado: estadoAtual, visao: verObjeto(objeto, estadoAtual) };
    })
    .filter(({ objeto, visao }) => {
      if (visao.oculto) return false;
      if (visao.portador) return visao.portador === quem;
      return visao.lugar === lugar || objeto.visivel_de.includes(lugar);
    })
    .map((o) => ({ ...o, comigo: o.visao.portador === quem, presentes }));
}

/** Certos temperamentos notam o detalhe de primeira. */
function notaDetalhe(estado: EstadoSessao, quem: string, notado: Record<string, unknown>): boolean {
  const t = personagem(estado, quem).temperamento as Record<string, number>;
  const niveis: Record<string, number> = { baixo: 1, médio: 2, alto: 3 };
  return Object.entries(notado).some(
    ([atributo, peso]) => (t[atributo] ?? 0) >= (niveis[String(peso)] ?? 9),
  );
}

export function chaveObservado(id: string, estado: string): string {
  return `${id}:${estado}`;
}

/**
 * Percepção simples, sempre presente. Quem nota o detalhe de primeira também leva o que ele ensina,
 * por isso esta função pode mudar o rascunho.
 */
export function montarPercepcao(
  indice: MapaIndexado,
  r: Rascunho,
  quem: string,
  acontecimentos: readonly string[],
  sorteio: Sorteio,
): Percepcao {
  const { estado } = r;
  const eu = personagem(estado, quem);
  const lugar = exigir(indice.lugares, eu.posicao.lugar, 'Lugar');
  const protagonista = quem === indice.mapa.protagonista;
  const objetos = objetosPercebidos(indice, estado, quem).map(({ objeto, estado: e, visao }) => {
    const chave = chaveObservado(objeto.id, e);
    const visto = protagonista && estado.mundo.observados.includes(chave);
    const nota =
      protagonista &&
      !visto &&
      visao.lugar === eu.posicao.lugar &&
      notaDetalhe(estado, quem, objeto.notado_por ?? {});
    if (nota) {
      estado.mundo.observados.push(chave);
      aplicarEfeitos(indice, r, objeto.ao_observar, sorteio);
    }
    return {
      ref: `objeto:${objeto.id}`,
      nome: objeto.nome,
      descricao: visao.descricao,
      detalhe: nota || visto ? visao.detalhe : null,
    };
  });
  const pessoas = Object.values(estado.personagens)
    .filter((p) => p.id !== quem)
    .map((p) => {
      const mapa = exigir(indice.personagens, p.id, 'Personagem');
      const perto = p.posicao.lugar === eu.posicao.lugar;
      if (!perto && !ouve(indice, estado, eu.posicao.lugar, p.posicao.lugar)) return null;
      const ponto = indice.lugares
        .get(p.posicao.lugar)
        ?.pontos.find((x) => x.id === p.posicao.ponto);
      return {
        ref: `pessoa:${p.id}`,
        nome: p.nome,
        descricao: perto
          ? `${mapa.aparencia}; está ${ponto?.nome ?? 'por perto'}${p.fazendo ? `, ${p.fazendo}` : ''}`
          : 'só a voz, pelo rádio',
        detalhe: null,
      };
    })
    .filter((p) => p !== null);
  return {
    lugar: {
      ref: `lugar:${lugar.id}`,
      nome: lugar.nome,
      descricao: lugar.descricao,
      detalhe:
        estado.mundo.observados.includes(`lugar:${lugar.id}`) && protagonista
          ? lugar.detalhe
          : null,
    },
    hora: horaDe(estado.mundo.relogio),
    tempo: descreverTempo(estado.mundo.ambiente, lugar),
    pessoas,
    objetos,
    saidas: lugar.saidas
      .filter((s) => avaliar(indice, estado, s.quando))
      .map((s) => ({ ref: `saida:${s.para}`, rotulo: s.rotulo })),
    corpo: descreverCorpo(estado, quem, lugar),
    acontecimentos: acontecimentos.map((texto, i) => ({
      ref: `fato:${i + 1}`,
      nome: 'acabou de acontecer',
      descricao: texto,
      detalhe: null,
    })),
  };
}

const NOMES_POSTURA: Record<string, string> = {
  em_pe: 'em pé',
  sentada: 'sentada',
  agachada: 'agachada',
  encostada: 'encostada',
  de_costas: 'de costas',
};
export const POSTURAS = Object.keys(NOMES_POSTURA);

function descreverCorpo(estado: EstadoSessao, quem: string, lugar: Lugar): string {
  const eu = personagem(estado, quem);
  const ponto = lugar.pontos.find((p) => p.id === eu.posicao.ponto);
  const partes = [`${NOMES_POSTURA[eu.postura] ?? 'em pé'}, ${ponto?.nome ?? lugar.nome}`];
  if (eu.ferimento > 0) partes.push(`ferida, com dor ${nomeIntensidade(eu.ferimento)}`);
  return partes.join('; ');
}

export type AlvoObservacao = { tipo: 'lugar' | 'objeto' | 'pessoa'; id: string };

/** Observação atenta do ambiente: descrição detalhada e neutra, e o que ela ensina. */
export function observarFora(
  indice: MapaIndexado,
  r: Rascunho,
  quem: string,
  alvo: AlvoObservacao | null,
  sorteio: Sorteio,
): { texto: string; novidade: boolean } {
  const { estado } = r;
  const lugar = exigir(indice.lugares, personagem(estado, quem).posicao.lugar, 'Lugar');
  const vistos = objetosPercebidos(indice, estado, quem);
  const linhas: string[] = [];
  let novidade = false;
  const olhar = (id: string) => {
    const o = vistos.find((v) => v.objeto.id === id);
    if (!o) return;
    const chave = chaveObservado(id, o.estado);
    if (!estado.mundo.observados.includes(chave)) {
      estado.mundo.observados.push(chave);
      novidade = true;
    }
    aplicarEfeitos(indice, r, o.objeto.ao_observar, sorteio);
    linhas.push(`${maiuscula(o.objeto.nome)}: ${o.visao.detalhe}.`);
  };
  if (alvo?.tipo === 'objeto') {
    olhar(alvo.id);
  } else if (alvo?.tipo === 'pessoa') {
    const outro = estado.personagens[alvo.id];
    if (outro) linhas.push(descreverPessoa(indice, estado, alvo.id));
    novidade = linhas.length > 0;
  } else {
    const chave = `lugar:${lugar.id}`;
    if (!estado.mundo.observados.includes(chave)) {
      estado.mundo.observados.push(chave);
      novidade = true;
    }
    aplicarEfeitos(indice, r, lugar.ao_observar, sorteio);
    linhas.push(lugar.detalhe);
    vistos
      .filter((v) => !estado.mundo.observados.includes(chaveObservado(v.objeto.id, v.estado)))
      .slice(0, 2)
      .forEach((v) => olhar(v.objeto.id));
  }
  return { texto: linhas.join(' ') || 'Nada além do que já se via.', novidade };
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O que o corpo do outro mostra, sem dizer o que ele sente. */
export function descreverPessoa(indice: MapaIndexado, estado: EstadoSessao, id: string): string {
  const p = personagem(estado, id);
  const sinais = p.sensacoes
    .filter((s) => s.intensidade >= 2)
    .slice(0, 2)
    .map((s) => SINAL_VISIVEL[s.nome])
    .filter((s) => s !== undefined);
  const nome = exigir(indice.personagens, id, 'Personagem').nome;
  return `${nome} ${sinais.length ? sinais.join(' e ') : 'mantém o rosto quieto e as mãos ocupadas'}.`;
}

const SINAL_VISIVEL: Partial<Record<string, string>> = {
  coracao_acelerado: 'tem uma veia saltando no pescoço',
  aperto_no_peito: 'leva a mão ao peito e a tira logo',
  no_na_garganta: 'engole em seco antes de falar',
  frio_na_barriga: 'recua meio passo sem perceber',
  calor_no_rosto: 'está com o rosto vermelho',
  maos_tremulas: 'esconde as mãos, que tremem',
  musculos_tensos: 'está com os ombros duros e a boca fechada',
  respiracao_curta: 'respira pela boca, curto',
  peso_no_corpo: 'se apoia no que estiver perto',
  olhos_marejados: 'pisca mais do que precisa',
  arrepio: 'esfrega os braços',
  corpo_leve: 'está com os ombros soltos',
  dor: 'protege um lado do corpo',
  cansaco: 'está sem fôlego',
};

/** Observação atenta de si: descrição detalhada e neutra das sensações e dos pensamentos. */
export function observarDentro(estado: EstadoSessao, quem: string, pensamentos: readonly string[]) {
  const eu = personagem(estado, quem);
  const linhas = eu.sensacoes.map((s) => {
    const causa = s.causa ? `, ligado a: ${s.causa}` : ', sem nada em volta que explique';
    return `${maiuscula(NOMES_SENSACAO[s.nome])}, ${nomeIntensidade(s.intensidade)}${causa}.`;
  });
  if (pensamentos.length) linhas.push(`O que passa pela cabeça: ${pensamentos.join(' / ')}`);
  return linhas.join(' ') || 'O corpo está quieto. Nenhum pensamento insiste.';
}
