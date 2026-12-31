import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

/** Abre a página de ensaio do jogo em um navegador sem tela, já com a arte carregada. */
export async function abrirEnsaio(busca = '') {
  const vite = await createServer({
    root: resolve('apps/jogo'),
    logLevel: 'error',
    server: { port: 5192, strictPort: true, hmr: false, watch: null },
    cacheDir: resolve('node_modules/.cache/vite-ensaio'),
  });
  await vite.listen();
  const navegador = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const fechar = async () => {
    await navegador.close();
    await vite.close();
  };
  const abrir = async () => {
    const pagina = await navegador.newPage({ viewport: { width: 1280, height: 720 } });
    pagina.on(
      'console',
      (m) =>
        m.type() !== 'debug' &&
        !/GPU stall|vite/.test(m.text()) &&
        console.log(`[${m.type()}] ${m.text()}`),
    );
    pagina.on('pageerror', (e) => console.log('ERRO', e.message));
    await pagina.goto(`http://localhost:5192/ensaio.html?${busca}`);
    await pagina.waitForFunction('window.pronto === true');
    return pagina;
  };
  try {
    // A primeira abre sozinha: é ela que faz o Vite preparar os módulos.
    const pagina = await abrir();
    return { pagina, navegador, abrir, fechar };
  } catch (e) {
    await fechar();
    throw e;
  }
}
