import { describe, expect, it } from 'vitest';

import {
  clientPointToFieldPoint,
  metricsToInvariantReadings,
  projectFieldPoint,
} from '../../src/render/field-renderer';

describe('field projection', () => {
  it('centers normalized coordinates and uses the shorter viewport edge', () => {
    const viewport = { width: 1000, height: 600 };

    expect(projectFieldPoint({ x: 0, y: 0 }, viewport)).toEqual({
      x: 500,
      y: 300,
    });
    expect(projectFieldPoint({ x: 1, y: -1 }, viewport)).toEqual({
      x: 752,
      y: 552,
    });
  });

  it('maps client coordinates back into the same field space', () => {
    const bounds = {
      left: 100,
      top: 50,
      width: 1000,
      height: 600,
    };

    expect(clientPointToFieldPoint(600, 350, bounds)).toEqual({ x: 0, y: 0 });
    expect(clientPointToFieldPoint(852, 98, bounds)).toEqual({ x: 1, y: 1 });
  });
});

describe('invariant readings', () => {
  it('derives all five relative readings from field metrics', () => {
    const readings = metricsToInvariantReadings({
      particleCount: 160,
      kineticEnergy: 0.02,
      meanRadius: 0.55,
      coherence: 0.8,
    });

    expect(Object.keys(readings)).toEqual([
      'curiosity',
      'care',
      'coherence',
      'doubt',
      'play',
    ]);
    expect(readings.curiosity).toBeCloseTo(1 - Math.exp(-0.4));
    expect(readings.care).toBe(1);
    expect(readings.coherence).toBe(0.8);
    expect(readings.doubt).toBeCloseTo(
      (1 - readings.coherence) * 0.7 + readings.curiosity * 0.3,
    );
    expect(readings.play).toBeCloseTo(
      (readings.curiosity + readings.care) / 2,
    );
  });

  it('keeps renderer-facing readings finite and within a relative zero-to-one range', () => {
    const readings = metricsToInvariantReadings({
      particleCount: 0,
      kineticEnergy: Number.NaN,
      meanRadius: Number.POSITIVE_INFINITY,
      coherence: -4,
    });

    for (const value of Object.values(readings)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
