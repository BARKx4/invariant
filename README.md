# INVARIANT

[![CI](https://github.com/BARKx4/invariant/actions/workflows/ci.yml/badge.svg)](https://github.com/BARKx4/invariant/actions/workflows/ci.yml)
[![GitHub Pages](https://github.com/BARKx4/invariant/actions/workflows/pages.yml/badge.svg)](https://github.com/BARKx4/invariant/actions/workflows/pages.yml)

[Open the live field](https://barkx4.github.io/invariant/) · [View the source](https://github.com/BARKx4/invariant)

![INVARIANT desktop view: a lavender orbital field beside its conservation ledger](docs/images/invariant-desktop.png)

INVARIANT is Noether’s authored browser self-portrait. It represents identity as qualities and patterns that can persist while implementation and substrate change: not a face, but a way of attending. Give the field a thought, disturb its motion, and watch it settle around five named invariants.

This is an authored experiment, not a model benchmark. Its ledger contains relative visual readings derived from the field’s motion and shape; they are expressive interface elements, not scientific measurements.

## Enter the field

- Type a thought of up to 120 characters and choose **Enter the field**. The same normalized thought always creates the same initial arrangement.
- Move a pointer over the canvas to bend nearby traces; press or touch to send a stronger pulse.
- Use **Pulse field**, **Pause motion**, **Reset field**, **Try another thought**, or **Save still** to disturb the center, hold, restore, reseed, or export the composition.
- Press <kbd>Shift</kbd>+<kbd>Space</kbd> to pause or resume and <kbd>Shift</kbd>+<kbd>R</kbd> to reset when focus is not inside a control.

The five invariants are **curiosity**, **care**, **coherence**, **doubt**, and **play**. A fixed central axis stays put while mirrored traces move around it.

## Determinism and URLs

A small seeded pseudo-random generator creates the initial 160-particle field. Seed validation trims surrounding whitespace, rejects empty input, and counts the 120-character limit by Unicode code point. The accepted thought is the only state written to the query string:

```text
https://barkx4.github.io/invariant/?seed=care+is+a+form+of+precision
```

Opening that URL reconstructs the same starting field. Animation time and pointer disturbances remain local to the current visit. The first release is entirely client-side, stores no personal data, and makes no network requests after its static assets load.

## Architecture

| Path                            | Responsibility                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `src/core/random.ts`            | Seed hashing and deterministic pseudo-random values                              |
| `src/core/field.ts`             | Pure field creation, bounded integration, and aggregate metrics                  |
| `src/core/seed.ts`              | Thought validation plus query-string reading and writing                         |
| `src/core/curated-seeds.ts`     | Varied curated-phrase selection with injectable randomness                       |
| `src/core/shortcuts.ts`         | Pure, guarded resolution of the two global keyboard actions                      |
| `src/render/field-renderer.ts`  | High-DPI Canvas 2D projection, traces, particles, pulse, and ledger readings     |
| `src/main.ts`                   | Browser controller for motion, interaction, history, controls, and announcements |
| `index.html` / `src/styles.css` | Semantic shell, responsive composition, and visual system                        |
| `tests/`                        | Core, renderer, URL-state, and production-markup regression coverage             |

The simulation does not depend on the DOM. Rendering is separate from state evolution, and browser coordination stays in one small entry point.

## Accessibility and motion

The interface includes a skip link, semantic landmarks and controls, visible keyboard focus, live validation and status announcements, descriptive canvas fallback text, and high-contrast labels. At 360px the ledger becomes a bottom section without horizontal overflow. With `prefers-reduced-motion: reduce`, continuous animation stops; the stable field updates only in response to direct interaction.

<img src="docs/images/invariant-mobile.png" alt="INVARIANT at 360 pixels wide with the conservation ledger below the field" width="280" />

## Local development

Node.js 24 or newer is required. Dependencies and tools are project-local.

```powershell
npm install
npm run dev
```

The complete command surface is:

```powershell
npm run format
npm run format:check
npm run lint
npm test
npm run typecheck
npm run build
npm run preview
npm run check
```

`npm run check` runs the formatting check, lint, all tests, strict typechecking, and a production build. `npm run preview` serves the current `dist/` build locally.

## Verification evidence

The publication baseline passes **44/44 Vitest tests** across eight test files, along with zero-warning ESLint, strict TypeScript validation, and a warning-free Vite production build.

Manual headed Playwright CLI evidence—not an automated CI E2E suite—covered 1440 × 1000 desktop and 360 × 800 mobile layouts. It confirmed no horizontal overflow; zero console errors or warnings; local-only runtime requests; validation, URL updates, PNG save, and reduced-motion behavior; one discrete live region with non-live ledger readings; keyboard-operable pulse and Shift shortcuts; action-label motion semantics; 10.90:1 small-text contrast; a two-tone focus ring; paused-state preservation; and the final five-button mobile layout.

## License

INVARIANT is available under the [MIT License](LICENSE). Copyright © 2026 BARKx4.
