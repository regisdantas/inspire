import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/migracoes/',
      '**/esquemas/',
      'arte/',
      'test-results/',
      'playwright-report/',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // Regra 9: sorteio só com a semente da sessão. O motor também não toca rede, banco nem relógio.
    files: ['apps/servidor/src/motor/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use o sorteio com semente.' },
        { object: 'Date', property: 'now', message: 'O motor não conhece o relógio real.' },
        { object: 'crypto', property: 'randomUUID', message: 'Use o uuid derivado da semente.' },
      ],
      'no-restricted-globals': ['error', 'fetch', 'process'],
      'no-restricted-imports': [
        'error',
        { patterns: ['node:*', '**/banco/**', '**/ia/**', '**/rede/**', '**/agentes/**'] },
      ],
    },
  },
);
