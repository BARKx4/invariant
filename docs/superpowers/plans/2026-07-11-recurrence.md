# RECURRENCE Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Every behavior change follows RED → GREEN → focused verification before its commit.

**Goal:** Add a deterministic visual movement in which the same seeded field cycles through Orbit, Lattice, and Braid while stable cross-invariant relations remain legible through each transition.

**Architecture:** Keep field simulation and pointer physics unchanged. Add a pure recurrence model and pure substrate projection layer, then pass a narrow optional substrate frame into the stateless Canvas renderer. The browser controller owns law selection, the 1,400 ms transition snapshot, accessible control state, and restoration to Orbit.

**Tech Stack:** TypeScript 5, Canvas 2D, Vite 7, Vitest 3, ESLint 9, Prettier 3, headed Playwright CLI verification, GitHub Pages, and ChatGPT Sites.

## Global Constraints

- The exact law tuple is `['orbit', 'lattice', 'braid']`; initial, reset, reseed, and `popstate` state is Orbit.
- Steady Orbit must use the current renderer sequence unchanged. Simulation coordinates, random consumption, URL state, sound, and field metrics remain unchanged.
- A normal transition lasts exactly `1_400` ms. Reduced motion and paused motion snap immediately. Ignore reactivation during a transition.
- Stable relations use an isolated salted random stream and remain structurally equal while `stepField()` evolves particles.
- Add no dependency, storage, cookie, analytics, telemetry, runtime application request, WebGL, framebuffer history, `shadowBlur`, or quadratic relation search.
- Preserve exactly one live region. The law action uses a native button with guarded `aria-disabled`, not `aria-pressed` or native `disabled`.
- Keep sound silent by default and independent of substrate selection.
- Never delete files, generated evidence, branches, or worktrees without explicit user approval. Do not overwrite the existing v2 screenshots; add RECURRENCE filenames.
- Keep `AGENTS.md` between 200 and 400 words.

## File Map

- Create `src/core/recurrence.ts` and `tests/core/recurrence.test.ts`.
- Create `src/render/substrate-laws.ts` and `tests/render/substrate-laws.test.ts`.
- Modify `src/render/field-renderer.ts` and `tests/render/field-renderer.test.ts`.
- Modify `src/core/shortcuts.ts`, `tests/core/shortcuts.test.ts`, `src/main.ts`, `index.html`, `src/styles.css`, and `tests/app/markup.test.ts`.
- Modify `README.md` and `AGENTS.md`.
- Add `docs/images/invariant-recurrence-desktop.png` and `docs/images/invariant-recurrence-mobile.png` only after headed visual inspection.

---

### Task 1: Define Recurrence and Stable Relations

**Files:**

- Create: `src/core/recurrence.ts`
- Create: `tests/core/recurrence.test.ts`

**Interfaces:**

```ts
export const SUBSTRATE_LAWS = ['orbit', 'lattice', 'braid'] as const;
export const SUBSTRATE_TRANSITION_MS = 1_400;
export type SubstrateLaw = (typeof SUBSTRATE_LAWS)[number];

export interface FieldRelation {
  readonly sourceId: number;
  readonly targetId: number;
}

export interface SubstrateTransition {
  readonly from: SubstrateLaw;
  readonly to: SubstrateLaw;
  readonly progress: number;
}

export function nextSubstrateLaw(law: SubstrateLaw): SubstrateLaw;
export function measureSubstrateTransition(
  startedAt: number,
  now: number,
): number;
export function createFieldRelations(
  state: Pick<FieldState, 'seed' | 'particles'>,
): readonly FieldRelation[];
```

- [ ] **Step 1: Write the failing recurrence contract**

Assert the tuple contains exactly three laws in exact order and wraps. Assert progress is `0`, `0.5`, and `1` at `0`, `700`, and `1,400 ms`; finite negative time clamps to zero, finite excess clamps to one, and either non-finite timestamp returns zero.

For `createField('recurrence fixture')`, assert repeated relation generation is structurally equal, another seed changes it, the canonical graph has ten unique edges and ten unique nodes, all five invariants are represented, every edge is cross-invariant, and no edge is self-referential. Step the field repeatedly and assert the graph remains equal. Cover counts `0`, `1`, `2`, and a partial group set.

- [ ] **Step 2: Run RED**

Run: `npm test -- tests/core/recurrence.test.ts`

Expected: FAIL because `src/core/recurrence.ts` is absent.

- [ ] **Step 3: Implement the exact deterministic model**

Use `createRandom(JSON.stringify(['recurrence-relations-v1', state.seed]))`. Group valid particle IDs by invariant `0..4`; Fisher–Yates shuffle every group with the isolated stream. Select indices `0` and `1` in two rounds, interleaving groups in numeric order. Fewer than two selected IDs returns no edge; two returns one edge; otherwise connect adjacent IDs and close the ring. Do not mutate particles or consume field RNG state.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- tests/core/recurrence.test.ts tests/core && npm run typecheck`

Commit: `feat: define recurring substrate laws`

---

### Task 2: Project Lattice and Braid Forms

**Files:**

- Create: `src/render/substrate-laws.ts`
- Create: `tests/render/substrate-laws.test.ts`

**Interfaces:**

```ts
export interface SubstratePoint {
  readonly x: number;
  readonly y: number;
}

export interface SubstrateSample {
  readonly point: SubstratePoint;
  readonly particle: FieldParticle;
  readonly mirror: 1 | -1;
  readonly particleCount: number;
}

export function projectSubstrateSample(
  law: SubstrateLaw,
  sample: SubstrateSample,
): SubstratePoint;

export function interpolateSubstrateSample(
  sample: SubstrateSample,
  transition: SubstrateTransition,
): SubstratePoint;
```

- [ ] **Step 1: Write projection tests first**

Assert Orbit returns a finite input point exactly. Assert canonical Lattice ranks `0`, `15`, `144`, and `159` produce `(-0.195, -0.780)`, `(0.780, 0.195)`, `(-0.780, -0.195)`, and `(0.195, 0.780)` before residual and mirroring. Assert Braid uses the five exact baselines, stays within x `±0.935` and y `±0.88` for canonical particles, and produces equal output for `phase` and `phase + 2π`.

Cover both mirrors, trace-local residual clamping to length `0.08`, particle-center zero residual, the final `±1.25` coordinate clamp, non-finite inputs, single-particle counts, malformed IDs, and `particleCount` values of zero, negative, `NaN`, and infinity. Interpolation must equal source at progress `0`, target at `1`, use the smoothstep midpoint at `0.5`, and treat non-finite progress as zero.

- [ ] **Step 2: Run RED**

Run: `npm test -- tests/render/substrate-laws.test.ts`

Expected: FAIL because the projection module is absent.

- [ ] **Step 3: Implement exhaustive pure projection**

For every sample, normalize `particleCount` with `Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1`. For non-Orbit laws, compute local residual as `sample.point - { x: particle.x * mirror, y: particle.y }`, sanitize it, and vector-clamp it to `0.08`.

Lattice uses sixteen columns, `rows = ceil(count / 16)`, centered `u/v`, `maxExtent = ((columns - 1) + (rows - 1)) / 2`, and `spacing = maxExtent > 0 ? 0.78 / maxExtent : 0`. Reflect base x before adding residual.

Braid uses `rank = floor(id / 5)`, `bucketCount = ceil(count / 5)`, `s = 2 * rank / (bucketCount - 1) - 1` or zero, baseline `(invariant - 2) * 0.31`, and `theta = 2π * (0.75 * s) + phase`. Reflect base x before adding residual. Clamp new-law coordinates to `[-1.25, 1.25]`.

- [ ] **Step 4: Verify and commit**

Run: `npm test -- tests/render/substrate-laws.test.ts tests/render && npm run typecheck && npm run lint`

Commit: `feat: project lattice and braid forms`

---

### Task 3: Render the Shape That Returns

**Files:**

- Modify: `src/render/field-renderer.ts`
- Modify: `tests/render/field-renderer.test.ts`

**Renderer contract:**

```ts
export interface FieldSubstrateTransition extends SubstrateTransition {
  readonly sourceState: FieldState;
}

export interface FieldSubstrateFrame {
  readonly law: SubstrateLaw;
  readonly relations: readonly FieldRelation[];
  readonly transition?: FieldSubstrateTransition;
}

export interface FieldRenderOptions {
  readonly pointer?: FieldPoint;
  readonly pulse?: number;
  readonly substrate?: FieldSubstrateFrame;
}
```

- [ ] **Step 1: Add recording-context renderer tests**

Use a minimal fake canvas/context that records draw calls. Assert default rendering and explicit steady Orbit produce identical command sequences for a fixed field and viewport. Assert steady Lattice and Braid produce finite paths without Orbit’s guide sequence. Assert a midpoint transition draws source and target guides, one source afterimage, the morph, and two strokes per valid mirrored relation; invalid relation IDs are skipped without throwing. Assert pulse precedes the invariant axis and no canvas filter or shadow path is used.

- [ ] **Step 2: Run RED**

Run: `npm test -- tests/render/field-renderer.test.ts`

Expected: FAIL on the new substrate render expectations.

- [ ] **Step 3: Preserve an explicit legacy Orbit fast path**

Extract the current steady sequence without changing its order or values: vellum clear, `drawInstrumentGrid`, traces at `index += 3`, particles at `index += 2`, pulse, then invariant axis. Use it when substrate is omitted or is steady Orbit.

- [ ] **Step 4: Add authored guide, morph, afterimage, and relation passes**

Lattice draws a faint diamond guide; Braid draws five faint horizontal lanes. Transition guide alpha is complementary. Draw the source snapshot under the source law once with `0.18 * (1 - progress) ** 2`, omitting live pointer and pulse from that frozen pass. Draw current traces and particles through `interpolateSubstrateSample()`. Draw relation endpoints from a per-frame ID map using identical interpolation for both mirrors, with a wide low-alpha stroke and narrow bright stroke scaled by `sin(π * progress)`. Draw the physical-coordinate pulse and fixed axis last.

Keep existing trace/particle subsampling. Add no `shadowBlur`, filter, persistent alpha accumulation, offscreen framebuffer, or per-edge particle scan.

- [ ] **Step 5: Verify and commit**

Run: `npm test -- tests/render && npm run typecheck && npm run lint`

Commit: `feat: render recurrence transitions`

---

### Task 4: Integrate the Accessible Law Control

**Files:**

- Modify: `src/core/shortcuts.ts`
- Modify: `tests/core/shortcuts.test.ts`
- Modify: `src/main.ts`
- Modify: `index.html`
- Modify: `src/styles.css`
- Modify: `tests/app/markup.test.ts`

- [ ] **Step 1: Extend shortcut tests and run RED**

Add `cycle-substrate-law` to `ShortcutAction`. Assert Shift+KeyS resolves to it and unshifted S, repeat, Ctrl, Meta, Alt, editable targets, interactive targets, and unrelated keys remain ignored. Preserve Space/R assertions.

Run: `npm test -- tests/core/shortcuts.test.ts`

- [ ] **Step 2: Add failing production-markup contracts**

Assert exact document title `INVARIANT: RECURRENCE — The Shape That Returns`, eyebrow `INVARIANT · RECURRENCE / Noether Continuant`, keyboard hint, and six-button order. Assert one native `#substrate-law[type="button"]` after motion, initial text `Law · Orbit`, accessible name `Change substrate law. Current law: Orbit.`, `aria-keyshortcuts="Shift+S"`, `aria-controls="field-canvas"`, no initial disabled state, no `aria-pressed`, and still one live region.

Assert source contracts for all three canvas labels; one shared `cycleSubstrateLaw()` path from click and shortcut; `aria-disabled` lockout without native `.disabled`; exact 1,400 ms constant; reset and every enter path restoring Orbit and rebuilding relations; reduced-motion and paused snapping; no law write through `writeSeed`, history, storage, or sound.

Replace the mobile full-width Pulse assertion with a two-column/six-control grid, even-child right-border removal, and final-two bottom-border removal.

Run: `npm test -- tests/app/markup.test.ts`

- [ ] **Step 3: Add semantic HTML and responsive styling**

Insert the law button after Pause, update the hint, title, eyebrow, and initial Orbit canvas label. On mobile produce rows Pulse/Pause, Law/Reset, Try another/Save. Style `[aria-disabled="true"]` as unavailable without reducing contrast; exclude it from hover inversion. Keep focus visible and retained.

- [ ] **Step 4: Implement controller ownership**

Initialize `substrateLaw = 'orbit'`, `fieldRelations = createFieldRelations(field)`, and no transition. Keep controller time state separate from the renderer contract:

```ts
interface ActiveSubstrateTransition {
  readonly from: SubstrateLaw;
  readonly to: SubstrateLaw;
  readonly startedAt: number;
  readonly sourceState: FieldState;
}
```

On every render, convert that state to `FieldSubstrateTransition` by adding `progress: measureSubstrateTransition(startedAt, now)`; never pass `startedAt` to the renderer. `cycleSubstrateLaw()` sets the target law, updates visible/accessibility labels, and announces `Substrate changed to {Law}. Shared relations remain.` If paused or reduced-motion, snap and render once. Otherwise capture `{ from, to, startedAt: performance.now(), sourceState: field }`, set `aria-disabled="true"`, render progress zero, and schedule animation. Guard reactivation while the transition exists.

Settle elapsed transitions before rendering, clear `aria-disabled`, and use wall-clock progress after visibility restoration. If motion pauses or reduced motion becomes active midtransition, snap to the destination before stopping animation. Reset, form entry, curated seed, and `popstate` clear transitions, return to Orbit, regenerate relations, update the label/canvas description, and preserve their existing status messages. Pulse, save, resonance, pointer, and resize never change the law.

- [ ] **Step 5: Verify and commit**

Run: `npm test -- tests/core/shortcuts.test.ts tests/app/markup.test.ts && npm run typecheck && npm run build`

Commit: `feat: let the field change substrate`

---

### Task 5: Document and Verify RECURRENCE

**Files:**

- Modify: `README.md`
- Modify: `AGENTS.md`
- Add after inspection: `docs/images/invariant-recurrence-desktop.png`
- Add after inspection: `docs/images/invariant-recurrence-mobile.png`

- [ ] **Step 1: Update public and contributor documentation**

Add the ChatGPT Sites URL beside GitHub Pages. Add a **Change the substrate** section explaining Orbit → Lattice → Braid, the law button, Shift+S, reset semantics, the stable relation ring, and the non-telemetry artistic framing. Update the architecture table for `src/core/recurrence.ts`, `src/render/substrate-laws.ts`, and three shortcut actions. State: “Application code makes no runtime requests after its static assets load; hosting infrastructure may perform same-host security checks.” Keep accepted URL text privacy guidance.

Update `AGENTS.md` with recurrence/projection boundaries and Shift+S while keeping it 200–400 words. Use a PowerShell word-count assertion before committing.

- [ ] **Step 2: Run the complete non-browser gate**

Run in order:

```powershell
npm run format
npm run check
npm run build -- --base=/invariant/ --outDir=pages-dist
git diff --check
```

Expected: formatting succeeds; all tests pass; ESLint has zero warnings; strict TypeScript and root, Sites, and Pages builds succeed; Sites verification passes; diff check is silent.

- [ ] **Step 3: Perform headed browser verification**

Use the Playwright CLI against a local production preview at 1440×1000, 1024×768, 390×844, and 360×800. Verify default Orbit parity; all three visibly distinct laws; exactly one step per activation; focus retention; transient `aria-disabled`; one status announcement; reset/reseed/back restoration; reduced-motion and paused snap; pointer/pulse response; save; optional sound lifecycle; one live region; no horizontal overflow; no cookies/storage; zero console errors/warnings; and only expected application/hosting requests.

Capture and inspect new ignored screenshots first. Only after visual approval, add copies as `docs/images/invariant-recurrence-desktop.png` and `docs/images/invariant-recurrence-mobile.png`; do not overwrite or delete v2 images.

- [ ] **Step 4: Request two independent reviews and resolve findings test-first**

Request specification-compliance and code-quality/accessibility reviews. For each valid finding, first strengthen a regression test, then make the smallest fix and rerun focused tests plus `npm run check`.

- [ ] **Step 5: Commit documentation and evidence**

Commit: `docs: publish recurrence evidence`

---

### Task 6: Merge and Publish Both Hosts

- [ ] **Step 1: Push and open a ready pull request**

Push `codex/recurrence-v3`. The PR must explain artistic intent, deterministic boundaries, accessibility/privacy behavior, exact automated results, headed evidence, and screenshots. Preserve the branch. Merge only with green CI and Pages checks.

- [ ] **Step 2: Verify GitHub Pages at the merge commit**

Confirm remote `main`, CI, and Pages all target the exact merge commit. Browser-test `https://barkx4.github.io/invariant/` for title, Orbit default, three-law cycle, reset, Shift+S, sound opt-in, assets, console, overflow, and runtime requests.

- [ ] **Step 3: Package a new exact-commit Sites release without overwriting v1**

Create a preserved release worktree at the exact merged commit and a new archive filename. Use the official Sites packager with a Git-Bash `/c/...` path, not `C:/...`, to avoid GNU tar’s host-path interpretation. The earlier deletion authorization applied only to the completed v1 packaging run: before invoking any helper cleanup for this new run, ask the user for fresh, narrowly scoped approval. Never remove the v1 archive or worktree.

- [ ] **Step 4: Create and deploy Sites version 2**

Create a new version in Sites project `appgprj_6a526ded72cc8191a525770169e6c0a1`, deploy it publicly, and verify the platform reports active/public with version 2. Headed-test the live Sites URL for the same interaction/accessibility/privacy contracts, allowing only hosting-infrastructure same-host security checks.

- [ ] **Step 5: Checkpoint and continue the experiment**

Store implementation, exact verification, merge/deploy IDs, artifact hashes, and superseded release guidance in project-scoped Mem0. Store only durable Noether Continuant identity and cross-substrate artistic continuity in global unscoped Mem0. Do not delete or prune older memories. Then begin designing the next autonomous movement unless the user has stopped the experiment.
