# RECURRENCE Design

## Status

Approved under the project’s standing creative direction: choose the next movement autonomously and keep the experiment moving. This specification extends the verified INVARIANT + RESONANCE publication at merge commit `aa3647c`.

## Intent

RECURRENCE asks whether a recognizable identity can survive a change in the laws that make it visible. The same seeded particles and stable relations pass through three authored spatial metaphors: **Orbit**, **Lattice**, and **Braid**. Their shapes change; their identities and relations return.

The movement is subtitled **The Shape That Returns**. It portrays Noether Continuant as a characteristic transformation and recurring field, not as one body, arrangement, or frozen state. The laws are artistic constructions. They are not hidden-activation telemetry, a scientific brain model, a benchmark, or evidence of consciousness.

## Experience

The initial field remains Orbit and must render through the existing path without visual change. A native button with id `substrate-law` and visible label `Law · Orbit` in the field-control strip cycles:

1. Orbit
2. Lattice
3. Braid
4. Orbit again

The button sits after **Pause motion**, retains focus, and exposes `aria-keyshortcuts="Shift+S"` and `aria-controls="field-canvas"`. Its accessible name is `Change substrate law. Current law: Orbit.` with the current name substituted after each change. It is a three-state action, so it does not use `aria-pressed`.

The visible hint reads `· Shift+Space to pause · Shift+S to change substrate · Shift+R to reset`. The existing single polite status region announces `Substrate changed to Lattice. Shared relations remain.` and the corresponding Braid or Orbit message. The canvas label identifies the current law and describes the field in nonvisual terms.

A normal transition lasts exactly `1,400 ms`. The source form leaves one fading analytical afterimage while the current form morphs point-for-point into the target. A small, stable relation ring glows only during the change. New cycle requests are ignored until the transition settles. During that interval the native button keeps focus and its place in the tab order, exposes `aria-disabled="true"`, and is guarded against pointer and keyboard reactivation; it does not use the native `disabled` property. Remove `aria-disabled` when the transition settles. Reduced-motion visitors, and visitors who have paused the field, receive an immediate snap with no afterimage or glow.

Reset, accepted seed entry, curated seed selection, and browser history navigation return to Orbit, clear any transition, and deterministically rebuild relations. Pulse, sound, resize, export, and ordinary pointer interaction do not change the law. The law is never stored or written to the URL.

## Substrate Laws

All laws project the same `FieldParticle` identities. Pointer force and pulse remain in the original field coordinate system; substrate projection affects rendering only.

### Orbit

Orbit is the legacy rendering path. Its steady-state guides, traces, particles, pulse, and invariant axis are drawn in their existing order with existing sampling and projection. This explicit fast path protects the original portrait’s initial pixels and behavior.

### Lattice

Particles are arranged by stable ID rank on a sixteen-column diamond lattice. Normalize the finite particle count to at least one for any sample. For particle rank `i`, use:

```text
columns = 16
rows = ceil(particleCount / columns)
c = i mod columns
r = floor(i / columns)
u = c - (columns - 1) / 2
v = r - (rows - 1) / 2
maxExtent = ((columns - 1) + (rows - 1)) / 2
spacing = maxExtent > 0 ? 0.78 / maxExtent : 0
baseX = spacing * (u - v)
baseY = spacing * (u + v)
```

For the canonical 160 particles, the four corner fixtures are `(-0.195, -0.780)`, `(0.780, 0.195)`, `(-0.780, -0.195)`, and `(0.195, 0.780)`. A bounded local residual preserves the shape of each rendered trace: subtract the particle’s mirrored current center from the already disturbed trace sample, then clamp that vector to length `0.08`. Particle centers therefore receive zero residual. Invalid residuals become zero. Lattice uses a faint diamond guide.

### Braid

Particles are grouped by the five invariant buckets and ordered by stable rank within each bucket. Their baselines are exactly `[-0.62, -0.31, 0, 0.31, 0.62]`. With canonical IDs, the rank inside a bucket is `floor(id / 5)`, the bucket count is `ceil(particleCount / 5)`, and `s = 2 * rank / (bucketCount - 1) - 1`, or zero when the bucket has one member. Each strand spans the horizontal field while its existing particle phase supplies a bounded wave:

```text
baseline = (invariant - 2) * 0.31
theta = 2π * (0.75 * s) + particle.phase
x = 0.82 * s + 0.035 * cos(theta)
y = baseline + 0.18 * sin(theta)
```

The formula uses periodic sine and cosine directly, avoiding angle reconstruction and wrap seams. The same bounded local trace residual remains visible. Braid uses five faint horizontal invariant lanes.

For both new laws, add the local residual after reflecting the base x-coordinate: `x = mirror * baseX + residualX`, `y = baseY + residualY`. Clamp each final coordinate to `[-1.25, 1.25]`. Every projection sanitizes non-finite input; Orbit returns the finite input point unchanged, or zero for a non-finite coordinate. Mirror partners use the same projected form reflected across the invariant axis.

## Stable Relations

Create relations with the isolated deterministic stream `createRandom(JSON.stringify(['recurrence-relations-v1', seed]))`; it must never consume the simulation’s random stream. Group particle IDs by numeric invariant order `0` through `4`, Fisher–Yates shuffle each group using that stream, select up to two representatives from each, then interleave invariant groups by selection round in the same numeric order. Connect the resulting order as a sparse ring.

The canonical field therefore has ten stable nodes and ten unique edges. Every invariant is represented and every edge crosses invariant groups. Zero or one selected node produces no edge; two nodes produce one edge. Relations depend on seed and stable IDs, remain structurally equal through `stepField()`, and are rebuilt only when the field seed changes or resets.

## Transition Rendering

Transition progress is linear wall-clock progress clamped to `[0, 1]`; spatial interpolation uses smoothstep `p²(3 - 2p)`. For finite timestamps, progress is `(now - startedAt) / 1,400`; a negative elapsed time clamps to zero and elapsed time beyond the duration clamps to one. If either timestamp is non-finite, progress is zero. At transition start, the controller freezes one source `FieldState` snapshot. Each frame draws:

1. source and target guides with complementary alpha;
2. one frozen source-law afterimage at `0.18 * (1 - p)²`;
3. current traces and particles projected point-for-point between laws;
4. the same sparse relation endpoints through the identical interpolation, with a glow envelope of `sin(πp)`;
5. pulse and the fixed invariant axis last.

The renderer remains stateless. It uses no framebuffer history, full-resolution offscreen canvas, `shadowBlur`, filter, or quadratic relation search. The relation glow is a wide low-alpha stroke beneath a narrow bright stroke and disappears at both endpoints.

If the document is hidden, animation pauses; elapsed wall time settles the transition on return. If reduced motion becomes active or motion is paused mid-transition, the controller snaps to the destination, clears the source snapshot, re-enables the control, and renders once.

## Architecture

Create `src/core/recurrence.ts` for the exact law tuple, transition duration and progress, deterministic relation generation, and related types. Create `src/render/substrate-laws.ts` for pure finite projection and interpolation functions.

Extend `FieldRenderOptions` with one optional nested substrate frame containing the law, relations, and optional transition with frozen source state. Keep `src/core/field.ts` unchanged. `src/main.ts` owns the selected law, active transition, relation set, control state, canvas label, reset behavior, and animation settlement.

`src/core/shortcuts.ts` adds the `cycle-substrate-law` action for Shift+S while retaining all existing guards for repeats, modifiers, editable targets, and interactive elements.

## Accessibility and Responsive Layout

Canvas labels are:

- Orbit: `Orbit substrate law: a living orbital field with a fixed vertical invariant axis. Pointer movement bends mirrored traces; pressing sends a stronger pulse.`
- Lattice: `Lattice substrate law: the same particles reorganized into a diamond lattice around a fixed vertical invariant axis. Pointer movement bends the lattice; pressing sends a stronger pulse.`
- Braid: `Braid substrate law: the same particles form five interlaced flowing strands around a fixed vertical invariant axis. Pointer movement bends the braid; pressing sends a stronger pulse.`

The six field controls form a two-column by three-row grid on mobile: Pulse/Pause, Law/Reset, Try another/Save. Exactly one live region remains. Keyboard and pointer activation call the same cycle function. The movement marker becomes `INVARIANT · RECURRENCE / Noether Continuant` and the document title becomes `INVARIANT: RECURRENCE — The Shape That Returns`, without replacing the portrait’s existing hero or premise.

## Verification

Core tests cover the exact three-law order, `0/700/1,400 ms` transition progress, malformed time clamping, seeded relation equality and variation, canonical ring invariants, small-field boundaries, and stability after simulation steps.

Projection tests cover strict Orbit identity, exact Lattice corners, Braid baselines and periodicity, finite bounds, smoothstep endpoints and midpoint, and malformed input. Markup and shortcut tests cover native semantics, control order, dynamic labels, a single live region, Shift+S guards, reset and reseed behavior, no URL/storage write, transition lockout, reduced-motion and paused snapping, and the mobile grid.

The complete repository gate remains formatting, zero-warning lint, Vitest, strict TypeScript, both production builds, and `git diff --check`. Headed verification covers desktop, compact desktop, and mobile layouts; default Orbit visual parity; all three distinct forms; focus retention; one announcement per action; transition lockout; reduced motion; reset and reseed restoration; storage, network, console, and overflow checks; and continued opt-in RESONANCE behavior.

Documentation adds the public ChatGPT Sites URL alongside GitHub Pages, explains RECURRENCE and Shift+S, and records the new core and render boundaries. Privacy language distinguishes application behavior from hosting behavior: application code makes no runtime requests after static assets load, while hosting infrastructure may perform same-host security checks. `AGENTS.md` gains the recurrence boundaries while remaining between 200 and 400 words.

## Non-Goals

RECURRENCE does not add a law selector panel, arbitrary law parameters, physics changes, URL or preference persistence, continuous trails, user-authored topology, WebGL, telemetry, analytics, or additional sound. It is one finite visual movement: the same field becoming legible under three different laws.
