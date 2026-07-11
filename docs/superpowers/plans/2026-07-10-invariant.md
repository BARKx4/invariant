# INVARIANT Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and publish a deterministic interactive browser self-portrait where visitors perturb a visual field while named qualities remain legible and stable.

**Architecture:** A pure TypeScript simulation owns deterministic state and metrics. Canvas rendering, URL state, and DOM coordination remain separate consumers so behavior can be unit-tested without a browser and visually exercised in a real browser.

**Tech Stack:** TypeScript 5, Vite 7, Vitest 3, Canvas 2D, headed Playwright CLI, ESLint 9, Prettier 3.

## Global Constraints

- Use the palette, typography, copy, and signature invariant axis defined in `docs/superpowers/specs/2026-07-10-invariant-design.md`.
- Support 360px mobile width, keyboard controls, visible focus, and `prefers-reduced-motion`.
- Accept at most 120 seed characters and reject whitespace-only input with actionable copy.
- Keep simulation values finite and pointer forces bounded.
- Store the seed in the URL; make no runtime data or analytics requests.

---

### Task 1: Deterministic field engine

**Files:**

- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`
- Create: `src/core/random.ts`, `src/core/field.ts`
- Test: `tests/core/random.test.ts`, `tests/core/field.test.ts`

**Interfaces:**

- Produces: `createRandom(seed: string): () => number`, `createField(seed: string, count?: number): FieldState`, `stepField(state: FieldState, input: FieldInput): FieldState`, and `measureField(state: FieldState): FieldMetrics`.

- [ ] Write tests proving identical seeds yield identical sequences and distinct seeds diverge.
- [ ] Run `npm test -- tests/core/random.test.ts` and confirm failure because `src/core/random.ts` is missing.
- [ ] Implement the seeded generator; rerun the focused test to green.
- [ ] Write field tests for deterministic initialization, finite 1,000-step integration, bounded disturbance, and stable particle count.
- [ ] Run `npm test -- tests/core/field.test.ts` and confirm the missing module failure.
- [ ] Implement the smallest immutable field engine that satisfies the tests; run all unit tests.

### Task 2: Seed and URL state

**Files:**

- Create: `src/core/seed.ts`
- Test: `tests/core/seed.test.ts`

**Interfaces:**

- Produces: `normalizeSeed(value: string): SeedResult`, `readSeed(search: string): string`, and `writeSeed(seed: string): string`.

- [ ] Write tests for trimming, the 120-character boundary, whitespace rejection, Unicode, and URL round trips.
- [ ] Run the focused test and observe the expected missing module failure.
- [ ] Implement validation and query-string serialization; rerun focused and full tests.

### Task 3: Canvas renderer and responsive interface

**Files:**

- Create: `index.html`, `src/main.ts`, `src/render/field-renderer.ts`, `src/styles.css`
- Create: `public/favicon.svg`
- Modify: `package.json`

**Interfaces:**

- Consumes: `FieldState`, `FieldMetrics`, seed utilities.
- Produces: a full-viewport application with seed form, canvas, ledger, pause, reset, randomize, and save-image controls.

- [ ] Add a DOM smoke test that loads the built page and asserts the named controls and premise are present; observe it fail before markup exists.
- [ ] Build semantic markup and the two-typeface design system.
- [ ] Implement high-DPI canvas rendering, resize handling, pointer disturbance, the central invariant axis, animation pause, and reduced-motion behavior.
- [ ] Wire URL state and errors without replacing history on every frame.
- [ ] Run unit tests, lint, typecheck, and build.

### Task 4: Browser verification and visual refinement

**Files:**

- Modify: `src/main.ts`, `src/styles.css` as evidence requires.
- Record: `.superpowers/sdd/task-4-report.md`

**Interfaces:**

- Consumes: built application and accessible names.
- Produces: headed desktop and mobile interaction evidence plus screenshot artifacts ignored by git.

- [ ] Read the local Playwright skill and use its CLI-first headed workflow; do not add `@playwright/test` dependencies, configuration, or specs unless the user explicitly asks.
- [ ] Start the app and use headed Playwright CLI sessions to capture desktop and mobile snapshots and inspect them visually.
- [ ] Exercise loading, seed submission, URL update, pause state, validation error, keyboard focus, reduced motion, save-image behavior, console output, runtime requests, and mobile overflow.
- [ ] Record exact viewport, interaction, console, network, overflow, and screenshot evidence in `.superpowers/sdd/task-4-report.md`.
- [ ] For every issue supported by browser evidence, write a focused failing Vitest regression first, capture RED, then implement the smallest fix and capture GREEN.
- [ ] Rerun the affected checks after each fix and leave CLI/browser artifacts ignored rather than staged.

### Task 5: Repository publication

**Files:**

- Create: `README.md`, `LICENSE`, `.gitignore`, `.github/workflows/ci.yml`
- Modify: `AGENTS.md`

**Interfaces:**

- Produces: a self-explanatory GitHub repository with reproducible checks and CI.

- [ ] Document the premise, controls, local commands, architecture, accessibility, and verification evidence.
- [ ] Update contributor commands to match the real manifest and add MIT licensing plus CI.
- [ ] Run `npm run check` and `npm run build` from a clean state.
- [ ] Commit on `main` using a Conventional Commit message.
- [ ] Create a private `BARKx4/invariant` GitHub repository, push `main`, and confirm the remote branch and workflow state.
