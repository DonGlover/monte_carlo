import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    include: [
      'tests/audit-deterministic.test.ts',
      'tests/phase3-formulas.test.ts',
      'tests/phase4-historical.test.ts',
    ],
    alias: {
      electron: path.resolve(__dirname, 'tests/__mocks__/electron.ts'),
    },
    reporters: ['default', 'junit', 'json'],
    outputFile: {
      junit: path.resolve(__dirname, 'reports/audit/junit.xml'),
      json: path.resolve(__dirname, 'reports/audit/results.json'),
    },
  },
  resolve: {
    alias: {
      '@main': path.resolve(__dirname, 'src/main'),
      '@renderer': path.resolve(__dirname, 'src/renderer'),
    },
  },
});
