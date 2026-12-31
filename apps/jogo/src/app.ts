import {
  Novela,
  soqueteDaPagina,
  VozDoNavegador,
  VozSilenciosa,
  type EstadoNovela,
  type ServicoDeVoz,
} from '@inspire/cliente';
import { useStore } from 'zustand';
import { Palco } from './cena/palco.ts';
import { usarPreferencias, type Preferencias } from './preferencias.ts';
import { SEM_SOM } from './cena/sonoplastia.ts';
import { SomDoNavegador } from './som/som-do-navegador.ts';
import { tela, type EstadoDaTela } from './tela.ts';

/** Os testes de tela não têm vozes nem placa de vídeo: `?voz=simulada&pressa=20&qualidade=baixa`. */
const parametros = new URLSearchParams(location.search);
const simulada = parametros.get('voz') === 'simulada';
const pressa = simulada ? Number(parametros.get('pressa') ?? 1) : 1;

function criarVoz(): ServicoDeVoz {
  if (!simulada) return new VozDoNavegador();
  const voz = new VozSilenciosa();
  voz.aceleracao = pressa;
  return voz;
}

export const voz = criarVoz();
const inicial = usarPreferencias.getState();
if (parametros.get('qualidade') === 'baixa') inicial.mudar({ qualidade: 'baixa' });

const som = simulada ? null : new SomDoNavegador();
export const palco = new Palco({
  voz,
  som: som ?? SEM_SOM,
  qualidade: usarPreferencias.getState().qualidade,
  pressa,
});
/** Chame dentro de um clique: é ele que libera o áudio do navegador. */
export const ligarSom = (): void =>
  void som?.ligar().catch((e: unknown) => console.warn('Sem som nesta sessão:', e));
export const novela: Novela = new Novela({
  papel: 'jogo',
  encenador: palco,
  soquete: soqueteDaPagina,
});

export const usarNovela = <T>(ler: (s: EstadoNovela) => T): T => useStore(novela.estado, ler);
export const usarTela = <T>(ler: (s: EstadoDaTela) => T): T => useStore(tela, ler);

function aplicar(p: Preferencias): void {
  voz.velocidade = p.velocidade;
  voz.volume = p.volume_voz;
  if (voz.ligada && !p.vozes) voz.calar();
  voz.ligada = p.vozes;
  palco.configurar({ qualidade: p.qualidade, reduzido: p.reduzido });
  som?.volume({ ambiente: p.volume_ambiente, trilha: p.volume_trilha });
}
aplicar(usarPreferencias.getState());
usarPreferencias.subscribe(aplicar);

novela.estado.subscribe((agora, antes) => {
  if (
    agora.cenario &&
    (agora.sessao?.id !== antes.sessao?.id || (agora.revendo && !antes.revendo))
  ) {
    palco.montar(agora.cenario);
    // Voltar a uma sessão começada mostra onde ela parou, em vez de uma tela escura.
    if (!agora.revendo && agora.ultima && agora.ultima.numero <= agora.exibida)
      palco.retomar(agora.ultima);
  }
  if (agora.sessao && !antes.sessao) palco.iniciar();
  if (!agora.sessao && antes.sessao) palco.parar();
  if (agora.esperando && !antes.esperando) palco.respirar();
  if (agora.sessao) som?.recolher(agora.modo === 'parado' && !agora.desfecho ? 'pausa' : 'nada');
});
