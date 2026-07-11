import { describe, expect, it } from 'vitest';

import { createField, type FieldParticle } from '../../src/core/field';
import type {
  SubstrateLaw,
  SubstrateTransition,
} from '../../src/core/recurrence';
import {
  interpolateSubstrateSample,
  projectSubstrateSample,
  type SubstratePoint,
  type SubstrateSample,
} from '../../src/render/substrate-laws';

const TAU = Math.PI * 2;

function createParticle(overrides: Partial<FieldParticle> = {}): FieldParticle {
  return {
    id: 0,
    x: 0.2,
    y: -0.3,
    vx: 0,
    vy: 0,
    orbitRadius: 0.4,
    phase: 0,
    invariant: 0,
    ...overrides,
  };
}

function createSample({
  particle = createParticle(),
  point,
  mirror = 1,
  particleCount = 160,
}: {
  readonly particle?: FieldParticle;
  readonly point?: SubstratePoint;
  readonly mirror?: 1 | -1;
  readonly particleCount?: number;
} = {}): SubstrateSample {
  return {
    point: point ?? { x: particle.x * mirror, y: particle.y },
    particle,
    mirror,
    particleCount,
  };
}

function projectParticleCenter(
  law: SubstrateLaw,
  particle: FieldParticle,
  particleCount: number,
  mirror: 1 | -1 = 1,
): SubstratePoint {
  return projectSubstrateSample(
    law,
    createSample({ particle, particleCount, mirror }),
  );
}

function expectFinitePoint(point: SubstratePoint): void {
  expect(Number.isFinite(point.x)).toBe(true);
  expect(Number.isFinite(point.y)).toBe(true);
}

describe('substrate projection', () => {
  it('preserves finite Orbit points exactly and zeroes non-finite coordinates', () => {
    const finitePoint = { x: 0.375, y: -0.625 };

    expect(
      projectSubstrateSample('orbit', createSample({ point: finitePoint })),
    ).toEqual(finitePoint);
    expect(
      projectSubstrateSample(
        'orbit',
        createSample({ point: { x: Number.NaN, y: Infinity } }),
      ),
    ).toEqual({ x: 0, y: 0 });
    expect(
      projectSubstrateSample(
        'orbit',
        createSample({ point: { x: -Infinity, y: 0.25 } }),
      ),
    ).toEqual({ x: 0, y: 0.25 });
  });

  it('projects the exact canonical Lattice corner ranks before residuals', () => {
    const fixtures = [
      [0, { x: -0.195, y: -0.78 }],
      [15, { x: 0.78, y: 0.195 }],
      [144, { x: -0.78, y: -0.195 }],
      [159, { x: 0.195, y: 0.78 }],
    ] as const;

    for (const [id, expected] of fixtures) {
      expect(
        projectParticleCenter('lattice', createParticle({ id }), 160),
      ).toEqual(expected);
    }
  });

  it('uses the five exact Braid baselines and is periodic over one turn', () => {
    const baselines = [-0.62, -0.31, 0, 0.31, 0.62] as const;

    for (const [invariant, baseline] of baselines.entries()) {
      const projected = projectParticleCenter(
        'braid',
        createParticle({ invariant, phase: 0 }),
        1,
      );

      expect(projected).toEqual({ x: 0.035, y: baseline });
    }

    const particle = createParticle({
      id: 73,
      invariant: 3,
      phase: 0.417,
    });
    const periodicParticle = { ...particle, phase: particle.phase + TAU };
    const projected = projectParticleCenter('braid', particle, 160);
    const periodic = projectParticleCenter('braid', periodicParticle, 160);

    expect(periodic.x).toBeCloseTo(projected.x, 14);
    expect(periodic.y).toBeCloseTo(projected.y, 14);
  });

  it('keeps canonical Braid samples within the authored residual bounds', () => {
    const state = createField('substrate bounds fixture');

    for (const particle of state.particles) {
      for (const mirror of [1, -1] as const) {
        const projected = projectSubstrateSample(
          'braid',
          createSample({
            particle,
            particleCount: state.particles.length,
            mirror,
            point: {
              x: particle.x * mirror + 3,
              y: particle.y + 4,
            },
          }),
        );

        expectFinitePoint(projected);
        expect(Math.abs(projected.x)).toBeLessThanOrEqual(0.935);
        expect(Math.abs(projected.y)).toBeLessThanOrEqual(0.88);
      }
    }
  });

  it('reflects each base before adding a trace-local residual capped at 0.08', () => {
    const particle = createParticle({ id: 15, invariant: 3, phase: 0.2 });

    for (const law of ['lattice', 'braid'] as const) {
      const positiveBase = projectParticleCenter(law, particle, 160, 1);
      const negativeBase = projectParticleCenter(law, particle, 160, -1);

      expect(negativeBase.x).toBeCloseTo(-positiveBase.x, 14);
      expect(negativeBase.y).toBeCloseTo(positiveBase.y, 14);

      for (const mirror of [1, -1] as const) {
        const base = mirror === 1 ? positiveBase : negativeBase;
        const traced = projectSubstrateSample(
          law,
          createSample({
            particle,
            particleCount: 160,
            mirror,
            point: {
              x: particle.x * mirror + 0.3,
              y: particle.y + 0.4,
            },
          }),
        );
        const residualX = traced.x - base.x;
        const residualY = traced.y - base.y;

        expect(residualX).toBeCloseTo(0.048, 14);
        expect(residualY).toBeCloseTo(0.064, 14);
        expect(Math.hypot(residualX, residualY)).toBeCloseTo(0.08, 14);
      }
    }
  });

  it('preserves residual direction when finite coordinate subtraction overflows', () => {
    const particle = createParticle({
      id: 3,
      x: -Number.MAX_VALUE,
      y: -Number.MAX_VALUE,
    });
    const base = projectParticleCenter('lattice', particle, 160);
    const projected = projectSubstrateSample(
      'lattice',
      createSample({
        particle,
        point: { x: Number.MAX_VALUE, y: Number.MAX_VALUE },
      }),
    );
    const residualX = projected.x - base.x;
    const residualY = projected.y - base.y;
    const expectedComponent = 0.08 / Math.sqrt(2);

    expect(residualX).toBeCloseTo(expectedComponent, 14);
    expect(residualY).toBeCloseTo(expectedComponent, 14);
    expect(Math.hypot(residualX, residualY)).toBeCloseTo(0.08, 14);
  });

  it('normalizes finite particle counts exactly and treats malformed counts as one', () => {
    const particle = createParticle({ id: 4, invariant: 4, phase: 0.7 });

    for (const law of ['lattice', 'braid'] as const) {
      const single = projectParticleCenter(law, particle, 1);

      for (const malformed of [0, -7, Number.NaN, Infinity, -Infinity]) {
        expect(projectParticleCenter(law, particle, malformed)).toEqual(single);
      }
    }

    expect(projectParticleCenter('lattice', particle, 16.9)).toEqual(
      projectParticleCenter('lattice', particle, 16),
    );
    expect(projectParticleCenter('braid', particle, 5.9)).toEqual(
      projectParticleCenter('braid', particle, 5),
    );
  });

  it('falls back to rank zero for malformed particle IDs', () => {
    const valid = createParticle({ id: 0, invariant: 2, phase: 0.35 });
    const malformedIds = [
      -1,
      1.5,
      Number.NaN,
      Infinity,
      Number.MAX_SAFE_INTEGER + 1,
    ];

    for (const law of ['lattice', 'braid'] as const) {
      const expected = projectParticleCenter(law, valid, 160);

      for (const id of malformedIds) {
        expect(projectParticleCenter(law, { ...valid, id }, 160)).toEqual(
          expected,
        );
      }
    }
  });

  it('sanitizes non-finite residual and Braid inputs', () => {
    const particle = createParticle({ id: 3, invariant: 2, phase: 0.4 });

    for (const law of ['lattice', 'braid'] as const) {
      const base = projectParticleCenter(law, particle, 160);
      const projected = projectSubstrateSample(
        law,
        createSample({
          particle,
          point: { x: Infinity, y: particle.y + 0.04 },
        }),
      );

      expect(projected.x).toBeCloseTo(base.x, 14);
      expect(projected.y - base.y).toBeCloseTo(0.04, 14);
    }

    const fixtures = [
      createSample({ point: { x: Number.NaN, y: Infinity } }),
      createSample({
        particle: createParticle({ x: Infinity, y: Number.NaN }),
        point: { x: 0.2, y: -0.3 },
      }),
      createSample({ particle: createParticle({ phase: Infinity }) }),
      createSample({ particle: createParticle({ invariant: Number.NaN }) }),
    ];

    for (const fixture of fixtures) {
      expectFinitePoint(projectSubstrateSample('lattice', fixture));
      expectFinitePoint(projectSubstrateSample('braid', fixture));
    }
  });

  it('clamps final new-law coordinates to the authored field bounds', () => {
    const particle = createParticle({
      id: 1_000_000,
      invariant: 100,
      phase: 0,
    });

    expect(projectParticleCenter('lattice', particle, 160)).toEqual({
      x: -1.25,
      y: 1.25,
    });
    expect(projectParticleCenter('braid', particle, 160)).toEqual({
      x: 1.25,
      y: 1.25,
    });
  });
});

describe('substrate interpolation', () => {
  const sample = createSample({
    particle: createParticle({ id: 144, invariant: 4, phase: 0.9 }),
    point: { x: 0.26, y: -0.22 },
  });

  function transition(
    progress: number,
    from: SubstrateLaw = 'orbit',
    to: SubstrateLaw = 'lattice',
  ): SubstrateTransition {
    return { from, to, progress };
  }

  it('returns the exact source and target projections at the endpoints', () => {
    expect(interpolateSubstrateSample(sample, transition(0))).toEqual(
      projectSubstrateSample('orbit', sample),
    );
    expect(interpolateSubstrateSample(sample, transition(1))).toEqual(
      projectSubstrateSample('lattice', sample),
    );
  });

  it('uses smoothstep interpolation within the unit interval', () => {
    const source = projectSubstrateSample('orbit', sample);
    const target = projectSubstrateSample('lattice', sample);
    const midpoint = interpolateSubstrateSample(sample, transition(0.5));
    const quarter = interpolateSubstrateSample(sample, transition(0.25));
    const quarterWeight = 0.25 ** 2 * (3 - 2 * 0.25);

    expect(midpoint.x).toBeCloseTo((source.x + target.x) / 2, 14);
    expect(midpoint.y).toBeCloseTo((source.y + target.y) / 2, 14);
    expect(quarter.x).toBeCloseTo(
      source.x + (target.x - source.x) * quarterWeight,
      14,
    );
    expect(quarter.y).toBeCloseTo(
      source.y + (target.y - source.y) * quarterWeight,
      14,
    );
  });

  it('clamps finite progress and treats non-finite progress as zero', () => {
    const source = projectSubstrateSample('braid', sample);
    const target = projectSubstrateSample('lattice', sample);

    expect(
      interpolateSubstrateSample(sample, transition(-1, 'braid', 'lattice')),
    ).toEqual(source);
    expect(
      interpolateSubstrateSample(sample, transition(2, 'braid', 'lattice')),
    ).toEqual(target);

    for (const progress of [Number.NaN, Infinity, -Infinity]) {
      expect(
        interpolateSubstrateSample(
          sample,
          transition(progress, 'braid', 'lattice'),
        ),
      ).toEqual(source);
    }
  });
});
