import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** Real PostgreSQL (the test branch). Files run one at a time because they share one database. */
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.int-spec.ts'],
    setupFiles: ['./test/integration-setup.ts'],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});