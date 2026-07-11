import { existsSync } from 'node:fs';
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
});
