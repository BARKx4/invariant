# Repository Guidelines

## Project Structure & Module Organization

`index.html` is the semantic browser shell and `src/main.ts` is the small application controller. Keep deterministic, DOM-free simulation and seed logic in `src/core/`; keep Canvas 2D projection and drawing in `src/render/`; keep shared presentation rules in `src/styles.css`. Mirror those domains under `tests/`. Vite-served static files belong in `public/`, curated repository images in `docs/images/`, and design or operational notes in `docs/`. GitHub Actions workflows live in `.github/workflows/`. Generated `dist/`, local browser evidence under `output/`, and dependency folders stay untracked.

## Build, Test, and Development Commands

Use the project-local Node.js 24+ toolchain:

- `npm install` installs dependencies from the checked-in manifest and lockfile.
- `npm run dev` starts the Vite development server.
- `npm test` runs the complete Vitest suite once.
- `npm run lint` runs ESLint with zero warnings allowed.
- `npm run typecheck` runs strict TypeScript validation without emitting files.
- `npm run build` creates the production application in `dist/`.
- `npm run preview` serves the current production build locally.
- `npm run check` runs formatting validation, lint, tests, typechecking, and build.

Use `npm run format` before committing and `npm run format:check` for a non-mutating check. Do not rely on globally installed tools.

## Coding and Testing Conventions

Prettier is authoritative for formatting. Use focused modules, explicit exported interfaces, `kebab-case` filenames, `PascalCase` exported types, and `camelCase` functions and variables. Preserve the boundary between pure field logic, rendering, and browser coordination.

Add tests with every behavior change. Bug fixes require a regression test. Cover deterministic success paths, boundaries, invalid input, numerical safety, production markup, and expected failures. Keep tests independent of wall-clock timing where possible.

## Commits, Pull Requests, and Safety

Use Conventional Commits such as `feat: add field control` or `fix: clamp pointer force`. Keep commits scoped and buildable. Pull requests must explain motivation, list exact verification commands and results, link related issues, and include screenshots for visible changes.

Never commit credentials, populated environment files, generated builds, or local browser artifacts. The application is client-side; call out any future storage, network, privacy, configuration, or migration implications explicitly.
