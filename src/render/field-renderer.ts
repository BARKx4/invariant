import type { FieldParticle, FieldState } from '../core/field';
import type {
  FieldRelation,
  SubstrateLaw,
  SubstrateTransition,
} from '../core/recurrence';
import {
  interpolateSubstrateSample,
  projectSubstrateSample,
  type SubstratePoint,
} from './substrate-laws';

const BRAID_GUIDE_BASELINES = [-0.62, -0.31, 0, 0.31, 0.62] as const;
const BRAID_GUIDE_EXTENT = 0.9;
const FIELD_SCALE_RATIO = 0.42;
const LATTICE_GUIDE_EXTENT = 0.82;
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

export interface FieldRenderOptions {
  readonly pointer?: FieldPoint;
  readonly pulse?: number;
  readonly substrate?: FieldSubstrateFrame;
}

export interface FieldSubstrateTransition extends SubstrateTransition {
  readonly sourceState: FieldState;
}

export interface FieldSubstrateFrame {
  readonly law: SubstrateLaw;
  readonly relations: readonly FieldRelation[];
  readonly transition?: FieldSubstrateTransition;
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

function drawLatticeGuide(
  context: CanvasRenderingContext2D,
  viewport: FieldViewport,
): void {
  const top = projectFieldPoint({ x: 0, y: LATTICE_GUIDE_EXTENT }, viewport);
  const right = projectFieldPoint({ x: LATTICE_GUIDE_EXTENT, y: 0 }, viewport);
  const bottom = projectFieldPoint(
    { x: 0, y: -LATTICE_GUIDE_EXTENT },
    viewport,
  );
  const left = projectFieldPoint({ x: -LATTICE_GUIDE_EXTENT, y: 0 }, viewport);

  context.save();
  context.strokeStyle = colorWithAlpha(PALETTE.aubergine, 0.12);
  context.lineWidth = 1;
  context.setLineDash([3, 7]);
  context.beginPath();
  context.moveTo(top.x, top.y);
  context.lineTo(right.x, right.y);
  context.lineTo(bottom.x, bottom.y);
  context.lineTo(left.x, left.y);
  context.lineTo(top.x, top.y);
  context.stroke();
  context.restore();
}

function drawBraidGuide(
  context: CanvasRenderingContext2D,
  viewport: FieldViewport,
): void {
  context.save();
  context.strokeStyle = colorWithAlpha(PALETTE.aubergine, 0.1);
  context.lineWidth = 1;
  context.setLineDash([3, 7]);

  for (const baseline of BRAID_GUIDE_BASELINES) {
    const start = projectFieldPoint(
      { x: -BRAID_GUIDE_EXTENT, y: baseline },
      viewport,
    );
    const end = projectFieldPoint(
      { x: BRAID_GUIDE_EXTENT, y: baseline },
      viewport,
    );

    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(end.x, end.y);
    context.stroke();
  }

  context.restore();
}

function drawSubstrateGuide(
  context: CanvasRenderingContext2D,
  law: SubstrateLaw,
  viewport: FieldViewport,
  alpha = 1,
): void {
  context.save();
  context.globalAlpha = clampUnit(finiteOr(alpha, 0));

  switch (law) {
    case 'orbit':
      drawInstrumentGrid(context, viewport);
      break;
    case 'lattice':
      drawLatticeGuide(context, viewport);
      break;
    case 'braid':
      drawBraidGuide(context, viewport);
      break;
  }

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

function projectRenderedPoint(
  point: FieldPoint,
  particle: FieldParticle,
  mirror: 1 | -1,
  particleCount: number,
  law: SubstrateLaw,
  transition: SubstrateTransition | undefined,
): SubstratePoint {
  const sample = { point, particle, mirror, particleCount };

  return transition === undefined
    ? projectSubstrateSample(law, sample)
    : interpolateSubstrateSample(sample, transition);
}

function drawProjectedTrace(
  context: CanvasRenderingContext2D,
  particle: FieldParticle,
  particleCount: number,
  viewport: FieldViewport,
  law: SubstrateLaw,
  transition: SubstrateTransition | undefined,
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
      const disturbedPoint = disturbedTracePoint(
        particle,
        offset,
        mirror,
        pointer,
        pulse,
      );
      const point = projectFieldPoint(
        projectRenderedPoint(
          disturbedPoint,
          particle,
          mirror,
          particleCount,
          law,
          transition,
        ),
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

function drawProjectedParticlePair(
  context: CanvasRenderingContext2D,
  particle: FieldParticle,
  particleCount: number,
  viewport: FieldViewport,
  law: SubstrateLaw,
  transition: SubstrateTransition | undefined,
): void {
  const color = TRACE_COLORS[particle.invariant] ?? PALETTE.aubergine;

  context.save();
  context.fillStyle = color;

  for (const mirror of [1, -1] as const) {
    const point = projectFieldPoint(
      projectRenderedPoint(
        { x: particle.x * mirror, y: particle.y },
        particle,
        mirror,
        particleCount,
        law,
        transition,
      ),
      viewport,
    );

    context.beginPath();
    context.arc(point.x, point.y, particle.id % 7 === 0 ? 2.2 : 1.15, 0, TAU);
    context.fill();
  }

  context.restore();
}

function drawProjectedState(
  context: CanvasRenderingContext2D,
  state: FieldState,
  viewport: FieldViewport,
  law: SubstrateLaw,
  transition: SubstrateTransition | undefined,
  pointer: FieldPoint | undefined,
  pulse: number,
): void {
  const particleCount = state.particles.length;

  for (let index = 0; index < particleCount; index += 3) {
    const particle = state.particles[index];

    if (particle !== undefined) {
      drawProjectedTrace(
        context,
        particle,
        particleCount,
        viewport,
        law,
        transition,
        pointer,
        pulse,
      );
    }
  }

  for (let index = 0; index < particleCount; index += 2) {
    const particle = state.particles[index];

    if (particle !== undefined) {
      drawProjectedParticlePair(
        context,
        particle,
        particleCount,
        viewport,
        law,
        transition,
      );
    }
  }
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

function drawLegacyOrbitFrame(
  context: CanvasRenderingContext2D,
  state: FieldState,
  viewport: FieldViewport,
  options: FieldRenderOptions,
  pulse: number,
): void {
  drawInstrumentGrid(context, viewport);

  for (let index = 0; index < state.particles.length; index += 3) {
    const particle = state.particles[index];

    if (particle !== undefined) {
      drawOrbitalTrace(context, particle, viewport, options.pointer, pulse);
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
}

function normalizedTransitionProgress(transition: SubstrateTransition): number {
  return clampUnit(finiteOr(transition.progress, 0));
}

function drawSourceAfterimage(
  context: CanvasRenderingContext2D,
  transition: FieldSubstrateTransition,
  viewport: FieldViewport,
): void {
  const progress = normalizedTransitionProgress(transition);
  const alpha = 0.18 * (1 - progress) ** 2;

  if (alpha <= 0) {
    return;
  }

  context.save();
  context.globalAlpha = alpha;
  drawProjectedState(
    context,
    transition.sourceState,
    viewport,
    transition.from,
    undefined,
    undefined,
    0,
  );
  context.restore();
}

function drawRelationGlow(
  context: CanvasRenderingContext2D,
  state: FieldState,
  relations: readonly FieldRelation[],
  transition: FieldSubstrateTransition,
  viewport: FieldViewport,
): void {
  const progress = normalizedTransitionProgress(transition);
  const glow = Math.sin(Math.PI * progress);

  if (glow <= Number.EPSILON) {
    return;
  }

  const particleCount = state.particles.length;
  const particlesById = new Map(
    state.particles.map((particle) => [particle.id, particle] as const),
  );

  context.save();

  for (const relation of relations) {
    const source = particlesById.get(relation.sourceId);
    const target = particlesById.get(relation.targetId);

    if (source === undefined || target === undefined) {
      continue;
    }

    for (const mirror of [1, -1] as const) {
      const sourcePoint = projectFieldPoint(
        projectRenderedPoint(
          { x: source.x * mirror, y: source.y },
          source,
          mirror,
          particleCount,
          transition.to,
          transition,
        ),
        viewport,
      );
      const targetPoint = projectFieldPoint(
        projectRenderedPoint(
          { x: target.x * mirror, y: target.y },
          target,
          mirror,
          particleCount,
          transition.to,
          transition,
        ),
        viewport,
      );

      context.beginPath();
      context.moveTo(sourcePoint.x, sourcePoint.y);
      context.lineTo(targetPoint.x, targetPoint.y);
      context.strokeStyle = colorWithAlpha(PALETTE.coral, 0.12 * glow);
      context.lineWidth = 5;
      context.stroke();
      context.strokeStyle = colorWithAlpha(PALETTE.coral, 0.56 * glow);
      context.lineWidth = 1;
      context.stroke();
    }
  }

  context.restore();
}

function drawSubstrateFrame(
  context: CanvasRenderingContext2D,
  state: FieldState,
  viewport: FieldViewport,
  substrate: FieldSubstrateFrame,
  options: FieldRenderOptions,
  pulse: number,
): void {
  const { transition } = substrate;

  if (transition === undefined) {
    drawSubstrateGuide(context, substrate.law, viewport);
    drawProjectedState(
      context,
      state,
      viewport,
      substrate.law,
      undefined,
      options.pointer,
      pulse,
    );
  } else {
    const progress = normalizedTransitionProgress(transition);

    drawSubstrateGuide(context, transition.from, viewport, 1 - progress);
    drawSubstrateGuide(context, transition.to, viewport, progress);
    drawSourceAfterimage(context, transition, viewport);
    drawProjectedState(
      context,
      state,
      viewport,
      transition.to,
      transition,
      options.pointer,
      pulse,
    );
    drawRelationGlow(context, state, substrate.relations, transition, viewport);
  }

  if (options.pointer !== undefined) {
    drawPulse(context, options.pointer, pulse, viewport);
  }

  drawInvariantAxis(context, viewport);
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

      if (
        options.substrate === undefined ||
        (options.substrate.law === 'orbit' &&
          options.substrate.transition === undefined)
      ) {
        drawLegacyOrbitFrame(context, state, viewport, options, pulse);
        return;
      }

      drawSubstrateFrame(
        context,
        state,
        viewport,
        options.substrate,
        options,
        pulse,
      );
    },
  };
}
