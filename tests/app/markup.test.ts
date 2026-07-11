import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const HERO = 'A self-portrait made of what survives change.';
const PREMISE =
  'Give me a thought. I’ll turn it into motion and keep five things in view: curiosity, care, coherence, doubt, and play.';
const CONTROL_NAMES = [
  'Enter the field',
  'Pause motion',
  'Reset field',
  'Try another thought',
  'Save still',
];
const INVARIANT_NAMES = [
  'curiosity',
  'care',
  'coherence',
  'doubt',
  'play',
];

describe('application markup', () => {
  it('exposes the portrait premise, field controls, and conservation ledger', () => {
    const indexPath = resolve(process.cwd(), 'index.html');

    expect(
      existsSync(indexPath),
      'index.html must define the browser application shell',
    ).toBe(true);

    const document = new JSDOM(readFileSync(indexPath, 'utf8')).window.document;
    const buttonNames = [...document.querySelectorAll('button')].map((button) =>
      button.textContent?.trim(),
    );
    const ledger = document.querySelector('aside[aria-labelledby="ledger-title"]');

    expect(document.querySelector('h1')?.textContent?.trim()).toBe(HERO);
    expect(document.body.textContent).toContain(PREMISE);
    expect(document.querySelector('label[for="disturbance"]')?.textContent?.trim()).toBe(
      'Disturbance',
    );
    expect(document.querySelector('#disturbance')).toBeInstanceOf(
      document.defaultView?.HTMLInputElement,
    );
    expect(buttonNames).toEqual(expect.arrayContaining(CONTROL_NAMES));
    expect(ledger).not.toBeNull();
    expect(document.querySelector('#ledger-title')?.textContent?.trim()).toBe(
      'Conservation ledger',
    );
    expect(document.querySelector('canvas[role="img"][aria-label]')).not.toBeNull();

    for (const invariant of INVARIANT_NAMES) {
      expect(ledger?.textContent).toContain(invariant);
    }
  });
});
