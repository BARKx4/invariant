import '@fontsource/newsreader/400.css';
import '@fontsource/newsreader/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';

import {
  createBrowserAudioContext,
  isWebAudioSupported,
} from './audio/audio-context';
import {
  createResonanceEngine,
  type ResonanceTransition,
} from './audio/resonance-engine';
import { chooseCuratedSeed } from './core/curated-seeds';
import {
  createField,
  measureField,
  stepField,
  type FieldState,
} from './core/field';
import {
  INVARIANT_NAMES,
  metricsToInvariantReadings,
  type InvariantReadings,
} from './core/invariants';
import {
  createFieldRelations,
  measureSubstrateTransition,
  nextSubstrateLaw,
  type SubstrateLaw,
} from './core/recurrence';
import { createResonanceScore } from './core/resonance';
import { normalizeSeed, readSeed, writeSeed } from './core/seed';
import { resolveShortcut, type ShortcutTargetKind } from './core/shortcuts';
import {
  clientPointToFieldPoint,
  createFieldRenderer,
  type FieldPoint,
  type FieldSubstrateFrame,
} from './render/field-renderer';

const FIELD_CENTER = { x: 0, y: 0 } as const satisfies FieldPoint;
const LABELS = {
  initial: 'Hear this field',
  active: 'Stop resonance',
  replay: 'Hear again',
  retry: 'Try sound again',
  unavailable: 'Sound unavailable',
} as const;
const SUBSTRATE_LAW_NAMES = {
  orbit: 'Orbit',
  lattice: 'Lattice',
  braid: 'Braid',
} as const satisfies Record<SubstrateLaw, string>;
const SUBSTRATE_CANVAS_LABELS = {
  orbit:
    'Orbit substrate law: a living orbital field with a fixed vertical invariant axis. Pointer movement bends mirrored traces; pressing sends a stronger pulse.',
  lattice:
    'Lattice substrate law: the same particles reorganized into a diamond lattice around a fixed vertical invariant axis. Pointer movement bends the lattice; pressing sends a stronger pulse.',
  braid:
    'Braid substrate law: the same particles form five interlaced flowing strands around a fixed vertical invariant axis. Pointer movement bends the braid; pressing sends a stronger pulse.',
} as const satisfies Record<SubstrateLaw, string>;

interface ActiveSubstrateTransition {
  readonly from: SubstrateLaw;
  readonly to: SubstrateLaw;
  readonly startedAt: number;
  readonly sourceState: FieldState;
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);

  if (element === null) {
    throw new Error(`Required interface element is missing: ${selector}`);
  }

  return element;
}

const canvas = requiredElement<HTMLCanvasElement>('#field-canvas');
const form = requiredElement<HTMLFormElement>('#disturbance-form');
const input = requiredElement<HTMLInputElement>('#disturbance');
const errorMessage =
  requiredElement<HTMLParagraphElement>('#disturbance-error');
const statusMessage = requiredElement<HTMLParagraphElement>('#field-status');
const pulseButton = requiredElement<HTMLButtonElement>('#pulse-field');
const motionToggle = requiredElement<HTMLButtonElement>('#motion-toggle');
const lawButton = requiredElement<HTMLButtonElement>('#substrate-law');
const resetButton = requiredElement<HTMLButtonElement>('#reset-field');
const randomizeButton = requiredElement<HTMLButtonElement>('#randomize-field');
const saveButton = requiredElement<HTMLButtonElement>('#save-still');
const resonanceControl =
  requiredElement<HTMLButtonElement>('#resonance-control');
const resonanceAvailability = requiredElement<HTMLParagraphElement>(
  '#resonance-availability',
);
const renderer = createFieldRenderer(canvas);
const reducedMotionQuery = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
);

const ledgerElements = new Map<
  keyof InvariantReadings,
  { readonly reading: HTMLSpanElement; readonly meter: HTMLSpanElement }
>();

for (const name of INVARIANT_NAMES) {
  ledgerElements.set(name, {
    reading: requiredElement<HTMLSpanElement>(`[data-reading="${name}"]`),
    meter: requiredElement<HTMLSpanElement>(`[data-meter="${name}"]`),
  });
}

let field = createField(readSeed(window.location.search));
let substrateLaw: SubstrateLaw = 'orbit';
let fieldRelations = createFieldRelations(field);
let activeSubstrateTransition: ActiveSubstrateTransition | undefined;
let pointer: FieldPoint | undefined;
let pointerPressed = false;
let pulse = 0;
let pulsePoint: FieldPoint | undefined;
let paused = false;
let reducedMotion = reducedMotionQuery.matches;
let animationFrame: number | undefined;
let previousTime = performance.now();
let latestReadings = metricsToInvariantReadings(measureField(field));

input.value = field.seed;

function setStatus(message: string): void {
  statusMessage.textContent = message;
}

function updateResonanceControl(transition: ResonanceTransition): void {
  resonanceControl.disabled = false;

  if (transition.state === 'starting' || transition.state === 'playing') {
    resonanceControl.textContent = LABELS.active;
    setStatus('Rendering this field as sound.');
    return;
  }

  if (transition.state === 'stopping') {
    resonanceControl.textContent =
      transition.reason === 'user' ? LABELS.active : LABELS.initial;
    resonanceControl.disabled = true;
    return;
  }

  if (transition.state === 'failed') {
    resonanceControl.textContent = LABELS.retry;
    setStatus(
      'Sound could not start. Check browser or site audio settings and try again.',
    );
    return;
  }

  if (transition.state === 'disposed') {
    resonanceControl.disabled = true;
    return;
  }

  if (transition.reason === 'initial' || transition.reason === 'field-change') {
    resonanceControl.textContent = LABELS.initial;
    return;
  }

  resonanceControl.textContent = LABELS.replay;

  if (transition.reason === 'completed') {
    setStatus('Resonance complete.');
  } else if (transition.reason === 'user') {
    setStatus('Resonance stopped.');
  } else if (transition.reason === 'interrupted') {
    setStatus('Sound was interrupted. Activate Hear again to retry.');
  }
}

const resonanceEngine = isWebAudioSupported()
  ? createResonanceEngine({
      contextFactory: createBrowserAudioContext,
      onTransition: updateResonanceControl,
    })
  : undefined;

if (resonanceEngine === undefined) {
  resonanceControl.textContent = LABELS.unavailable;
  resonanceControl.disabled = true;
  resonanceAvailability.textContent =
    'Sound is unavailable in this browser. The visual field remains available.';
}

function clearValidation(): void {
  errorMessage.hidden = true;
  errorMessage.textContent = '';
  input.removeAttribute('aria-invalid');
}

function showValidation(message: string): void {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  setStatus(message);
  input.focus();
}

function updateLedger(): void {
  latestReadings = metricsToInvariantReadings(measureField(field));

  for (const name of INVARIANT_NAMES) {
    const value = latestReadings[name];
    const displayValue = Math.round(value * 100)
      .toString()
      .padStart(2, '0');
    const elements = ledgerElements.get(name);

    if (elements === undefined) {
      throw new Error(`Conservation ledger is missing the ${name} reading.`);
    }

    elements.reading.textContent = displayValue;
    elements.reading.setAttribute(
      'aria-label',
      `${name} relative field reading: ${displayValue} out of 100`,
    );
    elements.meter.style.setProperty('--reading', value.toString());
  }
}

function updateSubstrateInterface(): void {
  const lawName = SUBSTRATE_LAW_NAMES[substrateLaw];

  lawButton.textContent = `Law · ${lawName}`;
  lawButton.setAttribute(
    'aria-label',
    `Change substrate law. Current law: ${lawName}.`,
  );
  canvas.setAttribute('aria-label', SUBSTRATE_CANVAS_LABELS[substrateLaw]);
}

function finishSubstrateTransition(): void {
  activeSubstrateTransition = undefined;
  lawButton.removeAttribute('aria-disabled');
}

function restoreOrbit(): void {
  finishSubstrateTransition();
  substrateLaw = 'orbit';
  fieldRelations = createFieldRelations(field);
  updateSubstrateInterface();
}

function createSubstrateFrame(now: number): FieldSubstrateFrame {
  const transition = activeSubstrateTransition;

  if (transition === undefined) {
    return { law: substrateLaw, relations: fieldRelations };
  }

  const progress = measureSubstrateTransition(transition.startedAt, now);

  if (progress >= 1) {
    finishSubstrateTransition();
    return { law: substrateLaw, relations: fieldRelations };
  }

  return {
    law: substrateLaw,
    relations: fieldRelations,
    transition: {
      from: transition.from,
      to: transition.to,
      progress,
      sourceState: transition.sourceState,
    },
  };
}

function renderField(now = performance.now()): void {
  const renderPointer = pulsePoint ?? pointer;
  const substrate = createSubstrateFrame(now);

  if (renderPointer === undefined) {
    renderer.render(field, { pulse, substrate });
  } else {
    renderer.render(field, { pointer: renderPointer, pulse, substrate });
  }

  updateLedger();
}

function fieldPointer(
  strength: number,
  point: FieldPoint | undefined = pointer,
) {
  if (point === undefined) {
    return undefined;
  }

  return { x: point.x, y: point.y, strength };
}

function applyFieldStep(
  deltaTime: number,
  strength: number,
  point: FieldPoint | undefined = pointer,
): void {
  const activePointer = fieldPointer(strength, point);

  field =
    activePointer === undefined
      ? stepField(field, { deltaTime })
      : stepField(field, { deltaTime, pointer: activePointer });
}

function shouldAnimate(): boolean {
  return !paused && !reducedMotion && !document.hidden;
}

function scheduleAnimation(): void {
  if (!shouldAnimate() || animationFrame !== undefined) {
    return;
  }

  previousTime = performance.now();
  animationFrame = window.requestAnimationFrame(animate);
}

function stopAnimation(): void {
  if (animationFrame === undefined) {
    return;
  }

  window.cancelAnimationFrame(animationFrame);
  animationFrame = undefined;
}

function animate(time: number): void {
  animationFrame = undefined;

  if (!shouldAnimate()) {
    return;
  }

  const deltaTime = Math.min(1 / 30, Math.max(0, (time - previousTime) / 1000));
  previousTime = time;
  applyFieldStep(deltaTime, pointerPressed ? 1 : 0.34);
  pulse = Math.max(0, pulse * Math.exp(-deltaTime * 4.8));

  if (pulse <= 0.01) {
    pulsePoint = undefined;
  }

  renderField(time);
  animationFrame = window.requestAnimationFrame(animate);
}

function resetField(announce = true): void {
  void resonanceEngine?.stop('field-change');
  field = createField(field.seed);
  restoreOrbit();
  pulse = 0;
  pulsePoint = undefined;
  renderField();

  if (announce) {
    setStatus(`Field reset for “${field.seed}”.`);
  }
}

function enterField(seed: string, updateUrl: boolean): void {
  void resonanceEngine?.stop('field-change');
  field = createField(seed);
  restoreOrbit();
  input.value = seed;
  pulse = 0;
  pulsePoint = undefined;
  clearValidation();

  if (updateUrl) {
    const nextSearch = writeSeed(seed);

    if (window.location.search !== nextSearch) {
      window.history.pushState(null, '', nextSearch);
    }
  }

  renderField();
  setStatus(`The field now begins with “${seed}”.`);
  scheduleAnimation();
}

function updateMotionControl(): void {
  motionToggle.textContent = paused ? 'Resume motion' : 'Pause motion';
}

function cycleSubstrateLaw(): void {
  if (activeSubstrateTransition !== undefined) {
    return;
  }

  const from = substrateLaw;
  const to = nextSubstrateLaw(from);
  const lawName = SUBSTRATE_LAW_NAMES[to];

  substrateLaw = to;
  updateSubstrateInterface();
  setStatus(`Substrate changed to ${lawName}. Shared relations remain.`);

  if (paused || reducedMotion) {
    renderField();
    return;
  }

  activeSubstrateTransition = {
    from,
    to,
    startedAt: performance.now(),
    sourceState: field,
  };
  lawButton.setAttribute('aria-disabled', 'true');
  renderField(activeSubstrateTransition.startedAt);
  scheduleAnimation();
}

function toggleMotion(): void {
  paused = !paused;
  updateMotionControl();

  if (paused) {
    finishSubstrateTransition();
    stopAnimation();
    setStatus('Motion paused. The field will hold until you resume it.');
  } else {
    setStatus(
      reducedMotion
        ? 'Motion is ready. Reduced motion keeps the field still until you interact.'
        : 'Motion resumed.',
    );
    scheduleAnimation();
  }

  renderField();
}

function pointFromEvent(event: PointerEvent): FieldPoint {
  const bounds = canvas.getBoundingClientRect();

  return clientPointToFieldPoint(event.clientX, event.clientY, {
    left: bounds.left,
    top: bounds.top,
    width: bounds.width,
    height: bounds.height,
  });
}

function applyDirectDisturbance(
  strength: number,
  steps = 1,
  point: FieldPoint | undefined = pointer,
): void {
  if (!paused) {
    for (let step = 0; step < steps; step += 1) {
      applyFieldStep(1 / 60, strength, point);
    }
  }

  renderField();
}

function pulseField(): void {
  pulsePoint = FIELD_CENTER;
  pulse = 1;
  applyDirectDisturbance(1, 3, FIELD_CENTER);
  setStatus(
    paused
      ? 'Centered pulse shown. Motion remains paused.'
      : 'A centered pulse disturbed the field.',
  );
  scheduleAnimation();
}

function shortcutTargetKind(target: EventTarget | null): ShortcutTargetKind {
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  ) {
    return 'editable';
  }

  if (
    target instanceof HTMLButtonElement ||
    target instanceof HTMLAnchorElement
  ) {
    return 'interactive';
  }

  return 'other';
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const result = normalizeSeed(input.value);

  if (!result.ok) {
    showValidation(result.error);
    return;
  }

  enterField(result.value, true);
});

input.addEventListener('input', () => {
  if (!errorMessage.hidden) {
    clearValidation();
  }
});

pulseButton.addEventListener('click', pulseField);
motionToggle.addEventListener('click', toggleMotion);
lawButton.addEventListener('click', cycleSubstrateLaw);
resetButton.addEventListener('click', () => resetField());

resonanceControl.addEventListener('click', () => {
  const engine = resonanceEngine;

  if (engine === undefined) {
    return;
  }

  if (engine.state === 'starting' || engine.state === 'playing') {
    void engine.stop('user');
    return;
  }

  void engine.play(createResonanceScore(field.seed, latestReadings));
});

randomizeButton.addEventListener('click', () => {
  enterField(chooseCuratedSeed(field.seed), true);
});

saveButton.addEventListener('click', () => {
  canvas.toBlob((blob) => {
    if (blob === null) {
      setStatus(
        'The still could not be made. Redraw the field, then try again.',
      );
      return;
    }

    const url = URL.createObjectURL(blob);
    const download = document.createElement('a');
    const filenameSeed = field.seed
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);

    download.href = url;
    download.download = `invariant-${filenameSeed || 'field'}.png`;
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setStatus('Still saved as a PNG.');
  }, 'image/png');
});

canvas.addEventListener('pointermove', (event) => {
  pointer = pointFromEvent(event);

  if (!pointerPressed && pulsePoint !== undefined) {
    pulse = 0;
    pulsePoint = undefined;
  }

  if (paused || reducedMotion) {
    applyDirectDisturbance(pointerPressed ? 1 : 0.34);
  }
});

canvas.addEventListener('pointerdown', (event) => {
  pointer = pointFromEvent(event);
  pointerPressed = true;
  pulse = 1;
  pulsePoint = pointer;
  canvas.setPointerCapture(event.pointerId);
  applyDirectDisturbance(1, 3);
});

canvas.addEventListener('pointerup', (event) => {
  pointerPressed = false;

  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }

  renderField();
});

canvas.addEventListener('pointercancel', () => {
  pointerPressed = false;
  pointer = undefined;
  renderField();
});

canvas.addEventListener('pointerleave', () => {
  if (!pointerPressed) {
    pointer = undefined;
    renderField();
  }
});

document.addEventListener('keydown', (event) => {
  const action = resolveShortcut({
    code: event.code,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
    repeat: event.repeat,
    targetKind: shortcutTargetKind(event.target),
  });

  if (action === undefined) {
    return;
  }

  event.preventDefault();

  if (action === 'toggle-motion') {
    toggleMotion();
    return;
  }

  if (action === 'cycle-substrate-law') {
    cycleSubstrateLaw();
    return;
  }

  resetField();
});

document.addEventListener('visibilitychange', () => {
  void resonanceEngine?.setDocumentHidden(document.hidden);

  if (document.hidden) {
    stopAnimation();
  } else {
    renderField();
    scheduleAnimation();
  }
});

window.addEventListener('pagehide', (event) => {
  void resonanceEngine?.pageHide(event.persisted);
});

window.addEventListener('popstate', () => {
  enterField(readSeed(window.location.search), false);
});

window.addEventListener('resize', () => renderField());

if ('ResizeObserver' in window) {
  const resizeObserver = new ResizeObserver(() => renderField());
  resizeObserver.observe(canvas);
}

reducedMotionQuery.addEventListener('change', (event) => {
  reducedMotion = event.matches;

  if (reducedMotion) {
    finishSubstrateTransition();
    stopAnimation();
    setStatus(
      'Reduced motion is active. The field changes only when you interact.',
    );
  } else {
    setStatus('Continuous low-amplitude motion is active.');
    scheduleAnimation();
  }

  renderField();
});

updateMotionControl();
updateSubstrateInterface();
renderField();

if (reducedMotion) {
  setStatus(
    'Reduced motion is active. The field changes only when you interact.',
  );
} else {
  scheduleAnimation();
}
