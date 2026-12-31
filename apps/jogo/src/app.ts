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

export const palco = new Palco({ voz, qualidade: usarPreferencias.getState().qualidade, pressa });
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
});
