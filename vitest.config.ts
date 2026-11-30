import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      thresholds: {
        'src/auth/**': {
          statements: 70,
          branches: 70,
          functions: 70,
          lines: 70,
        },
        'src/functions/**': {
          statements: 70,
          branches: 70,
          functions: 70,
          lines: 70,
        },
        'src/projects/**': {
          statements: 70,
          branches: 70,
          functions: 70,
          lines: 70,
        },
      },
    },
  },
});
