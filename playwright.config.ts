import { defineConfig, devices } from '@playwright/test';

// Portas próprias: os testes não encostam no servidor nem no banco de verdade.
const SERVIDOR = 3190;
const DEBUG = 5181;
const JOGO = 5191;
const env = {
  PORTA_SERVIDOR: String(SERVIDOR),
  PORTA_DEBUG: String(DEBUG),
  PORTA_JOGO: String(JOGO),
};

/** Constrói em pasta própria e serve: não disputa com um `pnpm dev` aberto. */
const tela = (app: string) => {
  const pasta = '--outDir node_modules/.e2e --logLevel warn';
  return `pnpm --filter @inspire/${app} exec sh -c "vite build --emptyOutDir ${pasta} && exec vite preview ${pasta}"`;
};

export default defineConfig({
  outputDir: 'node_modules/.cache/e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1600, height: 900 },
    locale: 'pt-BR',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: 'pnpm --filter @inspire/servidor exec tsx testes/servidor-simulado.ts',
      url: `http://127.0.0.1:${SERVIDOR}/saude`,
      env,
    },
    { command: tela('debug'), url: `http://localhost:${DEBUG}`, env },
  ],
  projects: [
    {
      name: 'debug',
      testDir: 'apps/debug/e2e',
      use: { baseURL: `http://localhost:${DEBUG}` },
    },
  ],
});
