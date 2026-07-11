import { describe, expect, it } from 'vitest';

import {
  createField,
  measureField,
  stepField,
  type FieldState,
} from '../../src/core/field';

function expectFiniteState(state: FieldState): void {
  expect(Number.isFinite(state.elapsed)).toBe(true);

  for (const particle of state.particles) {
    for (const value of [
      particle.x,
      particle.y,
      particle.vx,
      particle.vy,
      particle.orbitRadius,
      particle.phase,
      particle.invariant,
    ]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  }
}

describe('field engine', () => {
  it('initializes deterministically from a seed', () => {
    expect(createField('what survives change', 48)).toEqual(
      createField('what survives change', 48),
    );
  });

  it('remains finite through 1,000 integration steps', () => {
    let state = createField('coherence under pressure', 64);

    for (let step = 0; step < 1_000; step += 1) {
      state = stepField(state, {
        deltaTime: 1 / 60,
        pointer: {
          x: Math.sin(step * 0.031),
          y: Math.cos(step * 0.023),
          strength: 0.75,
        },
      });
    }

    expectFiniteState(state);

    const metrics = measureField(state);
    expect(metrics.particleCount).toBe(64);
    expect(Object.values(metrics).every(Number.isFinite)).toBe(true);
    expect(metrics.coherence).toBeGreaterThanOrEqual(0);
    expect(metrics.coherence).toBeLessThanOrEqual(1);
  });

  it('clamps extreme pointer disturbance to the supported bound', () => {
    const state = createField('bounded care', 32);
    const pointer = { x: 0.25, y: -0.4 };

    expect(
      stepField(state, {
        deltaTime: 1 / 60,
        pointer: { ...pointer, strength: Number.MAX_VALUE },
      }),
    ).toEqual(
      stepField(state, {
        deltaTime: 1 / 60,
        pointer: { ...pointer, strength: 1 },
      }),
    );
  });

  it('preserves particle count without mutating the prior state', () => {
    const state = createField('stable multiplicity', 40);
    const snapshot = createField('stable multiplicity', 40);
    const next = stepField(state, { deltaTime: 1 / 60 });

    expect(next).not.toBe(state);
    expect(next.particles).not.toBe(state.particles);
    expect(next.particles).toHaveLength(40);
    expect(state).toEqual(snapshot);
  });
});
