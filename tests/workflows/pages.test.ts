import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const workflow = readFileSync(
  resolve(process.cwd(), '.github', 'workflows', 'pages.yml'),
  'utf8',
).replaceAll('\r\n', '\n');
const eslintConfig = readFileSync(
  resolve(process.cwd(), 'eslint.config.js'),
  'utf8',
);

describe('Pages workflow', () => {
  it('pins the current official Pages action majors', () => {
    expect(workflow.match(/actions\/configure-pages@v\d+/g)).toEqual([
      'actions/configure-pages@v6',
    ]);
    expect(workflow.match(/actions\/upload-pages-artifact@v\d+/g)).toEqual([
      'actions/upload-pages-artifact@v5',
    ]);
    expect(workflow.match(/actions\/deploy-pages@v\d+/g)).toEqual([
      'actions/deploy-pages@v5',
    ]);
  });

  it('checks before building and uploads only the isolated Pages artifact', () => {
    const checkIndex = workflow.indexOf('run: npm run check');
    const buildCommand =
      'run: npm run build -- --base=/invariant/ --outDir=pages-dist';
    const buildIndex = workflow.indexOf(buildCommand);

    expect(checkIndex).toBeGreaterThan(-1);
    expect(buildIndex).toBeGreaterThan(checkIndex);
    expect(workflow).toContain(buildCommand);
    expect(workflow).toMatch(
      /uses: actions\/upload-pages-artifact@v5\n\s+with:\n\s+path: \.\/pages-dist/,
    );
  });

  it('keeps the isolated generated bundle out of source linting', () => {
    expect(eslintConfig).toMatch(/ignores: \[[^\]]*['"]pages-dist['"]/);
  });

  it('preserves build/deploy dependency, permissions, and environment wiring', () => {
    expect(workflow).toMatch(/permissions:\n\s+contents: read/);
    expect(workflow).toMatch(/deploy:\n\s+needs: build/);
    expect(workflow).toMatch(
      /deploy:[\s\S]*?permissions:\n\s+pages: write\n\s+id-token: write/,
    );
    expect(workflow).toMatch(
      /environment:\n\s+name: github-pages\n\s+url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/,
    );
    expect(workflow).toMatch(
      /- name: Deploy to GitHub Pages\n\s+id: deployment\n\s+uses: actions\/deploy-pages@v5/,
    );
  });
});
