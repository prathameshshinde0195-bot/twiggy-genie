import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        strict: true,
        esModuleInterop: true,
      },
    },
  },
  resolve: {
    alias: {
      '@twiggy/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@twiggy/validation': path.resolve(__dirname, 'packages/validation/src/index.ts'),
      '@twiggy/database': path.resolve(__dirname, 'packages/database/src/index.ts'),
      '@twiggy/mcp-server': path.resolve(__dirname, 'packages/mcp-server/src/index.ts'),
      '@twiggy/agent': path.resolve(__dirname, 'packages/agent/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
