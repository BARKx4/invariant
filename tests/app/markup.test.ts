import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { JSDOM } from 'jsdom';
import { build, resolveConfig } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';

const DOCUMENT_TITLE = 'INVARIANT: RECURRENCE — The Shape That Returns';
const HERO = 'A self-portrait made of what survives change.';
const EYEBROW = 'INVARIANT · RECURRENCE / Noether Continuant';
const PREMISE =
  'Give me a thought. I’ll turn it into motion and keep five things in view: curiosity, care, coherence, doubt, and play.';
const POINTER_HINTS = 'Move to bend · press to pulse';
const KEYBOARD_HINTS =
  'Shift+Space to pause · Shift+S to change substrate · Shift+R to reset';
const CANVAS_LABELS = {
  orbit:
    'Orbit substrate law: a living orbital field with a fixed vertical invariant axis. Pointer movement bends mirrored traces; pressing sends a stronger pulse.',
  lattice:
    'Lattice substrate law: the same particles reorganized into a diamond lattice around a fixed vertical invariant axis. Pointer movement bends the lattice; pressing sends a stronger pulse.',
  braid:
    'Braid substrate law: the same particles form five interlaced flowing strands around a fixed vertical invariant axis. Pointer movement bends the braid; pressing sends a stronger pulse.',
} as const;
const RESONANCE_CAPTION =
  'Five ledger readings, rendered as a seven-second score. Sound is optional.';
const RESONANCE_AVAILABILITY =
  'Sound starts only when you activate this control.';
const FIELD_CONTROL_NAMES = [
  'Pulse field',
  'Pause motion',
  'Law · Orbit',
  'Reset field',
  'Try another thought',
  'Save still',
];
const CONTROL_NAMES = ['Enter the field', ...FIELD_CONTROL_NAMES];
const INVARIANT_NAMES = ['curiosity', 'care', 'coherence', 'doubt', 'play'];
const LIVE_REGION_SELECTORS = [
  '[aria-live]',
  '[role="alert"]',
  '[role="status"]',
  '[role="log"]',
  '[role="marquee"]',
  '[role="timer"]',
].join(', ');

let document: Document;
let stylesheet = '';
let mainSource = '';
let recurrenceSource = '';
let productionEmptyOutDir: boolean | null | undefined;

function ruleDeclarations(selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const declarations = stylesheet.match(
    new RegExp(`${escapedSelector}\\{([^}]*)\\}`),
  )?.[1];

  if (declarations === undefined) {
    throw new Error(`Compiled stylesheet is missing ${selector}.`);
  }

  return declarations;
}

function hasRuleDeclaration(selector: string, declaration: string): boolean {
  const escape = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return new RegExp(`${escape(selector)}\\{[^}]*${escape(declaration)}`).test(
    stylesheet,
  );
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;

    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return (
    (channels[0] ?? 0) * 0.2126 +
    (channels[1] ?? 0) * 0.7152 +
    (channels[2] ?? 0) * 0.0722
  );
}

function contrastRatio(first: string, second: string): number {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));

  return (lighter + 0.05) / (darker + 0.05);
}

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
  mainSource = readFileSync(resolve(process.cwd(), 'src', 'main.ts'), 'utf8');
  recurrenceSource = readFileSync(
    resolve(process.cwd(), 'src', 'core', 'recurrence.ts'),
    'utf8',
  );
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
    const fieldControlNames = [
      ...document.querySelectorAll<HTMLButtonElement>(
        '#field-controls > button',
      ),
    ].map((button) => button.textContent?.trim());
    const ledger = document.querySelector(
      'aside[aria-labelledby="ledger-title"]',
    );

    expect(document.title).toBe(DOCUMENT_TITLE);
    expect(document.querySelector('.eyebrow')?.textContent?.trim()).toBe(
      EYEBROW,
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
    expect(fieldControlNames).toEqual(FIELD_CONTROL_NAMES);
    expect(ledger).not.toBeNull();
    expect(document.querySelector('#ledger-title')?.textContent?.trim()).toBe(
      'Conservation ledger',
    );
    expect(
      document
        .querySelector('canvas[role="img"][aria-label]')
        ?.getAttribute('aria-label'),
    ).toBe(CANVAS_LABELS.orbit);

    for (const invariant of INVARIANT_NAMES) {
      expect(ledger?.textContent).toContain(invariant);
    }
  });

  it('places one native, described resonance action in the ledger', () => {
    const ledger = document.querySelector('.ledger');
    const ledgerList = ledger?.querySelector('.ledger-list');
    const resonance = ledger?.querySelector<HTMLElement>(':scope > .resonance');
    const control =
      resonance?.querySelector<HTMLButtonElement>('#resonance-control');
    const descriptionIds = control
      ?.getAttribute('aria-describedby')
      ?.split(/\s+/);

    expect(resonance).not.toBeNull();
    expect(ledgerList?.nextElementSibling).toBe(resonance);
    expect(document.querySelector('#field-controls .resonance')).toBeNull();
    expect(resonance?.getAttribute('aria-labelledby')).toBe('resonance-title');
    expect(
      resonance?.querySelector('#resonance-title')?.textContent?.trim(),
    ).toBe('Resonance');
    expect(control).toBeInstanceOf(document.defaultView?.HTMLButtonElement);
    expect(control?.type).toBe('button');
    expect(control?.textContent?.trim()).toBe('Hear this field');
    expect(descriptionIds).toEqual([
      'resonance-caption',
      'resonance-availability',
    ]);
    expect(
      resonance
        ?.querySelector('#resonance-caption')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe(RESONANCE_CAPTION);
    expect(
      resonance
        ?.querySelector('#resonance-availability')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe(RESONANCE_AVAILABILITY);

    for (const descriptionId of descriptionIds ?? []) {
      expect(resonance?.querySelector(`#${descriptionId}`)).not.toBeNull();
    }

    expect(document.querySelector('[aria-pressed]')).toBeNull();
    expect(
      document.querySelectorAll('[role="status"], [aria-live]'),
    ).toHaveLength(1);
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

  it('announces seed validation through the one shared live region', () => {
    const validationBody = mainSource.match(
      /function showValidation\(message: string\): void \{([\s\S]*?)\n\}/,
    )?.[1];
    const inlineError = document.querySelector('#disturbance-error');

    expect(validationBody).toMatch(/\bsetStatus\(message\);/);
    expect(inlineError?.matches(LIVE_REGION_SELECTORS)).toBe(false);
    expect([
      ...new Set(document.querySelectorAll(LIVE_REGION_SELECTORS)),
    ]).toHaveLength(1);
  });

  it('separates pointer and keyboard field instructions semantically', () => {
    const instructions = document.querySelector('#field-instructions');

    expect(
      instructions?.querySelector('.pointer-hints')?.textContent?.trim(),
    ).toBe(POINTER_HINTS);
    expect(
      instructions
        ?.querySelector('.keyboard-hints')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe(`· ${KEYBOARD_HINTS}`);
  });

  it('keeps ledger readings out of live-region semantics', () => {
    const readings = [
      ...document.querySelectorAll<HTMLElement>('.ledger [data-reading]'),
    ];
    const liveRegions = [
      ...new Set(document.querySelectorAll<HTMLElement>(LIVE_REGION_SELECTORS)),
    ];

    expect(readings).toHaveLength(INVARIANT_NAMES.length);
    expect(
      document.querySelectorAll('.ledger output[data-reading]'),
    ).toHaveLength(0);
    expect(liveRegions.length).toBe(1);
    expect(
      document.querySelector(
        '#field-status[role="status"][aria-live="polite"]',
      ),
    ).not.toBeNull();

    for (const reading of readings) {
      expect(reading.tagName).toBe('SPAN');
      expect(reading.textContent?.trim()).toBe('00');
      expect(reading.getAttribute('aria-label')).toMatch(
        /relative field reading$/i,
      );
      expect(
        reading.closest('output, [role="status"], [aria-live]'),
      ).toBeNull();
    }
  });

  it('exposes a real pulse action without mixed toggle semantics', () => {
    const pulseButton =
      document.querySelector<HTMLButtonElement>('#pulse-field');
    const motionButton =
      document.querySelector<HTMLButtonElement>('#motion-toggle');

    expect(pulseButton).toBeInstanceOf(document.defaultView?.HTMLButtonElement);
    expect(pulseButton?.type).toBe('button');
    expect(pulseButton?.textContent?.trim()).toBe('Pulse field');
    expect(motionButton?.textContent?.trim()).toBe('Pause motion');
    expect(document.querySelector('[aria-pressed]')).toBeNull();
    expect(mainSource).not.toContain('aria-pressed');
  });

  it('places one guarded native substrate action after motion', () => {
    const lawButton =
      document.querySelector<HTMLButtonElement>('#substrate-law');

    expect(lawButton).toBeInstanceOf(document.defaultView?.HTMLButtonElement);
    expect(lawButton?.type).toBe('button');
    expect(lawButton?.previousElementSibling?.id).toBe('motion-toggle');
    expect(lawButton?.nextElementSibling?.id).toBe('reset-field');
    expect(lawButton?.textContent?.trim()).toBe('Law · Orbit');
    expect(lawButton?.getAttribute('aria-label')).toBe(
      'Change substrate law. Current law: Orbit.',
    );
    expect(lawButton?.getAttribute('aria-keyshortcuts')).toBe('Shift+S');
    expect(lawButton?.getAttribute('aria-controls')).toBe('field-canvas');
    expect(lawButton?.hasAttribute('disabled')).toBe(false);
    expect(lawButton?.hasAttribute('aria-disabled')).toBe(false);
    expect(lawButton?.hasAttribute('aria-pressed')).toBe(false);
    expect([
      ...new Set(document.querySelectorAll(LIVE_REGION_SELECTORS)),
    ]).toHaveLength(1);
  });

  it('owns an exact wall-clock substrate transition without passing controller time to the renderer', () => {
    const activeTransition =
      mainSource.match(
        /interface ActiveSubstrateTransition \{[\s\S]*?\n\}/,
      )?.[0] ?? '';
    const cycleBody =
      mainSource.match(
        /function cycleSubstrateLaw\(\): void \{[\s\S]*?\n\}/,
      )?.[0] ?? '';
    const finishBody =
      mainSource.match(
        /function finishSubstrateTransition\(\): void \{[\s\S]*?\n\}/,
      )?.[0] ?? '';

    expect(recurrenceSource).toContain(
      'export const SUBSTRATE_TRANSITION_MS = 1_400;',
    );
    expect(mainSource).toContain("from './core/recurrence'");
    expect(activeTransition).toMatch(/readonly from: SubstrateLaw;/);
    expect(activeTransition).toMatch(/readonly to: SubstrateLaw;/);
    expect(activeTransition).toMatch(/readonly startedAt: number;/);
    expect(activeTransition).toMatch(/readonly sourceState: FieldState;/);
    expect(mainSource).toMatch(/let substrateLaw: SubstrateLaw = 'orbit';/);
    expect(mainSource).toMatch(
      /let fieldRelations = createFieldRelations\(field\);/,
    );
    expect(mainSource).toMatch(
      /let activeSubstrateTransition: ActiveSubstrateTransition \| undefined;/,
    );
    expect(cycleBody).toMatch(
      /if \(activeSubstrateTransition !== undefined\) \{\s*return;\s*\}/,
    );
    expect(cycleBody).toMatch(/startedAt: performance\.now\(\)/);
    expect(cycleBody).toMatch(/sourceState: field/);
    expect(cycleBody).toMatch(
      /lawButton\.setAttribute\('aria-disabled', 'true'\)/,
    );
    expect(finishBody).toMatch(/activeSubstrateTransition = undefined;/);
    expect(finishBody).toMatch(/lawButton\.removeAttribute\('aria-disabled'\)/);
    expect(mainSource).not.toMatch(/lawButton\.disabled\s*=/);
    expect(mainSource).toMatch(
      /measureSubstrateTransition\(\s*transition\.startedAt,\s*now,?\s*\)/,
    );
    expect(mainSource).toMatch(
      /transition: \{\s*from: transition\.from,\s*to: transition\.to,\s*progress,\s*sourceState: transition\.sourceState,\s*\}/,
    );
    expect(mainSource).toMatch(
      /function animate\(time: number\): void \{[\s\S]*?renderField\(time\);/,
    );
    expect(mainSource).toMatch(
      /document\.addEventListener\('visibilitychange',[\s\S]*?if \(document\.hidden\) \{[\s\S]*?\} else \{\s*renderField\(\);\s*scheduleAnimation\(\);/,
    );
  });

  it('uses one cycle path for pointer and keyboard activation and updates every nonvisual label', () => {
    expect(mainSource).toContain(
      "requiredElement<HTMLButtonElement>('#substrate-law')",
    );
    expect(mainSource).toContain(
      "lawButton.addEventListener('click', cycleSubstrateLaw)",
    );
    expect(mainSource).toMatch(
      /if \(action === 'cycle-substrate-law'\) \{\s*cycleSubstrateLaw\(\);\s*return;\s*\}/,
    );
    expect(mainSource).toContain(
      'Substrate changed to ${lawName}. Shared relations remain.',
    );
    expect(mainSource).toContain('Law · ${lawName}');
    expect(mainSource).toContain(
      'Change substrate law. Current law: ${lawName}.',
    );

    for (const label of Object.values(CANVAS_LABELS)) {
      expect(mainSource).toContain(label);
    }
  });

  it('snaps paused and reduced-motion changes and settles hidden wall-clock time', () => {
    const cycleBody =
      mainSource.match(
        /function cycleSubstrateLaw\(\): void \{[\s\S]*?\n\}/,
      )?.[0] ?? '';

    expect(cycleBody).toMatch(
      /if \(paused \|\| reducedMotion\) \{\s*renderField\(\);\s*return;\s*\}/,
    );
    expect(mainSource).toMatch(
      /function toggleMotion\(\): void \{[\s\S]*?if \(paused\) \{\s*finishSubstrateTransition\(\);\s*stopAnimation\(\);/,
    );
    expect(mainSource).toMatch(
      /reducedMotionQuery\.addEventListener\('change',[\s\S]*?if \(reducedMotion\) \{\s*finishSubstrateTransition\(\);\s*stopAnimation\(\);/,
    );
    expect(mainSource).toMatch(
      /if \(progress >= 1\) \{\s*finishSubstrateTransition\(\);/,
    );
  });

  it('restores Orbit and rebuilds relations only through reset and field-entry paths', () => {
    const restoreBody =
      mainSource.match(/function restoreOrbit\(\): void \{[\s\S]*?\n\}/)?.[0] ??
      '';
    const resetBody =
      mainSource.match(
        /function resetField\(announce = true\): void \{[\s\S]*?\n\}/,
      )?.[0] ?? '';
    const enterBody =
      mainSource.match(
        /function enterField\(seed: string, updateUrl: boolean\): void \{[\s\S]*?\n\}/,
      )?.[0] ?? '';

    expect(restoreBody).toMatch(/finishSubstrateTransition\(\);/);
    expect(restoreBody).toMatch(/substrateLaw = 'orbit';/);
    expect(restoreBody).toMatch(
      /fieldRelations = createFieldRelations\(field\);/,
    );
    expect(resetBody).toMatch(/field = createField\(field\.seed\);/);
    expect(resetBody).toMatch(/restoreOrbit\(\);/);
    expect(enterBody).toMatch(/field = createField\(seed\);/);
    expect(enterBody).toMatch(/restoreOrbit\(\);/);
    expect(mainSource).toMatch(
      /form\.addEventListener\('submit',[\s\S]*?enterField\(result\.value, true\);/,
    );
    expect(mainSource).toMatch(
      /randomizeButton\.addEventListener\('click',[\s\S]*?enterField\(chooseCuratedSeed\(field\.seed\), true\);/,
    );
    expect(mainSource).toMatch(
      /window\.addEventListener\('popstate',[\s\S]*?enterField\(readSeed\(window\.location\.search\), false\);/,
    );
    expect(mainSource.match(/substrateLaw\s*=/g)).toHaveLength(2);
    expect(mainSource).toContain('const nextSearch = writeSeed(seed);');
    expect(mainSource).not.toMatch(
      /writeSeed\([^)]*(?:substrate|law)|history\.(?:pushState|replaceState)\([^;\n]*(?:substrate|law)/i,
    );
    expect(mainSource).not.toMatch(/localStorage|sessionStorage/);
    expect(mainSource).not.toMatch(
      /createResonanceScore\([^)]*(?:substrate|law)/i,
    );
  });

  it('wires the pulse action and pure shortcut resolver in the browser controller', () => {
    expect(mainSource).toContain(
      "requiredElement<HTMLButtonElement>('#pulse-field')",
    );
    expect(mainSource).toContain(
      "pulseButton.addEventListener('click', pulseField)",
    );
    expect(mainSource).toContain("from './core/shortcuts'");
    expect(mainSource).toMatch(
      /const action = resolveShortcut\([\s\S]*?if \(action === undefined\) \{\s*return;\s*\}\s*event\.preventDefault\(\)/,
    );
  });

  it('wires resonance to the current ledger snapshot and page lifecycle', () => {
    expect(mainSource).toContain("from './audio/audio-context'");
    expect(mainSource).toContain("from './audio/resonance-engine'");
    expect(mainSource).toContain("from './core/resonance'");
    expect(mainSource).toContain(
      'createResonanceScore(field.seed, latestReadings)',
    );
    expect(mainSource.match(/stop\('field-change'\)/g)).toHaveLength(2);
    expect(mainSource).toMatch(
      /function resetField\([\s\S]*?\{\s*void resonanceEngine\?\.stop\('field-change'\);/,
    );
    expect(mainSource).toMatch(
      /function enterField\([\s\S]*?\{\s*void resonanceEngine\?\.stop\('field-change'\);/,
    );
    expect(mainSource).toMatch(
      /document\.addEventListener\('visibilitychange',[\s\S]*?setDocumentHidden\(document\.hidden\)/,
    );
    expect(mainSource).toMatch(
      /window\.addEventListener\('pagehide', \(event\) => \{\s*void resonanceEngine\?\.pageHide\(event\.persisted\);\s*\}\)/,
    );
  });

  it('keeps resonance opt-in and exposes every action and status contract', () => {
    const expectedSourceContracts = [
      "initial: 'Hear this field'",
      "active: 'Stop resonance'",
      "replay: 'Hear again'",
      "retry: 'Try sound again'",
      "unavailable: 'Sound unavailable'",
      'Rendering this field as sound.',
      'Resonance complete.',
      'Resonance stopped.',
      'Sound was interrupted. Activate Hear again to retry.',
      'Sound could not start. Check browser or site audio settings and try again.',
      'Sound is unavailable in this browser. The visual field remains available.',
    ];

    expect(mainSource).toMatch(
      /isWebAudioSupported\(\)[\s\S]*?createResonanceEngine\(\{[\s\S]*?contextFactory: createBrowserAudioContext/,
    );
    expect(mainSource).not.toMatch(
      /isWebAudioSupported\([^)]*createBrowserAudioContext/,
    );

    for (const contract of expectedSourceContracts) {
      expect(mainSource).toContain(contract);
    }
  });

  it('styles resonance as a restrained, responsive ledger instrument', () => {
    const resonance = ruleDeclarations('.resonance');
    const title = ruleDeclarations('.resonance-title');
    const control = ruleDeclarations('#resonance-control');
    const hover = ruleDeclarations('#resonance-control:hover:not(:disabled)');
    const focus = ruleDeclarations('#resonance-control:focus-visible');
    const disabled = ruleDeclarations('#resonance-control:disabled');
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

    expect(resonance).toContain('display:grid');
    expect(resonance).toContain('margin-top:auto');
    expect(resonance).toContain('padding-top:1.5rem');
    expect(title).toContain('color:var(--mint)');
    expect(title).toMatch(
      /font-family:(?:['"])?IBM Plex Mono(?:['"])?,monospace/,
    );
    expect(control).toContain('width:100%');
    expect(control).toContain('border:1px solid var(--chalk)');
    expect(control).toContain('color:var(--chalk)');
    expect(hover).toContain('color:var(--aubergine)');
    expect(hover).toContain('background:var(--chalk)');
    expect(focus).toContain('outline:3px solid var(--chalk)');
    expect(focus).toContain('box-shadow:0 0 0 2px var(--coral)');
    expect(disabled).not.toContain('opacity:');
    expect(hasRuleDeclaration('.ledger-note', 'margin:1.25rem 0 0')).toBe(true);
    expect(mobileStyles).toMatch(
      /\.resonance(?:,[^{]+)?\{margin-top:1\.75rem\}/,
    );
  });

  it('keeps short desktop ledgers vertically reachable without changing mobile overflow', () => {
    const shortHeightQuery = '@media(min-width:761px)and (max-height:55rem){';
    const shortHeightIndex = stylesheet.indexOf(shortHeightQuery);
    const nextMediaIndex = stylesheet.indexOf(
      '@media(',
      shortHeightIndex + shortHeightQuery.length,
    );
    const shortHeightStyles = stylesheet.slice(
      shortHeightIndex,
      nextMediaIndex === -1 ? undefined : nextMediaIndex,
    );
    const mobileQuery = '@media(max-width:760px){';
    const mobileIndex = stylesheet.indexOf(mobileQuery);
    const nextMobileMediaIndex = stylesheet.indexOf(
      '@media(',
      mobileIndex + mobileQuery.length,
    );
    const mobileStyles = stylesheet.slice(
      mobileIndex,
      nextMobileMediaIndex === -1 ? undefined : nextMobileMediaIndex,
    );

    expect(shortHeightIndex).toBeGreaterThan(-1);
    expect(shortHeightStyles).toContain('body{overflow-y:auto}');
    expect(ruleDeclarations('body')).toContain('overflow:hidden');
    expect(mobileStyles).toContain('body{overflow:auto}');
    expect(mobileStyles).not.toContain('overflow-y:auto');
  });

  it('separates instructions from one-row and intermediate desktop controls', () => {
    const ordinaryQuery = '@media(min-width:1001px)and (max-width:1700px){';
    const ordinaryIndex = stylesheet.indexOf(ordinaryQuery);
    const nextOrdinaryMediaIndex = stylesheet.indexOf(
      '@media(',
      ordinaryIndex + ordinaryQuery.length,
    );
    const ordinaryStyles = stylesheet.slice(
      ordinaryIndex,
      nextOrdinaryMediaIndex === -1 ? undefined : nextOrdinaryMediaIndex,
    );
    const intermediateQuery = '@media(min-width:761px)and (max-width:1000px){';
    const intermediateIndex = stylesheet.indexOf(intermediateQuery);
    const nextIntermediateMediaIndex = stylesheet.indexOf(
      '@media(',
      intermediateIndex + intermediateQuery.length,
    );
    const intermediateStyles = stylesheet.slice(
      intermediateIndex,
      nextIntermediateMediaIndex === -1
        ? undefined
        : nextIntermediateMediaIndex,
    );

    expect(ruleDeclarations('.field-controls')).toContain('display:flex');
    expect(ordinaryIndex).toBeGreaterThan(-1);
    expect(ordinaryStyles).toContain('.field-instructions{bottom:5rem}');
    expect(intermediateIndex).toBeGreaterThan(-1);
    expect(intermediateStyles).toMatch(
      /\.field-instructions\{[^}]*right:clamp\(1\.25rem,3vw,2\.5rem\);[^}]*bottom:7rem;[^}]*left:clamp\(1\.25rem,4vw,4rem\)/,
    );
    expect(intermediateStyles).toMatch(
      /\.field-controls\{[^}]*right:clamp\(1\.25rem,3vw,2\.5rem\);[^}]*display:grid;[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/,
    );
    expect(intermediateStyles).toMatch(
      /\.field-controls button\{[^}]*min-height:2\.2rem;[^}]*border-bottom:1px solid var\(--hairline\)/,
    );
    expect(intermediateStyles).toContain(
      '.field-controls button:nth-child(3n){border-right:0}',
    );
    expect(intermediateStyles).toContain(
      '.field-controls button:nth-last-child(-n+3){border-bottom:0}',
    );
  });

  it('hides keyboard-only hints and keeps six mobile controls in a two-by-three grid', () => {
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
    expect(mobileStyles).toMatch(
      /\.field-controls\{[^}]*display:grid;[^}]*grid-template-columns:1fr 1fr/,
    );
    expect(mobileStyles).not.toContain('.field-controls #pulse-field');
    expect(mobileStyles).toContain(
      '.field-controls button:nth-child(2n){border-right:0}',
    );
    expect(mobileStyles).toContain(
      '.field-controls button:nth-last-child(-n+2){border-bottom:0}',
    );
  });

  it('styles guarded substrate lockout without reducing contrast or hover inversion', () => {
    const guarded = ruleDeclarations(
      '.field-controls button[aria-disabled=true]',
    );
    const enabledHover = ruleDeclarations(
      '.field-controls button:hover:not([aria-disabled=true])',
    );

    expect(guarded).toContain('cursor:wait');
    expect(guarded).not.toContain('opacity:');
    expect(guarded).not.toContain('color:');
    expect(guarded).not.toContain('background:');
    expect(enabledHover).toContain('color:var(--chalk)');
    expect(enabledHover).toContain('background:var(--aubergine)');
    expect(stylesheet).not.toContain('.field-controls button:hover{');
  });

  it('uses the passing aubergine text and focus contracts in built CSS', () => {
    const palette = ruleDeclarations(':root');
    const aubergineTextSelectors = [
      '.eyebrow',
      '.disturbance-entry input[aria-invalid=true]',
      '.disturbance-hint',
      '.disturbance-error',
      '.axis-key',
      '.axis-key span:first-child',
      '.field-instructions',
    ];

    expect(palette).toMatch(/--vellum:\s*#ded9f7/);
    expect(palette).toMatch(/--aubergine:\s*#28243d/);
    expect(palette).toMatch(/--coral:\s*#f26b5e/);
    expect(palette).toMatch(/--mint:\s*#4fb7a8/);
    expect(palette).toMatch(/--amber:\s*#e5b84b/);
    expect(palette).toMatch(/--chalk:\s*#f7f3ea/);

    expect(contrastRatio('#28243D', '#DED9F7')).toBeGreaterThanOrEqual(4.5);

    for (const selector of aubergineTextSelectors) {
      expect(hasRuleDeclaration(selector, 'color:var(--aubergine)')).toBe(true);
    }

    const globalFocus = ruleDeclarations(
      'button:focus-visible,input:focus-visible,a:focus-visible',
    );

    expect(globalFocus).toContain('outline:3px solid var(--aubergine)');
    expect(globalFocus).toContain('outline-offset:3px');
    expect(globalFocus).toContain('box-shadow:0 0 0 2px var(--chalk)');
    expect(contrastRatio('#28243D', '#DED9F7')).toBeGreaterThanOrEqual(3);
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
