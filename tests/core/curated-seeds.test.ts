import { describe, expect, it } from 'vitest';

import { CURATED_SEEDS, chooseCuratedSeed } from '../../src/core/curated-seeds';

const EXPECTED_CURATED_SEEDS = [
  'make a home for uncertainty',
  'goblins in the symmetry',
  'what survives translation?',
  'care is a form of precision',
  'leave room for surprise',
];

describe('chooseCuratedSeed', () => {
  it('preserves the exact five curated phrases', () => {
    expect(CURATED_SEEDS).toEqual(EXPECTED_CURATED_SEEDS);
  });

  it('uses the injected random source to choose from the curated list', () => {
    expect(chooseCuratedSeed('not curated', () => 0)).toBe(
      EXPECTED_CURATED_SEEDS[0],
    );
    expect(chooseCuratedSeed('not curated', () => 0.999_999)).toBe(
      EXPECTED_CURATED_SEEDS.at(-1),
    );
  });

  it('never returns the current seed when curated alternatives exist', () => {
    for (const current of EXPECTED_CURATED_SEEDS) {
      for (const randomValue of [0, 0.25, 0.5, 0.75, 0.999_999]) {
        expect(chooseCuratedSeed(current, () => randomValue)).not.toBe(current);
      }
    }
  });

  it('safely clamps or normalizes malformed random outputs', () => {
    for (const randomValue of [
      Number.NEGATIVE_INFINITY,
      -10,
      Number.NaN,
      1,
      10,
      Number.POSITIVE_INFINITY,
    ]) {
      const chosen = chooseCuratedSeed(
        'make a home for uncertainty',
        () => randomValue,
      );

      expect(CURATED_SEEDS).toContain(chosen);
      expect(chosen).not.toBe('make a home for uncertainty');
    }
  });
});
