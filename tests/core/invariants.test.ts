import { describe, expect, it } from 'vitest';

import { metricsToInvariantReadings } from '../../src/core/invariants';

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
    expect(readings.play).toBeCloseTo((readings.curiosity + readings.care) / 2);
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
