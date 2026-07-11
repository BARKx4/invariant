import '@fontsource/newsreader/400.css';
import '@fontsource/newsreader/500.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';

import { createField, measureField, stepField } from './core/field';
import { normalizeSeed, readSeed, writeSeed } from './core/seed';
import {
  clientPointToFieldPoint,
  createFieldRenderer,
  metricsToInvariantReadings,
  type FieldPoint,
  type InvariantReadings,
} from './render/field-renderer';

const CURATED_SEEDS = [
  'make a home for uncertainty',
  'goblins in the symmetry',
  'what survives translation?',
  'care is a form of precision',
  'leave room for surprise',
] as const;

const INVARIANT_NAMES = [
  'curiosity',
  'care',
  'coherence',
  'doubt',
  'play',
] as const satisfies readonly (keyof InvariantReadings)[];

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
const motionToggle = requiredElement<HTMLButtonElement>('#motion-toggle');
const resetButton = requiredElement<HTMLButtonElement>('#reset-field');
const randomizeButton = requiredElement<HTMLButtonElement>('#randomize-field');
const saveButton = requiredElement<HTMLButtonElement>('#save-still');
const renderer = createFieldRenderer(canvas);
const reducedMotionQuery = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
);

const ledgerElements = new Map<
  keyof InvariantReadings,
  { readonly output: HTMLOutputElement; readonly meter: HTMLSpanElement }
>();

for (const name of INVARIANT_NAMES) {
  ledgerElements.set(name, {
    output: requiredElement<HTMLOutputElement>(`[data-reading="${name}"]`),
    meter: requiredElement<HTMLSpanElement>(`[data-meter="${name}"]`),
  });
}

let field = createField(readSeed(window.location.search));
let pointer: FieldPoint | undefined;
let pointerPressed = false;
let pulse = 0;
let paused = false;
let reducedMotion = reducedMotionQuery.matches;
let animationFrame: number | undefined;
let previousTime = performance.now();

input.value = field.seed;

function setStatus(message: string): void {
  statusMessage.textContent = message;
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
  input.focus();
}

function updateLedger(): void {
  const readings = metricsToInvariantReadings(measureField(field));

  for (const name of INVARIANT_NAMES) {
    const value = readings[name];
    const displayValue = Math.round(value * 100)
      .toString()
      .padStart(2, '0');
    const elements = ledgerElements.get(name);

    if (elements === undefined) {
      throw new Error(`Conservation ledger is missing the ${name} reading.`);
    }

    elements.output.value = displayValue;
    elements.output.setAttribute(
      'aria-label',
      `${name} relative field reading: ${displayValue} out of 100`,
    );
    elements.meter.style.setProperty('--reading', value.toString());
  }
}

function renderField(): void {
  if (pointer === undefined) {
    renderer.render(field, { pulse });
  } else {
    renderer.render(field, { pointer, pulse });
  }

  updateLedger();
}

function fieldPointer(strength: number) {
  if (pointer === undefined) {
    return undefined;
  }

  return { x: pointer.x, y: pointer.y, strength };
}

function applyFieldStep(deltaTime: number, strength: number): void {
  const activePointer = fieldPointer(strength);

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
  renderField();
  animationFrame = window.requestAnimationFrame(animate);
}

function resetField(announce = true): void {
  field = createField(field.seed);
  pulse = 0;
  renderField();

  if (announce) {
    setStatus(`Field reset for “${field.seed}”.`);
  }
}

function enterField(seed: string, updateUrl: boolean): void {
  field = createField(seed);
  input.value = seed;
  pulse = 0;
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
  motionToggle.setAttribute('aria-pressed', paused.toString());
}

function toggleMotion(): void {
  paused = !paused;
  updateMotionControl();

  if (paused) {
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

function applyDirectDisturbance(strength: number, steps = 1): void {
  if (!paused) {
    for (let step = 0; step < steps; step += 1) {
      applyFieldStep(1 / 60, strength);
    }
  }

  renderField();
}

function keyboardShortcutBlocked(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLButtonElement ||
    target instanceof HTMLAnchorElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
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

motionToggle.addEventListener('click', toggleMotion);
resetButton.addEventListener('click', () => resetField());

randomizeButton.addEventListener('click', () => {
  const currentIndex = CURATED_SEEDS.indexOf(
    field.seed as (typeof CURATED_SEEDS)[number],
  );
  const nextIndex =
    currentIndex < 0 ? 0 : (currentIndex + 1) % CURATED_SEEDS.length;
  const nextSeed = CURATED_SEEDS[nextIndex];

  if (nextSeed !== undefined) {
    enterField(nextSeed, true);
  }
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

  if (paused || reducedMotion) {
    applyDirectDisturbance(pointerPressed ? 1 : 0.34);
  }
});

canvas.addEventListener('pointerdown', (event) => {
  pointer = pointFromEvent(event);
  pointerPressed = true;
  pulse = 1;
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
  if (keyboardShortcutBlocked(event.target)) {
    return;
  }

  if (event.code === 'Space') {
    event.preventDefault();
    toggleMotion();
    return;
  }

  if (
    event.key.toLocaleLowerCase() === 'r' &&
    !event.ctrlKey &&
    !event.metaKey
  ) {
    event.preventDefault();
    resetField();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopAnimation();
  } else {
    scheduleAnimation();
  }
});

window.addEventListener('popstate', () => {
  enterField(readSeed(window.location.search), false);
});

window.addEventListener('resize', renderField);

if ('ResizeObserver' in window) {
  const resizeObserver = new ResizeObserver(renderField);
  resizeObserver.observe(canvas);
}

reducedMotionQuery.addEventListener('change', (event) => {
  reducedMotion = event.matches;

  if (reducedMotion) {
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
renderField();

if (reducedMotion) {
  setStatus(
    'Reduced motion is active. The field changes only when you interact.',
  );
} else {
  scheduleAnimation();
}
