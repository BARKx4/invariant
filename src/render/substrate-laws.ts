import type { FieldParticle } from '../core/field';
import type { SubstrateLaw, SubstrateTransition } from '../core/recurrence';

const BRAID_AMPLITUDE = 0.18;
const BRAID_BASELINE_SPACING = 0.31;
const BRAID_HORIZONTAL_EXTENT = 0.82;
const BRAID_PHASE_SPAN = 0.75;
const BRAID_WAVE_WIDTH = 0.035;
const LATTICE_COLUMNS = 16;
const LATTICE_EXTENT = 0.78;
const MAX_COORDINATE = 1.25;
const MAX_RESIDUAL = 0.08;
const TAU = Math.PI * 2;

export interface SubstratePoint {
  readonly x: number;
  readonly y: number;
}

export interface SubstrateSample {
  readonly point: SubstratePoint;
  readonly particle: FieldParticle;
  readonly mirror: 1 | -1;
  readonly particleCount: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function normalizeParticleCount(count: number): number {
  return Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
}

function normalizeRank(id: number): number {
  return Number.isSafeInteger(id) && id >= 0 ? id : 0;
}

function clampResidual(x: number, y: number): SubstratePoint {
  const residualX = finiteOrZero(x);
  const residualY = finiteOrZero(y);
  const length = Math.hypot(residualX, residualY);

  if (length <= MAX_RESIDUAL) {
    return { x: residualX, y: residualY };
  }

  if (Number.isFinite(length)) {
    const scale = MAX_RESIDUAL / length;
    return { x: residualX * scale, y: residualY * scale };
  }

  const largestComponent = Math.max(Math.abs(residualX), Math.abs(residualY));
  const normalizedX = residualX / largestComponent;
  const normalizedY = residualY / largestComponent;
  const normalizedLength = Math.hypot(normalizedX, normalizedY);

  return {
    x: (normalizedX / normalizedLength) * MAX_RESIDUAL,
    y: (normalizedY / normalizedLength) * MAX_RESIDUAL,
  };
}

function localResidual(sample: SubstrateSample): SubstratePoint {
  const centerX = sample.particle.x * sample.mirror;
  const centerY = sample.particle.y;
  const hasFiniteX =
    Number.isFinite(sample.point.x) && Number.isFinite(centerX);
  const hasFiniteY =
    Number.isFinite(sample.point.y) && Number.isFinite(centerY);
  const residualX = hasFiniteX ? sample.point.x - centerX : 0;
  const residualY = hasFiniteY ? sample.point.y - centerY : 0;

  if (Number.isFinite(residualX) && Number.isFinite(residualY)) {
    return clampResidual(residualX, residualY);
  }

  const operandScale = Math.max(
    hasFiniteX ? Math.abs(sample.point.x) : 0,
    hasFiniteX ? Math.abs(centerX) : 0,
    hasFiniteY ? Math.abs(sample.point.y) : 0,
    hasFiniteY ? Math.abs(centerY) : 0,
  );

  return clampResidual(
    hasFiniteX ? sample.point.x / operandScale - centerX / operandScale : 0,
    hasFiniteY ? sample.point.y / operandScale - centerY / operandScale : 0,
  );
}

function clampProjectedPoint(x: number, y: number): SubstratePoint {
  return {
    x: clamp(finiteOrZero(x), -MAX_COORDINATE, MAX_COORDINATE),
    y: clamp(finiteOrZero(y), -MAX_COORDINATE, MAX_COORDINATE),
  };
}

function projectLattice(
  sample: SubstrateSample,
  residual: SubstratePoint,
): SubstratePoint {
  const particleCount = normalizeParticleCount(sample.particleCount);
  const rank = normalizeRank(sample.particle.id);
  const rows = Math.ceil(particleCount / LATTICE_COLUMNS);
  const column = rank % LATTICE_COLUMNS;
  const row = Math.floor(rank / LATTICE_COLUMNS);
  const u = column - (LATTICE_COLUMNS - 1) / 2;
  const v = row - (rows - 1) / 2;
  const maxExtent = (LATTICE_COLUMNS - 1 + (rows - 1)) / 2;
  const spacing = maxExtent > 0 ? LATTICE_EXTENT / maxExtent : 0;
  const baseX = spacing * (u - v);
  const baseY = spacing * (u + v);

  return clampProjectedPoint(
    sample.mirror * baseX + residual.x,
    baseY + residual.y,
  );
}

function projectBraid(
  sample: SubstrateSample,
  residual: SubstratePoint,
): SubstratePoint {
  const particleCount = normalizeParticleCount(sample.particleCount);
  const rank = Math.floor(normalizeRank(sample.particle.id) / 5);
  const bucketCount = Math.ceil(particleCount / 5);
  const s = bucketCount > 1 ? (2 * rank) / (bucketCount - 1) - 1 : 0;
  const baseline = finiteOrZero(
    (sample.particle.invariant - 2) * BRAID_BASELINE_SPACING,
  );
  const theta =
    TAU * (BRAID_PHASE_SPAN * s) + finiteOrZero(sample.particle.phase);
  const baseX =
    BRAID_HORIZONTAL_EXTENT * s + BRAID_WAVE_WIDTH * Math.cos(theta);
  const baseY = baseline + BRAID_AMPLITUDE * Math.sin(theta);

  return clampProjectedPoint(
    sample.mirror * baseX + residual.x,
    baseY + residual.y,
  );
}

export function projectSubstrateSample(
  law: SubstrateLaw,
  sample: SubstrateSample,
): SubstratePoint {
  if (law === 'orbit') {
    return {
      x: finiteOrZero(sample.point.x),
      y: finiteOrZero(sample.point.y),
    };
  }

  const residual = localResidual(sample);

  switch (law) {
    case 'lattice':
      return projectLattice(sample, residual);
    case 'braid':
      return projectBraid(sample, residual);
  }
}

export function interpolateSubstrateSample(
  sample: SubstrateSample,
  transition: SubstrateTransition,
): SubstratePoint {
  const progress = Number.isFinite(transition.progress)
    ? clamp(transition.progress, 0, 1)
    : 0;
  const source = projectSubstrateSample(transition.from, sample);

  if (progress === 0) {
    return source;
  }

  const target = projectSubstrateSample(transition.to, sample);

  if (progress === 1) {
    return target;
  }

  const weight = progress * progress * (3 - 2 * progress);

  return {
    x: source.x + (target.x - source.x) * weight,
    y: source.y + (target.y - source.y) * weight,
  };
}
