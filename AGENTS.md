# Repository Guidelines

## Project Structure & Module Organization

`index.html` is the shell; `src/main.ts` owns browser coordination. Put deterministic DOM-free logic in `src/core/`, Canvas work in `src/render/`, and Web Audio in `src/audio/`; sound never drives visuals. `src/core/recurrence.ts` owns law order, timing, and stable relations; `src/render/substrate-laws.ts` owns pure projection and interpolation. Substrates affect rendering only—not simulation, pointer physics, seed/URL state, or sound. `src/core/shortcuts.ts` keeps guarded Shift+Space, Shift+S, and Shift+R actions for motion, substrate, and reset. Use `src/styles.css` and `tests/` for styling and mirrored tests; `worker/`, `build/`, `scripts/`, and `.openai/` for Sites; `public/`, `docs/`, and `.github/workflows/` for assets, documentation, and workflows. Keep builds, dependencies, and `output/` evidence untracked.

## Build, Test, and Development Commands

Use the project-local Node.js 24+ toolchain:

- `npm install` installs dependencies from the checked-in manifest and lockfile.
- `npm run dev` starts the Vite development server.
- `npm test` runs the complete Vitest suite once.
- `npm run lint` runs ESLint with zero warnings allowed.
- `npm run typecheck` runs strict TypeScript validation without emitting files.
- `npm run build` creates the production application in `dist/`.
- `npm run build:sites` preserves existing output while creating the conventional client, Worker, and hosting metadata artifact.
- `npm run verify:sites` verifies the built artifact contract and Worker delegation.
- `npm run preview` serves the current production build locally.
- `npm run check` runs formatting validation, lint, tests, typechecking, both builds, and Sites verification.

Use `npm run format` before committing and `npm run format:check` for a non-mutating check. Do not rely on globally installed tools.

## Coding and Testing Conventions

Prettier is authoritative for formatting. Use focused modules, explicit exported interfaces, `kebab-case` filenames, `PascalCase` exported types, and `camelCase` functions and variables. Preserve these core, projection/rendering, audio, and controller boundaries.

Add tests with every behavior change. Bug fixes require a regression test. Cover deterministic success paths, boundaries, invalid input, numerical safety, production markup, and expected failures. Keep tests independent of wall-clock timing where possible.

## Commits, Pull Requests, and Safety

Use Conventional Commits such as `feat: add field control` or `fix: clamp pointer force`. Keep commits scoped and buildable. Pull requests must explain motivation, list exact verification commands and results, link related issues, and include screenshots for visible changes.

Never commit credentials, populated environment files, generated builds, or local browser artifacts. Sound must remain explicit, local-only, and silent by default; document any future storage, network, privacy, audio-device, configuration, or migration implications.
