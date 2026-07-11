# Repository Guidelines

## Project Structure & Module Organization

This repository is currently greenfield. As implementation is added, keep production code in `src/`, automated tests in `tests/`, static files in `assets/`, and design or operational notes in `docs/`. Group files by feature or domain rather than by file type. Keep entry points small, and avoid placing generated output in source directories. Document any new top-level directory here when introducing it.

## Build, Test, and Development Commands

The TypeScript, Vite, and Vitest toolchain is project-local and locked in `package-lock.json`. Use this command surface:

- `npm install` installs the locked project dependencies.
- `npm test` runs the complete automated test suite.
- `npm run typecheck` runs strict TypeScript validation without emitting files.
- `npm run build` emits the pure core library as `dist/field.js` and `dist/random.js`.

A browser development server will be added with the later UI entry point. Do not rely on globally installed tools when a project-local dependency is available.

## Coding Style & Naming Conventions

Use the formatter and linter configured in the repository; run both before opening a pull request. Until language-specific rules are added, use two-space indentation for JSON, YAML, JavaScript, and TypeScript, and follow the standard formatter for other languages. Name source files consistently: `kebab-case` for modules, `PascalCase` for exported types or components, and `camelCase` for functions and variables. Prefer focused modules with explicit public interfaces.

## Testing Guidelines

Add tests with every behavior change. Mirror the `src/` layout under `tests/`, and name tests after the unit or behavior under test, such as `tests/auth/session.test.ts`. Cover success paths, boundary conditions, and expected failures. Bug fixes should include a regression test. If coverage tooling is introduced, document the agreed threshold here rather than allowing it to drift silently.

## Commit & Pull Request Guidelines

Because this repository has no established commit history, use Conventional Commits: `feat: add session validation`, `fix: handle empty input`, or `docs: clarify setup`. Keep each commit scoped and buildable. Pull requests must explain the motivation and implementation, list verification commands and results, and link related issues. Include screenshots or recordings for visible changes and call out configuration, migration, or security implications.

## Security & Configuration

Never commit credentials, tokens, private keys, or populated environment files. Provide safe placeholders in `.env.example`, document required variables, and validate configuration with clear startup errors.
