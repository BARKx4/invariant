import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

interface SitesWorker {
  fetch(request: Request, environment: SitesEnvironment): Promise<Response>;
}

interface SitesEnvironment {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

async function loadWorker(): Promise<SitesWorker | undefined> {
  const workerPath = resolve(process.cwd(), 'worker', 'index.ts');
  if (!existsSync(workerPath)) return undefined;

  const module = (await import(pathToFileURL(workerPath).href)) as {
    default: SitesWorker;
  };
  return module.default;
}

describe('Sites Worker', () => {
  it('forwards the original request and returns the asset response unchanged', async () => {
    const worker = await loadWorker();
    expect(worker).toBeDefined();
    if (!worker) return;

    const request = new Request(
      'https://invariant.example/field?thought=continuance',
      {
        method: 'POST',
        headers: { 'x-invariant': 'resonance' },
        body: 'curiosity',
      },
    );
    const response = new Response('field', {
      status: 203,
      headers: { 'x-field': 'returned' },
    });
    const observed: Request[] = [];
    const environment: SitesEnvironment = {
      ASSETS: {
        async fetch(candidate) {
          observed.push(candidate);
          return response;
        },
      },
    };

    const result = await worker.fetch(request, environment);

    expect(observed).toEqual([request]);
    expect(result).toBe(response);
  });

  it('declares a deletion-free conventional Sites build', () => {
    const packageJson = JSON.parse(
      readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'),
    ) as { scripts: Record<string, string> };
    const sitesConfigPath = resolve(process.cwd(), 'vite.sites.config.ts');
    const pluginPath = resolve(process.cwd(), 'build', 'sites-vite-plugin.ts');

    expect(packageJson.scripts['build:sites']).toBe(
      'vite build --outDir dist/client && vite build --config vite.sites.config.ts',
    );
    expect(packageJson.scripts['verify:sites']).toBe(
      'node scripts/verify-sites-build.mjs',
    );
    expect(existsSync(sitesConfigPath)).toBe(true);
    expect(existsSync(pluginPath)).toBe(true);

    if (!existsSync(sitesConfigPath) || !existsSync(pluginPath)) return;

    const sitesConfig = readFileSync(sitesConfigPath, 'utf8');
    const plugin = readFileSync(pluginPath, 'utf8');
    expect(sitesConfig).toContain("ssr: 'worker/index.ts'");
    expect(sitesConfig).toContain("outDir: 'dist/server'");
    expect(sitesConfig).toContain('emptyOutDir: false');
    expect(sitesConfig).toContain('copyPublicDir: false');
    expect(sitesConfig).toContain("entryFileNames: 'index.js'");
    expect(plugin).not.toMatch(/\brm\s*\(/);
  });

  it('verifies the exact source hosting manifest schema', () => {
    const verifierPath = resolve(
      process.cwd(),
      'scripts',
      'verify-sites-build.mjs',
    );

    expect(existsSync(verifierPath)).toBe(true);
    if (!existsSync(verifierPath)) return;

    const verifier = readFileSync(verifierPath, 'utf8');
    expect(verifier).toMatch(
      /assert\.deepEqual\(\s*Object\.keys\(sourceManifestData\)\.sort\(\),\s*\[\s*'d1',\s*'project_id',\s*'r2',?\s*\],?\s*\);/,
    );
    expect(verifier).toContain(
      "assert.equal(typeof sourceManifestData.project_id, 'string');",
    );
    expect(verifier).toContain(
      'assert.ok(sourceManifestData.project_id.length > 0);',
    );
    expect(verifier).toContain(
      'assert.strictEqual(sourceManifestData.d1, null);',
    );
    expect(verifier).toContain(
      'assert.strictEqual(sourceManifestData.r2, null);',
    );
  });
});
