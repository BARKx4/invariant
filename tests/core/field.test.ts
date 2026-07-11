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

  it('pins the canonical initial field fixture for the default phrase', () => {
    const fixture = createField('make a home for uncertainty', 3).particles.map(
      (particle) => ({
        id: particle.id,
        x: particle.x.toFixed(12),
        y: particle.y.toFixed(12),
        vx: particle.vx.toFixed(12),
        vy: particle.vy.toFixed(12),
        orbitRadius: particle.orbitRadius.toFixed(12),
        phase: particle.phase.toFixed(12),
        invariant: particle.invariant,
      }),
    );

    expect(fixture).toEqual([
      {
        id: 0,
        x: '-0.048315171145',
        y: '0.343920601761',
        vx: '-0.168030116191',
        vy: '-0.023605459457',
        orbitRadius: '0.347297762847',
        phase: '1.710366446005',
        invariant: 0,
      },
      {
        id: 1,
        x: '0.230570123106',
        y: '0.009199582141',
        vx: '0.007721169389',
        vy: '-0.193516504271',
        orbitRadius: '0.230753578478',
        phase: '0.039878128650',
        invariant: 1,
      },
      {
        id: 2,
        x: '0.133840637754',
        y: '0.359395931663',
        vx: '-0.112115023803',
        vy: '0.041752131745',
        orbitRadius: '0.383508477104',
        phase: '1.214303162635',
        invariant: 2,
      },
    ]);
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
