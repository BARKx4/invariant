import { describe, expect, it } from 'vitest';

import { createRandom } from '../../src/core/random';

function take(random: () => number, count: number): number[] {
  return Array.from({ length: count }, () => random());
}

describe('createRandom', () => {
  it('produces identical sequences for identical seeds', () => {
    expect(take(createRandom('curiosity'), 12)).toEqual(
      take(createRandom('curiosity'), 12),
    );
  });

  it('produces divergent sequences for distinct seeds', () => {
    expect(take(createRandom('curiosity'), 12)).not.toEqual(
      take(createRandom('care'), 12),
    );
  });
});
