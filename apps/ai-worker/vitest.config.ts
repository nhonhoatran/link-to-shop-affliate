import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const source = (p: string) => resolve(__dirname, '../../packages', p);

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@under30ss\/shared$/, replacement: source('shared/src/index.ts') },
      { find: /^@under30ss\/codex-runner$/, replacement: source('codex-runner/src/index.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
