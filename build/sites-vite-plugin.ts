import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';

export function sites(): Plugin {
  let root = process.cwd();

  return {
    name: 'sites',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    async closeBundle() {
      const source = resolve(root, '.openai', 'hosting.json');
      const destination = resolve(root, 'dist', '.openai', 'hosting.json');
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(source, destination);
    },
  };
}
