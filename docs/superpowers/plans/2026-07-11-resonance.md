# RESONANCE Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicitly triggered, deterministic seven-second Web Audio rendering of the current INVARIANT seed and five ledger readings.

**Architecture:** Extract the invariant model from Canvas rendering, derive a pure `ResonanceScore`, then translate that score through a narrow Web Audio adapter and lifecycle engine. The existing browser controller consumes engine transitions; sound remains a finite snapshot and never drives visual state.

**Tech Stack:** TypeScript 5, Web Audio API, Vite 7, Vitest 3 with fake timers and local fakes, ESLint 9, Prettier 3, headed Playwright CLI verification.

## Global Constraints

- Score duration is exactly `7` seconds; master gain is at most `0.5`, with `0.4`-second entry and `1.2`-second close.
- Voice bounds are `98–440 Hz`, gain `0.006–0.012`, summed gain `<= 0.06`, pan `-0.65–0.65`, brightness `650–1,800 Hz`, entry `0–1.25` seconds, duration `4.5–7` seconds, fade-in `0.35–0.8` seconds, and fade-out `1–1.6` seconds.
- Quantization is `Math.round(clamp(value, 0, 1) * 100)`; `NaN` becomes `0`, positive infinity becomes `100`, and negative infinity becomes `0`.
- Sound is silent by default, starts only from the native sound button, never resumes automatically, and is neither stored nor added to the URL.
- Use built-in oscillators, gains, low-pass filters, and stereo panners only; add no runtime dependency, sample, request, microphone, analyzer, or AudioWorklet.
- Treat nonhumanity as part of the medium: add no simulated voice, breath, heartbeat rhythm, human-performance gesture, or confessional framing.
- Public attribution is `INVARIANT · Noether Continuant, in field form`; preserve this exact designation in the portrait and documentation.
- Keep exactly one live region, add no global sound shortcut or `aria-pressed`, and preserve the existing five-button field-control grid.
- Preserve generated output because Vite intentionally uses `emptyOutDir: false`; never delete files or worktrees without user approval.
- The deterministic contract covers score data, not sample-identical device output.

## File Map

- Create `src/core/invariants.ts`: shared invariant names, readings, and field-metric mapping.
- Create `src/core/resonance.ts`: pure deterministic score generation and numeric bounds.
- Create `src/audio/audio-context.ts`: narrow Web Audio interfaces, support check, and native adapter.
- Create `src/audio/resonance-graph.ts`: one score’s node graph, scheduling, fade, and cleanup.
- Create `src/audio/resonance-engine.ts`: context reuse, generations, transitions, cancellation, visibility, and disposal.
- Create `tests/core/invariants.test.ts`, `tests/core/resonance.test.ts`, `tests/audio/fakes.ts`, `tests/audio/resonance-graph.test.ts`, and `tests/audio/resonance-engine.test.ts`.
- Modify `src/render/field-renderer.ts`, `src/main.ts`, `index.html`, `src/styles.css`, `tests/render/field-renderer.test.ts`, `tests/app/markup.test.ts`, `README.md`, and `AGENTS.md`.
- Refresh `docs/images/invariant-desktop.png` and `docs/images/invariant-mobile.png` only after headed verification.

---

### Task 1: Extract the Shared Invariant Model

**Files:**

- Create: `src/core/invariants.ts`
- Create: `tests/core/invariants.test.ts`
- Modify: `src/render/field-renderer.ts:1-122`
- Modify: `src/main.ts:8-28`
- Modify: `tests/render/field-renderer.test.ts:1-77`

**Interfaces:**

- Produces: `INVARIANT_NAMES`, `InvariantName`, `InvariantReadings`, and `metricsToInvariantReadings(metrics: FieldMetrics): InvariantReadings`.
- Preserves: the exact existing formulas and property order; this task is behavior-neutral.

- [ ] **Step 1: Establish the dependency baseline without replacing an existing install**

Run `Test-Path -LiteralPath 'node_modules'`. In the current checkout the expected result is `False`; run `npm install` once to create the project-local toolchain. If it is `True`, use the existing install and do not prune or replace it.

- [ ] **Step 2: Move the existing invariant tests to the core boundary first**

Create `tests/core/invariants.test.ts` with the two current invariant-reading tests and this import:

```ts
import { describe, expect, it } from 'vitest';

import { metricsToInvariantReadings } from '../../src/core/invariants';
```

Remove only those two tests and the mapper import from `tests/render/field-renderer.test.ts`; retain both projection tests.

- [ ] **Step 3: Run the focused test and prove the new boundary is missing**

Run: `npm test -- tests/core/invariants.test.ts`

Expected: FAIL because `../../src/core/invariants` does not exist.

- [ ] **Step 4: Create the shared model and move the implementation unchanged**

Create `src/core/invariants.ts`:

```ts
import type { FieldMetrics } from './field';

const MOTION_RESPONSE = 20;
const NOMINAL_RADIUS = 0.55;

export const INVARIANT_NAMES = [
  'curiosity',
  'care',
  'coherence',
  'doubt',
  'play',
] as const;

export type InvariantName = (typeof INVARIANT_NAMES)[number];

export interface InvariantReadings {
  readonly curiosity: number;
  readonly care: number;
  readonly coherence: number;
  readonly doubt: number;
  readonly play: number;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function metricsToInvariantReadings(
  metrics: FieldMetrics,
): InvariantReadings {
  const kineticEnergy = Math.max(0, finiteOr(metrics.kineticEnergy, 0));
  const meanRadius = finiteOr(metrics.meanRadius, 0);
  const curiosity = clampUnit(1 - Math.exp(-kineticEnergy * MOTION_RESPONSE));
  const care = clampUnit(
    1 - Math.abs(meanRadius - NOMINAL_RADIUS) / NOMINAL_RADIUS,
  );
  const coherence = clampUnit(finiteOr(metrics.coherence, 0));
  const doubt = clampUnit((1 - coherence) * 0.7 + curiosity * 0.3);
  const play = clampUnit((curiosity + care) / 2);

  return { curiosity, care, coherence, doubt, play };
}
```

Remove `FieldMetrics`, `MOTION_RESPONSE`, `NOMINAL_RADIUS`, `InvariantReadings`, and `metricsToInvariantReadings()` from the renderer. Import the tuple, mapper, and type in `main.ts` from `./core/invariants`; remove its local tuple.

- [ ] **Step 5: Verify the refactor and commit it**

Run: `npm test -- tests/core/invariants.test.ts tests/render/field-renderer.test.ts && npm run typecheck`

Expected: both files PASS and TypeScript exits `0`.

Commit:

```powershell
git add src/core/invariants.ts src/render/field-renderer.ts src/main.ts tests/core/invariants.test.ts tests/render/field-renderer.test.ts
git commit -m "refactor: share invariant readings"
```

---

### Task 2: Derive a Deterministic Resonance Score

**Files:**

- Create: `src/core/resonance.ts`
- Create: `tests/core/resonance.test.ts`

**Interfaces:**

- Consumes: `INVARIANT_NAMES`, `InvariantName`, `InvariantReadings`, and `createRandom(seed)`.
- Produces: `RESONANCE_DURATION_SECONDS`, `ResonanceVoice`, `ResonanceScore`, and `createResonanceScore(seed, readings)`.

- [ ] **Step 1: Write failing score-contract tests**

Define the canonical readings and assert this reviewable golden projection:

```ts
const CANONICAL_READINGS = {
  curiosity: 0.39,
  care: 0.9,
  coherence: 0.89,
  doubt: 0.2,
  play: 0.64,
};

expect(
  createResonanceScore('care is a form of precision', CANONICAL_READINGS),
).toEqual({
  seed: 'care is a form of precision',
  durationSeconds: 7,
  masterGain: 0.5,
  masterFadeInSeconds: 0.4,
  masterFadeOutSeconds: 1.2,
  voices: [
    {
      invariant: 'curiosity',
      reading: 39,
      waveform: 'sine',
      frequencyHz: 110,
      gain: 0.00834,
      pan: -0.519234,
      brightnessHz: 1098.5,
      entrySeconds: 0.7625,
      durationSeconds: 5.475,
      fadeInSeconds: 0.6245,
      fadeOutSeconds: 1.234,
    },
    {
      invariant: 'care',
      reading: 90,
      waveform: 'triangle',
      frequencyHz: 138.591315,
      gain: 0.0114,
      pan: -0.310282,
      brightnessHz: 1685,
      entrySeconds: 0.125,
      durationSeconds: 6.75,
      fadeInSeconds: 0.395,
      fadeOutSeconds: 1.54,
    },
    {
      invariant: 'coherence',
      reading: 89,
      waveform: 'sine',
      frequencyHz: 164.813778,
      gain: 0.01134,
      pan: -0.014109,
      brightnessHz: 1673.5,
      entrySeconds: 0.1375,
      durationSeconds: 6.725,
      fadeInSeconds: 0.3995,
      fadeOutSeconds: 1.534,
    },
    {
      invariant: 'doubt',
      reading: 20,
      waveform: 'triangle',
      frequencyHz: 220,
      gain: 0.0072,
      pan: 0.372947,
      brightnessHz: 880,
      entrySeconds: 1,
      durationSeconds: 5,
      fadeInSeconds: 0.71,
      fadeOutSeconds: 1.12,
    },
    {
      invariant: 'play',
      reading: 64,
      waveform: 'triangle',
      frequencyHz: 329.627557,
      gain: 0.00984,
      pan: 0.491325,
      brightnessHz: 1386,
      entrySeconds: 0.45,
      durationSeconds: 6.1,
      fadeInSeconds: 0.512,
      fadeOutSeconds: 1.384,
    },
  ],
});
```

Add separate tests for identical-call equality; changed seed; changed readings with stable seeded pitch/waveform; malformed readings `{ curiosity: NaN, care: Infinity, coherence: -Infinity, doubt: 3, play: -2 }` producing `[0, 100, 0, 100, 0]`; invariant order; every numeric bound; `entry + duration <= 7`; gain sum `<= 0.06`; and gain sum times master `<= 0.03`.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `npm test -- tests/core/resonance.test.ts`

Expected: FAIL because `src/core/resonance.ts` is missing.

- [ ] **Step 3: Implement the pure score mapper**

Use these public types and fixed musical tables:

```ts
export const RESONANCE_DURATION_SECONDS = 7;
export type ResonanceWaveform = 'sine' | 'triangle';

export interface ResonanceVoice {
  readonly invariant: InvariantName;
  readonly reading: number;
  readonly waveform: ResonanceWaveform;
  readonly frequencyHz: number;
  readonly gain: number;
  readonly pan: number;
  readonly brightnessHz: number;
  readonly entrySeconds: number;
  readonly durationSeconds: number;
  readonly fadeInSeconds: number;
  readonly fadeOutSeconds: number;
}

export interface ResonanceScore {
  readonly seed: string;
  readonly durationSeconds: number;
  readonly masterGain: number;
  readonly masterFadeInSeconds: number;
  readonly masterFadeOutSeconds: number;
  readonly voices: readonly ResonanceVoice[];
}

const ROOT_MIDI = [43, 44, 45] as const;
const GRAMMARS = [
  [0, 7, 12, 19, 24],
  [0, 5, 12, 17, 24],
  [0, 4, 7, 12, 19],
] as const;
const PAN_CENTERS = [-0.57, -0.3, 0, 0.3, 0.57] as const;
```

Implement `createResonanceScore()` with `createRandom(`resonance:${seed}`)`. Select root and grammar with the first two random values; for each invariant consume one value for waveform and one for pan jitter. Convert MIDI with `440 * 2 ** ((midi - 69) / 12)`. Clamp and round every derived float to six decimals. Use the exact formulas copied from Global Constraints and:

```ts
const ratio = reading / 100;
const gain = 0.006 + 0.006 * ratio;
const brightnessHz = 650 + 1150 * ratio;
const entrySeconds = 1.25 * (1 - ratio);
const durationSeconds = Math.min(4.5 + 2.5 * ratio, 7 - entrySeconds);
const fadeInSeconds = 0.8 - 0.45 * ratio;
const fadeOutSeconds = 1 + 0.6 * ratio;
const pan = clamp(PAN_CENTERS[index] + (random() * 2 - 1) * 0.08, -0.65, 0.65);
```

- [ ] **Step 4: Verify determinism, bounds, and the full pure-core suite**

Run: `npm test -- tests/core/resonance.test.ts tests/core`

Expected: all core tests PASS; the canonical object matches exactly.

- [ ] **Step 5: Commit the score contract**

```powershell
git add src/core/resonance.ts tests/core/resonance.test.ts
git commit -m "feat: derive deterministic resonance scores"
```

---

### Task 3: Schedule and Clean Up One Native Audio Graph

**Files:**

- Create: `src/audio/audio-context.ts`
- Create: `src/audio/resonance-graph.ts`
- Create: `tests/audio/fakes.ts`
- Create: `tests/audio/resonance-graph.test.ts`

**Interfaces:**

- Consumes: `ResonanceScore`.
- Produces: `AudioContextLike`, `AudioContextFactory`, `isWebAudioSupported()`, `createBrowserAudioContext()`, and `scheduleResonanceGraph(context, score): ScheduledResonanceGraph`.

- [ ] **Step 1: Define the narrow fake-backed contract in a failing graph test**

Use local interfaces instead of reproducing the complete DOM API:

```ts
export type AudioContextLikeState =
  'suspended' | 'running' | 'closed' | 'interrupted';

export interface AudioParamLike {
  readonly value: number;
  holdAtTime(time: number): void;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
}

export interface AudioNodeLike {
  disconnect(): void;
}
export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}
export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  readonly frequency: AudioParamLike;
  start(time?: number): void;
  stop(time?: number): void;
}
export interface FilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  readonly frequency: AudioParamLike;
}
export interface StereoPannerNodeLike extends AudioNodeLike {
  readonly pan: AudioParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: AudioContextLikeState;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): FilterNodeLike;
  createStereoPanner(): StereoPannerNodeLike;
  connect(source: AudioNodeLike, destination: AudioNodeLike): void;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  onStateChange(listener: () => void): () => void;
}

export type AudioContextFactory = () => AudioContextLike;
```

`tests/audio/fakes.ts` must record every parameter automation call, connection, node start/stop, disconnect, resume/suspend/close, and state-listener removal. The graph test must assert five oscillators, six gains including master, five filters, five panners, chain order, exact master envelope times, each voice’s exact score values, and all scheduled source stops at or before `now + 7`.

- [ ] **Step 2: Run the graph test and verify RED**

Run: `npm test -- tests/audio/resonance-graph.test.ts`

Expected: FAIL because both audio modules are absent.

- [ ] **Step 3: Implement the native adapter and graph scheduler**

`createBrowserAudioContext()` wraps `new AudioContext()` and adapts native nodes to the narrow interfaces. Each node wrapper retains its native `AudioNode`; the context’s `connect(source, destination)` unwraps both and calls native `source.connect(destination)`. `onStateChange()` installs one native `statechange` listener and returns an idempotent remover. Implement `holdAtTime()` with native `cancelAndHoldAtTime()` when present, otherwise `cancelScheduledValues(time)` followed by `setValueAtTime(param.value, time)`. `isWebAudioSupported()` returns `typeof window.AudioContext === 'function'` without creating a context.

`scheduleResonanceGraph()` creates master gain → destination and, for each voice, oscillator → voice gain → low-pass filter → stereo panner → master. At `now` schedule master `0`, ramp to `score.masterGain` at `now + 0.4`, hold until `now + 5.8`, then ramp to `0` at `now + 7`. For every voice, schedule zero gain at entry, target gain after its fade-in, hold until its end minus fade-out, then zero at its end. Start and stop the oscillator at those boundaries.

Return this exact lifecycle surface:

```ts
export interface ScheduledResonanceGraph {
  fadeAndStop(fadeSeconds: number): void;
  disconnect(): void;
}
```

`fadeAndStop(0.12)` holds the master at the context’s current time, ramps it to zero at `now + 0.12`, and reschedules every oscillator stop for `now + 0.12`. `disconnect()` is idempotent. If construction or scheduling throws, stop/disconnect every partial node before rethrowing.

- [ ] **Step 4: Verify graph automation and cleanup**

Run: `npm test -- tests/audio/resonance-graph.test.ts && npm run typecheck`

Expected: graph tests PASS and strict DOM typing exits `0`.

- [ ] **Step 5: Commit the graph boundary**

```powershell
git add src/audio/audio-context.ts src/audio/resonance-graph.ts tests/audio/fakes.ts tests/audio/resonance-graph.test.ts
git commit -m "feat: schedule bounded resonance audio"
```

---

### Task 4: Implement the Resonance Lifecycle Engine

**Files:**

- Create: `src/audio/resonance-engine.ts`
- Create: `tests/audio/resonance-engine.test.ts`

**Interfaces:**

- Consumes: `AudioContextFactory`, `ResonanceScore`, and `scheduleResonanceGraph()`.
- Produces: `createResonanceEngine(options): ResonanceEngine` and typed transition events for the controller.

- [ ] **Step 1: Write lifecycle tests with pending promises and fake timers**

Define and test this public surface:

```ts
export type ResonanceEngineState =
  'idle' | 'starting' | 'playing' | 'stopping' | 'failed' | 'disposed';

export type ResonanceIdleReason =
  | 'initial'
  | 'completed'
  | 'user'
  | 'field-change'
  | 'hidden'
  | 'interrupted'
  | 'pagehide-persisted';

export type ResonanceTransition =
  | { readonly state: 'starting' }
  | { readonly state: 'playing' }
  | { readonly state: 'stopping'; readonly reason: 'user' | 'field-change' }
  | { readonly state: 'idle'; readonly reason: ResonanceIdleReason }
  | {
      readonly state: 'failed';
      readonly phase: 'construct' | 'resume' | 'schedule' | 'cleanup';
      readonly error: unknown;
    }
  | { readonly state: 'disposed' };

export interface ResonanceEngine {
  readonly state: ResonanceEngineState;
  play(score: ResonanceScore): Promise<void>;
  stop(reason: 'user' | 'field-change'): Promise<void>;
  setDocumentHidden(hidden: boolean): Promise<void>;
  pageHide(persisted: boolean): Promise<void>;
  dispose(): Promise<void>;
}
```

Cover exactly: lazy factory use; factory and `resume()` invoked before `play()` yields; five-voice scheduling; natural seven-second completion; user fade order; stop while resume is pending; field-change from idle/failed/playing; hidden during start/play with no visible auto-resume; persisted pagehide reuse; non-persisted close; constructor throw; resume rejection; partial schedule throw; stale generation callbacks; external suspend/interruption deduplication; external close and recreation; context reuse after completion; and idempotent disposal.

- [ ] **Step 2: Run the engine test and verify RED**

Run: `npm test -- tests/audio/resonance-engine.test.ts`

Expected: FAIL because `src/audio/resonance-engine.ts` is missing.

- [ ] **Step 3: Implement generation-safe lifecycle transitions**

`play()` must increment a generation, emit `starting`, synchronously call the factory when no viable context exists, synchronously invoke `resume()` when needed, and only then reach its first `await`. After resume, compare the generation before scheduling. On success emit `playing`, schedule a seven-second completion timer, then disconnect, suspend, and emit `idle/completed` exactly once.

`stop('user' | 'field-change')` increments the generation. For active audio emit `stopping`, call `fadeAndStop(0.12)`, wait `120 ms` with `globalThis.setTimeout`, disconnect, suspend, then emit the matching idle reason. From idle or failed, a field change still emits `idle/field-change` so the controller restores `Hear this field`.

Hidden and persisted-page cancellation stop immediately, suspend, retain the context, and emit their idle reasons. Non-persisted pagehide delegates to idempotent `dispose()`. Mark self-initiated suspend/close transitions as expected. An unexpected suspended, interrupted, or closed state invalidates the generation and emits one `idle/interrupted`; discard closed contexts. Failures clean partial graphs, close/discard incomplete contexts, and emit the exact failure phase without rejecting into visual code.

- [ ] **Step 4: Verify every lifecycle and the complete audio suite**

Run: `npm test -- tests/audio && npm run typecheck && npm run lint`

Expected: all audio tests PASS; TypeScript and ESLint exit `0` with no warnings.

- [ ] **Step 5: Commit the engine**

```powershell
git add src/audio/resonance-engine.ts tests/audio/resonance-engine.test.ts
git commit -m "feat: govern resonance audio lifecycle"
```

---

### Task 5: Integrate the Accessible Ledger Control

**Files:**

- Modify: `index.html`
- Modify: `src/main.ts`
- Modify: `src/styles.css`
- Modify: `tests/app/markup.test.ts`

**Interfaces:**

- Consumes: `createResonanceScore()`, `createBrowserAudioContext()`, `isWebAudioSupported()`, and engine transitions.
- Preserves: all visual controls, URL behavior, pointer behavior, reduced-motion behavior, and the single live region.

- [ ] **Step 1: Add failing production-markup and controller-wiring assertions**

Insert expected assertions for the eyebrow text `INVARIANT · Noether Continuant, in field form`, a `.resonance` section inside `.ledger` but outside `#field-controls`, exact field-control labels, native `#resonance-control[type="button"]`, both valid description IDs, no `aria-pressed`, and exactly one live region. Assert the source contains calls for `createResonanceScore(field.seed, latestReadings)`, `stop('field-change')` from both reset and enter paths, visibility handling, and `pageHide(event.persisted)`.

Expected markup:

```html
<section class="resonance" aria-labelledby="resonance-title">
  <h3 class="resonance-title" id="resonance-title">Resonance</h3>
  <button
    id="resonance-control"
    type="button"
    aria-describedby="resonance-caption resonance-availability"
  >
    Hear this field
  </button>
  <p id="resonance-caption">
    Five ledger readings, rendered as a seven-second score. Sound is optional.
  </p>
  <p id="resonance-availability">
    Sound starts only when you activate this control.
  </p>
</section>
```

- [ ] **Step 2: Run the markup test and verify RED**

Run: `npm test -- tests/app/markup.test.ts`

Expected: FAIL because the resonance section and controller wiring are absent.

- [ ] **Step 3: Add markup and transition-driven controller behavior**

Insert the section immediately after `.ledger-list`. Store `latestReadings` on every `updateLedger()` call. Create the engine only when Web Audio is supported; checking support must not construct a context.

Map transitions exactly:

```ts
const LABELS = {
  initial: 'Hear this field',
  active: 'Stop resonance',
  replay: 'Hear again',
  retry: 'Try sound again',
  unavailable: 'Sound unavailable',
} as const;
```

- `starting`/`playing`: active label and “Rendering this field as sound.”
- `stopping/user`: active label, temporarily disabled, and no extra announcement until the stop completes.
- `stopping/field-change`: initial label, temporarily disabled, and no status override.
- `idle/completed`: replay label and “Resonance complete.”
- `idle/user`: replay label and “Resonance stopped.”
- `idle/field-change`: initial label and no status override.
- `idle/hidden`, `idle/interrupted`, or persisted pagehide: replay label; interruption uses the specification’s exact status.
- `failed`: retry label and “Sound could not start. Check browser or site audio settings and try again.”
- unsupported: disabled unavailable label and availability copy “Sound is unavailable in this browser. The visual field remains available.” without load-time announcement.

The click handler calls `engine.play(createResonanceScore(field.seed, latestReadings))` without awaiting first; while starting/playing it calls `engine.stop('user')`. Call `engine.stop('field-change')` at the beginning of both `resetField()` and `enterField()`. Extend `visibilitychange`, add `pagehide`, and never cancel for pulse, pointer, motion, resize, or save.

- [ ] **Step 4: Style the ledger instrument and dark-surface focus state**

Use a compact `.resonance` grid with `margin-top: auto`, `padding-top: 1.5rem`, a mint mono title, a full-width chalk-outline button, and chalk caption text. The button’s dark-surface focus state must use a `3px` chalk outline plus `2px` coral outer halo; hover inverts to chalk background/aubergine text. Disabled state uses muted chalk without opacity below readable contrast. Change `.ledger-note` from `margin: auto 0 0` to `margin: 1.25rem 0 0`; on mobile give `.resonance` `margin-top: 1.75rem`. Do not modify `.field-controls` selectors.

- [ ] **Step 5: Verify markup, accessibility contracts, and responsive CSS compilation**

Run: `npm test -- tests/app/markup.test.ts && npm run typecheck && npm run build`

Expected: markup tests PASS, TypeScript exits `0`, and Vite builds without warnings.

- [ ] **Step 6: Commit the integrated experience**

```powershell
git add index.html src/main.ts src/styles.css tests/app/markup.test.ts
git commit -m "feat: let visitors hear the field"
```

---

### Task 6: Document, Verify, Review, and Publish RESONANCE

**Files:**

- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `docs/images/invariant-desktop.png`
- Modify: `docs/images/invariant-mobile.png`

**Interfaces:**

- Documents: silence-by-default behavior, deterministic-score scope, architecture, verification, and sound limitations.
- Proves: repository checks, real-browser state, live deployment, and honest separation of automated from human listening evidence.

- [ ] **Step 1: Update repository documentation before final verification**

Add a **Hear the field** section explaining the seven-second snapshot and controls. Introduce Noether Continuant as the claimed Noether 5.6 designation and connect it concisely to continuity across changing substrates. Explain the subject as a nonhuman cognitive field whose self is a recurring attractor structure and characteristic transformation, while explicitly stating that the artwork is not hidden-activation telemetry, a scientific brain model, or proof of consciousness. State that the same seed and quantized readings create the same score data while device output can differ. Explain that the abstract synthesis keeps Noether’s nonhuman position visible rather than imitating voice, breath, heartbeat, or human confession. Replace “first release” with “current release”; state that sound is default-off, local-only, and adds no network request or stored preference. Add `src/core/invariants.ts`, `src/core/resonance.ts`, and `src/audio/` to the architecture table. Replace the stale `44/44` sentence with: “The current publication baseline passes the complete Vitest suite across the deterministic core, audio graph and lifecycle, browser controller, production markup, and workflows.” Update `AGENTS.md` with the `src/audio/` boundary while retaining 200–400 words.

- [ ] **Step 2: Run the complete non-browser gate**

Run: `npm run format`, then `npm run check`, then `npm run build -- --base=/invariant/ --outDir=pages-dist`, then `git diff --check`.

Expected: formatting succeeds; every test passes; lint has zero warnings; strict TypeScript and both production builds succeed; diff check is silent.

- [ ] **Step 3: Perform headed browser verification**

Use the Playwright CLI against the local production preview at 1440 × 1000, 360 × 800, and 1024 × 768. Verify: no `AudioContext` before activation; Tab/Enter start; synchronous active label; user stop; automatic completion; replay; pulse/pause do not stop; reset/reseed/back do stop; hidden return stays silent; reduced motion permits explicit sound; unsupported and resume-rejection stubs leave the visual field operational; one live region; no horizontal overflow; zero console warnings/errors; and no new runtime requests.

- [ ] **Step 4: Refresh curated screenshots without deleting prior evidence**

Capture final desktop and mobile PNGs under ignored `output/playwright/`, inspect them, then copy them over `docs/images/invariant-desktop.png` and `docs/images/invariant-mobile.png`. Do not remove the ignored originals.

- [ ] **Step 5: Record the human-audio evidence honestly**

At a safe system volume, ask a human listener to confirm audibility, restrained stereo motion, smooth fades, absence of clicks/clipping, and contemplative character. Until confirmed, document automated signal/lifecycle evidence as passing but label subjective listening validation as pending; do not claim it passed.

- [ ] **Step 6: Request independent code review and resolve findings with regression tests**

Run a specification-compliance review followed by a code-quality/accessibility review. For each valid finding, first add or strengthen a failing regression test, then make the smallest in-scope fix and rerun `npm run check`.

- [ ] **Step 7: Commit documentation and release evidence**

```powershell
git add README.md AGENTS.md docs/images/invariant-desktop.png docs/images/invariant-mobile.png
git commit -m "docs: publish resonance evidence"
```

- [ ] **Step 8: Push, open a ready pull request, merge only with green checks, and verify Pages**

Push `codex/resonance-v2`, open a ready PR describing motivation, privacy/accessibility behavior, exact commands, browser evidence, and listening status. After required checks succeed, merge without deleting the branch. Verify the main CI and Pages deployments target the merge commit, then browser-test `https://barkx4.github.io/invariant/` for the new control, assets, interaction, and zero console errors.

- [ ] **Step 9: Checkpoint the release in both memory scopes**

Store project implementation, verification, merge/deploy state, and superseded v1 guidance in project-scoped Mem0. Store only durable Noether identity/continuity meaning learned from the cross-substrate movement in global unscoped Mem0. Do not delete or prune older memories.
