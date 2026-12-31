import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'pacotes/contratos',
      'pacotes/cliente',
      'apps/servidor',
      'apps/debug',
      'apps/jogo',
    ].map((raiz) => ({
      root: raiz,
      test: {
        name: raiz.split('/')[1]!,
        include: ['testes/**/*.test.{ts,tsx}'],
        // Subir o PostgreSQL embutido leva alguns segundos com a máquina ocupada.
        hookTimeout: 30_000,
        testTimeout: 20_000,
      },
    })),
    passWithNoTests: true,
  },
});
