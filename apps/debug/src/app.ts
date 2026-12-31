import { Novela, soqueteDaPagina, VozSilenciosa } from '@inspire/cliente';
import { useStore } from 'zustand';
import type { EstadoNovela } from '@inspire/cliente';
import { Narrador } from './narrador.ts';
import { usarPreferencias } from './preferencias.ts';

/** Os testes de tela não têm vozes: `?voz=simulada&pressa=20` troca por uma espera curta. */
function vozDeTeste() {
  const p = new URLSearchParams(location.search);
  if (p.get('voz') !== 'simulada') return undefined;
  const voz = new VozSilenciosa();
  voz.aceleracao = Number(p.get('pressa') ?? 1);
  return voz;
}

export const narrador: Narrador = new Narrador(() => novela.estado.getState(), vozDeTeste());
export const novela: Novela = new Novela({
  papel: 'debug',
  encenador: narrador,
  soquete: soqueteDaPagina,
});

export const usarNovela = <T>(ler: (s: EstadoNovela) => T): T => useStore(novela.estado, ler);

// A voz segue as preferências, e o console mostra de uma vez o que já foi exibido.
usarPreferencias.subscribe((p) => {
  narrador.voz.velocidade = p.velocidade;
  if (narrador.voz.ligada && !p.voz) narrador.voz.calar();
  narrador.voz.ligada = p.voz;
});
const inicial = usarPreferencias.getState();
narrador.voz.velocidade = inicial.velocidade;
narrador.voz.ligada = inicial.voz;
novela.estado.subscribe((agora, antes) => {
  if (agora.sessao?.id !== antes.sessao?.id || agora.revendo !== antes.revendo) {
    usarPreferencias
      .getState()
      .mudar({ cursor: { tick: agora.exibida, ordem: Infinity }, lendo: null });
  }
});
