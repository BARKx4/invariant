import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        field: 'src/core/field.ts',
        random: 'src/core/random.ts',
      },
      fileName: (_format, entryName) => `${entryName}.js`,
      formats: ['es'],
    },
  },
});
