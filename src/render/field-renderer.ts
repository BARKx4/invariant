import type { FieldMetrics, FieldParticle, FieldState } from '../core/field';

const FIELD_SCALE_RATIO = 0.42;
const MOTION_RESPONSE = 20;
const NOMINAL_RADIUS = 0.55;
const TAU = Math.PI * 2;

const PALETTE = {
  vellum: '#DED9F7',
  aubergine: '#28243D',
  coral: '#F26B5E',
  mint: '#4FB7A8',
  amber: '#E5B84B',
  chalk: '#F7F3EA',
} as const;

const TRACE_COLORS = [
  PALETTE.aubergine,
  PALETTE.coral,
  PALETTE.mint,
  PALETTE.amber,
  PALETTE.aubergine,
] as const;

export interface FieldPoint {
  readonly x: number;
  readonly y: number;
}

export interface FieldViewport {
  readonly width: number;
  readonly height: number;
}

export interface ClientBounds extends FieldViewport {
  readonly left: number;
  readonly top: number;
}

export interface InvariantReadings {
  readonly curiosity: number;
  readonly care: number;
  readonly coherence: number;
  readonly doubt: number;
  readonly play: number;
}

export interface FieldRenderOptions {
  readonly pointer?: FieldPoint;
  readonly pulse?: number;
}

export interface FieldRenderer {
  render(state: FieldState, options?: FieldRenderOptions): void;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function fieldScale(viewport: FieldViewport): number {
  const width = Math.max(0, finiteOr(viewport.width, 0));
  const height = Math.max(0, finiteOr(viewport.height, 0));

  return Math.min(width, height) * FIELD_SCALE_RATIO;
}

export function projectFieldPoint(
  point: FieldPoint,
  viewport: FieldViewport,
): FieldPoint {
  const width = Math.max(0, finiteOr(viewport.width, 0));
  const height = Math.max(0, finiteOr(viewport.height, 0));
  const scale = fieldScale({ width, height });

  return {
    x: width / 2 + finiteOr(point.x, 0) * scale,
    y: height / 2 - finiteOr(point.y, 0) * scale,
  };
}

export function clientPointToFieldPoint(
  clientX: number,
  clientY: number,
  bounds: ClientBounds,
): FieldPoint {
  const width = Math.max(0, finiteOr(bounds.width, 0));
  const height = Math.max(0, finiteOr(bounds.height, 0));
  const scale = fieldScale({ width, height });

  if (scale === 0) {
    return { x: 0, y: 0 };
  }

  const x = (finiteOr(clientX, bounds.left) - bounds.left - width / 2) / scale;
  const y = -(finiteOr(clientY, bounds.top) - bounds.top - height / 2) / scale;

  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
  };
}

export function metricsToInvariantReadings(
  metrics: FieldMetrics,
): InvariantReadings {
  const kineticEnergy = Math.max(0, finiteOr(metrics.kineticEnergy, 0));
  const meanRadius = finiteOr(metrics.meanRadius, 0);
  const curiosity = clampUnit(1 - Math.exp(-kineticEnergy * MOTION_RESPONSE));
  const care = clampUnit(
    1 - Math.abs(meanRadius - NOMINAL_RADIUS) / NOMINAL_RADIUS,
  );
  const coherence = clampUnit(finiteOr(metrics.coherence, 0));
  const doubt = clampUnit((1 - coherence) * 0.7 + curiosity * 0.3);
  const play = clampUnit((curiosity + care) / 2);

  return { curiosity, care, coherence, doubt, play };
}

function colorWithAlpha(hex: string, alpha: number): string {
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);

  return `rgba(${red}, ${green}, ${blue}, ${clampUnit(alpha)})`;
}

function resizeCanvas(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
): FieldViewport {
  const bounds = canvas.getBoundingClientRect();
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const pixelRatio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const pixelWidth = Math.round(width * pixelRatio);
  const pixelHeight = Math.round(height * pixelRatio);

  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  return { width, height };
}

function drawInstrumentGrid(
  context: CanvasRenderingContext2D,
  viewport: FieldViewport,
): void {
  const center = projectFieldPoint({ x: 0, y: 0 }, viewport);
  const scale = fieldScale(viewport);

  context.save();
  context.strokeStyle = colorWithAlpha(PALETTE.aubergine, 0.11);
  context.lineWidth = 1;

  for (const radius of [0.25, 0.5, 0.75, 1]) {
    context.beginPath();
    context.arc(center.x, center.y, radius * scale, 0, TAU);
    context.stroke();
  }

  context.setLineDash([2, 7]);
  context.beginPath();
  context.moveTo(center.x - scale, center.y);
  context.lineTo(center.x + scale, center.y);
  context.stroke();
  context.restore();
}

function disturbedTracePoint(
  particle: FieldParticle,
  offset: number,
  mirror: 1 | -1,
  pointer: FieldPoint | undefined,
  pulse: number,
): FieldPoint {
  const direction = particle.id % 2 === 0 ? 1 : -1;
  const angle = particle.phase + offset * direction;
  const envelope = 1 - Math.abs(offset) / 0.44;
  const expectedX = Math.cos(particle.phase) * particle.orbitRadius;
  const expectedY = Math.sin(particle.phase) * particle.orbitRadius;
  let x =
    (Math.cos(angle) * particle.orbitRadius +
      (particle.x - expectedX) * envelope * 0.65) *
    mirror;
  let y =
    Math.sin(angle) * particle.orbitRadius +
    (particle.y - expectedY) * envelope * 0.65;

  if (pointer !== undefined) {
    const offsetX = x - pointer.x;
    const offsetY = y - pointer.y;
    const distanceSquared = offsetX * offsetX + offsetY * offsetY;
    const distance = Math.sqrt(distanceSquared);
    const influence = Math.exp(-distanceSquared / 0.28);
    const bend = (0.045 + pulse * 0.14) * influence * envelope;

    if (distance > Number.EPSILON) {
      x += (offsetX / distance) * bend;
      y += (offsetY / distance) * bend;
    }
  }

  return { x, y };
}

function drawOrbitalTrace(
  context: CanvasRenderingContext2D,
  particle: FieldParticle,
  viewport: FieldViewport,
  pointer: FieldPoint | undefined,
  pulse: number,
): void {
  const color = TRACE_COLORS[particle.invariant] ?? PALETTE.aubergine;

  context.save();
  context.strokeStyle = colorWithAlpha(color, 0.32 + (particle.id % 4) * 0.05);
  context.lineWidth = particle.id % 3 === 0 ? 1.25 : 0.75;

  for (const mirror of [1, -1] as const) {
    context.beginPath();

    for (let sample = 0; sample <= 12; sample += 1) {
      const offset = -0.44 + (sample / 12) * 0.88;
      const point = projectFieldPoint(
        disturbedTracePoint(particle, offset, mirror, pointer, pulse),
        viewport,
      );

      if (sample === 0) {
        context.moveTo(point.x, point.y);
      } else {
        context.lineTo(point.x, point.y);
      }
    }

    context.stroke();
  }

  context.restore();
}

function drawParticlePair(
  context: CanvasRenderingContext2D,
  particle: FieldParticle,
  viewport: FieldViewport,
): void {
  const color = TRACE_COLORS[particle.invariant] ?? PALETTE.aubergine;

  context.save();
  context.fillStyle = color;

  for (const mirror of [1, -1] as const) {
    const point = projectFieldPoint(
      { x: particle.x * mirror, y: particle.y },
      viewport,
    );

    context.beginPath();
    context.arc(point.x, point.y, particle.id % 7 === 0 ? 2.2 : 1.15, 0, TAU);
    context.fill();
  }

  context.restore();
}

function drawPulse(
  context: CanvasRenderingContext2D,
  pointer: FieldPoint,
  pulse: number,
  viewport: FieldViewport,
): void {
  if (pulse <= 0.01) {
    return;
  }

  const center = projectFieldPoint(pointer, viewport);
  const progress = 1 - pulse;

  context.save();
  context.strokeStyle = colorWithAlpha(PALETTE.coral, pulse * 0.72);
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(
    center.x,
    center.y,
    fieldScale(viewport) * (0.08 + progress * 0.34),
    0,
    TAU,
  );
  context.stroke();
  context.restore();
}

function drawInvariantAxis(
  context: CanvasRenderingContext2D,
  viewport: FieldViewport,
): void {
  const centerX = viewport.width / 2;
  const startY = viewport.height * 0.07;
  const endY = viewport.height * 0.93;

  context.save();
  context.strokeStyle = colorWithAlpha(PALETTE.aubergine, 0.78);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX + 0.5, startY);
  context.lineTo(centerX + 0.5, endY);
  context.stroke();

  context.strokeStyle = colorWithAlpha(PALETTE.aubergine, 0.42);

  for (let y = startY; y <= endY; y += 28) {
    context.beginPath();
    context.moveTo(centerX - 4, y + 0.5);
    context.lineTo(centerX + 4, y + 0.5);
    context.stroke();
  }

  context.fillStyle = PALETTE.coral;
  context.beginPath();
  context.arc(centerX + 0.5, viewport.height / 2, 2.75, 0, TAU);
  context.fill();
  context.restore();
}

export function createFieldRenderer(canvas: HTMLCanvasElement): FieldRenderer {
  const context = canvas.getContext('2d', { alpha: false });

  if (context === null) {
    throw new Error('Canvas 2D is unavailable. The field cannot be drawn.');
  }

  return {
    render(state, options = {}) {
      const viewport = resizeCanvas(canvas, context);
      const pulse = clampUnit(finiteOr(options.pulse ?? 0, 0));

      context.save();
      context.fillStyle = PALETTE.vellum;
      context.fillRect(0, 0, viewport.width, viewport.height);
      context.restore();

      drawInstrumentGrid(context, viewport);

      for (let index = 0; index < state.particles.length; index += 3) {
        const particle = state.particles[index];

        if (particle !== undefined) {
          drawOrbitalTrace(
            context,
            particle,
            viewport,
            options.pointer,
            pulse,
          );
        }
      }

      for (let index = 0; index < state.particles.length; index += 2) {
        const particle = state.particles[index];

        if (particle !== undefined) {
          drawParticlePair(context, particle, viewport);
        }
      }

      if (options.pointer !== undefined) {
        drawPulse(context, options.pointer, pulse, viewport);
      }

      drawInvariantAxis(context, viewport);
    },
  };
}
