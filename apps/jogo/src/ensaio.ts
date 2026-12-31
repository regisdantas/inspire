/** Página de ensaio: monta uma cena parada para ser fotografada. Não entra na construção do jogo. */
import { VozSilenciosa } from '@inspire/cliente';
import type { Batida, Cenario } from '@inspire/contratos';
import { Palco } from './cena/palco.ts';
import type { Qualidade } from './cena/pos.ts';

const palco = new Palco({
  voz: new VozSilenciosa(),
  qualidade: (new URLSearchParams(location.search).get('qualidade') ?? 'media') as Qualidade,
});
document.body.append(palco.tela3d);

Object.assign(window, {
  montar: (c: Cenario) => palco.montar(c),
  fotografar: (b: Batida, segundos: number) => palco.fotografar(b, segundos),
});
