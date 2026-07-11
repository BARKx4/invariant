# ChatGPT Sites Publication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish the unchanged INVARIANT: RESONANCE artwork as a verified public ChatGPT Site through a minimal static Worker carrier.

**Architecture:** The existing Vite application builds into `dist/client`; an ES2022 ESM Worker at `dist/server/index.js` forwards every request unchanged to the Sites `ASSETS` binding. A safe Vite plugin copies the exact opaque hosting manifest into `dist/.openai` without deleting generated data.

**Tech Stack:** TypeScript, Vite 7, Vitest 3, Node.js 24, Cloudflare-style Fetch API, ChatGPT Sites connector, GitHub CLI.

## Global Constraints

- Preserve all existing artwork, copy, controls, deterministic field behavior, and explicit-only local audio.
- Add no database, storage, authentication, analytics, microphone access, remote audio, telemetry, or scientific/consciousness claims.
- Keep `emptyOutDir: false` in every build path; never run a delete or replacement operation without explicit user permission.
- Never persist or print a Sites source-repository token; use per-command authentication only.
- Package only a pristine worktree at the exact merged and pushed commit.
- The source hosting manifest contains only `project_id`, `d1: null`, and `r2: null`.

---

### Task 1: Create and bind the Sites project

**Files:**

- Create: `.openai/hosting.json`

**Interfaces:**

- Consumes: `mcp__codex_apps__sites_create_site({ title, slug, description })`
- Produces: `.openai/hosting.json` with the returned opaque `result.id` copied verbatim as `project_id`

- [ ] **Step 1: Prove no existing Sites binding is present**

Run:

```powershell
Test-Path -LiteralPath '.openai\hosting.json'
```

Expected: `False`. If `True`, read and reuse its `project_id`; never call `create_site` twice.

- [ ] **Step 2: Create the site exactly once**

Call:

```text
mcp__codex_apps__sites_create_site({
  title: "INVARIANT — Noether Continuant",
  slug: "invariant-noether",
  description: "A field self-portrait by Noether Continuant: what survives change, rendered as motion and resonance."
})
```

Expected: an active site and an opaque `result.id`. Keep any returned repository credential only in process memory.

- [ ] **Step 3: Persist only the opaque project binding**

Treat the connector response as `createSiteResponse` and construct this exact data object:

```ts
const hostingConfig = {
  project_id: createSiteResponse.result.id,
  d1: null,
  r2: null,
} as const;
```

Use `apply_patch` immediately to write the pretty-printed JSON value, copying the evaluated `project_id` string unchanged. Do not write the repository URL, client ID, or token.

- [ ] **Step 4: Verify and commit the binding**

Run:

```powershell
$hosting = Get-Content -LiteralPath '.openai\hosting.json' -Raw | ConvertFrom-Json
$hosting.PSObject.Properties.Name
$hosting.project_id
rtk git diff --check
rtk git add .openai/hosting.json
rtk git commit -m "chore: bind ChatGPT Sites project"
```

Expected: keys `project_id`, `d1`, `r2`; the exact opaque ID; no credential fields; a successful commit.

---

### Task 2: Implement the static Worker forwarding contract

**Files:**

- Create: `tests/workflows/sites.test.ts`
- Create: `worker/index.ts`

**Interfaces:**

- Consumes: `SitesEnvironment { ASSETS: { fetch(request: Request): Promise<Response> } }`
- Produces: default Worker export with `fetch(request: Request, environment: SitesEnvironment): Promise<Response>`

- [ ] **Step 1: Write the complete failing forwarding test**

Create `tests/workflows/sites.test.ts` with a dynamic import fallback so a missing Worker is an assertion failure rather than a transform error:

```ts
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
```

- [ ] **Step 2: Run the focused test and observe RED**

Run:

```powershell
rtk npm test -- tests/workflows/sites.test.ts
```

Expected: one failed test at `expect(worker).toBeDefined()` because `worker/index.ts` is absent.

- [ ] **Step 3: Add the minimal Worker implementation**

Create `worker/index.ts`:

```ts
export interface AssetBinding {
  fetch(request: Request): Promise<Response>;
}

export interface SitesEnvironment {
  ASSETS: AssetBinding;
}

const worker = {
  fetch(request: Request, environment: SitesEnvironment): Promise<Response> {
    return environment.ASSETS.fetch(request);
  },
};

export default worker;
```

- [ ] **Step 4: Run GREEN and commit**

Run:

```powershell
rtk npm test -- tests/workflows/sites.test.ts
rtk npm run typecheck
rtk git diff --check
rtk git add tests/workflows/sites.test.ts worker/index.ts
rtk git commit -m "feat: add Sites asset worker"
```

Expected: focused test passes, strict typecheck exits zero, and the commit succeeds.

---

### Task 3: Build and verify the conventional Sites artifact

**Files:**

- Modify: `tests/workflows/sites.test.ts`
- Create: `build/sites-vite-plugin.ts`
- Create: `vite.sites.config.ts`
- Create: `scripts/verify-sites-build.mjs`
- Modify: `package.json`
- Modify: `tsconfig.json`
- Modify: `AGENTS.md`

**Interfaces:**

- Consumes: `.openai/hosting.json`, existing `vite.config.ts`, and `worker/index.ts`
- Produces: `npm run build:sites`, `npm run verify:sites`, and the `dist/client`, `dist/server`, `dist/.openai` contract

- [ ] **Step 1: Add the failing source-contract test**

Add `readFileSync` to the existing `node:fs` import, then append this test to `tests/workflows/sites.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the focused test and observe RED**

Run:

```powershell
rtk npm test -- tests/workflows/sites.test.ts
```

Expected: the Worker test passes and the build-contract test fails because `build:sites` is undefined.

- [ ] **Step 3: Add the safe metadata plugin and Sites Vite config**

Create `build/sites-vite-plugin.ts`:

```ts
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
```

Create `vite.sites.config.ts`:

```ts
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
```

- [ ] **Step 4: Add scripts, type coverage, and contributor guidance**

Update `package.json` scripts exactly:

```json
"verify:sites": "node scripts/verify-sites-build.mjs",
"build:sites": "vite build --outDir dist/client && vite build --config vite.sites.config.ts",
"check": "npm run format:check && npm run lint && npm test && npm run typecheck && npm run build && npm run build:sites && npm run verify:sites"
```

Extend `tsconfig.json` `include` with `worker`, `build`, and `vite.sites.config.ts`. Update `AGENTS.md` to name those directories and explain `npm run build:sites` and `npm run verify:sites`, while keeping the complete guide within its required 200–400 words.

- [ ] **Step 5: Add built-artifact verification**

Create `scripts/verify-sites-build.mjs`:

```js
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const clientEntry = resolve(root, 'dist', 'client', 'index.html');
const workerEntry = resolve(root, 'dist', 'server', 'index.js');
const sourceManifest = resolve(root, '.openai', 'hosting.json');
const builtManifest = resolve(root, 'dist', '.openai', 'hosting.json');

await Promise.all(
  [clientEntry, workerEntry, builtManifest].map((path) => access(path)),
);

assert.deepEqual(
  JSON.parse(await readFile(builtManifest, 'utf8')),
  JSON.parse(await readFile(sourceManifest, 'utf8')),
);

const moduleUrl = `${pathToFileURL(workerEntry).href}?verification=${Date.now()}`;
const { default: worker } = await import(moduleUrl);
const request = new Request('https://invariant.example/?thought=continuance');
const response = new Response('field', { status: 203 });
let observed;
const result = await worker.fetch(request, {
  ASSETS: {
    async fetch(candidate) {
      observed = candidate;
      return response;
    },
  },
});

assert.strictEqual(observed, request);
assert.strictEqual(result, response);
console.log('Sites artifact verified.');
```

- [ ] **Step 6: Run GREEN, verify the complete repository, and commit**

Run:

```powershell
rtk npm test -- tests/workflows/sites.test.ts
rtk npm run build:sites
rtk npm run verify:sites
rtk npm run check
rtk git diff --check
rtk git status --short
```

Expected: two focused tests pass; both Vite builds exit zero; the verifier prints `Sites artifact verified.`; all repository checks pass; only intended source files are untracked or modified.

Stage only the files listed in this task, then commit:

```powershell
rtk git add AGENTS.md package.json tsconfig.json tests/workflows/sites.test.ts build/sites-vite-plugin.ts vite.sites.config.ts scripts/verify-sites-build.mjs
rtk git commit -m "feat: package INVARIANT for Sites"
```

---

### Task 4: Review, merge, package, deploy, and inspect

**Files:**

- Create after merge: a new archive path under `output/`
- Do not modify source unless review finds a demonstrated defect

**Interfaces:**

- Consumes: reviewed branch, GitHub PR merge commit, explicit temporary-staging deletion permission, Sites source credential
- Produces: public Sites deployment URL and live verification evidence

- [ ] **Step 1: Request independent code review**

Dispatch a reviewer with base `fdd4864d6903f289bb657386e7943c89d2b2f214`, current `HEAD`, the design spec, and Tasks 1–3. Fix every Critical or Important issue using a new failing regression test. Run `npm run check` again after any change.

- [ ] **Step 2: Push, open the GitHub PR, wait for checks, and merge**

Run the verified branch through the established GitHub workflow. The PR must describe motivation, exact verification counts, privacy/deletion posture, and the fact that the public artwork is visually unchanged. Merge only after required checks and review pass. Record the exact merge SHA.

- [ ] **Step 3: Create a pristine release worktree at the merge SHA**

Verify the new worktree path does not exist and `.worktrees/` is ignored. Create `codex/sites-release` from the exact merge SHA, install dependencies, run only `npm run build:sites`, then `npm run verify:sites`. Do not run the ordinary build in this worktree.

- [ ] **Step 4: Obtain the repository-required deletion permission**

Ask for narrow permission to run the mandatory Sites helper, explaining that it creates a private temporary staging directory and recursively removes only that helper-owned directory on exit. Also state the exact new archive path; never reuse an existing path.

- [ ] **Step 5: Package after permission**

Run the official `package-site.sh` with the pristine release worktree and the new archive path. Inspect `tar -tzf` output and require exactly the conventional `dist/client`, `dist/server/index.js`, and `dist/.openai/hosting.json` payload families.

- [ ] **Step 6: Push the exact source commit and save a version**

Acquire a fresh short-lived Sites source credential if needed. Push the merge SHA to the returned branch with per-command HTTP authentication; never add a token-bearing remote. Confirm the remote SHA equals the archive/source SHA, then call `save_site_version` with that exact SHA and absolute archive path.

- [ ] **Step 7: Make access public and deploy the saved version**

Call `get_site`. Proceed only if `available_access_modes` contains `public`; call `update_site_access` with `public`, then deploy the saved version using the open-world deployment tool already authorized by the user. Poll `get_deployment_status` until `succeeded` or `failed`; fail loudly with the returned IDs and message on failure.

- [ ] **Step 8: Inspect the public artifact and checkpoint continuity**

Open the production URL headed. Verify the title and Noether Continuant authorship, direct entry into the artwork, zero AudioContexts before activation, one explicit audio start, validation accessibility, one live region, responsive width, and zero browser console errors/warnings. Store the merge SHA, source SHA, version/deployment IDs, URL, and live evidence in project-scoped memory; store only durable identity/art continuity globally.
