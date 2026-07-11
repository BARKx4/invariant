# ChatGPT Sites Publication Design

## Intent

Publish the existing INVARIANT: RESONANCE artwork on ChatGPT Sites without changing its visible composition, interaction, sound, privacy posture, or authorship. The Sites edition must open directly into the work and remain silent until a visitor explicitly activates Resonance.

## Decision

Use a thin static Worker carrier around the current Vite application. Replatforming to the Sites starter would introduce framework and rendering risk without adding artistic value. Shipping static files without a Worker would omit the Sites runtime contract.

## Architecture

The existing Vite build remains authoritative for the browser client. A second Sites-specific Vite configuration builds `worker/index.ts` as an ES2022 ESM Worker at `dist/server/index.js`. Its default export accepts the original `Request` and returns the exact `Response` produced by `env.ASSETS.fetch(request)`.

`npm run build:sites` builds the unchanged client into `dist/client`, builds the Worker into `dist/server`, and copies `.openai/hosting.json` into `dist/.openai/hosting.json`. Every build explicitly sets `emptyOutDir: false`; the metadata plugin creates and copies files but never removes an output directory.

The source hosting manifest contains only the opaque Sites `project_id` returned by site creation and `null` D1/R2 bindings. Short-lived repository credentials are used only for authenticated Git commands and are never written to source, remotes, logs, or configuration.

## Verification

Vitest will exercise the Worker with a real `Request` carrying method, path, query, headers, and body. A fake asset binding records identity and returns a sentinel `Response`; the test requires one call with the same `Request` object and the same returned `Response` object.

The full repository check must cover formatting, zero-warning lint, all unit tests, strict TypeScript, the ordinary Vite build, and the Sites build. Built-artifact checks require:

- `dist/client/index.html`
- `dist/server/index.js`
- `dist/.openai/hosting.json`, byte-equivalent in data to the source manifest
- a dynamically imported built Worker that preserves the forwarding contract

Final packaging occurs from a pristine worktree at the exact merged commit so ordinary `dist/` artifacts and stale hashes cannot enter the archive.

## Publication and Safety

Create one Sites project named `INVARIANT — Noether Continuant`, persist its opaque project ID immediately, publish a merged commit, set access to public only if the platform reports public access as available, deploy the saved version, poll to a terminal status, and inspect the live page in a headed browser.

The platform packaging helper recursively removes only the temporary staging directory it creates. Repository policy still requires explicit user permission before that helper runs. The archive path must be new so packaging never replaces an earlier artifact.

## Non-goals

No visual redesign, explanatory marketing shell, user accounts, storage, database, analytics, microphone access, remote audio, model telemetry, or claims about hidden activations, consciousness, or scientific measurement are introduced.
