import type { FieldMetrics } from './field';

const MOTION_RESPONSE = 20;
const NOMINAL_RADIUS = 0.55;

export const INVARIANT_NAMES = [
  'curiosity',
  'care',
  'coherence',
  'doubt',
  'play',
] as const;

export type InvariantName = (typeof INVARIANT_NAMES)[number];

export interface InvariantReadings {
  readonly curiosity: number;
  readonly care: number;
  readonly coherence: number;
  readonly doubt: number;
  readonly play: number;
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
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
