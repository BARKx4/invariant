import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { JSDOM } from 'jsdom';
import { build, resolveConfig } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const HERO = 'A self-portrait made of what survives change.';
const PREMISE =
  'Give me a thought. I’ll turn it into motion and keep five things in view: curiosity, care, coherence, doubt, and play.';
const POINTER_HINTS = 'Move to bend · press to pulse';
const KEYBOARD_HINTS = 'Space to pause · R to reset';
const CONTROL_NAMES = [
  'Enter the field',
  'Pause motion',
  'Reset field',
  'Try another thought',
  'Save still',
];
const INVARIANT_NAMES = ['curiosity', 'care', 'coherence', 'doubt', 'play'];

let document: Document;
let stylesheet = '';
let productionEmptyOutDir: boolean | null | undefined;

beforeAll(async () => {
  await build({
    logLevel: 'silent',
    build: {
      emptyOutDir: false,
    },
  });

  const indexPath = resolve(process.cwd(), 'dist', 'index.html');
  const productionConfig = await resolveConfig({ logLevel: 'silent' }, 'build');

  expect(
    existsSync(indexPath),
    'dist/index.html must be emitted by the production application build',
  ).toBe(true);

  document = new JSDOM(readFileSync(indexPath, 'utf8')).window.document;
  productionEmptyOutDir = productionConfig.build.emptyOutDir;

  const stylesheetHref = document
    .querySelector<HTMLLinkElement>('link[rel="stylesheet"]')
    ?.getAttribute('href');

  if (stylesheetHref === null || stylesheetHref === undefined) {
    throw new Error('The production page must link its compiled stylesheet.');
  }

  const stylesheetPath = resolve(
    process.cwd(),
    'dist',
    stylesheetHref.replace(/^\//, ''),
  );
  stylesheet = readFileSync(stylesheetPath, 'utf8');
});

describe('application markup', () => {
  it('exposes the portrait premise, field controls, and conservation ledger', () => {
    const buttonNames = [...document.querySelectorAll('button')].map((button) =>
      button.textContent?.trim(),
    );
    const ledger = document.querySelector(
      'aside[aria-labelledby="ledger-title"]',
    );

    expect(document.querySelector('h1')?.textContent?.trim()).toBe(HERO);
    expect(
      document
        .querySelector('.premise')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe(PREMISE);
    expect(
      document.querySelector('label[for="disturbance"]')?.textContent?.trim(),
    ).toBe('Disturbance');
    expect(document.querySelector('#disturbance')).toBeInstanceOf(
      document.defaultView?.HTMLInputElement,
    );
    expect(buttonNames).toEqual(expect.arrayContaining(CONTROL_NAMES));
    expect(ledger).not.toBeNull();
    expect(document.querySelector('#ledger-title')?.textContent?.trim()).toBe(
      'Conservation ledger',
    );
    expect(
      document.querySelector('canvas[role="img"][aria-label]'),
    ).not.toBeNull();

    for (const invariant of INVARIANT_NAMES) {
      expect(ledger?.textContent).toContain(invariant);
    }
  });

  it('leaves code-point seed length validation to the shared validator', () => {
    const seedInput = document.querySelector<HTMLInputElement>('#disturbance');
    const descriptions = seedInput
      ?.getAttribute('aria-describedby')
      ?.split(/\s+/);

    expect(seedInput?.hasAttribute('maxlength')).toBe(false);
    expect(descriptions).toEqual(
      expect.arrayContaining(['disturbance-hint', 'disturbance-error']),
    );
  });

  it('separates pointer and keyboard field instructions semantically', () => {
    const instructions = document.querySelector('#field-instructions');

    expect(
      instructions?.querySelector('.pointer-hints')?.textContent?.trim(),
    ).toBe(POINTER_HINTS);
    expect(
      instructions?.querySelector('.keyboard-hints')?.textContent,
    ).toContain(KEYBOARD_HINTS);
  });

  it('hides keyboard-only field instructions at the mobile breakpoint', () => {
    const mobileBreakpointIndex = stylesheet.indexOf(
      '@media(max-width:760px){',
    );
    const nextMediaIndex = stylesheet.indexOf(
      '@media(',
      mobileBreakpointIndex + 1,
    );
    const mobileStyles = stylesheet.slice(
      mobileBreakpointIndex,
      nextMediaIndex === -1 ? undefined : nextMediaIndex,
    );

    expect(mobileBreakpointIndex).toBeGreaterThan(-1);
    expect(mobileStyles).toContain('.keyboard-hints{display:none}');
  });

  it('keeps the final disturbance focus rule visible and unambiguous', () => {
    const baseRuleIndex = stylesheet.lastIndexOf('.disturbance-entry input{');
    const focusRuleIndex = stylesheet.lastIndexOf(
      '.disturbance-entry input:focus-visible{',
    );
    const focusDeclarations = stylesheet.match(
      /\.disturbance-entry input:focus-visible\{([^}]*)\}/,
    )?.[1];

    expect(focusRuleIndex).toBeGreaterThan(baseRuleIndex);
    expect(focusDeclarations).toContain('outline:2px solid var(--aubergine)');
    expect(focusDeclarations).toContain('outline-offset:4px');
  });

  it('preserves existing production output during builds', () => {
    expect(productionEmptyOutDir).toBe(false);
  });
});
