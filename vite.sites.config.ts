import { defineConfig } from 'vite';

import { sites } from './build/sites-vite-plugin';

export default defineConfig({
  plugins: [sites()],
  build: {
    ssr: 'worker/index.ts',
    outDir: 'dist/server',
    target: 'es2022',
    copyPublicDir: false,
    emptyOutDir: false,
    rollupOptions: {
      output: {
        format: 'es',
        entryFileNames: 'index.js',
      },
    },
  },
});
