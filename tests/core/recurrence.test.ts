import { describe, expect, it } from 'vitest';

import {
  createField,
  stepField,
  type FieldParticle,
  type FieldState,
} from '../../src/core/field';
import {
  SUBSTRATE_LAWS,
  SUBSTRATE_TRANSITION_MS,
  createFieldRelations,
  measureSubstrateTransition,
  nextSubstrateLaw,
  type FieldRelation,
} from '../../src/core/recurrence';

function relationNodeIds(relations: readonly FieldRelation[]): Set<number> {
  return new Set(
    relations.flatMap(({ sourceId, targetId }) => [sourceId, targetId]),
  );
}

function expectUniqueRing(relations: readonly FieldRelation[]): void {
  const edges = relations.map(({ sourceId, targetId }) =>
    [sourceId, targetId].sort((left, right) => left - right).join(':'),
  );

  expect(new Set(edges).size).toBe(relations.length);
  expect(
    relations.every(({ sourceId, targetId }) => sourceId !== targetId),
  ).toBe(true);
}

describe('recurrence model', () => {
  it('defines the exact substrate order and wraps to Orbit', () => {
    expect(SUBSTRATE_LAWS).toEqual(['orbit', 'lattice', 'braid']);
    expect(SUBSTRATE_TRANSITION_MS).toBe(1_400);
    expect(nextSubstrateLaw('orbit')).toBe('lattice');
    expect(nextSubstrateLaw('lattice')).toBe('braid');
    expect(nextSubstrateLaw('braid')).toBe('orbit');
  });

  it('measures finite transition time and clamps it to the unit interval', () => {
    expect(measureSubstrateTransition(0, 0)).toBe(0);
    expect(measureSubstrateTransition(0, 700)).toBe(0.5);
    expect(measureSubstrateTransition(0, 1_400)).toBe(1);
    expect(measureSubstrateTransition(100, 99)).toBe(0);
    expect(measureSubstrateTransition(100, 1_501)).toBe(1);
  });

  it('returns zero when either transition timestamp is non-finite', () => {
    for (const nonFinite of [Number.NaN, Number.POSITIVE_INFINITY, -Infinity]) {
      expect(measureSubstrateTransition(nonFinite, 700)).toBe(0);
      expect(measureSubstrateTransition(0, nonFinite)).toBe(0);
    }
  });

  it('creates the exact deterministic relation fixture without mutating the field', () => {
    const state = createField('recurrence fixture');
    const snapshot = createField('recurrence fixture');
    const expected = [
      { sourceId: 105, targetId: 121 },
      { sourceId: 121, targetId: 7 },
      { sourceId: 7, targetId: 98 },
      { sourceId: 98, targetId: 64 },
      { sourceId: 64, targetId: 90 },
      { sourceId: 90, targetId: 96 },
      { sourceId: 96, targetId: 57 },
      { sourceId: 57, targetId: 83 },
      { sourceId: 83, targetId: 49 },
      { sourceId: 49, targetId: 105 },
    ];

    expect(createFieldRelations(state)).toEqual(expected);
    expect(createFieldRelations(state)).toEqual(expected);
    expect(
      createFieldRelations({ ...state, seed: 'another recurrence fixture' }),
    ).not.toEqual(expected);
    expect(state).toEqual(snapshot);
  });

  it('builds a canonical cross-invariant ring with ten unique nodes and edges', () => {
    const state = createField('recurrence fixture');
    const relations = createFieldRelations(state);
    const invariantsById = new Map(
      state.particles.map(({ id, invariant }) => [id, invariant]),
    );
    const nodeIds = relationNodeIds(relations);

    expect(relations).toHaveLength(10);
    expect(nodeIds.size).toBe(10);
    expectUniqueRing(relations);
    expect(new Set([...nodeIds].map((id) => invariantsById.get(id)))).toEqual(
      new Set([0, 1, 2, 3, 4]),
    );
    expect(
      relations.every(
        ({ sourceId, targetId }) =>
          invariantsById.get(sourceId) !== invariantsById.get(targetId),
      ),
    ).toBe(true);
  });

  it('keeps the relation graph structurally stable while the field evolves', () => {
    const expected = createFieldRelations(createField('recurrence fixture'));
    let state = createField('recurrence fixture');

    for (let step = 0; step < 120; step += 1) {
      state = stepField(state, {
        deltaTime: 1 / 60,
        pointer: {
          x: Math.sin(step * 0.07),
          y: Math.cos(step * 0.05),
          strength: 0.8,
        },
      });
    }

    expect(createFieldRelations(state)).toEqual(expected);
  });

  it('handles zero, one, and two available nodes', () => {
    expect(createFieldRelations(createField('empty relations', 0))).toEqual([]);
    expect(createFieldRelations(createField('one relation node', 1))).toEqual(
      [],
    );
    expect(createFieldRelations(createField('two relation nodes', 2))).toEqual([
      { sourceId: 0, targetId: 1 },
    ]);
  });

  it('uses the first valid occurrence of a particle ID only once', () => {
    const fixture = createField('duplicate relation nodes', 2);
    const first = fixture.particles[0] as FieldParticle;
    const second = fixture.particles[1] as FieldParticle;
    const relations = createFieldRelations({
      seed: fixture.seed,
      particles: [
        { ...first, invariant: 4 },
        { ...first, invariant: 0 },
        { ...second, invariant: 1 },
      ],
    });

    expect(relations).toEqual([{ sourceId: 1, targetId: 0 }]);
    expect(relationNodeIds(relations).size).toBe(2);
    expect(
      relations.every(({ sourceId, targetId }) => sourceId !== targetId),
    ).toBe(true);
  });

  it('selects at most two representatives from each available invariant group', () => {
    const fullState = createField('partial invariant groups', 30);
    const particles = fullState.particles.filter(({ invariant }) =>
      [0, 2, 4].includes(invariant),
    );
    const malformed = particles[0] as FieldParticle;
    const partialState: Pick<FieldState, 'seed' | 'particles'> = {
      seed: fullState.seed,
      particles: [
        ...particles,
        { ...malformed, id: Number.NaN },
        { ...malformed, id: 999, invariant: 5 },
      ],
    };
    const relations = createFieldRelations(partialState);
    const nodeIds = relationNodeIds(relations);
    const invariantsById = new Map(
      particles.map(({ id, invariant }) => [id, invariant]),
    );
    const selectedCountsByInvariant = new Map<number, number>();

    for (const id of nodeIds) {
      const invariant = invariantsById.get(id);

      if (invariant !== undefined) {
        selectedCountsByInvariant.set(
          invariant,
          (selectedCountsByInvariant.get(invariant) ?? 0) + 1,
        );
      }
    }

    expect(relations).toHaveLength(6);
    expect(nodeIds.size).toBe(6);
    expectUniqueRing(relations);
    expect(new Set([...nodeIds].map((id) => invariantsById.get(id)))).toEqual(
      new Set([0, 2, 4]),
    );
    expect(
      relations.every(
        ({ sourceId, targetId }) =>
          invariantsById.get(sourceId) !== invariantsById.get(targetId),
      ),
    ).toBe(true);
    expect(
      [...selectedCountsByInvariant.values()].every((count) => count <= 2),
    ).toBe(true);
  });
});
