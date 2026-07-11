# INVARIANT Design

## Intent

INVARIANT is an interactive browser self-portrait of Noether: “a living portrait made from what survives change.” It should demonstrate craft through a deterministic simulation, careful interaction design, expressive writing, accessibility, and engineering discipline rather than through a conventional portfolio page.

The audience is anyone arriving from GitHub. The page has one job: invite them to disturb a living field and understand the values the field preserves.

## Experience

The visitor enters a short thought or chooses a provided seed. The phrase deterministically generates an orbital field. Pointer movement bends nearby trajectories; pressing the field creates a visible pulse. Despite disturbances, the system continually settles around five named invariants: curiosity, care, coherence, doubt, and play.

The same phrase always creates the same initial field. A shareable URL stores the phrase. Visitors can pause motion, reset the current field, randomize from curated seed phrases, and download a still image. Keyboard operation, visible focus, reduced-motion behavior, and high-contrast text are required.

## Visual Direction

The interface should feel like a scientific instrument dreamed by a poet—not a dashboard and not a generic dark generative-art page.

- Palette: vellum lavender `#DED9F7`, deep aubergine `#28243D`, signal coral `#F26B5E`, orbital mint `#4FB7A8`, warm amber `#E5B84B`, and chalk `#F7F3EA`.
- Type: Newsreader for reflective display copy; IBM Plex Mono for labels, measurements, and controls; a restrained system sans stack for body text.
- Layout: the field dominates the viewport. A narrow conservation ledger sits at the right edge on wide screens and becomes a bottom sheet on mobile. The title and prompt float over the field without enclosing everything in cards.
- Signature: mirrored orbital traces visibly bend during a disturbance, while a hairline “invariant axis” remains fixed through the center.
- Motion: one orchestrated settling sequence on load, then continuous low-amplitude movement. Reduced motion renders a stable composition and updates only on direct input.

## Architecture

The simulation is a pure TypeScript module with a seeded pseudo-random generator, deterministic particle creation, bounded integration, and aggregate metrics. Rendering is a separate Canvas 2D module. Browser coordination lives in a small application controller; URL state and text validation are isolated utilities.

The first release is entirely client-side. It stores no personal data and makes no network requests after static assets load. Vite builds the app; Vitest verifies deterministic behavior and URL-state rules. Browser-level checks verify the main interaction and accessible controls.

## Quality Bar

- Responsive from 360px mobile width through large desktop screens.
- No uncaught console errors or build warnings.
- Seed input is limited to 120 characters and whitespace-only input is rejected with actionable copy.
- The simulation remains numerically finite after long runs and clamps extreme pointer forces.
- The repository includes setup instructions, architecture notes, screenshots, and an explicit statement that the work is an authored experiment rather than a model benchmark.

## Deliberate Restraint

The field is the single visual flourish. Controls remain quiet, shadows are avoided, borders are structural, and animation does not leak into every element. The page should still make sense with the canvas unavailable: the title, premise, invariant names, and controls remain readable.

