import { carregarMapas, MapaInvalido } from '../src/mapa/carregar.ts';

try {
  for (const { mapa } of (await carregarMapas()).values()) {
    const ticks = `${mapa.cenas.length} cenas, ${mapa.finais.length} finais`;
    console.log(`Mapa ${mapa.id} ${mapa.versao} válido: ${ticks}, ${mapa.objetos.length} objetos.`);
  }
} catch (erro) {
  if (!(erro instanceof MapaInvalido)) throw erro;
  console.error(erro.message);
  process.exitCode = 1;
}
