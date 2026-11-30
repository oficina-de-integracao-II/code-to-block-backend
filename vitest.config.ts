import { defineConfig } from 'vitest/config';

/** Mínimo dos módulos que concentram regras de negócio e segurança. */
const MODULE_THRESHOLD = {
  statements: 70,
  branches: 70,
  functions: 70,
  lines: 70,
};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      /** Inclui arquivos que nenhum teste importa, que contam como 0%. */
      include: ['src/**/*.ts'],
      /** `main.ts` só inicializa a aplicação. */
      exclude: ['src/**/*.spec.ts', 'src/generated/**', 'src/main.ts'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportOnFailure: true,
      thresholds: {
        /** Piso do projeto inteiro, contra queda de cobertura. */
        statements: 90,
        branches: 90,
        functions: 90,
        lines: 90,
        'src/auth/**': MODULE_THRESHOLD,
        'src/functions/**': MODULE_THRESHOLD,
        'src/projects/**': MODULE_THRESHOLD,
      },
    },
  },
});
